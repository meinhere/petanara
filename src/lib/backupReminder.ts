// Pengingat ekspor JSON (cadangan proyek). PetaNara local-first tanpa
// backend, jadi berkas JSON ekspor berkala adalah satu-satunya pengaman
// data bila penyimpanan peramban hilang. Logika jatuh tempo di berkas ini
// murni agar bisa diuji unit; statusnya disimpan di localStorage, di luar
// skema proyek, agar ekspor JSON lama tetap kompatibel.

/** Naskah di atas ambang ini yang belum pernah diekspor memicu pengingat. */
export const BACKUP_WORD_THRESHOLD = 1000
/** Jeda maksimum sejak ekspor JSON terakhir sebelum pengingat muncul. */
export const BACKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000
/** Durasi tunda (snooze) pengingat. */
export const BACKUP_SNOOZE_MS = 24 * 60 * 60 * 1000

const BACKUP_KEY = 'petanara-json-backup'

export interface BackupState {
  /** Waktu ekspor JSON terakhir (ISO 8601); null bila belum pernah. */
  lastExportAt: string | null
  /** Pengingat ditunda sampai waktu ini (ISO 8601); null bila tidak ditunda. */
  snoozeUntil: string | null
  /**
   * Tanggal Asia/Jakarta (YYYY-MM-DD) saat pengguna menekan
   * "Jangan tampilkan lagi hari ini"; pengingat disembunyikan
   * sepanjang tanggal itu dan boleh muncul lagi besoknya.
   * Lokal per perangkat/browser, bukan data proyek tersinkron.
   */
  hiddenOnDate: string | null
}

const jakartaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Kunci tanggal Asia/Jakarta (YYYY-MM-DD) untuk sebuah waktu. */
export function backupJakartaDateKey(date: Date): string {
  const parts = jakartaFormatter.formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function parseTime(value: string | null): number | null {
  if (!value) return null
  const time = Date.parse(value)
  return Number.isNaN(time) ? null : time
}

export interface BackupReminderInput {
  lastExportAt: string | null
  snoozeUntil: string | null
  /** Tanggal Jakarta pengingat disembunyikan hari itu; opsional. */
  hiddenOnDate?: string | null
  totalWords: number
  now: Date
}

/**
 * Apakah pengingat ekspor JSON jatuh tempo sekarang:
 * - disembunyikan untuk hari ini (tanggal Jakarta sama) → tidak;
 * - sedang ditunda (snooze belum lewat) → tidak;
 * - belum pernah ekspor → hanya bila naskah sudah lebih dari 1.000 kata;
 * - sudah pernah ekspor → bila ekspor terakhir lebih dari 7 hari lalu.
 * Timestamp rusak diperlakukan sebagai belum pernah ekspor.
 */
export function shouldRemindBackup(input: BackupReminderInput): boolean {
  if (input.hiddenOnDate && input.hiddenOnDate === backupJakartaDateKey(input.now)) return false
  const nowMs = input.now.getTime()
  const snoozeMs = parseTime(input.snoozeUntil)
  if (snoozeMs !== null && nowMs < snoozeMs) return false
  const lastMs = parseTime(input.lastExportAt)
  if (lastMs === null) return input.totalWords > BACKUP_WORD_THRESHOLD
  return nowMs - lastMs > BACKUP_INTERVAL_MS
}

/** Hari penuh sejak ekspor terakhir; null bila belum pernah/rusak. */
export function daysSinceExport(lastExportAt: string | null, now: Date): number | null {
  const lastMs = parseTime(lastExportAt)
  if (lastMs === null) return null
  return Math.max(0, Math.floor((now.getTime() - lastMs) / 86_400_000))
}

export function loadBackupState(): BackupState {
  try {
    const raw = localStorage.getItem(BACKUP_KEY)
    if (!raw) return { lastExportAt: null, snoozeUntil: null, hiddenOnDate: null }
    const parsed = JSON.parse(raw) as Record<string, unknown>
    return {
      lastExportAt: typeof parsed.lastExportAt === 'string' ? parsed.lastExportAt : null,
      snoozeUntil: typeof parsed.snoozeUntil === 'string' ? parsed.snoozeUntil : null,
      hiddenOnDate:
        typeof parsed.hiddenOnDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.hiddenOnDate)
          ? parsed.hiddenOnDate
          : null,
    }
  } catch {
    return { lastExportAt: null, snoozeUntil: null, hiddenOnDate: null }
  }
}

export function saveBackupState(state: BackupState): void {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(state))
  } catch {
    // Pengingat hanya pengaman tambahan; kegagalan simpan tidak mengganggu menulis.
  }
}
