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

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (req: Request) => Promise<Response>): void
}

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
  // Semua header yang mungkin dikirim supabase-js dari browser
  // (petanara.vercel.app): authorization, apikey, x-client-info,
  // content-type, plus x-retry-count/traceparent/tracestate/baggage
  // pada versi klien yang mengaktifkan retry/trace propagation.
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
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

export function extractJsonObject(text: string): Record<string, unknown> | null {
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

/**
 * Normalisasi laporan model secara aman: ringkasan wajib ada,
 * temuan/pertanyaan/usulan_fakta yang hilang atau bukan array
 * menjadi array kosong. Ini jalur hemat pertama sebelum percobaan
 * perbaikan berbayar token di bawah.
 */
export function normalizeProviderReport(
  value: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!value || typeof value.ringkasan !== 'string' || !value.ringkasan.trim()) {
    return null
  }
  return {
    ...value,
    ringkasan: value.ringkasan.trim(),
    temuan: Array.isArray(value.temuan) ? value.temuan : [],
    pertanyaan: Array.isArray(value.pertanyaan) ? value.pertanyaan : [],
    usulan_fakta: Array.isArray(value.usulan_fakta) ? value.usulan_fakta : [],
  }
}

/** Kandidat jawaban model: teks, objek JSON langsung, atau kosong. */
export type ProviderCandidate =
  | { jenis: 'objek'; nilai: Record<string, unknown> }
  | { jenis: 'teks'; nilai: string }
  | { jenis: 'kosong'; alasan: string }

export function parseProviderCandidate(
  candidate: ProviderCandidate,
): { report: Record<string, unknown> } | { alasan: string } {
  if (candidate.jenis === 'kosong') return { alasan: candidate.alasan }
  const parsed =
    candidate.jenis === 'objek' ? candidate.nilai : extractJsonObject(candidate.nilai)
  if (!parsed) {
    return {
      alasan:
        candidate.jenis === 'teks' && candidate.nilai.trim()
          ? 'jawaban bukan JSON'
          : 'respons-kosong',
    }
  }
  const report = normalizeProviderReport(parsed)
  return report ? { report } : { alasan: 'laporan-tidak-valid (ringkasan kosong)' }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function candidateFromContent(content: unknown): ProviderCandidate {
  if (isRecord(content)) return { jenis: 'objek', nilai: content }
  if (typeof content === 'string' && content.trim()) {
    return { jenis: 'teks', nilai: content }
  }
  return { jenis: 'kosong', alasan: 'respons-kosong' }
}

/**
 * Bentuk respons Cloudflare Workers AI REST: result.response
 * (teks, atau objek JSON langsung pada JSON Mode) atau
 * result.choices[0].message.content (model gaya OpenAI seperti
 * Gemma 4). Reasoning/thinking tidak pernah dianggap jawaban.
 */
export function cloudflareCandidate(body: unknown): ProviderCandidate {
  const result = isRecord(body) && isRecord(body.result) ? body.result : null
  if (!result) return { jenis: 'kosong', alasan: 'respons-kosong (tanpa result)' }
  const fromResponse = candidateFromContent(result.response)
  if (fromResponse.jenis !== 'kosong') return fromResponse
  const choices = Array.isArray(result.choices) ? result.choices : []
  const message =
    choices.length && isRecord(choices[0]) && isRecord(choices[0].message)
      ? choices[0].message
      : null
  if (message) {
    const fromContent = candidateFromContent(message.content)
    if (fromContent.jenis !== 'kosong') return fromContent
    if (typeof message.reasoning_content === 'string' && message.reasoning_content.trim()) {
      return { jenis: 'kosong', alasan: 'respons-kosong (hanya reasoning, tanpa jawaban)' }
    }
  }
  return { jenis: 'kosong', alasan: 'respons-kosong' }
}

export function groqCandidate(body: unknown): ProviderCandidate {
  const choices = isRecord(body) && Array.isArray(body.choices) ? body.choices : []
  const message =
    choices.length && isRecord(choices[0]) && isRecord(choices[0].message)
      ? choices[0].message
      : null
  return message
    ? candidateFromContent(message.content)
    : { jenis: 'kosong', alasan: 'respons-kosong' }
}

function sanitizeDiagnosticText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 160)
}

/**
 * Ringkasan diagnostik aman dari error HTTP penyedia: nama penyedia,
 * model, status, dan kode/pesan error penyedia. Tidak pernah memuat
 * kunci, prompt, atau isi naskah.
 */
export function providerHttpDiagnostic(
  penyedia: string,
  model: string,
  status: number,
  body: unknown,
): string {
  let kode = ''
  let pesan = ''
  if (isRecord(body)) {
    const errors = Array.isArray(body.errors) ? body.errors : []
    const first = errors.length && isRecord(errors[0]) ? errors[0] : null
    if (first) {
      if (typeof first.code === 'number' || typeof first.code === 'string') {
        kode = String(first.code)
      }
      if (typeof first.message === 'string') pesan = first.message
    }
    if (!kode && isRecord(body.error)) {
      if (typeof body.error.code === 'string') kode = body.error.code
      if (typeof body.error.message === 'string') pesan = body.error.message
    }
  }
  const parts = [`${penyedia} HTTP ${status}`, `model ${model}`]
  if (kode) parts.push(`kode ${sanitizeDiagnosticText(kode)}`)
  if (pesan) parts.push(sanitizeDiagnosticText(pesan))
  return parts.join(' · ')
}

function logDiagnostic(diagnostik: string): void {
  console.error(`[nara] ${diagnostik}`)
}

type ProviderOutcome =
  | { ok: true; report: Record<string, unknown>; penyedia: string }
  | { ok: false; diagnostik: string }

type RawOutcome =
  | { ok: true; candidate: ProviderCandidate }
  | { ok: false; diagnostik: string }

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LIMITS.providerTimeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function fetchFailureDiagnostic(penyedia: string, model: string, err: unknown): string {
  const name = err instanceof Error ? err.name : ''
  return name === 'AbortError' || name === 'TimeoutError'
    ? `${penyedia}: timeout ${LIMITS.providerTimeoutMs / 1000} detik · model ${model}`
    : `${penyedia}: gagal jaringan · model ${model}`
}

/**
 * Badan permintaan Cloudflare. Catatan verifikasi dokumentasi resmi
 * (23 Des 2026): JSON Mode response_format hanya didukung daftar
 * model tertentu dan kedua model Nara tidak ada di daftar itu, jadi
 * parameter itu TIDAK dikirim. Gemma 4 punya mode thinking;
 * chat_template_kwargs.enable_thinking=false adalah cara resmi
 * mematikannya agar token keluaran tidak habis untuk reasoning.
 * SEA-LION tidak didokumentasikan menerima parameter itu, jadi
 * tidak dikirim ke sana.
 */
export function cloudflareRequestBody(
  model: string,
  system: string,
  user: string,
  maxTokens: number = LIMITS.maxOutputTokens,
): Record<string, unknown> {
  return {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: maxTokens,
    temperature: 0.4,
    ...(model.includes('gemma-4')
      ? { chat_template_kwargs: { enable_thinking: false } }
      : {}),
  }
}

const REPAIR_SYSTEM =
  'Ubah teks pengguna menjadi SATU objek JSON valid saja, tanpa teks lain, berbentuk {"ringkasan":"...","temuan":[{"kategori":"...","keparahan":"tinggi|sedang|rendah","bukti":"...","saran":"..."}],"pertanyaan":["..."],"usulan_fakta":[{"jenis":"node|edge|catatan","isi":"..."}]}. Pertahankan isi teks aslinya; jangan menambah fakta baru.'

/**
 * Satu percobaan perbaikan bila jawaban bukan JSON/laporan valid.
 * Dipilih sesudah normalisasi gratis gagal: lebih andal daripada
 * membuang jawaban model, dan hanya terjadi pada kegagalan format
 * (bukan setiap panggilan), jadi hemat jatah gratis.
 */
async function withRepair(
  penyedia: string,
  model: string,
  candidate: ProviderCandidate,
  repair: (system: string, user: string) => Promise<RawOutcome>,
): Promise<ProviderOutcome> {
  const first = parseProviderCandidate(candidate)
  if ('report' in first) {
    return { ok: true, report: first.report, penyedia: `${penyedia} · ${model}` }
  }
  const rawText =
    candidate.jenis === 'teks'
      ? candidate.nilai
      : candidate.jenis === 'objek'
        ? JSON.stringify(candidate.nilai)
        : ''
  if (!rawText.trim()) {
    const diagnostik = `${penyedia}: ${first.alasan} · model ${model}`
    logDiagnostic(diagnostik)
    return { ok: false, diagnostik }
  }
  const repaired = await repair(REPAIR_SYSTEM, rawText.slice(0, 6_000))
  if (!repaired.ok) {
    const diagnostik = `${penyedia}: ${first.alasan}; perbaikan gagal (${repaired.diagnostik})`
    logDiagnostic(diagnostik)
    return { ok: false, diagnostik }
  }
  const second = parseProviderCandidate(repaired.candidate)
  if ('report' in second) {
    return { ok: true, report: second.report, penyedia: `${penyedia} · ${model}` }
  }
  const diagnostik = `${penyedia}: ${first.alasan}; perbaikan tetap ${second.alasan} · model ${model}`
  logDiagnostic(diagnostik)
  return { ok: false, diagnostik }
}

/** Cloudflare Workers AI REST (utama: gratis, tanpa latih data). */
async function callCloudflare(
  berat: boolean,
  system: string,
  user: string,
): Promise<ProviderOutcome> {
  const accountId = env('CLOUDFLARE_ACCOUNT_ID')
  const token = env('CLOUDFLARE_API_TOKEN')
  const model = berat
    ? env('NARA_MODEL_HEAVY') || '@cf/aisingapore/gemma-sea-lion-v4-27b-it'
    : env('NARA_MODEL_DAILY') || '@cf/google/gemma-4-26b-a4b-it'
  if (!accountId || !token) {
    return { ok: false, diagnostik: 'Cloudflare: tidak dikonfigurasi' }
  }
  const raw = async (sys: string, usr: string, maxTokens?: number): Promise<RawOutcome> => {
    let res: Response
    try {
      res = await fetchWithTimeout(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(cloudflareRequestBody(model, sys, usr, maxTokens)),
        },
      )
    } catch (err) {
      const diagnostik = fetchFailureDiagnostic('Cloudflare', model, err)
      logDiagnostic(diagnostik)
      return { ok: false, diagnostik }
    }
    const body = (await res.json().catch(() => null)) as unknown
    if (!res.ok) {
      const diagnostik = providerHttpDiagnostic('Cloudflare', model, res.status, body)
      logDiagnostic(diagnostik)
      return { ok: false, diagnostik }
    }
    if (body === null) {
      const diagnostik = `Cloudflare: badan respons bukan JSON · model ${model}`
      logDiagnostic(diagnostik)
      return { ok: false, diagnostik }
    }
    return { ok: true, candidate: cloudflareCandidate(body) }
  }
  const first = await raw(system, user)
  if (!first.ok) return first
  return withRepair('Cloudflare', model, first.candidate, (sys, usr) =>
    raw(sys, usr, 1_200),
  )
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
async function callGroq(system: string, user: string): Promise<ProviderOutcome> {
  const apiKey = env('GROQ_API_KEY')
  const model = env('GROQ_MODEL') || 'openai/gpt-oss-120b'
  if (!apiKey) return { ok: false, diagnostik: 'Groq: tidak dikonfigurasi' }
  const raw = async (sys: string, usr: string, strict: boolean): Promise<RawOutcome> => {
    let res: Response
    try {
      res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: usr },
          ],
          max_tokens: LIMITS.maxOutputTokens,
          temperature: 0.4,
          ...(strict
            ? {
                response_format: {
                  type: 'json_schema',
                  json_schema: { name: 'laporan_nara', strict: true, schema: REPORT_SCHEMA },
                },
              }
            : {}),
        }),
      })
    } catch (err) {
      const diagnostik = fetchFailureDiagnostic('Groq', model, err)
      logDiagnostic(diagnostik)
      return { ok: false, diagnostik }
    }
    const body = (await res.json().catch(() => null)) as unknown
    if (!res.ok) {
      const diagnostik = providerHttpDiagnostic('Groq', model, res.status, body)
      logDiagnostic(diagnostik)
      return { ok: false, diagnostik }
    }
    if (body === null) {
      const diagnostik = `Groq: badan respons bukan JSON · model ${model}`
      logDiagnostic(diagnostik)
      return { ok: false, diagnostik }
    }
    return { ok: true, candidate: groqCandidate(body) }
  }
  const first = await raw(system, user, true)
  if (!first.ok) return first
  return withRepair('Groq', model, first.candidate, (sys, usr) => raw(sys, usr, false))
}

async function handleNaraRequest(req: Request): Promise<Response> {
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
  const diagnostik: string[] = []
  let result: { report: Record<string, unknown>; penyedia: string } | null = null
  const cloudflare = await callCloudflare(action.berat, SYSTEM_PROMPT, prompt)
  if (cloudflare.ok) {
    result = cloudflare
  } else {
    diagnostik.push(cloudflare.diagnostik)
    const groq = await callGroq(SYSTEM_PROMPT, prompt)
    if (groq.ok) {
      result = groq
    } else {
      diagnostik.push(groq.diagnostik)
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
        diagnostik: diagnostik.join(' | '),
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
}

function sanitizeEdgeErrorText(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, '[url]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [disembunyikan]')
    .replace(/[A-Za-z0-9_-]{32,}/g, '[disembunyikan]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

/** Badan error terluar: tidak ada 500 tanpa JSON + header CORS. */
export function edgeErrorResponse(err: unknown): Response {
  const name = err instanceof Error ? err.name : 'Error'
  const message = err instanceof Error ? err.message : String(err)
  const diagnostik = `Edge Function error: ${sanitizeEdgeErrorText(`${name}: ${message}`)}`
  console.error(`[nara] ${diagnostik}`)
  return json(
    {
      code: 'penyedia-gagal',
      pesan:
        'Penyedia AI sedang tidak bisa menjawab. Coba lagi sebentar, atau gunakan salin-prompt.',
      diagnostik,
    },
    500,
  )
}

export async function handleNaraRequestSafe(req: Request): Promise<Response> {
  try {
    return await handleNaraRequest(req)
  } catch (err) {
    return edgeErrorResponse(err)
  }
}

if (typeof Deno !== 'undefined') {
  Deno.serve(handleNaraRequestSafe)
}
