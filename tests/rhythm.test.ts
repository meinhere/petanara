import { describe, expect, it } from 'vitest'
import {
  addDays,
  currentStreak,
  dailyWords,
  jakartaDateKey,
  last30Days,
  metTarget,
  monthWords,
  recordSnapshot,
  type DailySnapshots,
} from '../src/lib/rhythm'

describe('kunci tanggal Asia/Jakarta', () => {
  it('mengubah waktu UTC ke tanggal Jakarta (UTC+7)', () => {
    // 17.30 UTC = 00.30 WIB hari berikutnya.
    expect(jakartaDateKey(new Date('2026-12-21T17:30:00Z'))).toBe('2026-12-22')
    // 10.00 UTC = 17.00 WIB hari yang sama.
    expect(jakartaDateKey(new Date('2026-12-21T10:00:00Z'))).toBe('2026-12-21')
    // Tepat tengah malam WIB.
    expect(jakartaDateKey(new Date('2026-12-21T17:00:00Z'))).toBe('2026-12-22')
    expect(jakartaDateKey(new Date('2026-12-21T16:59:59Z'))).toBe('2026-12-21')
  })

  it('addDays melewati batas bulan dan tahun', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-12-21', -29)).toBe('2026-11-22')
    expect(addDays('2026-01-15', 0)).toBe('2026-01-15')
  })
})

describe('delta harian', () => {
  const snapshots: DailySnapshots = {
    '2026-12-18': 2000,
    '2026-12-19': 3200,
    '2026-12-20': 3000, // menghapus 200 kata
    '2026-12-22': 4500, // 21 bolong
  }

  it('menghitung selisih dari snapshot hari sebelumnya', () => {
    expect(dailyWords(snapshots, '2026-12-19')).toBe(1200)
    expect(dailyWords(snapshots, '2026-12-18')).toBe(0) // tanpa pembanding
  })

  it('delta negatif karena menghapus teks dihitung 0', () => {
    expect(dailyWords(snapshots, '2026-12-20')).toBe(0)
  })

  it('hari bolong bernilai 0 dan selisihnya terbawa ke snapshot berikutnya', () => {
    expect(dailyWords(snapshots, '2026-12-21')).toBe(0)
    expect(dailyWords(snapshots, '2026-12-22')).toBe(1500)
  })

  it('menulis ulang kata yang terhapus terhitung dari snapshot terakhir', () => {
    const rewritten: DailySnapshots = { ...snapshots, '2026-12-23': 4700 }
    expect(dailyWords(rewritten, '2026-12-23')).toBe(200)
  })
})

describe('recordSnapshot', () => {
  it('snapshot pertama menanam baseline kemarin agar tulisan lama tidak terhitung', () => {
    const seeded = recordSnapshot({}, '2026-12-21', 5000)
    expect(seeded).toEqual({ '2026-12-20': 5000, '2026-12-21': 5000 })
    expect(dailyWords(seeded, '2026-12-21')).toBe(0)
    const grown = recordSnapshot(seeded, '2026-12-21', 5600)
    expect(dailyWords(grown, '2026-12-21')).toBe(600)
  })

  it('memperbarui snapshot hari yang sama dan tidak mengubah apa pun bila total sama', () => {
    const first = recordSnapshot({}, '2026-12-21', 100)
    expect(recordSnapshot(first, '2026-12-21', 100)).toBe(first)
    const nextDay = recordSnapshot(first, '2026-12-22', 1300)
    expect(dailyWords(nextDay, '2026-12-22')).toBe(1200)
  })

  it('memangkas snapshot yang lebih tua dari 400 hari', () => {
    const old: DailySnapshots = { '2025-01-01': 10, '2026-12-20': 900 }
    const pruned = recordSnapshot(old, '2026-12-21', 950)
    expect(pruned['2025-01-01']).toBeUndefined()
    expect(pruned['2026-12-20']).toBe(900)
  })
})

describe('streak', () => {
  const target = 1000
  // 18: +1200 (capai), 19: +1100 (capai), 20: +300 (gagal), 21: +1500 (capai), 22: +400 (belum)
  const snapshots: DailySnapshots = {
    '2026-12-17': 0,
    '2026-12-18': 1200,
    '2026-12-19': 2300,
    '2026-12-20': 2600,
    '2026-12-21': 4100,
    '2026-12-22': 4500,
  }

  it('menghitung hari beruntun mencapai target', () => {
    expect(currentStreak(snapshots, target, '2026-12-19')).toBe(2)
    expect(currentStreak(snapshots, target, '2026-12-21')).toBe(1)
  })

  it('hari bolong/gagal memutus streak', () => {
    expect(currentStreak(snapshots, target, '2026-12-20')).toBe(2) // hari ini belum capai: streak kemarin utuh
    const afterGap: DailySnapshots = { ...snapshots, '2026-12-23': 6000 }
    // 22 gagal (400), 23 capai (1500): streak mulai lagi dari 1.
    expect(currentStreak(afterGap, target, '2026-12-23')).toBe(1)
  })

  it('hari ini belum mencapai target tidak memutus streak kemarin', () => {
    expect(metTarget(snapshots, '2026-12-22', target)).toBe(false)
    expect(currentStreak(snapshots, target, '2026-12-22')).toBe(1)
  })

  it('hari ini mencapai target memperpanjang streak', () => {
    const reached: DailySnapshots = { ...snapshots, '2026-12-22': 5200 }
    expect(currentStreak(reached, target, '2026-12-22')).toBe(2)
  })

  it('streak berlanjut melewati pergantian bulan', () => {
    const acrossMonth: DailySnapshots = {
      '2026-12-29': 1000,
      '2026-12-30': 2100,
      '2026-12-31': 3200,
      '2027-01-01': 4300,
    }
    expect(currentStreak(acrossMonth, target, '2027-01-01')).toBe(3)
  })

  it('tanpa snapshot streak 0 dan target tidak valid tidak menghasilkan streak', () => {
    expect(currentStreak({}, target, '2026-12-21')).toBe(0)
    expect(currentStreak(snapshots, 0, '2026-12-21')).toBe(0)
  })
})

describe('kalender 30 hari dan total bulan', () => {
  const snapshots: DailySnapshots = {
    '2026-11-30': 5000,
    '2026-12-01': 6300, // +1300 di hari pertama bulan
    '2026-12-02': 6600, // +300
    '2026-12-21': 9000, // +2400 (hari bolong di antaranya terbawa)
  }

  it('last30Days menghasilkan 30 hari terurut dengan penanda capai dan hari ini', () => {
    const days = last30Days(snapshots, 1000, '2026-12-21')
    expect(days).toHaveLength(30)
    expect(days[0]?.dateKey).toBe('2026-11-22')
    expect(days[29]?.dateKey).toBe('2026-12-21')
    expect(days[29]?.isToday).toBe(true)
    expect(days.find((day) => day.dateKey === '2026-12-01')?.met).toBe(true)
    expect(days.find((day) => day.dateKey === '2026-12-02')?.met).toBe(false)
    expect(days.find((day) => day.dateKey === '2026-12-21')?.words).toBe(2400)
  })

  it('monthWords menjumlah delta bulan berjalan memakai pembanding bulan sebelumnya', () => {
    expect(monthWords(snapshots, '2026-12-21')).toBe(1300 + 300 + 2400)
    expect(monthWords(snapshots, '2026-12-01')).toBe(1300)
    expect(monthWords(snapshots, '2026-11-30')).toBe(0)
  })
})
