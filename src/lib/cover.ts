import type { BookCovers, CoverSide } from './types'

/**
 * Sampul buku: validasi, kompresi klien, dan warna khas buku.
 * Sampul tersimpan sebagai data URL di dokumen proyek agar ikut
 * tersinkron; karena itu ukurannya dibatasi keras sebelum simpan.
 */

/** Sisi terpanjang gambar sampul sesudah kompresi. */
export const COVER_MAX_SIDE = 1024
/** Batas berkas mentah yang diterima untuk diolah (10 MB). */
export const COVER_MAX_INPUT_BYTES = 10 * 1024 * 1024
/**
 * Batas panjang data URL tersimpan per sisi (~450 KB gambar).
 * Tiga sisi penuh ≈ 1,35 MB di dokumen JSONB — masih wajar untuk
 * sinkronisasi, dan kompresi biasanya jauh di bawah batas ini.
 */
export const COVER_MAX_DATA_URL_LENGTH = 620_000

const COVER_DATA_URL_PATTERN =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

export function isValidCoverDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= COVER_MAX_DATA_URL_LENGTH &&
    COVER_DATA_URL_PATTERN.test(value)
  )
}

/**
 * Normalisasi sampul dari dokumen lama/asing secara deterministik:
 * sisi yang tidak sah menjadi null, dokumen tanpa sampul menjadi
 * kosong — hash dokumen cloud lama tidak memicu konflik palsu.
 */
export function normalizeCovers(value: unknown): BookCovers {
  const record =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {}
  const side = (key: CoverSide): string | null =>
    isValidCoverDataUrl(record[key]) ? (record[key] as string) : null
  return { front: side('front'), back: side('back'), spine: side('spine') }
}

export function coverBytesEstimate(covers: BookCovers): number {
  return [covers.front, covers.back, covers.spine].reduce(
    (total, url) => total + (url ? Math.round((url.length * 3) / 4) : 0),
    0,
  )
}

/** Palet punggung/sampul bawaan: warna atlas yang tetap terbaca. */
export const BOOK_COLORS = [
  '#0e6e6b',
  '#b3402a',
  '#c08a2d',
  '#2f613c',
  '#5b4a8a',
  '#8a4a6b',
  '#31597a',
  '#7a5a3d',
] as const

/** Warna khas buku dari judulnya — sama di rak, sampul bawaan, dan peta. */
export function bookColor(title: string): string {
  let hash = 0x811c9dc5
  const text = title.trim() || 'Tanpa judul'
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return BOOK_COLORS[(hash >>> 0) % BOOK_COLORS.length]!
}

export interface CoverImageSize {
  width: number
  height: number
}

/** Ukuran hasil kompresi: sisi terpanjang maks COVER_MAX_SIDE, rasio utuh. */
export function coverTargetSize(width: number, height: number): CoverImageSize {
  const longest = Math.max(width, height)
  if (longest <= COVER_MAX_SIDE) return { width, height }
  const scale = COVER_MAX_SIDE / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/**
 * Baca berkas gambar pilihan pengguna, kompres di klien, dan kembalikan
 * data URL siap simpan. Menolak bukan-gambar dan berkas raksasa dengan
 * pesan Indonesia yang jelas; tidak menyentuh naskah sama sekali.
 */
export async function processCoverFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(
      'Berkas itu bukan gambar. Pilih gambar sampul (JPG, PNG, atau WebP).',
    )
  }
  if (file.size > COVER_MAX_INPUT_BYTES) {
    throw new Error(
      'Gambar terlalu besar (maksimal 10 MB). Kecilkan dulu gambarnya, lalu unggah lagi.',
    )
  }
  const bitmap = await loadBitmap(file)
  try {
    const { width, height } = coverTargetSize(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Perangkat ini tidak bisa mengolah gambar sampul.')
    }
    context.drawImage(bitmap, 0, 0, width, height)
    // Turunkan kualitas bertahap sampai muat batas simpan.
    for (const quality of [0.85, 0.72, 0.58, 0.45]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      if (dataUrl.length <= COVER_MAX_DATA_URL_LENGTH) return dataUrl
    }
    throw new Error(
      'Gambar sampul masih terlalu besar sesudah dikompres. Coba gambar yang lebih sederhana.',
    )
  } finally {
    bitmap.close?.()
  }
}

async function loadBitmap(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file)
  } catch {
    throw new Error(
      'Gambar tidak bisa dibaca. Coba berkas JPG, PNG, atau WebP lain.',
    )
  }
}
