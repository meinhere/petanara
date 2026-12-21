import { afterEach, describe, expect, it } from 'vitest'
import {
  closeRepositoryForTests,
  exportProject,
  getState,
  importProject,
  resetState,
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

  it('reset mengembalikan proyek ke keadaan awal', async () => {
    const state = createEmptyState()
    state.project.tema = 'keberanian'
    state.completed = ['dermaga-premis']
    await saveState(state)

    const fresh = await resetState()
    expect(fresh.completed).toEqual([])
    expect((await getState()).project.tema).toBe('')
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
    expect(restored.project).toEqual(state.project)
    expect(restored.completed).toEqual(state.completed)
    expect(restored.schemaVersion).toBe(1)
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
