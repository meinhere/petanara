export type StageId =
  | 'dermaga-premis'
  | 'gunung-dunia'
  | 'kota-karakter'
  | 'menara-plot'
  | 'hutan-scene'
  | 'perpustakaan-draft'
  | 'cermin-revisi'
  | 'gerbang-terbit'

export type StageState = 'done' | 'current' | 'locked'

export type CharacterRole = 'protagonis' | 'antagonis' | 'pendukung'

export interface Character {
  id: string
  nama: string
  peran: CharacterRole
  keinginan: string
  kebutuhan: string
  luka: string
  kebohongan: string
  /** Relasi bebas antar-tokoh, mis. "Nara → Penjaga Lama: guru yang menyembunyikan masa lalu". */
  relasi: string
  catatan: string
}

export type PlotBeatId =
  | 'dunia-awal'
  | 'panggilan'
  | 'keraguan'
  | 'titik-balik'
  | 'ujian-tengah'
  | 'titik-terendah'
  | 'klimaks'
  | 'resolusi'

export type PlotBeats = Record<PlotBeatId, string>

/** Dokumen TipTap disimpan apa adanya (JSON) agar format editor utuh. */
export interface RichTextNode {
  type: string
  attrs?: Record<string, unknown>
  content?: RichTextNode[]
  text?: string
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

export interface RichTextDocument {
  type: 'doc'
  content?: RichTextNode[]
}

export interface ManuscriptContent {
  doc: RichTextDocument | null
  /** Teks polos turunan dokumen, untuk hitung kata dan ekspor. */
  text: string
}

export const EMPTY_CONTENT: ManuscriptContent = { doc: null, text: '' }

/**
 * Bab outline dari tahap 4. Urutan array = urutan bab (bab 1 = indeks 0).
 * Bab-bab editor naskah adalah bab outline ini; `content` menampung tulisan
 * langsung di bab (dipakai bila bab belum punya scene, atau sudah ditulis).
 */
export interface OutlineChapter {
  id: string
  /** Judul kerja bab. */
  judul: string
  /** Satu kalimat isi bab. */
  isi: string
  content: ManuscriptContent
}

export interface SceneCard {
  id: string
  /** Menaut ke bab outline (tahap 4), bukan sekadar nomor bab. */
  babId: string
  urutan: number
  judul: string
  povCharacterId?: string
  lokasi: string
  tujuan: string
  /** Konflik/halangan scene. */
  halangan: string
  hasil: string
  content: ManuscriptContent
}

export interface ManuscriptData {
  /** Target kata bab 1 yang ditetapkan pengguna di tahap 6. */
  targetBab1Kata: number
}

export type RevisionItemId =
  | 'revisi-1'
  | 'revisi-2'
  | 'revisi-3'
  | 'revisi-4'
  | 'revisi-5'
  | 'revisi-6'
  | 'revisi-7'
  | 'revisi-8'
  | 'revisi-9'
  | 'revisi-10'

export const REVISION_ITEM_IDS: RevisionItemId[] = [
  'revisi-1',
  'revisi-2',
  'revisi-3',
  'revisi-4',
  'revisi-5',
  'revisi-6',
  'revisi-7',
  'revisi-8',
  'revisi-9',
  'revisi-10',
]

export interface RevisionData {
  checks: Record<RevisionItemId, boolean>
  notes: Record<RevisionItemId, string>
}

export function createEmptyRevision(): RevisionData {
  const checks = {} as Record<RevisionItemId, boolean>
  const notes = {} as Record<RevisionItemId, string>
  for (const id of REVISION_ITEM_IDS) {
    checks[id] = false
    notes[id] = ''
  }
  return { checks, notes }
}

export type ExportFormat = 'pdf' | 'epub' | 'docx' | 'md' | 'txt' | 'html'

export interface ExportEvent {
  format: ExportFormat
  /** Waktu ekspor dalam ISO 8601. */
  waktu: string
}

export interface ProjectData {
  judul: string
  /** Judul novel sementara dari tahap 8; sumber judul ekspor. */
  projectTitle: string
  genre: string
  logline: string
  tema: string
  targetPembaca: string
  aturanDunia: string
  lokasi: string[]
  characters: Character[]
  plotBeats: PlotBeats
  outline: OutlineChapter[]
  scenes: SceneCard[]
  manuscript: ManuscriptData
  revision: RevisionData
  exports: ExportEvent[]
}

export interface ProjectState {
  schemaVersion: 3
  project: ProjectData
  completed: StageId[]
  /** Kartu perayaan 8/8 hanya ditampilkan sekali. */
  celebrationSeen: boolean
  updatedAt: string
}

export function createEmptyPlotBeats(): PlotBeats {
  return {
    'dunia-awal': '',
    panggilan: '',
    keraguan: '',
    'titik-balik': '',
    'ujian-tengah': '',
    'titik-terendah': '',
    klimaks: '',
    resolusi: '',
  }
}

export const EMPTY_PROJECT: ProjectData = {
  judul: '',
  projectTitle: '',
  genre: '',
  logline: '',
  tema: '',
  targetPembaca: '',
  aturanDunia: '',
  lokasi: ['', '', ''],
  characters: [],
  plotBeats: createEmptyPlotBeats(),
  outline: [],
  scenes: [],
  manuscript: { targetBab1Kata: 500 },
  revision: createEmptyRevision(),
  exports: [],
}

export function createEmptyState(): ProjectState {
  return {
    schemaVersion: 3,
    project: {
      ...EMPTY_PROJECT,
      lokasi: [...EMPTY_PROJECT.lokasi],
      plotBeats: createEmptyPlotBeats(),
      outline: [],
      manuscript: { targetBab1Kata: 500 },
      revision: createEmptyRevision(),
      exports: [],
    },
    completed: [],
    celebrationSeen: false,
    updatedAt: new Date().toISOString(),
  }
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
