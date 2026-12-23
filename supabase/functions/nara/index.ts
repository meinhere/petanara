// Nara in-app PetaNara — Supabase Edge Function (Deno).
//
// Alur: verifikasi JWT pengguna → validasi aksi + konteks → potong
// kredit harian (atomik lewat RPC nara_consume_credit) → panggil
// Cloudflare Workers AI → bila gagal/kuota habis, Groq → bila semua
// gagal, kredit dikembalikan dan klien menampilkan fallback
// salin-prompt. Kunci penyedia hanya dari secret Edge Function:
// CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, GROQ_API_KEY.
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
// disediakan otomatis oleh Supabase. Panduan: docs/NARA-SETUP.md.

const DAILY_CREDITS = 150

// Kredit per aksi: tanya bebas/obrolan tahap 1, analisis bab 3,
// analisis mendalam (model berat) 5. Harus sama dengan src/lib/nara.ts.
const ACTIONS: Record<string, { kredit: number; berat: boolean; instruksi: string }> = {
  'uji-tahap': {
    kredit: 1,
    berat: false,
    instruksi:
      'Nilai isian tahap ini: apakah sudah cukup jelas dan bekerja? Sebutkan bagian terlemahnya dengan bukti dari isian pengguna.',
  },
  'apa-yang-kurang': {
    kredit: 1,
    berat: false,
    instruksi:
      'Cari yang belum ada atau masih abstrak di tahap ini (tokoh, latar, sifat, keahlian, suasana, tujuan, halangan). Sebutkan kekosongan paling berdampak dulu.',
  },
  'tantang-keputusan': {
    kredit: 1,
    berat: false,
    instruksi:
      'Tantang keputusan cerita pengguna di tahap ini: ajukan keberatan terkuat pembaca/editor dan pertanyaan yang memaksa pengguna mempertahankannya.',
  },
  'analisis-bab': {
    kredit: 3,
    berat: false,
    instruksi:
      'Analisis bab/scene ini: hook, pacing, konflik, dialog, dan apakah bab ini mengubah sesuatu. Kutip potongan pendek sebagai bukti.',
  },
  'cek-konsistensi': {
    kredit: 3,
    berat: false,
    instruksi:
      'Bandingkan bab/scene ini dengan Peta Cerita dan data proyek: tokoh, sifat, tujuan, halangan, aturan dunia. Tandai yang bertabrakan atau belum terpetakan.',
  },
  'uji-hook': {
    kredit: 3,
    berat: false,
    instruksi:
      'Uji pembuka bab/scene ini dari mata pembaca pertama: di akhir paragraf ketiga, apa yang sudah jelas dan apa yang membuat penasaran? Di mana perhatian menurun?',
  },
  'analisis-mendalam': {
    kredit: 5,
    berat: true,
    instruksi:
      'Analisis mendalam bab/scene ini terhadap keseluruhan cerita: struktur, busur tokoh, janji cerita yang belum dibayar, risiko inkonsistensi, dan prioritas revisi. Kutip bukti pendek.',
  },
  'tanya-bebas': {
    kredit: 1,
    berat: false,
    instruksi:
      'Jawab pertanyaan pengguna sebagai mentor menulis, berdasarkan konteks proyek yang diberikan.',
  },
}

const LIMITS = {
  bodyBytes: 60_000,
  konteksProyek: 4_500,
  konteksFokus: 9_500,
  pertanyaan: 1_000,
  konteksLabel: 120,
  maxOutputTokens: 1_500,
  providerTimeoutMs: 45_000,
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function env(name: string): string {
  return Deno.env.get(name)?.trim() ?? ''
}

/** Tanggal Asia/Jakarta: kredit reset tengah malam WIB. */
function jakartaDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

async function verifyUser(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return null
  const supabaseUrl = env('SUPABASE_URL')
  const anonKey = env('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !anonKey) return null
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: anonKey },
  })
  if (!res.ok) return null
  const user = (await res.json().catch(() => null)) as { id?: unknown } | null
  return typeof user?.id === 'string' ? user.id : null
}

async function rpc(name: string, args: Record<string, unknown>): Promise<number | null> {
  const supabaseUrl = env('SUPABASE_URL')
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) return null
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  if (!res.ok) return null
  const value = await res.json().catch(() => null)
  return typeof value === 'number' ? value : null
}

const SYSTEM_PROMPT = [
  'Kamu adalah Nara, mentor menulis novel fiksi berbahasa Indonesia di aplikasi PetaNara.',
  'Kamu mentor, bukan penulis pengganti: JANGAN menuliskan bab, scene, atau dialog untuk pengguna, dan jangan menulis ulang naskahnya. Beri analisis, bukti pendek, saran, dan pertanyaan.',
  'Jujur dan spesifik: tunjuk bagian terlemah dengan bukti dari konteks yang diberikan. Jangan mengarang fakta cerita yang tidak ada di konteks; bila mengusulkan fakta baru, masukkan sebagai usulan_fakta agar pengguna memutuskan.',
  'Jawab HANYA dengan satu objek JSON valid, tanpa teks lain, berbentuk:',
  '{"ringkasan":"...","temuan":[{"kategori":"...","keparahan":"tinggi|sedang|rendah","bukti":"kutipan pendek","saran":"..."}],"pertanyaan":["..."],"usulan_fakta":[{"jenis":"node|edge|catatan","isi":"...","node_kind":"tokoh|tempat|faksi|tujuan|halangan","nama":"...","dari":"...","ke":"...","edge_kind":"hubungan|tujuan|halangan","label":"...","target":"..."}]}',
  'Maksimal 8 temuan, 5 pertanyaan, 6 usulan_fakta. Field yang tidak relevan untuk jenis usulan boleh dikosongkan.',
].join('\n')

function userPrompt(
  instruksi: string,
  konteksLabel: string,
  konteksProyek: string,
  konteksFokus: string,
  pertanyaan: string,
): string {
  return [
    `Tugas: ${instruksi}`,
    `Konteks aktif: ${konteksLabel}`,
    '',
    'Data proyek pengguna:',
    konteksProyek,
    '',
    konteksFokus,
    ...(pertanyaan ? ['', `Pertanyaan pengguna: ${pertanyaan}`] : []),
  ].join('\n')
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const parsed = JSON.parse(text.slice(start, end + 1))
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function validReport(value: Record<string, unknown> | null): boolean {
  return Boolean(
    value && typeof value.ringkasan === 'string' && value.ringkasan.trim(),
  )
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LIMITS.providerTimeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/** Cloudflare Workers AI REST (utama: gratis, tanpa latih data). */
async function callCloudflare(
  berat: boolean,
  system: string,
  user: string,
): Promise<{ report: Record<string, unknown>; penyedia: string } | null> {
  const accountId = env('CLOUDFLARE_ACCOUNT_ID')
  const token = env('CLOUDFLARE_API_TOKEN')
  if (!accountId || !token) return null
  const model = berat
    ? env('NARA_MODEL_HEAVY') || '@cf/aisingapore/gemma-sea-lion-v4-27b-it'
    : env('NARA_MODEL_DAILY') || '@cf/google/gemma-4-26b-a4b-it'
  const res = await fetchWithTimeout(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_tokens: LIMITS.maxOutputTokens,
        temperature: 0.4,
      }),
    },
  )
  if (!res.ok) return null
  const body = (await res.json().catch(() => null)) as {
    result?: { response?: unknown; choices?: { message?: { content?: unknown } }[] }
  } | null
  const text =
    typeof body?.result?.response === 'string'
      ? body.result.response
      : typeof body?.result?.choices?.[0]?.message?.content === 'string'
        ? body.result.choices[0].message.content
        : ''
  const report = extractJsonObject(text)
  return validReport(report) ? { report: report!, penyedia: `Cloudflare · ${model}` } : null
}

const REPORT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ringkasan', 'temuan', 'pertanyaan', 'usulan_fakta'],
  properties: {
    ringkasan: { type: 'string' },
    temuan: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kategori', 'keparahan', 'bukti', 'saran'],
        properties: {
          kategori: { type: 'string' },
          keparahan: { type: 'string', enum: ['tinggi', 'sedang', 'rendah'] },
          bukti: { type: 'string' },
          saran: { type: 'string' },
        },
      },
    },
    pertanyaan: { type: 'array', items: { type: 'string' } },
    usulan_fakta: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['jenis', 'isi'],
        properties: {
          jenis: { type: 'string', enum: ['node', 'edge', 'catatan'] },
          isi: { type: 'string' },
          node_kind: {
            type: 'string',
            enum: ['tokoh', 'tempat', 'faksi', 'tujuan', 'halangan'],
          },
          nama: { type: 'string' },
          dari: { type: 'string' },
          ke: { type: 'string' },
          edge_kind: { type: 'string', enum: ['hubungan', 'tujuan', 'halangan'] },
          label: { type: 'string' },
          target: { type: 'string' },
        },
      },
    },
  },
}

/** Groq (cadangan: gpt-oss-120b, JSON strict). */
async function callGroq(
  system: string,
  user: string,
): Promise<{ report: Record<string, unknown>; penyedia: string } | null> {
  const apiKey = env('GROQ_API_KEY')
  if (!apiKey) return null
  const model = env('GROQ_MODEL') || 'openai/gpt-oss-120b'
  const res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: LIMITS.maxOutputTokens,
      temperature: 0.4,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'laporan_nara', strict: true, schema: REPORT_SCHEMA },
      },
    }),
  })
  if (!res.ok) return null
  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: unknown } }[]
  } | null
  const text =
    typeof body?.choices?.[0]?.message?.content === 'string'
      ? body.choices[0].message.content
      : ''
  const report = extractJsonObject(text)
  return validReport(report) ? { report: report!, penyedia: `Groq · ${model}` } : null
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') {
    return json({ code: 'metode-salah', pesan: 'Hanya POST.' }, 405)
  }

  const userId = await verifyUser(req)
  if (!userId) {
    return json(
      { code: 'tidak-terautentikasi', pesan: 'Masuk dulu dengan akun PetaNara.' },
      401,
    )
  }

  const raw = await req.text()
  if (raw.length > LIMITS.bodyBytes) {
    return json({ code: 'terlalu-besar', pesan: 'Konteks terlalu besar.' }, 413)
  }
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return json({ code: 'tidak-valid', pesan: 'Permintaan tidak valid.' }, 400)
  }

  const aksi = typeof body.aksi === 'string' ? body.aksi : ''
  const action = ACTIONS[aksi]
  const konteksLabel =
    typeof body.konteksLabel === 'string'
      ? body.konteksLabel.slice(0, LIMITS.konteksLabel)
      : ''
  const konteksProyek =
    typeof body.konteksProyek === 'string'
      ? body.konteksProyek.slice(0, LIMITS.konteksProyek)
      : ''
  const konteksFokus =
    typeof body.konteksFokus === 'string'
      ? body.konteksFokus.slice(0, LIMITS.konteksFokus)
      : ''
  const pertanyaan =
    typeof body.pertanyaan === 'string'
      ? body.pertanyaan.slice(0, LIMITS.pertanyaan)
      : ''
  if (!action || !konteksProyek) {
    return json({ code: 'tidak-valid', pesan: 'Aksi atau konteks tidak valid.' }, 400)
  }
  if (aksi === 'tanya-bebas' && !pertanyaan.trim()) {
    return json({ code: 'tidak-valid', pesan: 'Pertanyaan kosong.' }, 400)
  }

  const cloudflareReady = Boolean(env('CLOUDFLARE_ACCOUNT_ID') && env('CLOUDFLARE_API_TOKEN'))
  const groqReady = Boolean(env('GROQ_API_KEY'))
  if (!cloudflareReady && !groqReady) {
    return json(
      {
        code: 'belum-dikonfigurasi',
        pesan:
          'Nara in-app belum selesai dipasang (kunci penyedia belum diisi di Edge Function). Gunakan salin-prompt.',
      },
      503,
    )
  }

  const tanggal = jakartaDateKey(new Date())
  const sisa = await rpc('nara_consume_credit', {
    p_user_id: userId,
    p_tanggal: tanggal,
    p_kredit: action.kredit,
    p_batas: DAILY_CREDITS,
  })
  if (sisa === null) {
    return json(
      {
        code: 'belum-dikonfigurasi',
        pesan:
          'Kuota Nara belum bisa diperiksa (migrasi 0002_nara.sql belum dijalankan?). Gunakan salin-prompt.',
      },
      503,
    )
  }
  if (sisa < 0) {
    return json(
      {
        code: 'kuota-habis',
        pesan: `Jatah kredit Nara hari ini habis (${DAILY_CREDITS}/hari, reset tengah malam WIB). Kembali besok, atau gunakan salin-prompt.`,
        kredit_tersisa: 0,
      },
      429,
    )
  }

  const prompt = userPrompt(
    action.instruksi,
    konteksLabel,
    konteksProyek,
    konteksFokus,
    pertanyaan,
  )
  let result: { report: Record<string, unknown>; penyedia: string } | null = null
  try {
    result = await callCloudflare(action.berat, SYSTEM_PROMPT, prompt)
  } catch {
    // Lanjut ke cadangan Groq di bawah.
  }
  if (!result) {
    try {
      result = await callGroq(SYSTEM_PROMPT, prompt)
    } catch {
      // Kedua penyedia gagal; kredit dikembalikan di bawah.
    }
  }

  if (!result) {
    const sisaRefund = await rpc('nara_refund_credit', {
      p_user_id: userId,
      p_tanggal: tanggal,
      p_kredit: action.kredit,
      p_batas: DAILY_CREDITS,
    })
    return json(
      {
        code: 'penyedia-gagal',
        pesan:
          'Penyedia AI gratis sedang tidak bisa menjawab (kuota/gangguan). Kreditmu tidak terpotong. Coba lagi sebentar, atau gunakan salin-prompt.',
        kredit_tersisa: sisaRefund ?? sisa + action.kredit,
      },
      503,
    )
  }

  return json({
    laporan: result.report,
    kredit_tersisa: sisa,
    penyedia: result.penyedia,
  })
})
