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
/**
 * Status siklus serial satu bab sesudah Gerbang Terbit (8/8):
 * scene (direncanakan) → draft (ditulis) → revisi → terbit (tayang di
 * platform). Diubah pengguna sendiri; aplikasi tidak menebak status
 * terbit dari isi naskah.
 */
export type ChapterStatus = 'scene' | 'draft' | 'revisi' | 'terbit'

export const CHAPTER_STATUSES: ChapterStatus[] = [
  'scene',
  'draft',
  'revisi',
  'terbit',
]

export const CHAPTER_STATUS_LABELS: Record<ChapterStatus, string> = {
  scene: 'Scene',
  draft: 'Draft',
  revisi: 'Revisi',
  terbit: 'Terbit',
}

/** Target kata bawaan satu bab serial; bisa diubah per bab. */
export const DEFAULT_CHAPTER_TARGET_KATA = 1000

export interface OutlineChapter {
  id: string
  /** Judul kerja bab. */
  judul: string
  /** Satu kalimat isi bab. */
  isi: string
  content: ManuscriptContent
  /**
   * Status siklus serial bab (skema 4). Opsional di tipe agar fixture
   * lama tetap sah; migrasi/normalisasi selalu mengisinya.
   */
  status?: ChapterStatus
  /** Target kata bab ini di mode serial (skema 4). */
  targetKata?: number
  /** Checklist revisi ringkas per bab, kunci = id butir serial. */
  revisionChecks?: Record<string, boolean>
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

/** Sisi sampul buku yang bisa diunggah pengguna. */
export type CoverSide = 'front' | 'back' | 'spine'

export const COVER_SIDES: CoverSide[] = ['front', 'back', 'spine']

export const COVER_SIDE_LABELS: Record<CoverSide, string> = {
  front: 'Sampul depan',
  back: 'Sampul belakang',
  spine: 'Punggung buku',
}

/**
 * Sampul buku sebagai data URL gambar terkompresi (skema 5).
 * null = belum diunggah; penampil 3D memakai sampul bawaan dari judul.
 */
export interface BookCovers {
  front: string | null
  back: string | null
  spine: string | null
}

export const EMPTY_COVERS: BookCovers = { front: null, back: null, spine: null }

/**
 * Peta Cerita (skema 6): graph tokoh/tempat/faksi/tujuan/halangan.
 * Node tertaut sumber tahap 2–3 lewat `sourceKey` deterministik
 * ("karakter:<id>" / "lokasi:<indeks>"); nama node tertaut selalu
 * mengikuti sumbernya dan menyunting nama di peta ikut menyunting
 * sumber — satu sumber kebenaran, tidak ada salinan yang saling
 * menimpa diam-diam. `dismissedSources` mencatat node tertaut yang
 * sengaja dihapus pengguna agar migrasi tidak menumbuhkannya lagi.
 */
export type StoryNodeKind = 'tokoh' | 'tempat' | 'faksi' | 'tujuan' | 'halangan'
export type StoryEdgeKind = 'hubungan' | 'tujuan' | 'halangan'

export interface StoryNode {
  id: string
  kind: StoryNodeKind
  name: string
  x: number
  y: number
  /** Profil bebas per jenis; field dikenal dirender formulir kartu. */
  profile: Record<string, string>
  status?: string
  sourceKey?: string
}

export interface StoryEdge {
  id: string
  from: string
  to: string
  kind: StoryEdgeKind
  label: string
}

export interface StoryGraph {
  nodes: StoryNode[]
  edges: StoryEdge[]
  dismissedSources: string[]
  /** Id edge semaian yang sengaja dihapus, agar tidak tumbuh lagi. */
  dismissedEdges: string[]
}

export const EMPTY_STORY_GRAPH: StoryGraph = { nodes: [], edges: [], dismissedSources: [], dismissedEdges: [] }

/**
 * Nara in-app (skema 7): laporan mentor terstruktur tersimpan per
 * proyek (maks 20 terakhir). Usulan fakta tidak pernah langsung masuk
 * data cerita — pengguna menerima/menolaknya satu per satu, dan yang
 * diterima masuk Peta Cerita. Nara tidak pernah menulis naskah.
 */
export type NaraActionId =
  | 'uji-tahap'
  | 'apa-yang-kurang'
  | 'tantang-keputusan'
  | 'analisis-bab'
  | 'cek-konsistensi'
  | 'uji-hook'
  | 'analisis-mendalam'
  | 'tanya-bebas'

export type NaraFindingSeverity = 'tinggi' | 'sedang' | 'rendah'

export interface NaraFinding {
  kategori: string
  keparahan: NaraFindingSeverity
  bukti: string
  saran: string
}

export type NaraSuggestionKind = 'node' | 'edge' | 'catatan'
export type NaraSuggestionStatus = 'menunggu' | 'diterima' | 'ditolak'

export interface NaraSuggestion {
  id: string
  jenis: NaraSuggestionKind
  /** Kalimat usulan yang dibaca pengguna pada kartu Terima/Tolak. */
  isi: string
  status: NaraSuggestionStatus
  /** Untuk jenis node: jenis node Peta Cerita yang akan dibuat. */
  nodeKind?: StoryNodeKind
  nama?: string
  /** Untuk jenis edge: nama node asal/tujuan (dicocokkan saat diterima). */
  dari?: string
  ke?: string
  edgeKind?: StoryEdgeKind
  label?: string
  /** Untuk jenis catatan: nama node tujuan catatan. */
  target?: string
}

export interface NaraReport {
  id: string
  /** Waktu laporan dibuat (ISO 8601). */
  waktu: string
  aksi: NaraActionId
  /** Label konteks manusiawi, mis. "Tahap Kota Karakter" / "Bab 3". */
  konteks: string
  ringkasan: string
  temuan: NaraFinding[]
  pertanyaan: string[]
  usulan: NaraSuggestion[]
  /** Penyedia/model yang menjawab, untuk transparansi. */
  penyedia?: string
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
  /** Sampul depan/belakang/punggung (skema 5). */
  covers: BookCovers
  /** Graph Peta Cerita (skema 6). */
  storyGraph: StoryGraph
  /** Riwayat laporan Nara in-app, terbaru di akhir (skema 7). */
  naraReports: NaraReport[]
}

export interface ProjectState {
  schemaVersion: 7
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
  covers: { ...EMPTY_COVERS },
  storyGraph: { nodes: [], edges: [], dismissedSources: [], dismissedEdges: [] },
  naraReports: [],
}

export function createEmptyState(): ProjectState {
  return {
    schemaVersion: 7,
    project: {
      ...EMPTY_PROJECT,
      lokasi: [...EMPTY_PROJECT.lokasi],
      plotBeats: createEmptyPlotBeats(),
      outline: [],
      manuscript: { targetBab1Kata: 500 },
      revision: createEmptyRevision(),
      exports: [],
      covers: { ...EMPTY_COVERS },
      storyGraph: { nodes: [], edges: [], dismissedSources: [], dismissedEdges: [] },
      naraReports: [],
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
