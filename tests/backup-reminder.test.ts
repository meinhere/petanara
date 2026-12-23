import { describe, expect, it } from 'vitest'
import {
  BACKUP_INTERVAL_MS,
  BACKUP_SNOOZE_MS,
  backupJakartaDateKey,
  daysSinceExport,
  loadBackupState,
  saveBackupState,
  shouldRemindBackup,
} from '../src/lib/backupReminder'

const NOW = new Date('2026-12-21T10:00:00Z')
const DAY_MS = 24 * 60 * 60 * 1000

function isoDaysAgo(days: number): string {
  return new Date(NOW.getTime() - days * DAY_MS).toISOString()
}

describe('jatuh tempo pengingat ekspor JSON', () => {
  it('belum pernah ekspor: hanya mengingatkan bila naskah lebih dari 1.000 kata', () => {
    expect(
      shouldRemindBackup({ lastExportAt: null, snoozeUntil: null, totalWords: 1000, now: NOW }),
    ).toBe(false)
    expect(
      shouldRemindBackup({ lastExportAt: null, snoozeUntil: null, totalWords: 1001, now: NOW }),
    ).toBe(true)
    expect(
      shouldRemindBackup({ lastExportAt: null, snoozeUntil: null, totalWords: 0, now: NOW }),
    ).toBe(false)
  })

  it('ekspor terakhir lebih dari 7 hari lalu memicu pengingat', () => {
    expect(
      shouldRemindBackup({ lastExportAt: isoDaysAgo(6), snoozeUntil: null, totalWords: 5000, now: NOW }),
    ).toBe(false)
    expect(
      shouldRemindBackup({ lastExportAt: isoDaysAgo(8), snoozeUntil: null, totalWords: 5000, now: NOW }),
    ).toBe(true)
  })

  it('tepat 7 hari belum jatuh tempo; 7 hari lebih 1 milidetik jatuh tempo', () => {
    const exact = new Date(NOW.getTime() - BACKUP_INTERVAL_MS).toISOString()
    expect(
      shouldRemindBackup({ lastExportAt: exact, snoozeUntil: null, totalWords: 5000, now: NOW }),
    ).toBe(false)
    const justOver = new Date(NOW.getTime() - BACKUP_INTERVAL_MS - 1).toISOString()
    expect(
      shouldRemindBackup({ lastExportAt: justOver, snoozeUntil: null, totalWords: 5000, now: NOW }),
    ).toBe(true)
  })

  it('tunda (snooze) yang masih aktif menahan pengingat', () => {
    const snoozeUntil = new Date(NOW.getTime() + BACKUP_SNOOZE_MS).toISOString()
    expect(
      shouldRemindBackup({ lastExportAt: isoDaysAgo(30), snoozeUntil, totalWords: 5000, now: NOW }),
    ).toBe(false)
    expect(
      shouldRemindBackup({ lastExportAt: null, snoozeUntil, totalWords: 5000, now: NOW }),
    ).toBe(false)
  })

  it('tunda yang sudah lewat tidak lagi menahan pengingat', () => {
    const snoozeUntil = new Date(NOW.getTime() - 1000).toISOString()
    expect(
      shouldRemindBackup({ lastExportAt: isoDaysAgo(30), snoozeUntil, totalWords: 5000, now: NOW }),
    ).toBe(true)
  })

  it('timestamp rusak diperlakukan sebagai belum pernah ekspor', () => {
    expect(
      shouldRemindBackup({ lastExportAt: 'bukan-tanggal', snoozeUntil: null, totalWords: 2000, now: NOW }),
    ).toBe(true)
    expect(
      shouldRemindBackup({ lastExportAt: 'bukan-tanggal', snoozeUntil: null, totalWords: 10, now: NOW }),
    ).toBe(false)
  })
})

describe('daysSinceExport', () => {
  it('menghitung hari penuh sejak ekspor terakhir', () => {
    expect(daysSinceExport(isoDaysAgo(9), NOW)).toBe(9)
    expect(daysSinceExport(isoDaysAgo(0), NOW)).toBe(0)
    expect(daysSinceExport(null, NOW)).toBeNull()
    expect(daysSinceExport('rusak', NOW)).toBeNull()
  })
})

describe('jangan tampilkan lagi hari ini (Asia/Jakarta)', () => {
  it('kunci tanggal mengikuti kalender Jakarta, bukan UTC', () => {
    // 17.30 UTC = 00.30 WIB hari berikutnya.
    expect(backupJakartaDateKey(new Date('2026-12-23T17:30:00Z'))).toBe('2026-12-24')
    expect(backupJakartaDateKey(new Date('2026-12-23T16:59:00Z'))).toBe('2026-12-23')
  })

  it('disembunyikan sepanjang hari yang sama, muncul lagi besok', () => {
    const hiddenOnDate = '2026-12-23'
    const base = { lastExportAt: null, snoozeUntil: null, hiddenOnDate, totalWords: 5000 }
    // Pagi dan malam hari yang sama di Jakarta (UTC+7).
    expect(shouldRemindBackup({ ...base, now: new Date('2026-12-23T01:00:00Z') })).toBe(false)
    expect(shouldRemindBackup({ ...base, now: new Date('2026-12-23T16:59:00Z') })).toBe(false)
    // Lewat tengah malam Jakarta: boleh muncul lagi.
    expect(shouldRemindBackup({ ...base, now: new Date('2026-12-23T17:00:00Z') })).toBe(true)
    expect(shouldRemindBackup({ ...base, now: new Date('2026-12-24T03:00:00Z') })).toBe(true)
  })

  it('penanda tanggal tersimpan dan termuat lagi dari localStorage', () => {
    localStorage.clear()
    saveBackupState({ lastExportAt: null, snoozeUntil: null, hiddenOnDate: '2026-12-23' })
    expect(loadBackupState().hiddenOnDate).toBe('2026-12-23')
    localStorage.setItem(
      'petanara-json-backup',
      JSON.stringify({ lastExportAt: null, snoozeUntil: null, hiddenOnDate: 'rusak' }),
    )
    expect(loadBackupState().hiddenOnDate).toBeNull()
    localStorage.clear()
  })
})
