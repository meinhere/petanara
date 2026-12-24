import { create } from 'zustand'
import { useAppStore } from '../store'
import * as repository from '../repository'
import type { ProjectState } from '../types'
import type { BulkDeleteResult } from './cleanup'
import { SyncEngine } from './engine'
import { createSupabaseSyncClient, readSupabaseEnv } from './supabaseClient'
import type { ConflictChoice, SignUpResult, SyncSnapshot } from './types'

/**
 * Store sinkronisasi untuk UI + wiring ke store aplikasi.
 * Komponen hanya membaca store ini; @supabase/supabase-js tidak pernah
 * bocor keluar modul src/lib/sync/.
 */

interface SyncStore extends SyncSnapshot {
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<SignUpResult>
  signOut: () => Promise<void>
  resolveChoice: (choice: ConflictChoice) => Promise<void>
  switchProject: (projectId: string) => Promise<void>
  deleteProject: (projectId: string) => Promise<void>
  deleteProjects: (
    projectIds: string[],
    onProgress?: (done: number, total: number) => void,
  ) => Promise<BulkDeleteResult>
  dismissNotice: () => void
}

let engine: SyncEngine | null = null
let engineReady: Promise<SyncEngine> | null = null
let wired = false

const env = readSupabaseEnv()

export const useSyncStore = create<SyncStore>(() => ({
  status: env ? 'signed-out' : 'disabled',
  user: null,
  lastSyncedAt: null,
  pendingPush: false,
  pendingChoice: null,
  notice: null,
  errorMessage: null,
  projects: [],
  activeProjectId: null,
  signIn: async (email, password) => {
    const ready = await ensureEngine()
    await ready.signIn(email, password)
  },
  signUp: async (email, password) => {
    const ready = await ensureEngine()
    return ready.signUp(email, password)
  },
  signOut: async () => {
    const ready = await ensureEngine()
    await ready.signOut()
  },
  resolveChoice: async (choice) => {
    const ready = await ensureEngine()
    await ready.resolveChoice(choice)
  },
  switchProject: async (projectId) => {
    const ready = await ensureEngine()
    await ready.switchProject(projectId)
  },
  deleteProject: async (projectId) => {
    const ready = await ensureEngine()
    await ready.deleteProject(projectId)
  },
  deleteProjects: async (projectIds, onProgress) => {
    const ready = await ensureEngine()
    return ready.deleteProjects(projectIds, onProgress)
  },
  dismissNotice: () => {
    engine?.dismissNotice()
  },
}))

function ensureEngine(): Promise<SyncEngine> {
  if (engine) return Promise.resolve(engine)
  if (!engineReady) {
    engineReady = (async () => {
      const client = env
        ? await createSupabaseSyncClient(env.url, env.anonKey)
        : null
      engine = new SyncEngine({
        client,
        local: {
          getState: () => useAppStore.getState().data,
          applyState: (state, cloudProjectId) =>
            useAppStore.getState().applySyncedData(state, cloudProjectId),
          linkCloudProject: async (cloudProjectId, hash) => {
            await repository.linkCloudProjectToBook(cloudProjectId, hash)
            await useAppStore.getState().refreshBooks()
          },
        },
      })
      engine.subscribe(() => {
        useSyncStore.setState(engine!.getSnapshot())
      })
      useSyncStore.setState(engine.getSnapshot())
      wireAppStore(engine)
      return engine
    })()
  }
  return engineReady
}

function wireAppStore(syncEngine: SyncEngine) {
  if (wired) return
  wired = true
  // Setiap perubahan dokumen lokal memberi tahu mesin; mesin mengenali
  // penerapan dokumen cloud lewat hash sehingga tidak memantul balik.
  useAppStore.subscribe((state, previous) => {
    if (state.data !== previous.data && state.loaded) {
      syncEngine.notifyLocalChange()
    }
  })
  window.addEventListener('online', () => syncEngine.setOnline(true))
  window.addEventListener('offline', () => syncEngine.setOnline(false))
  // Tab ditutup di tengah debounce: dorong sekarang, jangan menunggu.
  window.addEventListener('pagehide', () => {
    if (useSyncStore.getState().pendingPush) void syncEngine.flushPush()
  })
}

/**
 * Mulai sinkronisasi. Dipanggil App setelah data lokal termuat, agar
 * rekonsiliasi membandingkan proyek lokal yang sebenarnya — bukan
 * keadaan kosong sesaat sebelum IndexedDB terbaca.
 */
export async function initSync(): Promise<void> {
  const ready = await ensureEngine()
  await ready.init()
}

/** Hanya untuk test: pasang mesin dengan klien mock. */
export function setSyncEngineForTests(testEngine: SyncEngine | null) {
  engine = testEngine
  engineReady = testEngine ? Promise.resolve(testEngine) : null
  if (testEngine) {
    testEngine.subscribe(() => {
      useSyncStore.setState(testEngine.getSnapshot())
    })
    useSyncStore.setState(testEngine.getSnapshot())
  }
}

/**
 * Orkestrasi rak buku + sinkronisasi. Urutannya yang menjaga data:
 * dorong buku aktif dulu, baru ganti buku lokal, lalu tempelkan
 * kaitan cloud buku tujuan. Tanpa akun/env, semuanya langsung jalan
 * lokal seperti V1.
 */
export async function createNewBook(): Promise<boolean> {
  if (useSyncStore.getState().status !== 'disabled') {
    const ready = await ensureEngine()
    if (!(await ready.prepareLocalSwitch())) return false
    await useAppStore.getState().createBook()
    ready.detachForNewProject()
    return true
  }
  await useAppStore.getState().createBook()
  return true
}

export async function switchLocalBook(id: string): Promise<boolean> {
  const book = useAppStore.getState().books.find((item) => item.id === id)
  if (!book) return false
  if (book.active) return true
  if (useSyncStore.getState().status !== 'disabled') {
    const ready = await ensureEngine()
    if (!(await ready.prepareLocalSwitch())) return false
    const switched = await useAppStore.getState().switchBook(id)
    if (!switched) return false
    await ready.attachLocalProject(book.cloudProjectId, book.lastSyncedHash)
    return true
  }
  return useAppStore.getState().switchBook(id)
}

/** Impor JSON sebagai buku baru di rak, dengan kaitan cloud dilepas. */
export async function importBook(state: ProjectState): Promise<boolean> {
  if (useSyncStore.getState().status !== 'disabled') {
    const ready = await ensureEngine()
    if (!(await ready.prepareLocalSwitch())) return false
    await useAppStore.getState().importData(state)
    ready.detachForNewProject()
    // Buku impor yang berisi langsung antre sebagai baris cloud baru.
    ready.notifyLocalChange()
    return true
  }
  await useAppStore.getState().importData(state)
  return true
}
