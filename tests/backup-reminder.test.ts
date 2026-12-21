import { describe, expect, it } from 'vitest'
import {
  BACKUP_INTERVAL_MS,
  BACKUP_SNOOZE_MS,
  daysSinceExport,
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
