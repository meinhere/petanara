import { describe, expect, it } from 'vitest'
import { planIdenticalCleanup } from '../src/lib/sync/cleanup'
import type { CloudProjectSummary } from '../src/lib/sync/types'

function row(
  id: string,
  documentHash: string,
  updatedAt: string | null,
  extra: Partial<CloudProjectSummary> = {},
): CloudProjectSummary {
  return {
    id,
    version: 1,
    documentHash,
    title: `Buku ${id}`,
    wordCount: 6502,
    completedStages: 8,
    updatedAt,
    ...extra,
  }
}

describe('rencana pembersihan salinan identik', () => {
  it('kelompok identik besar: terbaru disimpan, sisanya dihapus', () => {
    const projects = Array.from({ length: 100 }, (_, i) =>
      row(
        `salinan-${i}`,
        'hash-sama',
        `2026-12-23T06:${String(10 + Math.floor(i / 4)).padStart(2, '0')}:00.000Z`,
      ),
    )
    // Yang paling baru persis satu: 13.39 WIB = 06.39 UTC.
    projects.push(row('terbaru', 'hash-sama', '2026-12-23T06:39:00.000Z'))
    const plan = planIdenticalCleanup(projects, {
      linkedIds: new Set(),
      activeProjectId: 'buku-rak',
    })
    expect(plan.groups).toHaveLength(1)
    expect(plan.keep.map((p) => p.id)).toEqual(['terbaru'])
    expect(plan.remove).toHaveLength(100)
    expect(plan.remove.map((p) => p.id)).not.toContain('terbaru')
  })

  it('unik, terhubung rak, dan tanpa hash tidak pernah tersentuh', () => {
    const projects = [
      row('unik', 'hash-unik', '2026-12-23T06:00:00.000Z'),
      row('rak', 'hash-sama', '2026-12-23T06:30:00.000Z'),
      row('luar-1', 'hash-sama', '2026-12-23T06:10:00.000Z'),
      row('tanpa-hash-1', '', '2026-12-23T06:10:00.000Z'),
      row('tanpa-hash-2', '   ', '2026-12-23T06:11:00.000Z'),
      // Judul dan kata sama tetapi hash beda: bukan duplikat identik.
      row('mirip-1', 'hash-a', '2026-12-23T06:10:00.000Z', {
        title: 'Judul Sama',
      }),
      row('mirip-2', 'hash-b', '2026-12-23T06:11:00.000Z', {
        title: 'Judul Sama',
      }),
    ]
    const plan = planIdenticalCleanup(projects, {
      linkedIds: new Set(['rak']),
      activeProjectId: 'rak',
    })
    // Hanya satu salinan luar rak ber-hash sama dengan rak: kelompok
    // di luar rak berjumlah satu, jadi tidak ada pembersihan massal.
    expect(plan.remove).toEqual([])
    expect(plan.groups).toEqual([])
  })

  it('baris aktif di luar rak disimpan walau bukan terbaru', () => {
    const projects = [
      row('aktif', 'hash-sama', '2026-12-23T06:00:00.000Z'),
      row('tengah', 'hash-sama', '2026-12-23T06:10:00.000Z'),
      row('terbaru', 'hash-sama', '2026-12-23T06:20:00.000Z'),
    ]
    const plan = planIdenticalCleanup(projects, {
      linkedIds: new Set(),
      activeProjectId: 'aktif',
    })
    expect(plan.keep.map((p) => p.id).sort()).toEqual(['aktif', 'terbaru'])
    expect(plan.remove.map((p) => p.id)).toEqual(['tengah'])
  })

  it('beberapa kelompok: satu cadangan terbaru per kelompok', () => {
    const projects = [
      row('a-lama', 'hash-a', '2026-12-23T06:00:00.000Z'),
      row('a-baru', 'hash-a', '2026-12-23T06:05:00.000Z'),
      row('b-lama', 'hash-b', '2026-12-23T06:01:00.000Z'),
      row('b-baru', 'hash-b', '2026-12-23T06:06:00.000Z'),
      row('b-tengah', 'hash-b', '2026-12-23T06:03:00.000Z'),
    ]
    const plan = planIdenticalCleanup(projects, {
      linkedIds: new Set(),
      activeProjectId: null,
    })
    expect(plan.groups).toHaveLength(2)
    expect(plan.keep.map((p) => p.id).sort()).toEqual(['a-baru', 'b-baru'])
    expect(plan.remove.map((p) => p.id).sort()).toEqual([
      'a-lama',
      'b-lama',
      'b-tengah',
    ])
  })

  it('waktu sama: pilihan cadangan deterministik', () => {
    const projects = [
      row('zzz', 'hash-sama', '2026-12-23T06:00:00.000Z'),
      row('aaa', 'hash-sama', '2026-12-23T06:00:00.000Z'),
      row('tanpa-waktu', 'hash-sama', null),
    ]
    const plan = planIdenticalCleanup(projects, {
      linkedIds: new Set(),
      activeProjectId: null,
    })
    expect(plan.keep.map((p) => p.id)).toEqual(['aaa'])
    expect(plan.remove.map((p) => p.id)).toEqual(['zzz', 'tanpa-waktu'])
  })
})
