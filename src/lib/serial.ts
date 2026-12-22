import {
  CHAPTER_STATUSES,
  DEFAULT_CHAPTER_TARGET_KATA,
  type ChapterStatus,
  type OutlineChapter,
  type ProjectData,
} from './types'
import { chapterWordCount, scenesOfChapter } from './manuscript'

/**
 * Mode serial pascaterbit: sesudah 8/8 tahap, tiap bab berjalan dalam
 * siklus Scene → Draft → Revisi → Terbit. Modul ini murni agar aturan
 * status dan ringkasannya teruji tanpa UI.
 */

export interface SerialRevisionItemDef {
  id: string
  label: string
}

/**
 * Checklist revisi ringkas per bab serial: generalisasi 5 butir paling
 * menentukan dari checklist tahap 7 (yang tetap khusus bab 1 untuk
 * perjalanan pertama, tidak diubah).
 */
export const SERIAL_REVISION_ITEMS: SerialRevisionItemDef[] = [
  {
    id: 'serial-1',
    label: 'Konflik atau pertanyaan utama bab muncul sebelum bab berakhir',
  },
  {
    id: 'serial-2',
    label: 'Akhir bab membuat pembaca ingin lanjut (pertanyaan terbuka atau taruhan naik)',
  },
  {
    id: 'serial-3',
    label: 'Setiap scene mengubah sesuatu — tidak ada scene yang bisa dihapus tanpa akibat',
  },
  {
    id: 'serial-4',
    label: 'Konsistensi terjaga: nama, aturan dunia, dan fakta bab sebelumnya tidak dilanggar',
  },
  {
    id: 'serial-5',
    label: 'Kalimat berulang dan kata pengisi sudah dipangkas',
  },
]

export function isChapterStatus(value: unknown): value is ChapterStatus {
  return (
    typeof value === 'string' &&
    (CHAPTER_STATUSES as string[]).includes(value)
  )
}

/**
 * Status awal bab lama saat migrasi ke skema 4. Deterministik agar
 * dokumen cloud skema 3 yang dimigrasikan menghasilkan hash yang sama
 * dengan lokal. Status 'terbit' tidak pernah ditebak: bab berisi
 * dianggap masih 'draft' sampai pengguna menandainya sendiri.
 */
export function deriveChapterStatus(
  project: ProjectData,
  chapter: OutlineChapter,
): ChapterStatus {
  if (isChapterStatus(chapter.status)) return chapter.status
  return chapterWordCount(project, chapter.id) > 0 ? 'draft' : 'scene'
}

export function chapterStatusOf(
  project: ProjectData,
  chapter: OutlineChapter,
): ChapterStatus {
  return deriveChapterStatus(project, chapter)
}

export function chapterTargetKata(chapter: OutlineChapter): number {
  const target = chapter.targetKata
  return typeof target === 'number' && Number.isFinite(target) && target > 0
    ? Math.floor(target)
    : DEFAULT_CHAPTER_TARGET_KATA
}

export function serialRevisionCheckedCount(chapter: OutlineChapter): number {
  const checks = chapter.revisionChecks ?? {}
  return SERIAL_REVISION_ITEMS.filter((item) => checks[item.id] === true).length
}

export interface SerialChapterSummary {
  chapter: OutlineChapter
  /** Nomor bab 1-based. */
  bab: number
  status: ChapterStatus
  wordCount: number
  targetKata: number
  sceneCount: number
  revisionChecked: number
  revisionTotal: number
}

export interface SerialSummary {
  chapters: SerialChapterSummary[]
  totalChapters: number
  publishedChapters: number
  /** Bab pertama yang belum terbit — yang harus dikerjakan berikutnya. */
  next: SerialChapterSummary | null
}

export function serialSummary(project: ProjectData): SerialSummary {
  const chapters = project.outline.map((chapter, index) => ({
    chapter,
    bab: index + 1,
    status: chapterStatusOf(project, chapter),
    wordCount: chapterWordCount(project, chapter.id),
    targetKata: chapterTargetKata(chapter),
    sceneCount: scenesOfChapter(project, chapter.id).length,
    revisionChecked: serialRevisionCheckedCount(chapter),
    revisionTotal: SERIAL_REVISION_ITEMS.length,
  }))
  return {
    chapters,
    totalChapters: chapters.length,
    publishedChapters: chapters.filter((item) => item.status === 'terbit').length,
    next: chapters.find((item) => item.status !== 'terbit') ?? null,
  }
}

/** Mode serial hanya hidup sesudah seluruh 8 tahap selesai. */
export function serialModeActive(completedCount: number): boolean {
  return completedCount >= 8
}

/** Jumlah bab pada tiap fase siklus serial. */
export function serialPhaseCounts(
  project: ProjectData,
): Record<ChapterStatus, number> {
  const counts: Record<ChapterStatus, number> = {
    scene: 0,
    draft: 0,
    revisi: 0,
    terbit: 0,
  }
  for (const chapter of project.outline) {
    counts[chapterStatusOf(project, chapter)] += 1
  }
  return counts
}

/** Bab-bab pada satu fase, urut nomor bab. */
export function chaptersInPhase(
  project: ProjectData,
  phase: ChapterStatus,
): SerialChapterSummary[] {
  return serialSummary(project).chapters.filter(
    (item) => item.status === phase,
  )
}

/** Label ringkas bab berikutnya untuk penanda di peta, mis. "Bab 6 · Draft". */
export function nextChapterLabel(project: ProjectData): string | null {
  const next = serialSummary(project).next
  if (!next) return null
  return `Bab ${next.bab} · ${next.status === 'scene' ? 'Scene' : next.status === 'draft' ? 'Draft' : next.status === 'revisi' ? 'Revisi' : 'Terbit'}`
}

/**
 * Posisi penanda fase pada lingkaran rutinitas mengelilingi pulau.
 * Sudut tetap agar penanda tidak berpindah antar-kunjungan: Scene di
 * barat daya, Draft barat laut, Revisi timur laut, Terbit tenggara —
 * siklus berjalan searah jarum jam mengikuti rutinitas harian.
 */
export const SERIAL_RING_RADIUS = 24.5
export const SERIAL_PHASE_ANGLES: Record<ChapterStatus, number> = {
  scene: Math.PI * 0.78,
  draft: Math.PI * 1.28,
  revisi: Math.PI * 1.78,
  terbit: Math.PI * 0.28,
}

export function serialPhasePosition(
  phase: ChapterStatus,
): [number, number, number] {
  const angle = SERIAL_PHASE_ANGLES[phase]
  return [
    Math.cos(angle) * SERIAL_RING_RADIUS,
    1.15,
    Math.sin(angle) * SERIAL_RING_RADIUS,
  ]
}

export const SERIAL_PHASE_COLORS: Record<ChapterStatus, string> = {
  scene: '#5b8a72',
  draft: '#0e6e6b',
  revisi: '#c08a2d',
  terbit: '#e3b34c',
}
