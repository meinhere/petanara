import { afterEach, describe, expect, it } from 'vitest'
import {
  closeRepositoryForTests,
  exportProject,
  getState,
  importProject,
  saveState,
} from '../src/lib/repository'
import { createEmptyState } from '../src/lib/types'

async function wipeDatabase(): Promise<void> {
  await closeRepositoryForTests()
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('petanara')
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })
}

afterEach(async () => {
  await wipeDatabase()
})

describe('repository IndexedDB', () => {
  it('mengembalikan state kosong untuk proyek baru', async () => {
    const state = await getState()
    expect(state.completed).toEqual([])
    expect(state.project.logline).toBe('')
    expect(state.project.lokasi).toHaveLength(3)
  })

  it('menyimpan lalu memuat kembali isian dan progress', async () => {
    const state = createEmptyState()
    state.project.logline = 'Seorang penjaga mercusuar harus menyalakan api terakhir.'
    state.project.tema = 'keberanian'
    state.completed = ['dermaga-premis']
    await saveState(state)

    const loaded = await getState()
    expect(loaded.project.logline).toBe(state.project.logline)
    expect(loaded.project.tema).toBe('keberanian')
    expect(loaded.completed).toEqual(['dermaga-premis'])
  })

  it('buku baru tidak menghapus buku lama dan bisa berpindah kembali', async () => {
    const { createLocalBook, getLibrary, switchLocalBook, deleteLocalBook } =
      await import('../src/lib/repository')
    const state = createEmptyState()
    state.project.projectTitle = 'Buku Pertama'
    state.project.judul = 'Buku Pertama'
    state.project.tema = 'keberanian'
    state.completed = ['dermaga-premis']
    await saveState(state)

    const { library, entry } = await createLocalBook()
    expect(library.entries).toHaveLength(2)
    expect(entry.state.project.tema).toBe('')
    expect((await getState()).project.projectTitle).toBe('')

    const first = library.entries.find((item) => item.id !== entry.id)!
    const back = await switchLocalBook(first.id)
    expect(back?.entry.state.project.projectTitle).toBe('Buku Pertama')
    expect((await getState()).project.tema).toBe('keberanian')

    // Buku aktif tidak bisa dihapus; buku non-aktif bisa.
    expect(await deleteLocalBook(first.id)).toBeNull()
    const afterDelete = await deleteLocalBook(entry.id)
    expect(afterDelete?.entries).toHaveLength(1)
    expect((await getLibrary()).entries[0]?.state.project.projectTitle).toBe(
      'Buku Pertama',
    )
  })
})

describe('ekspor-impor JSON', () => {
  it('ekspor lalu impor memulihkan proyek yang identik', () => {
    const state = createEmptyState()
    state.project.genre = 'Fantasi'
    state.project.logline = 'Seorang penjaga mercusuar harus menyalakan api terakhir.'
    state.project.aturanDunia = 'Setiap mantra menghapus satu ingatan.'
    state.project.lokasi = ['Mercusuar Terakhir', 'Kota Garam', '']
    state.completed = ['dermaga-premis', 'gunung-dunia']

    const restored = importProject(exportProject(state))
    // Lokasi tahap 2 menumbuhkan node Tempat Peta Cerita (skema 6);
    // selebihnya proyek identik.
    expect(restored.project.storyGraph.nodes.map((n) => n.name)).toEqual([
      'Mercusuar Terakhir',
      'Kota Garam',
    ])
    expect({ ...restored.project, storyGraph: state.project.storyGraph }).toEqual(
      state.project,
    )
    expect(restored.completed).toEqual(state.completed)
    expect(restored.schemaVersion).toBe(7)
  })

  it('memigrasikan ekspor skema 1 tanpa menghilangkan isian tahap 1–2', () => {
    const legacy = JSON.stringify({
      schemaVersion: 1,
      project: {
        judul: '',
        genre: 'Fantasi',
        logline: 'Seorang penjaga mercusuar harus menyalakan api terakhir.',
        tema: 'keberanian melepaskan masa lalu',
        targetPembaca: 'pembaca fantasi remaja',
        aturanDunia: 'Setiap mantra menghapus satu ingatan pemakainya.',
        lokasi: ['Mercusuar Terakhir', 'Kota Garam', ''],
      },
      completed: ['dermaga-premis', 'gunung-dunia'],
      updatedAt: '2026-12-21T06:00:00.000Z',
    })
    const migrated = importProject(legacy)
    expect(migrated.schemaVersion).toBe(7)
    expect(migrated.project.logline).toContain('penjaga mercusuar')
    expect(migrated.project.aturanDunia).toContain('menghapus satu ingatan')
    expect(migrated.project.lokasi).toEqual(['Mercusuar Terakhir', 'Kota Garam', ''])
    expect(migrated.completed).toEqual(['dermaga-premis', 'gunung-dunia'])
    expect(migrated.project.characters).toEqual([])
    expect(migrated.project.scenes).toEqual([])
    expect(migrated.project.manuscript.targetBab1Kata).toBe(500)
    expect(Object.values(migrated.project.plotBeats)).toEqual([
      '', '', '', '', '', '', '', '',
    ])
  })

  it('memigrasikan ekspor skema 2 ke skema 3 tanpa menghilangkan data tahap 1–6', () => {
    const legacy = JSON.stringify({
      schemaVersion: 2,
      project: {
        judul: 'Api Terakhir di Mercusuar',
        genre: 'Fantasi',
        logline: 'Seorang penjaga mercusuar harus menyalakan api terakhir.',
        tema: 'keberanian melepaskan masa lalu',
        targetPembaca: 'pembaca fantasi remaja',
        aturanDunia: 'Setiap mantra menghapus satu ingatan pemakainya.',
        lokasi: ['Mercusuar Terakhir', 'Kota Garam', ''],
        characters: [
          {
            id: 'k1', nama: 'Nara', peran: 'protagonis', keinginan: 'menjaga mercusuar',
            kebutuhan: 'melepaskan ingatan', luka: 'kehilangan ibu', kebohongan: 'aku tidak berharga',
            relasi: '', catatan: '',
          },
        ],
        plotBeats: { klimaks: 'Nara menyalakan api dengan ingatan tentang ibunya.' },
        outline: [
          { id: 'bab1', judul: 'Kabut pertama', isi: 'Nara menyalakan api.', content: { doc: null, text: '' } },
        ],
        scenes: [
          {
            id: 's1', babId: 'bab1', urutan: 1, judul: 'Kabut turun', povCharacterId: 'k1',
            lokasi: 'Mercusuar Terakhir', tujuan: 'menyalakan api', halangan: 'sumbu basah',
            hasil: 'api menyala', content: { doc: null, text: 'Kabut turun ke dermaga.' },
          },
        ],
        manuscript: { targetBab1Kata: 5 },
      },
      completed: [
        'dermaga-premis', 'gunung-dunia', 'kota-karakter',
        'menara-plot', 'hutan-scene', 'perpustakaan-draft',
      ],
      updatedAt: '2026-12-21T08:00:00.000Z',
    })
    const migrated = importProject(legacy)
    expect(migrated.schemaVersion).toBe(7)
    expect(migrated.completed).toHaveLength(6)
    expect(migrated.project.projectTitle).toBe('Api Terakhir di Mercusuar')
    expect(migrated.project.characters[0]?.nama).toBe('Nara')
    expect(migrated.project.plotBeats.klimaks).toContain('ingatan tentang ibunya')
    expect(migrated.project.scenes[0]?.content.text).toBe('Kabut turun ke dermaga.')
    expect(migrated.project.manuscript.targetBab1Kata).toBe(5)
    expect(Object.values(migrated.project.revision.checks)).toEqual(
      Array(10).fill(false),
    )
    expect(migrated.project.exports).toEqual([])
    expect(migrated.celebrationSeen).toBe(false)
  })

  it('memigrasikan data IndexedDB skema 1 saat dibaca', async () => {
    // Tulis state bentuk lama langsung ke IndexedDB, lalu baca lewat repository.
    const { openDB } = await import('idb')
    const database = await openDB('petanara', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('project')) db.createObjectStore('project')
      },
    })
    await database.put(
      'project',
      {
        schemaVersion: 1,
        project: {
          judul: '',
          genre: 'Fantasi',
          logline: 'Seorang penjaga mercusuar harus menyalakan api terakhir.',
          tema: 'keberanian',
          targetPembaca: '',
          aturanDunia: 'Setiap mantra menghapus satu ingatan.',
          lokasi: ['Mercusuar Terakhir', 'Kota Garam', ''],
        },
        completed: ['dermaga-premis', 'gunung-dunia'],
        updatedAt: '2026-12-21T06:00:00.000Z',
      },
      'current',
    )
    database.close()
    await closeRepositoryForTests()

    const loaded = await getState()
    expect(loaded.schemaVersion).toBe(7)
    expect(loaded.completed).toEqual(['dermaga-premis', 'gunung-dunia'])
    expect(loaded.project.tema).toBe('keberanian')
    expect(loaded.project.characters).toEqual([])
  })

  it('ekspor-impor mempertahankan karakter, beat, outline, scene, dan isi naskah', () => {
    const state = createEmptyState()
    state.project.characters = [
      {
        id: 'k1', nama: 'Nara', peran: 'protagonis', keinginan: 'menjaga mercusuar',
        kebutuhan: 'melepaskan ingatan', luka: 'kehilangan ibu', kebohongan: 'aku tidak berharga',
        relasi: 'Nara → Penjaga Lama: guru', catatan: '',
      },
    ]
    state.project.plotBeats['dunia-awal'] = 'Kabut turun ke dermaga sebelum fajar.'
    state.project.outline = [
      { id: 'bab1', judul: 'Kabut pertama', isi: 'Nara menyalakan api.', content: { doc: null, text: '' } },
    ]
    state.project.scenes = [
      {
        id: 's1', babId: 'bab1', urutan: 1, judul: 'Kabut turun', povCharacterId: 'k1',
        lokasi: 'Mercusuar Terakhir', tujuan: 'menyalakan api', halangan: 'sumbu basah',
        hasil: 'api menyala', content: { doc: null, text: 'Kabut turun perlahan.' },
      },
    ]
    state.project.manuscript.targetBab1Kata = 300

    const restored = importProject(exportProject(state))
    expect(restored.project.characters).toEqual(state.project.characters)
    expect(restored.project.plotBeats['dunia-awal']).toBe('Kabut turun ke dermaga sebelum fajar.')
    expect(restored.project.outline[0]?.isi).toBe('Nara menyalakan api.')
    expect(restored.project.scenes[0]?.babId).toBe('bab1')
    expect(restored.project.scenes[0]?.content.text).toBe('Kabut turun perlahan.')
    expect(restored.project.manuscript.targetBab1Kata).toBe(300)
  })

  it('ekspor-impor mempertahankan revisi, riwayat ekspor, judul, dan flag perayaan', () => {
    const state = createEmptyState()
    state.project.projectTitle = 'Api Terakhir di Mercusuar'
    state.project.judul = 'Api Terakhir di Mercusuar'
    state.project.revision.checks['revisi-1'] = true
    state.project.revision.notes['revisi-1'] = 'Bunyi lonceng dipindah ke paragraf kedua.'
    state.project.exports = [
      { format: 'epub', waktu: '2026-12-21T09:00:00.000Z' },
      { format: 'html', waktu: '2026-12-21T09:05:00.000Z' },
    ]
    state.completed = [
      'dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot',
      'hutan-scene', 'perpustakaan-draft', 'cermin-revisi', 'gerbang-terbit',
    ]
    state.celebrationSeen = true

    const restored = importProject(exportProject(state))
    expect(restored.schemaVersion).toBe(7)
    expect(restored.project.projectTitle).toBe('Api Terakhir di Mercusuar')
    expect(restored.project.revision).toEqual(state.project.revision)
    expect(restored.project.exports).toEqual(state.project.exports)
    expect(restored.celebrationSeen).toBe(true)
  })

  it('memetakan beat label lama dan scene bernomor bab ke outline', () => {
    const legacy = JSON.stringify({
      schemaVersion: 2,
      project: {
        judul: '', genre: '', logline: 'x', tema: 'y', targetPembaca: '',
        aturanDunia: 'z', lokasi: ['A', 'B', ''],
        characters: [],
        plotBeats: { pembuka: 'Dunia lama Nara di dermaga.', penutup: 'Api menyala lagi.' },
        scenes: [
          {
            id: 's1', bab: 2, urutan: 1, judul: 'Layar hitam', lokasi: '', tujuan: 't',
            halangan: 'h', hasil: '', content: { doc: null, text: 'isi' },
          },
        ],
        manuscript: { targetBab1Kata: 500 },
      },
      completed: [],
      updatedAt: '2026-12-21T06:00:00.000Z',
    })
    const migrated = importProject(legacy)
    expect(migrated.project.plotBeats['dunia-awal']).toBe('Dunia lama Nara di dermaga.')
    expect(migrated.project.plotBeats.resolusi).toBe('Api menyala lagi.')
    expect(migrated.project.outline).toHaveLength(2)
    expect(migrated.project.scenes[0]?.babId).toBe(migrated.project.outline[1]?.id)
  })

  it('menolak JSON rusak dengan pesan yang jelas', () => {
    expect(() => importProject('{bukan json')).toThrow(/JSON/)
  })

  it('menolak versi skema yang tidak didukung', () => {
    expect(() => importProject(JSON.stringify({ schemaVersion: 99 }))).toThrow(/skema/)
  })

  it('mengabaikan id tahap yang tidak dikenal saat impor', () => {
    const state = createEmptyState()
    const json = JSON.stringify({
      ...state,
      completed: ['dermaga-premis', 'tahap-asing'],
    })
    expect(importProject(json).completed).toEqual(['dermaga-premis'])
  })
})
