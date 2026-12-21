// Ritme menulis harian: snapshot total kata naskah per tanggal lokal
// Asia/Jakarta, delta harian, streak, dan kemajuan bulan berjalan.
//
// Data ritme disimpan terpisah dari skema proyek (localStorage), bukan di
// dalam ProjectState, agar ekspor JSON lama tetap bisa diimpor dan data
// tahap 1–8 tidak terganggu. Fungsi logika di berkas ini murni (tanpa
// akses DOM/penyimpanan) supaya bisa diuji unit secara terpisah.

/** Peta tanggal "YYYY-MM-DD" (Asia/Jakarta) → total kata naskah hari itu. */
export type DailySnapshots = Record<string, number>

export const DEFAULT_DAILY_TARGET = 1000
/** Sasaran ritme bulanan menuju kontrak: 30.000 kata per bulan. */
export const MONTHLY_WORD_GOAL = 30000

const RHYTHM_KEY = 'petanara-rhythm'
/** Snapshot lebih tua dari ini dipangkas agar localStorage tetap ramping. */
const MAX_SNAPSHOT_DAYS = 400
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const jakartaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Kunci tanggal lokal Asia/Jakarta ("YYYY-MM-DD") untuk sebuah waktu. */
export function jakartaDateKey(date: Date): string {
  const parts = jakartaFormatter.formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** Geser kunci tanggal sejumlah hari (negatif = mundur), melewati batas bulan/tahun. */
export function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  const shifted = new Date(Date.UTC(year!, month! - 1, day!) + days * 86_400_000)
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`
}

/** Nilai snapshot terakhir sebelum tanggal ini; null bila belum ada. */
function previousSnapshotValue(snapshots: DailySnapshots, dateKey: string): number | null {
  let latest: string | null = null
  for (const key of Object.keys(snapshots)) {
    if (key < dateKey && (latest === null || key > latest)) latest = key
  }
  return latest === null ? null : snapshots[latest]!
}

/**
 * Kata yang ditulis pada satu tanggal: snapshot hari itu dikurangi snapshot
 * terakhir sebelumnya. Hari bolong (tanpa snapshot) tidak menyumbang apa
 * pun; selisihnya terbawa ke hari snapshot berikutnya. Delta negatif
 * (menghapus teks) dihitung 0 agar streak tidak pernah negatif.
 */
export function dailyWords(snapshots: DailySnapshots, dateKey: string): number {
  const today = snapshots[dateKey]
  if (today === undefined) return 0
  const previous = previousSnapshotValue(snapshots, dateKey)
  if (previous === null) return 0
  return Math.max(0, today - previous)
}

export function metTarget(
  snapshots: DailySnapshots,
  dateKey: string,
  target: number,
): boolean {
  return target > 0 && dailyWords(snapshots, dateKey) >= target
}

/**
 * Catat snapshot total kata untuk tanggal ini. Snapshot pertama menanam
 * baseline kemarin sebesar total saat ini, agar tulisan lama (sebelum
 * fitur ini ada) tidak terhitung sebagai hasil hari pertama.
 */
export function recordSnapshot(
  snapshots: DailySnapshots,
  dateKey: string,
  totalWords: number,
): DailySnapshots {
  const total = Math.max(0, Math.floor(totalWords))
  if (snapshots[dateKey] === total) return snapshots
  const next: DailySnapshots = { ...snapshots }
  if (Object.keys(next).length === 0) {
    next[addDays(dateKey, -1)] = total
  }
  next[dateKey] = total
  const cutoff = addDays(dateKey, -MAX_SNAPSHOT_DAYS)
  for (const key of Object.keys(next)) {
    if (key < cutoff) delete next[key]
  }
  return next
}

/**
 * Streak: hari beruntun mencapai target, dihitung mundur dari hari ini.
 * Hari ini yang belum mencapai target tidak memutus streak kemarin —
 * hitungan mulai dari kemarin selama hari ini masih berjalan.
 */
export function currentStreak(
  snapshots: DailySnapshots,
  target: number,
  todayKey: string,
): number {
  if (target <= 0) return 0
  let cursor = metTarget(snapshots, todayKey, target) ? todayKey : addDays(todayKey, -1)
  let streak = 0
  while (streak <= MAX_SNAPSHOT_DAYS && metTarget(snapshots, cursor, target)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export interface RhythmDay {
  dateKey: string
  words: number
  met: boolean
  isToday: boolean
}

/** 30 hari terakhir termasuk hari ini, terurut lama → baru. */
export function last30Days(
  snapshots: DailySnapshots,
  target: number,
  todayKey: string,
): RhythmDay[] {
  return Array.from({ length: 30 }, (_, index) => {
    const dateKey = addDays(todayKey, index - 29)
    return {
      dateKey,
      words: dailyWords(snapshots, dateKey),
      met: metTarget(snapshots, dateKey, target),
      isToday: dateKey === todayKey,
    }
  })
}

/**
 * Total kata bulan berjalan (bulan dari todayKey, sampai hari ini).
 * Delta hari pertama bulan memakai snapshot terakhir bulan sebelumnya
 * sebagai pembanding, jadi pergantian bulan tidak menghilangkan kata.
 */
export function monthWords(snapshots: DailySnapshots, todayKey: string): number {
  const month = todayKey.slice(0, 7)
  let total = 0
  for (const key of Object.keys(snapshots)) {
    if (key.startsWith(month) && key <= todayKey) total += dailyWords(snapshots, key)
  }
  return total
}

export interface RhythmState {
  targetHarian: number
  snapshots: DailySnapshots
}

function sanitizeSnapshots(value: unknown): DailySnapshots {
  if (typeof value !== 'object' || value === null) return {}
  const snapshots: DailySnapshots = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!DATE_KEY_PATTERN.test(key)) continue
    const total = typeof raw === 'number' ? raw : Number(raw)
    if (Number.isFinite(total) && total >= 0) snapshots[key] = Math.floor(total)
  }
  return snapshots
}

/** Baca ritme tersimpan; data rusak/kosong jatuh ke target bawaan. */
export function loadRhythm(): RhythmState {
  try {
    const raw = localStorage.getItem(RHYTHM_KEY)
    if (!raw) return { targetHarian: DEFAULT_DAILY_TARGET, snapshots: {} }
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const target = Number(parsed.targetHarian)
    return {
      targetHarian:
        Number.isFinite(target) && target >= 1 ? Math.floor(target) : DEFAULT_DAILY_TARGET,
      snapshots: sanitizeSnapshots(parsed.snapshots),
    }
  } catch {
    return { targetHarian: DEFAULT_DAILY_TARGET, snapshots: {} }
  }
}

export function saveRhythm(state: RhythmState): void {
  try {
    localStorage.setItem(RHYTHM_KEY, JSON.stringify(state))
  } catch {
    // Ritme hanya penanda kemajuan; kegagalan simpan tidak mengganggu menulis.
  }
}
