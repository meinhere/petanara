import { describe, expect, it } from 'vitest'
import {
  labelPriority,
  resolveLabelLayout,
  type LabelRectInput,
} from '../src/features/journey-map/labelLayout'

function rect(partial: Partial<LabelRectInput> & { id: string }): LabelRectInput {
  return { x: 100, y: 100, w: 120, h: 44, maxX: 800, maxY: 600, priority: 1, ...partial }
}

function visibleOverlaps(placed: ReturnType<typeof resolveLabelLayout>): string[] {
  const visible = placed.filter((r) => r.visible)
  const pairs: string[] = []
  for (let i = 0; i < visible.length; i++) {
    for (let j = i + 1; j < visible.length; j++) {
      const a = visible[i]!
      const b = visible[j]!
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
      if (ox > 0 && oy > 0) pairs.push(`${a.id}<> ${b.id}`)
    }
  }
  return pairs
}

describe('labelPriority', () => {
  it('mengurutkan terpilih > aktif > selesai > terkunci', () => {
    expect(labelPriority('locked', true)).toBeGreaterThan(labelPriority('current', false))
    expect(labelPriority('current', false)).toBeGreaterThan(labelPriority('done', false))
    expect(labelPriority('done', false)).toBeGreaterThan(labelPriority('locked', false))
  })
})

describe('resolveLabelLayout', () => {
  it('semua label terlihat bila tidak ada yang menempel', () => {
    const placed = resolveLabelLayout([
      rect({ id: 'a', x: 40, y: 40 }),
      rect({ id: 'b', x: 300, y: 40 }),
      rect({ id: 'c', x: 40, y: 300 }),
    ])
    expect(placed.every((r) => r.visible)).toBe(true)
    expect(visibleOverlaps(placed)).toEqual([])
  })

  it('memisahkan dua label yang menempel tanpa menyembunyikan', () => {
    const placed = resolveLabelLayout([
      rect({ id: 'gunung', x: 100, y: 100, priority: 1 }),
      rect({ id: 'hutan', x: 110, y: 120, priority: 1 }),
    ])
    expect(placed.every((r) => r.visible)).toBe(true)
    expect(visibleOverlaps(placed)).toEqual([])
  })

  it('menyembunyikan prioritas rendah bila ruang benar-benar habis', () => {
    // Tiga label besar di kotak sempit yang sama: hanya yang terpenting muat.
    const placed = resolveLabelLayout([
      rect({ id: 'terkunci', x: 8, y: 8, w: 200, h: 60, maxX: 8, maxY: 8, priority: 1 }),
      rect({ id: 'aktif', x: 8, y: 8, w: 200, h: 60, maxX: 8, maxY: 8, priority: 3 }),
      rect({ id: 'selesai', x: 8, y: 8, w: 200, h: 60, maxX: 8, maxY: 8, priority: 2 }),
    ])
    const byId = Object.fromEntries(placed.map((r) => [r.id, r.visible]))
    expect(byId['aktif']).toBe(true)
    expect(byId['selesai']).toBe(false)
    expect(byId['terkunci']).toBe(false)
    expect(visibleOverlaps(placed)).toEqual([])
  })

  it('label terpilih mengalahkan label aktif saat bertabrakan', () => {
    const placed = resolveLabelLayout([
      rect({ id: 'aktif', x: 8, y: 8, w: 200, h: 60, maxX: 8, maxY: 8, priority: labelPriority('current', false) }),
      rect({ id: 'terpilih', x: 8, y: 8, w: 200, h: 60, maxX: 8, maxY: 8, priority: labelPriority('locked', true) }),
    ])
    const byId = Object.fromEntries(placed.map((r) => [r.id, r.visible]))
    expect(byId['terpilih']).toBe(true)
    expect(byId['aktif']).toBe(false)
  })

  it('rantai rapat delapan label tidak menyisakan tumpang tindih terlihat', () => {
    const inputs = Array.from({ length: 8 }, (_, i) =>
      rect({
        id: `tahap-${i + 1}`,
        x: 150 + (i % 3) * 30,
        y: 120 + Math.floor(i / 3) * 26,
        w: 130,
        h: 46,
        maxX: 390 - 130 - 8,
        maxY: 420,
        priority: i === 0 ? 3 : 1,
      }),
    )
    const placed = resolveLabelLayout(inputs)
    expect(visibleOverlaps(placed)).toEqual([])
    expect(placed.find((r) => r.id === 'tahap-1')?.visible).toBe(true)
    for (const r of placed) {
      expect(r.x).toBeGreaterThanOrEqual(8)
      expect(r.x + r.w).toBeLessThanOrEqual(390 - 8 + 0.001)
    }
  })

  it('menjepit label ke batas maxX/maxY', () => {
    const placed = resolveLabelLayout([
      rect({ id: 'kanan', x: 900, y: 900, maxX: 262, maxY: 400 }),
    ])
    expect(placed[0]?.x).toBe(262)
    expect(placed[0]?.y).toBe(400)
  })
})
