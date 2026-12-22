import { describe, expect, it } from 'vitest'
import {
  bookColor,
  coverTargetSize,
  isValidCoverDataUrl,
  normalizeCovers,
  processCoverFile,
} from '../src/lib/cover'
import { migrateState } from '../src/lib/repository'
import {
  chaptersInPhase,
  nextChapterLabel,
  serialPhaseCounts,
  serialPhasePosition,
  SERIAL_RING_RADIUS,
} from '../src/lib/serial'
import { createEmptyState } from '../src/lib/types'
import { documentHash } from '../src/lib/sync/document'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=='

function legacyState(schemaVersion: number) {
  const state = createEmptyState()
  state.project.projectTitle = 'Pemburu Naga dan Pasangan Jiwa'
  state.project.judul = state.project.projectTitle
  state.project.outline = [
    {
      id: 'bab-1',
      judul: 'Kontrak Terakhir',
      isi: '',
      content: { doc: null, text: 'Arka menatap sisik itu.' },
      status: 'terbit',
      targetKata: 1300,
      revisionChecks: {},
    },
    {
      id: 'bab-2',
      judul: 'Manusia dari Api',
      isi: '',
      content: { doc: null, text: 'Api itu bernapas.' },
      status: 'draft',
      targetKata: 1300,
      revisionChecks: {},
    },
    {
      id: 'bab-3',
      judul: 'Kota Seribu Jerat',
      isi: '',
      content: { doc: null, text: '' },
      status: 'scene',
      targetKata: 1300,
      revisionChecks: {},
    },
  ]
  const raw = JSON.parse(JSON.stringify(state)) as Record<string, unknown>
  raw.schemaVersion = schemaVersion
  const project = raw.project as Record<string, unknown>
  delete project.covers
  return raw
}

describe('migrasi skema sampul (5)', () => {
  it('dokumen skema 4 tanpa sampul menjadi skema 5, naskah utuh', () => {
    const migrated = migrateState(legacyState(4))
    expect(migrated.schemaVersion).toBe(6)
    expect(migrated.project.covers).toEqual({
      front: null,
      back: null,
      spine: null,
    })
    expect(migrated.project.outline[0]?.content.text).toBe(
      'Arka menatap sisik itu.',
    )
    expect(migrated.project.outline[0]?.status).toBe('terbit')
  })

  it('migrasi deterministik: dua kali migrasi hash-nya sama', () => {
    const a = migrateState(legacyState(4))
    const b = migrateState(legacyState(4))
    expect(documentHash(a)).toBe(documentHash(b))
    // Dokumen hasil migrasi yang dimigrasikan lagi tidak berubah.
    const again = migrateState(JSON.parse(JSON.stringify(a)))
    expect(documentHash(again)).toBe(documentHash(a))
  })

  it('sampul sah dipertahankan, yang rusak menjadi null', () => {
    const raw = legacyState(5)
    ;(raw.project as Record<string, unknown>).covers = {
      front: TINY_PNG,
      back: 'https://contoh.invalid/sampul.jpg',
      spine: 'data:text/html;base64,PHNjcmlwdD4=',
    }
    const migrated = migrateState(raw)
    expect(migrated.project.covers.front).toBe(TINY_PNG)
    expect(migrated.project.covers.back).toBeNull()
    expect(migrated.project.covers.spine).toBeNull()
  })

  it('normalizeCovers menolak data URL raksasa', () => {
    const huge = `data:image/jpeg;base64,${'A'.repeat(700_000)}`
    expect(isValidCoverDataUrl(huge)).toBe(false)
    expect(normalizeCovers({ front: huge }).front).toBeNull()
    expect(isValidCoverDataUrl(TINY_PNG)).toBe(true)
  })
})

describe('kompresi dan warna sampul', () => {
  it('sisi terpanjang dibatasi 1024px, rasio utuh', () => {
    expect(coverTargetSize(4000, 2000)).toEqual({ width: 1024, height: 512 })
    expect(coverTargetSize(600, 900)).toEqual({ width: 600, height: 900 })
    expect(coverTargetSize(1350, 1920)).toEqual({ width: 720, height: 1024 })
  })

  it('warna khas buku stabil dari judul', () => {
    expect(bookColor('Pemburu Naga')).toBe(bookColor('Pemburu Naga'))
    expect(bookColor('')).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('menolak berkas bukan gambar dengan pesan Indonesia', async () => {
    const file = new File(['halo'], 'catatan.txt', { type: 'text/plain' })
    await expect(processCoverFile(file)).rejects.toThrow(/bukan gambar/)
  })

  it('menolak gambar raksasa sebelum diolah', async () => {
    const file = new File([new Uint8Array(11 * 1024 * 1024)], 'besar.jpg', {
      type: 'image/jpeg',
    })
    await expect(processCoverFile(file)).rejects.toThrow(/terlalu besar/)
  })
})

describe('logika fase serial untuk lapisan pulau', () => {
  it('menghitung bab per fase dan label bab berikutnya', () => {
    const state = migrateState(legacyState(4))
    expect(serialPhaseCounts(state.project)).toEqual({
      scene: 1,
      draft: 1,
      revisi: 0,
      terbit: 1,
    })
    expect(nextChapterLabel(state.project)).toBe('Bab 2 · Draft')
    expect(
      chaptersInPhase(state.project, 'terbit').map((item) => item.bab),
    ).toEqual([1])
  })

  it('penanda fase berada di lingkaran rutinitas mengelilingi pulau', () => {
    for (const phase of ['scene', 'draft', 'revisi', 'terbit'] as const) {
      const [x, , z] = serialPhasePosition(phase)
      expect(Math.hypot(x, z)).toBeCloseTo(SERIAL_RING_RADIUS, 5)
    }
    const positions = (['scene', 'draft', 'revisi', 'terbit'] as const).map(
      (phase) => serialPhasePosition(phase).join(','),
    )
    expect(new Set(positions).size).toBe(4)
  })
})
