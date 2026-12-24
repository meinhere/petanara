import { afterEach, describe, expect, it } from 'vitest'
import {
  closeRepositoryForTests,
  createLocalBook,
  deleteLocalBook,
  getLibrary,
  getState,
  importLocalBook,
  importProject,
  linkCloudProjectToBook,
  saveState,
  saveSyncedState,
  switchLocalBook,
} from '../src/lib/repository'
import {
  serialModeActive,
  serialSummary,
} from '../src/lib/serial'
import { createEmptyState, type ProjectState } from '../src/lib/types'
import { documentHash } from '../src/lib/sync/document'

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

function makeBook(title: string, chapterWords: number[]): ProjectState {
  const state = createEmptyState()
  state.project.projectTitle = title
  state.project.judul = title
  state.project.logline = `Logline ${title}`
  state.project.tema = 'Tema uji'
  state.project.outline = chapterWords.map((words, index) => ({
    id: `bab-${index + 1}`,
    judul: `Bab ${index + 1}`,
    isi: '',
    content: { doc: null, text: Array(words).fill('kata').join(' ') },
  }))
  state.completed = [
    'dermaga-premis',
    'gunung-dunia',
    'kota-karakter',
    'menara-plot',
    'hutan-scene',
    'perpustakaan-draft',
    'cermin-revisi',
    'gerbang-terbit',
  ]
  state.celebrationSeen = true
  return state
}

describe('migrasi proyek tunggal lama ke rak buku', () => {
  it('proyek skema 3 di kunci current menjadi buku pertama utuh', async () => {
    const legacy = makeBook('Pemburu Naga dan Pasangan Jiwa', [1397, 1270])
    const { openDB } = await import('idb')
    const database = await openDB('petanara', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('project')) db.createObjectStore('project')
      },
    })
    await database.put(
      'project',
      { ...legacy, schemaVersion: 3 },
      'current',
    )
    database.close()
    await closeRepositoryForTests()

    const library = await getLibrary()
    expect(library.entries).toHaveLength(1)
    const loaded = await getState()
    expect(loaded.schemaVersion).toBe(7)
    expect(loaded.project.projectTitle).toBe('Pemburu Naga dan Pasangan Jiwa')
    expect(loaded.completed).toHaveLength(8)
    // Isi naskah tidak berubah sepatah kata pun oleh migrasi.
    expect(loaded.project.outline[0]?.content.text).toBe(
      legacy.project.outline[0]?.content.text,
    )
    expect(loaded.project.outline[1]?.content.text).toBe(
      legacy.project.outline[1]?.content.text,
    )
    // Field serial dilengkapi: bab berisi = draft, target bawaan 1000.
    expect(loaded.project.outline[0]?.status).toBe('draft')
    expect(loaded.project.outline[0]?.targetKata).toBe(1000)
  })

  it('impor JSON skema 3 melengkapi status serial tanpa menebak terbit', () => {
    const legacy = makeBook('Buku Lama', [100, 0])
    const migrated = importProject(
      JSON.stringify({ ...legacy, schemaVersion: 3 }),
    )
    expect(migrated.schemaVersion).toBe(7)
    expect(migrated.project.outline[0]?.status).toBe('draft')
    expect(migrated.project.outline[1]?.status).toBe('scene')
  })
})

describe('rak buku lokal', () => {
  it('buat buku kedua, pindah kembali, buku pertama utuh', async () => {
    await saveState(makeBook('Buku Pertama', [500]))
    const firstId = (await getLibrary()).activeId

    const { entry: second } = await createLocalBook()
    expect(second.state.completed).toEqual([])
    const secondState = makeBook('Buku Kedua', [10])
    await saveState(secondState)

    const back = await switchLocalBook(firstId)
    expect(back?.entry.state.project.projectTitle).toBe('Buku Pertama')
    expect(back?.entry.state.project.outline[0]?.content.text).toBe(
      Array(500).fill('kata').join(' '),
    )

    const again = await switchLocalBook(second.id)
    expect(again?.entry.state.project.projectTitle).toBe('Buku Kedua')
    expect((await getLibrary()).entries).toHaveLength(2)
  })

  it('impor menjadi buku baru, tidak menimpa buku aktif', async () => {
    await saveState(makeBook('Buku Aktif', [300]))
    const { library } = await importLocalBook(makeBook('Buku Impor', [50]))
    expect(library.entries).toHaveLength(2)
    expect((await getState()).project.projectTitle).toBe('Buku Impor')
    const titles = library.entries.map((entry) => entry.state.project.projectTitle)
    expect(titles).toContain('Buku Aktif')
  })

  it('dokumen cloud buku lain menjadi buku tersendiri, bukan menimpa aktif', async () => {
    await saveState(makeBook('Buku Lokal', [300]))
    await saveSyncedState(makeBook('Buku Lokal', [300]), 'cloud-1')
    // Berpindah ke proyek cloud lain: buku lokal pertama tetap ada.
    const library = await saveSyncedState(makeBook('Buku Cloud Lain', [700]), 'cloud-2')
    expect(library.entries).toHaveLength(2)
    expect((await getState()).project.projectTitle).toBe('Buku Cloud Lain')
    const first = library.entries.find((entry) => entry.cloudProjectId === 'cloud-1')
    expect(first?.state.project.projectTitle).toBe('Buku Lokal')
    // Memuat ulang baris cloud pertama mengaktifkan bukunya lagi.
    await saveSyncedState(makeBook('Buku Lokal', [350]), 'cloud-1')
    expect((await getState()).project.projectTitle).toBe('Buku Lokal')
    expect((await getLibrary()).entries).toHaveLength(2)
  })

  it('kaitan cloud menempel ke buku ber-isi cocok, bukan buku aktif', async () => {
    await saveState(makeBook('Buku Pertama', [100]))
    const first = (await getLibrary()).entries[0]!
    const firstHash = documentHash(first.state)
    // Pengguna berpindah buku sebelum penempelan async mendarat.
    await createLocalBook()
    await saveState(makeBook('Buku Kedua', [200]))
    await linkCloudProjectToBook('cloud-1', firstHash)
    const library = await getLibrary()
    const linked = library.entries.filter(
      (entry) => entry.cloudProjectId === 'cloud-1',
    )
    expect(linked).toHaveLength(1)
    expect(linked[0]!.state.project.projectTitle).toBe('Buku Pertama')
    // Titik temu per buku ikut tersimpan agar perpindahan berikutnya
    // bisa membedakan lokal bersih dari konflik dua sisi.
    expect(linked[0]!.lastSyncedHash).toBe(firstHash)
    // Menempel ulang baris yang sama ke buku lain melepas kaitan lama:
    // satu baris cloud hanya menempel ke satu buku.
    const second = library.entries.find(
      (entry) => entry.state.project.projectTitle === 'Buku Kedua',
    )!
    await linkCloudProjectToBook('cloud-1', documentHash(second.state))
    const after = await getLibrary()
    expect(
      after.entries.filter((entry) => entry.cloudProjectId === 'cloud-1'),
    ).toHaveLength(1)
    expect(
      after.entries.find((entry) => entry.cloudProjectId === 'cloud-1')?.state
        .project.projectTitle,
    ).toBe('Buku Kedua')
  })

  it('hapus hanya buku non-aktif', async () => {
    await saveState(makeBook('Buku Pertama', [100]))
    const firstId = (await getLibrary()).activeId
    await createLocalBook()
    expect(await deleteLocalBook((await getLibrary()).activeId)).toBeNull()
    const library = await deleteLocalBook(firstId)
    expect(library?.entries).toHaveLength(1)
  })
})

describe('mode serial pascaterbit', () => {
  it('hanya aktif sesudah 8/8 tahap', () => {
    expect(serialModeActive(7)).toBe(false)
    expect(serialModeActive(8)).toBe(true)
  })

  it('ringkasan: bab terbit, bab berikutnya, target dan checklist', () => {
    const state = makeBook('Novel Serial', [1200, 800, 0])
    state.project.outline[0]!.status = 'terbit'
    state.project.outline[0]!.targetKata = 1000
    state.project.outline[1]!.status = 'revisi'
    state.project.outline[1]!.targetKata = 1000
    state.project.outline[1]!.revisionChecks = {
      'serial-1': true,
      'serial-2': true,
    }
    const summary = serialSummary(state.project)
    expect(summary.totalChapters).toBe(3)
    expect(summary.publishedChapters).toBe(1)
    expect(summary.next?.bab).toBe(2)
    expect(summary.next?.wordCount).toBe(800)
    expect(summary.next?.targetKata).toBe(1000)
    expect(summary.next?.revisionChecked).toBe(2)
    expect(summary.next?.revisionTotal).toBe(5)
    expect(summary.chapters[2]?.status).toBe('scene')
  })

  it('semua terbit: tidak ada bab berikutnya', () => {
    const state = makeBook('Novel Tuntas', [100])
    state.project.outline[0]!.status = 'terbit'
    expect(serialSummary(state.project).next).toBeNull()
  })
})
