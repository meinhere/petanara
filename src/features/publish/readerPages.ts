import { chapterWordCount } from '../../lib/manuscript'
import type { ProjectData } from '../../lib/types'
import { publishChapters, type PublishChapter } from './exports'

/**
 * Model halaman pembaca dokumen (#baca): halaman judul, ringkasan cerita,
 * lalu satu halaman per bab outline. Proyek tanpa bab mendapat satu halaman
 * keadaan kosong yang jujur sebagai halaman terakhir.
 */
export type ReaderPageKind = 'judul' | 'ringkasan' | 'bab' | 'kosong'

export interface ReaderPage {
  id: string
  kind: ReaderPageKind
  /** Label daftar isi. */
  label: string
  /** Jumlah kata bab (hanya untuk halaman bab). */
  wordCount?: number
  chapter?: PublishChapter
}

export function buildReaderPages(project: ProjectData): ReaderPage[] {
  const pages: ReaderPage[] = [
    { id: 'halaman-judul', kind: 'judul', label: 'Halaman judul' },
    { id: 'ringkasan-cerita', kind: 'ringkasan', label: 'Ringkasan cerita' },
  ]
  const chapters = publishChapters(project)
  if (chapters.length === 0) {
    pages.push({ id: 'naskah-kosong', kind: 'kosong', label: 'Naskah masih kosong' })
    return pages
  }
  chapters.forEach((chapter, index) => {
    const outline = project.outline[index]
    pages.push({
      id: `bab-${chapter.number}`,
      kind: 'bab',
      label: chapter.heading,
      wordCount: outline ? chapterWordCount(project, outline.id) : 0,
      chapter,
    })
  })
  return pages
}

/* ---------- Zoom pembaca ---------- */

export const READER_ZOOM_MIN = 50
export const READER_ZOOM_MAX = 200
export const READER_ZOOM_STEP = 10
export const READER_ZOOM_DEFAULT = 100
/** Lebar lembar pada zoom 100% (px), sama dengan kolom baca sebelumnya. */
export const READER_SHEET_BASE_WIDTH = 760
export const READER_ZOOM_STORAGE_KEY = 'petanara-reader-zoom'

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return READER_ZOOM_DEFAULT
  return Math.min(READER_ZOOM_MAX, Math.max(READER_ZOOM_MIN, Math.round(zoom)))
}

/** Satu langkah zoom masuk (+1) atau keluar (-1), berhenti di batas 50–200%. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  return clampZoom(zoom + direction * READER_ZOOM_STEP)
}

/**
 * Zoom fit-to-screen: lembar selebar layar. Lebar dasar lembar di HP adalah
 * lebar layar itu sendiri (lembar memang selebar layar pada 100%), jadi fit
 * di HP menghasilkan ±100%; di desktop lembar 760px diperbesar sampai
 * memenuhi lebar kontainer, dibatasi 200%.
 */
export function fitZoom(containerWidth: number): number {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
    return READER_ZOOM_DEFAULT
  }
  const baseWidth = Math.min(READER_SHEET_BASE_WIDTH, containerWidth)
  return clampZoom((containerWidth / baseWidth) * 100)
}

export function loadReaderZoom(): number {
  try {
    const raw = window.localStorage.getItem(READER_ZOOM_STORAGE_KEY)
    if (raw === null) return READER_ZOOM_DEFAULT
    return clampZoom(Number(raw))
  } catch {
    return READER_ZOOM_DEFAULT
  }
}

export function saveReaderZoom(zoom: number): void {
  try {
    window.localStorage.setItem(READER_ZOOM_STORAGE_KEY, String(clampZoom(zoom)))
  } catch {
    // Penyimpanan penuh/diblokir: zoom tetap berlaku untuk sesi ini.
  }
}

/* ---------- Putaran lembar ---------- */

export type ReaderRotation = 0 | 90 | 180 | 270

/** Putaran berikutnya searah jarum jam: 0 → 90 → 180 → 270 → 0. */
export function nextRotation(rotation: ReaderRotation): ReaderRotation {
  return ((rotation + 90) % 360) as ReaderRotation
}

/**
 * Skala penyesuaian agar lembar yang diputar tetap muat di area baca.
 * Pada 0°/180° lembar tidak diskalakan; pada 90°/270° lebar dan tinggi
 * lembar bertukar tempat sehingga diskalakan turun bila perlu (tidak pernah
 * diperbesar melebihi 1).
 */
export function rotationScale(
  rotation: ReaderRotation,
  sheetWidth: number,
  sheetHeight: number,
  stageWidth: number,
  stageHeight: number,
): number {
  if (rotation === 0 || rotation === 180) return 1
  if (sheetWidth <= 0 || sheetHeight <= 0 || stageWidth <= 0 || stageHeight <= 0) {
    return 1
  }
  return Math.min(1, stageWidth / sheetHeight, stageHeight / sheetWidth)
}
