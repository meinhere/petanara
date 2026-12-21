import type { StageState } from '../../lib/types'

/**
 * Penataan label peta sebagai fungsi murni (tanpa DOM/THREE) agar bisa
 * diuji unit: pisahkan label yang menempel, lalu declutter berbasis
 * prioritas — label berprioritas rendah disembunyikan pada frame itu
 * bila masih menimpa label yang lebih penting. Dengan begitu tidak
 * pernah ada dua label terlihat yang saling menimpa, di sudut kamera
 * mana pun; label yang tersembunyi muncul lagi saat sudut berubah.
 */

export interface LabelRectInput {
  id: string
  x: number
  y: number
  w: number
  h: number
  /** Batas kanan hasil jepitan viewport (x maksimum yang diizinkan). */
  maxX: number
  /** Batas bawah hasil jepitan viewport/kartu (y maksimum yang diizinkan). */
  maxY: number
  priority: number
}

export interface PlacedLabel extends LabelRectInput {
  visible: boolean
}

const GAP = 4
const EDGE = 8

/** Prioritas label: terpilih > aktif > selesai > terkunci. */
export function labelPriority(state: StageState, selected: boolean): number {
  if (selected) return 4
  if (state === 'current') return 3
  if (state === 'done') return 2
  return 1
}

function overlaps(a: LabelRectInput, b: LabelRectInput): boolean {
  return (
    a.x < b.x + b.w + GAP &&
    b.x < a.x + a.w + GAP &&
    a.y < b.y + b.h + GAP &&
    b.y < a.y + a.h + GAP
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/**
 * Pisahkan label yang saling menempel: label bawah digeser utuh ke atas
 * label atas bila ruangnya cukup, selain itu ke bawahnya; bila arah
 * vertikal mentok (mis. terjepit kartu pembuka), geser mendatar menjauhi
 * pusat label atas. Cukup banyak lintasan agar rantai label rapat
 * (Gunung Dunia/Hutan Scene/Perpustakaan) terurai tuntas.
 */
function separate(rects: LabelRectInput[]): void {
  rects.sort((a, b) => a.y - b.y)
  for (let pass = 0; pass < 10; pass++) {
    let moved = false
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]
        const b = rects[j]
        if (!a || !b || !overlaps(a, b)) continue
        moved = true
        const above = a.y - b.h - 6
        const below = a.y + a.h + 6
        if (above >= EDGE) {
          b.y = above
        } else if (below <= b.maxY) {
          b.y = below
        } else {
          const dir = b.x + b.w / 2 >= a.x + a.w / 2 ? 1 : -1
          const need = dir > 0 ? a.x + a.w + 6 - b.x : b.x + b.w + 6 - a.x
          b.x = clamp(b.x + dir * Math.max(need, 0), EDGE, b.maxX)
          b.y = clamp(b.y, EDGE, b.maxY)
        }
      }
    }
    if (!moved) break
  }
}

export function resolveLabelLayout(inputs: LabelRectInput[]): PlacedLabel[] {
  const rects: PlacedLabel[] = inputs.map((input) => ({
    ...input,
    x: clamp(input.x, EDGE, input.maxX),
    y: clamp(input.y, EDGE, input.maxY),
    visible: true,
  }))
  separate(rects)
  // Declutter: terima label dari prioritas tertinggi; label yang masih
  // menimpa label yang sudah diterima disembunyikan untuk frame ini.
  const byPriority = [...rects].sort(
    (a, b) => b.priority - a.priority || a.y - b.y || a.x - b.x,
  )
  const accepted: PlacedLabel[] = []
  for (const rect of byPriority) {
    if (accepted.some((other) => overlaps(rect, other))) {
      rect.visible = false
    } else {
      accepted.push(rect)
    }
  }
  return rects
}
