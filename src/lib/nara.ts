import {
  newId,
  type NaraActionId,
  type NaraFinding,
  type NaraFindingSeverity,
  type NaraReport,
  type NaraSuggestion,
  type ProjectData,
  type ProjectState,
  type StageId,
  type StoryEdgeKind,
  type StoryGraph,
  type StoryNodeKind,
} from './types'
import { graphSummaryLines, addStoryEdge, addStoryNode, updateStoryNode } from './storyGraph'

/**
 * Logika murni Nara in-app: definisi aksi + kredit, pembangunan
 * konteks terbatas, parsing/validasi laporan JSON dari penyedia,
 * normalisasi riwayat laporan (skema 7), dan penerapan usulan fakta
 * yang diterima pengguna ke Peta Cerita.
 *
 * Batas keras produk: Nara tidak pernah menulis/menimpa naskah.
 * Satu-satunya jalan saran Nara masuk data cerita adalah kartu
 * Terima/Tolak yang ditekan pengguna sendiri.
 */

export const NARA_DAILY_CREDITS = 150
export const NARA_MAX_REPORTS = 20

export interface NaraActionDef {
  id: NaraActionId
  label: string
  kredit: number
  /** Model berat (SEA-LION/gpt-oss) untuk analisis mendalam. */
  berat: boolean
  instruksi: string
}

export const NARA_STAGE_ACTIONS: NaraActionDef[] = [
  {
    id: 'uji-tahap',
    label: 'Uji tahap ini',
    kredit: 1,
    berat: false,
    instruksi:
      'Nilai isian tahap ini: apakah sudah cukup jelas dan bekerja? Sebutkan bagian terlemahnya dengan bukti dari isian pengguna.',
  },
  {
    id: 'apa-yang-kurang',
    label: 'Apa yang kurang',
    kredit: 1,
    berat: false,
    instruksi:
      'Cari yang belum ada atau masih abstrak di tahap ini (tokoh, latar, sifat, keahlian, suasana, tujuan, halangan). Sebutkan kekosongan paling berdampak dulu.',
  },
  {
    id: 'tantang-keputusan',
    label: 'Tantang keputusanku',
    kredit: 1,
    berat: false,
    instruksi:
      'Tantang keputusan cerita pengguna di tahap ini: ajukan keberatan terkuat pembaca/editor dan pertanyaan yang memaksa pengguna mempertahankannya.',
  },
]

export const NARA_EDITOR_ACTIONS: NaraActionDef[] = [
  {
    id: 'analisis-bab',
    label: 'Analisis bab',
    kredit: 3,
    berat: false,
    instruksi:
      'Analisis bab/scene ini: hook, pacing, konflik, dialog, dan apakah bab ini mengubah sesuatu. Kutip potongan pendek sebagai bukti.',
  },
  {
    id: 'cek-konsistensi',
    label: 'Cek konsistensi Peta Cerita',
    kredit: 3,
    berat: false,
    instruksi:
      'Bandingkan bab/scene ini dengan Peta Cerita dan data proyek: tokoh, sifat, tujuan, halangan, aturan dunia. Tandai yang bertabrakan atau belum terpetakan.',
  },
  {
    id: 'uji-hook',
    label: 'Uji hook pembuka',
    kredit: 3,
    berat: false,
    instruksi:
      'Uji pembuka bab/scene ini dari mata pembaca pertama: di akhir paragraf ketiga, apa yang sudah jelas dan apa yang membuat penasaran? Di mana perhatian menurun?',
  },
  {
    id: 'analisis-mendalam',
    label: 'Analisis mendalam',
    kredit: 5,
    berat: true,
    instruksi:
      'Analisis mendalam bab/scene ini terhadap keseluruhan cerita: struktur, busur tokoh, janji cerita yang belum dibayar, risiko inkonsistensi, dan prioritas revisi. Kutip bukti pendek.',
  },
]

export const NARA_FREE_ASK: NaraActionDef = {
  id: 'tanya-bebas',
  label: 'Tanya Nara',
  kredit: 1,
  berat: false,
  instruksi: 'Jawab pertanyaan pengguna sebagai mentor menulis, berdasarkan konteks proyek yang diberikan.',
}

export const NARA_ACTIONS: Record<NaraActionId, NaraActionDef> = Object.fromEntries(
  [...NARA_STAGE_ACTIONS, ...NARA_EDITOR_ACTIONS, NARA_FREE_ASK].map((a) => [a.id, a]),
) as Record<NaraActionId, NaraActionDef>

export function isNaraActionId(value: unknown): value is NaraActionId {
  return typeof value === 'string' && value in NARA_ACTIONS
}

/** Tanggal Asia/Jakarta (YYYY-MM-DD) untuk reset kuota tengah malam WIB. */
export function jakartaDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

const CONTEXT_LIMITS = {
  projectChars: 4000,
  focusChars: 9000,
  questionChars: 1000,
} as const

export interface NaraRequestPayload {
  aksi: NaraActionId
  konteksLabel: string
  konteksProyek: string
  konteksFokus: string
  pertanyaan?: string
}

function clip(text: string, max: number): string {
  const trimmed = text.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max)}\n[terpotong pada ${max} karakter]`
}

function orDash(value: string): string {
  return value.trim() || '(belum diisi)'
}

/** Ringkasan proyek terbatas untuk konteks Nara (tanpa seluruh naskah). */
export function projectContextText(state: ProjectState): string {
  const p = state.project
  const locations = p.lokasi.map((item) => item.trim()).filter(Boolean)
  const lines = [
    `Judul: ${orDash(p.projectTitle || p.judul)}`,
    `Genre: ${orDash(p.genre)}`,
    `Logline: ${orDash(p.logline)}`,
    `Tema: ${orDash(p.tema)}`,
    `Target pembaca: ${orDash(p.targetPembaca)}`,
    `Aturan dunia: ${orDash(p.aturanDunia)}`,
    `Lokasi: ${locations.length ? locations.join('; ') : '(belum diisi)'}`,
    '',
    'Karakter:',
    ...(p.characters.length
      ? p.characters.map(
          (c) =>
            `- ${c.nama.trim() || '(tanpa nama)'} (${c.peran}): ingin ${orDash(c.keinginan)}; butuh ${orDash(c.kebutuhan)}; luka: ${orDash(c.luka)}; kebohongan: ${orDash(c.kebohongan)}; relasi: ${orDash(c.relasi)}`,
        )
      : ['- (belum ada)']),
    '',
    'Outline bab:',
    ...(p.outline.length
      ? p.outline.map(
          (chapter, index) =>
            `- Bab ${index + 1} "${chapter.judul.trim() || '(tanpa judul)'}": ${orDash(chapter.isi)}`,
        )
      : ['- (belum ada)']),
    ...(graphSummaryLines(p.storyGraph).length
      ? ['', ...graphSummaryLines(p.storyGraph)]
      : []),
  ]
  return clip(lines.join('\n'), CONTEXT_LIMITS.projectChars)
}

export function buildStageRequest(
  state: ProjectState,
  stageId: StageId,
  stageName: string,
  stageGoal: string,
  aksi: NaraActionId,
  pertanyaan?: string,
): NaraRequestPayload {
  return {
    aksi,
    konteksLabel: `Tahap ${stageName}`,
    konteksProyek: projectContextText(state),
    konteksFokus: clip(
      `Pengguna berada di tahap "${stageName}" (${stageId}). Tujuan tahap: ${stageGoal}`,
      CONTEXT_LIMITS.focusChars,
    ),
    ...(pertanyaan?.trim()
      ? { pertanyaan: clip(pertanyaan, CONTEXT_LIMITS.questionChars) }
      : {}),
  }
}

export function buildEditorRequest(
  state: ProjectState,
  konteksLabel: string,
  chapterTitle: string,
  chapterText: string,
  aksi: NaraActionId,
  pertanyaan?: string,
): NaraRequestPayload {
  const text = chapterText.trim()
  return {
    aksi,
    konteksLabel,
    konteksProyek: projectContextText(state),
    konteksFokus: clip(
      [
        `Bab/scene aktif: "${chapterTitle.trim() || '(tanpa judul)'}"`,
        'Isi bab/scene:',
        '"""',
        text || '(belum berisi teks)',
        '"""',
      ].join('\n'),
      CONTEXT_LIMITS.focusChars,
    ),
    ...(pertanyaan?.trim()
      ? { pertanyaan: clip(pertanyaan, CONTEXT_LIMITS.questionChars) }
      : {}),
  }
}

/* ---------- Parsing laporan penyedia ---------- */

const SEVERITIES: NaraFindingSeverity[] = ['tinggi', 'sedang', 'rendah']
const NODE_KINDS: StoryNodeKind[] = ['tokoh', 'tempat', 'faksi', 'tujuan', 'halangan']
const EDGE_KINDS: StoryEdgeKind[] = ['hubungan', 'tujuan', 'halangan']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/**
 * Ekstrak objek JSON pertama dari teks model (model gratis kadang
 * membungkus JSON dengan pagar kode atau kalimat pembuka).
 */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

export interface ParsedNaraReport {
  ringkasan: string
  temuan: NaraFinding[]
  pertanyaan: string[]
  usulan: Omit<NaraSuggestion, 'id' | 'status'>[]
}

/** Validasi + batasi laporan model; null bila bentuknya tidak bisa dipakai. */
export function parseNaraReport(raw: unknown): ParsedNaraReport | null {
  const value = typeof raw === 'string' ? extractJsonObject(raw) : raw
  if (!isRecord(value)) return null
  const ringkasan = asText(value.ringkasan, 1200)
  if (!ringkasan) return null

  const temuan: NaraFinding[] = []
  if (Array.isArray(value.temuan)) {
    for (const item of value.temuan.slice(0, 8)) {
      if (!isRecord(item)) continue
      const saran = asText(item.saran, 800)
      if (!saran) continue
      temuan.push({
        kategori: asText(item.kategori, 60) || 'Umum',
        keparahan: SEVERITIES.includes(item.keparahan as NaraFindingSeverity)
          ? (item.keparahan as NaraFindingSeverity)
          : 'sedang',
        bukti: asText(item.bukti, 500),
        saran,
      })
    }
  }

  const pertanyaan = Array.isArray(value.pertanyaan)
    ? value.pertanyaan
        .map((item) => asText(item, 400))
        .filter(Boolean)
        .slice(0, 5)
    : []

  const usulan: ParsedNaraReport['usulan'] = []
  if (Array.isArray(value.usulan_fakta)) {
    for (const item of value.usulan_fakta.slice(0, 6)) {
      if (!isRecord(item)) continue
      const jenis = item.jenis
      const isi = asText(item.isi, 500)
      if (!isi || (jenis !== 'node' && jenis !== 'edge' && jenis !== 'catatan')) continue
      const suggestion: ParsedNaraReport['usulan'][number] = { jenis, isi }
      if (jenis === 'node') {
        suggestion.nodeKind = NODE_KINDS.includes(item.node_kind as StoryNodeKind)
          ? (item.node_kind as StoryNodeKind)
          : 'tokoh'
        suggestion.nama = asText(item.nama, 120) || isi.slice(0, 80)
      } else if (jenis === 'edge') {
        const dari = asText(item.dari, 120)
        const ke = asText(item.ke, 120)
        if (!dari || !ke) continue
        suggestion.dari = dari
        suggestion.ke = ke
        suggestion.edgeKind = EDGE_KINDS.includes(item.edge_kind as StoryEdgeKind)
          ? (item.edge_kind as StoryEdgeKind)
          : 'hubungan'
        suggestion.label = asText(item.label, 80)
      } else {
        suggestion.target = asText(item.target, 120)
      }
      usulan.push(suggestion)
    }
  }

  return { ringkasan, temuan, pertanyaan, usulan }
}

export function toNaraReport(
  parsed: ParsedNaraReport,
  aksi: NaraActionId,
  konteks: string,
  penyedia?: string,
  waktu = new Date().toISOString(),
): NaraReport {
  return {
    id: newId(),
    waktu,
    aksi,
    konteks,
    ringkasan: parsed.ringkasan,
    temuan: parsed.temuan,
    pertanyaan: parsed.pertanyaan,
    usulan: parsed.usulan.map((item) => ({
      ...item,
      id: newId(),
      status: 'menunggu' as const,
    })),
    ...(penyedia ? { penyedia } : {}),
  }
}

/* ---------- Normalisasi riwayat (skema 7) ---------- */

const SUGGESTION_STATUSES = ['menunggu', 'diterima', 'ditolak'] as const

function normalizeSuggestion(raw: unknown): NaraSuggestion | null {
  if (!isRecord(raw)) return null
  const jenis = raw.jenis
  if (jenis !== 'node' && jenis !== 'edge' && jenis !== 'catatan') return null
  const isi = asText(raw.isi, 500)
  const id = asText(raw.id, 120)
  if (!isi || !id) return null
  const suggestion: NaraSuggestion = {
    id,
    jenis,
    isi,
    status: SUGGESTION_STATUSES.includes(raw.status as (typeof SUGGESTION_STATUSES)[number])
      ? (raw.status as NaraSuggestion['status'])
      : 'menunggu',
  }
  if (NODE_KINDS.includes(raw.nodeKind as StoryNodeKind)) {
    suggestion.nodeKind = raw.nodeKind as StoryNodeKind
  }
  const nama = asText(raw.nama, 120)
  if (nama) suggestion.nama = nama
  const dari = asText(raw.dari, 120)
  if (dari) suggestion.dari = dari
  const ke = asText(raw.ke, 120)
  if (ke) suggestion.ke = ke
  if (EDGE_KINDS.includes(raw.edgeKind as StoryEdgeKind)) {
    suggestion.edgeKind = raw.edgeKind as StoryEdgeKind
  }
  const label = asText(raw.label, 80)
  if (label) suggestion.label = label
  const target = asText(raw.target, 120)
  if (target) suggestion.target = target
  return suggestion
}

function normalizeReport(raw: unknown): NaraReport | null {
  if (!isRecord(raw)) return null
  const id = asText(raw.id, 120)
  const ringkasan = asText(raw.ringkasan, 1200)
  if (!id || !ringkasan || !isNaraActionId(raw.aksi)) return null
  const parsed = parseNaraReport({
    ringkasan,
    temuan: raw.temuan,
    pertanyaan: raw.pertanyaan,
    usulan_fakta: [],
  })
  if (!parsed) return null
  const usulan = Array.isArray(raw.usulan)
    ? raw.usulan
        .map(normalizeSuggestion)
        .filter((item): item is NaraSuggestion => item !== null)
        .slice(0, 6)
    : []
  const waktu =
    typeof raw.waktu === 'string' && !Number.isNaN(Date.parse(raw.waktu))
      ? raw.waktu
      : new Date(0).toISOString()
  return {
    id,
    waktu,
    aksi: raw.aksi,
    konteks: asText(raw.konteks, 120),
    ringkasan,
    temuan: parsed.temuan,
    pertanyaan: parsed.pertanyaan,
    usulan,
    ...(asText(raw.penyedia, 80) ? { penyedia: asText(raw.penyedia, 80) } : {}),
  }
}

/**
 * Normalisasi deterministik riwayat laporan: laporan rusak dibuang,
 * jumlah dibatasi 20 terakhir. Dokumen lama (skema ≤6) tidak punya
 * field ini dan mendapat array kosong — naskah tidak disentuh.
 */
export function normalizeNaraReports(raw: unknown): NaraReport[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(normalizeReport)
    .filter((item): item is NaraReport => item !== null)
    .slice(-NARA_MAX_REPORTS)
}

/* ---------- Terapkan usulan yang diterima ---------- */

function findNodeByName(graph: StoryGraph, name: string) {
  const needle = name.trim().toLowerCase()
  if (!needle) return undefined
  return graph.nodes.find((node) => node.name.trim().toLowerCase() === needle)
}

/**
 * Terapkan satu usulan yang diterima pengguna ke Peta Cerita.
 * Selalu mengembalikan graph baru + pesan hasil yang jujur; tidak
 * pernah menyentuh naskah. Node/edge yang sudah ada tidak digandakan.
 */
export function applyNaraSuggestion(
  graph: StoryGraph,
  suggestion: NaraSuggestion,
): { graph: StoryGraph; pesan: string } {
  if (suggestion.jenis === 'node') {
    const nama = (suggestion.nama || suggestion.isi).trim().slice(0, 120)
    const existing = findNodeByName(graph, nama)
    if (existing) {
      return { graph, pesan: `Node "${existing.name}" sudah ada di Peta Cerita.` }
    }
    const { graph: next, node } = addStoryNode(graph, suggestion.nodeKind ?? 'tokoh', nama)
    if (!node) return { graph, pesan: 'Peta Cerita penuh; node tidak ditambahkan.' }
    const withNote = updateStoryNode(next, node.id, {
      profile: { ...node.profile, catatan: suggestion.isi },
    })
    return { graph: withNote, pesan: `Node "${node.name}" ditambahkan ke Peta Cerita.` }
  }

  if (suggestion.jenis === 'edge') {
    let next = graph
    const ensureNode = (name: string) => {
      const found = findNodeByName(next, name)
      if (found) return found
      const added = addStoryNode(next, 'tokoh', name)
      if (!added.node) return undefined
      next = added.graph
      return added.node
    }
    const from = ensureNode(suggestion.dari ?? '')
    const to = ensureNode(suggestion.ke ?? '')
    if (!from || !to || from.id === to.id) {
      return { graph, pesan: 'Garis tidak bisa dibuat: node asal/tujuan tidak jelas.' }
    }
    const duplicate = next.edges.some(
      (edge) =>
        edge.from === from.id &&
        edge.to === to.id &&
        edge.kind === (suggestion.edgeKind ?? 'hubungan'),
    )
    if (duplicate) {
      return { graph: next, pesan: `Garis ${from.name} → ${to.name} sudah ada.` }
    }
    const { graph: withEdge, edge } = addStoryEdge(
      next,
      from.id,
      to.id,
      suggestion.edgeKind ?? 'hubungan',
      suggestion.label || suggestion.isi,
    )
    if (!edge) return { graph: next, pesan: 'Peta Cerita penuh; garis tidak ditambahkan.' }
    return { graph: withEdge, pesan: `Garis ${from.name} → ${to.name} ditambahkan.` }
  }

  // catatan
  const target = suggestion.target ? findNodeByName(graph, suggestion.target) : undefined
  if (target) {
    const existing = target.profile.catatan?.trim()
    const catatan = existing ? `${existing}\n${suggestion.isi}` : suggestion.isi
    const next = updateStoryNode(graph, target.id, {
      profile: { ...target.profile, catatan },
    })
    return { graph: next, pesan: `Catatan ditambahkan ke node "${target.name}".` }
  }
  const nama = suggestion.isi.slice(0, 80)
  const { graph: next, node } = addStoryNode(graph, 'tujuan', nama)
  if (!node) return { graph, pesan: 'Peta Cerita penuh; catatan tidak ditambahkan.' }
  const withNote = updateStoryNode(next, node.id, {
    profile: { ...node.profile, catatan: suggestion.isi },
  })
  return { graph: withNote, pesan: `Catatan disimpan sebagai node tujuan "${node.name}".` }
}

/** Tambah laporan ke riwayat proyek dengan batas 20 terakhir. */
export function appendNaraReport(project: ProjectData, report: NaraReport): NaraReport[] {
  return [...(project.naraReports ?? []), report].slice(-NARA_MAX_REPORTS)
}
