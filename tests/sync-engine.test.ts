import { describe, expect, it } from 'vitest'
import { SyncEngine } from '../src/lib/sync/engine'
import { documentHash, isEmptyProject } from '../src/lib/sync/document'
import type {
  CloudProject,
  SyncClient,
  SyncMeta,
  SyncMetaStorage,
  SyncUser,
} from '../src/lib/sync/types'
import { createEmptyState, type ProjectState } from '../src/lib/types'

const USER: SyncUser = { id: 'user-1', email: 'sabil@example.com' }

function makeState(title: string, words: number, completed = 0): ProjectState {
  const state = createEmptyState()
  state.project.projectTitle = title
  state.project.judul = title
  state.project.logline = `Logline ${title}`
  state.project.tema = 'Tema uji'
  state.project.outline = [
    {
      id: 'bab-1',
      judul: 'Bab 1',
      isi: 'Pembuka',
      content: { doc: null, text: Array(words).fill('kata').join(' ') },
    },
  ]
  state.completed = (
    [
      'dermaga-premis',
      'gunung-dunia',
      'kota-karakter',
      'menara-plot',
      'hutan-scene',
      'perpustakaan-draft',
      'cermin-revisi',
      'gerbang-terbit',
    ] as const
  ).slice(0, completed)
  state.updatedAt = '2026-12-22T08:00:00.000Z'
  return state
}

interface VersionRow {
  projectId: string
  version: number
  document: ProjectState
}

/** Klien cloud in-memory dengan kontrak yang sama seperti adapter Supabase. */
class MockClient implements SyncClient {
  projects: CloudProject[] = []
  versions: VersionRow[] = []
  pruneCalls: { projectId: string; keep: number }[] = []
  user: SyncUser | null = null
  private authCallbacks = new Set<(user: SyncUser | null) => void>()
  private realtimeCallbacks = new Set<(project: CloudProject) => void>()
  private counter = 0

  async getCurrentUser() {
    return this.user
  }
  async signIn() {
    this.user = USER
    for (const cb of this.authCallbacks) cb(USER)
    return USER
  }
  async signUp() {
    return { needsEmailConfirmation: true }
  }
  async signOut() {
    this.user = null
    for (const cb of this.authCallbacks) cb(null)
  }
  onAuthChange(callback: (user: SyncUser | null) => void) {
    this.authCallbacks.add(callback)
    return () => this.authCallbacks.delete(callback)
  }
  async listProjects(ownerId: string) {
    return this.projects
      .filter((row) => row.ownerId === ownerId)
      .map((row) => structuredClone(row))
  }
  async createProject(ownerId: string, title: string, document: ProjectState) {
    this.counter += 1
    const row: CloudProject = {
      id: `cloud-${this.counter}`,
      ownerId,
      title,
      document: structuredClone(document),
      version: 1,
      createdAt: '2026-12-22T08:00:00.000Z',
      updatedAt: `2026-12-22T08:0${this.counter}:00.000Z`,
    }
    this.projects.push(row)
    return structuredClone(row)
  }
  async updateProject(
    id: string,
    expectedVersion: number,
    title: string,
    document: ProjectState,
  ) {
    const row = this.projects.find((item) => item.id === id)
    if (!row || row.version !== expectedVersion) return null
    row.title = title
    row.document = structuredClone(document)
    row.version += 1
    row.updatedAt = '2026-12-22T09:00:00.000Z'
    return structuredClone(row)
  }
  deleteCalls: string[] = []
  async deleteProject(id: string) {
    this.deleteCalls.push(id)
    this.projects = this.projects.filter((row) => row.id !== id)
    // Meniru on delete cascade project_versions di skema Supabase.
    this.versions = this.versions.filter((row) => row.projectId !== id)
  }
  async insertVersion(
    projectId: string,
    _ownerId: string,
    version: number,
    document: ProjectState,
  ) {
    this.versions.push({ projectId, version, document: structuredClone(document) })
  }
  async pruneVersions(projectId: string, keep: number) {
    this.pruneCalls.push({ projectId, keep })
    const mine = this.versions.filter((row) => row.projectId === projectId)
    const excess = mine.length - keep
    if (excess > 0) {
      const remove = new Set(mine.slice(0, excess))
      this.versions = this.versions.filter((row) => !remove.has(row))
    }
  }
  subscribeProjects(_ownerId: string, callback: (project: CloudProject) => void) {
    this.realtimeCallbacks.add(callback)
    return () => this.realtimeCallbacks.delete(callback)
  }
  /** Simulasikan dorongan dari perangkat lain + event realtime-nya. */
  simulateRemotePush(projectId: string, document: ProjectState) {
    const row = this.projects.find((item) => item.id === projectId)!
    row.document = structuredClone(document)
    row.version += 1
    row.updatedAt = '2026-12-22T10:00:00.000Z'
    for (const cb of this.realtimeCallbacks) cb(structuredClone(row))
    return row
  }
}

function memoryMeta(initial: SyncMeta | null = null): SyncMetaStorage & {
  current: SyncMeta | null
} {
  return {
    current: initial,
    load() {
      return this.current
    },
    save(meta) {
      this.current = meta
    },
  }
}

function setup(localState: ProjectState, options: { online?: boolean } = {}) {
  const client = new MockClient()
  const local = {
    state: localState,
    getState() {
      return this.state
    },
    async applyState(state: ProjectState) {
      this.state = structuredClone(state)
    },
  }
  const meta = memoryMeta()
  let online = options.online ?? true
  const engine = new SyncEngine({
    client,
    local,
    metaStorage: meta,
    isOnline: () => online,
    debounceMs: 5,
    now: () => new Date('2026-12-22T15:20:00+07:00'),
  })
  return {
    client,
    local,
    meta,
    engine,
    setOnline(value: boolean) {
      online = value
      engine.setOnline(value)
    },
  }
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 30))
}

/**
 * Simulasikan tab/perangkat kedua yang membaca daftar cloud basi:
 * daftar pertama terlihat kosong padahal barisnya sudah ada di server.
 */
function staleFirstList(client: MockClient) {
  const real = client.listProjects.bind(client)
  let first = true
  client.listProjects = async (ownerId: string) => {
    if (first) {
      first = false
      return []
    }
    return real(ownerId)
  }
}

describe('mesin sinkronisasi V2.0', () => {
  it('env kosong: fitur nonaktif dan tidak menyentuh lokal', async () => {
    const localState = makeState('Novel Laptop', 100, 7)
    const engine = new SyncEngine({
      client: null,
      local: {
        getState: () => localState,
        applyState: async () => undefined,
      },
    })
    await engine.init()
    expect(engine.getSnapshot().status).toBe('disabled')
    engine.notifyLocalChange()
    expect(engine.getSnapshot().status).toBe('disabled')
  })

  it('masuk pertama di laptop berisi: proyek lokal diunggah apa adanya', async () => {
    const localState = makeState('Pemburu Naga', 5802, 7)
    const { client, engine, meta } = setup(localState)
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    const snapshot = engine.getSnapshot()
    expect(snapshot.status).toBe('synced')
    expect(client.projects).toHaveLength(1)
    expect(client.projects[0]!.document.project.logline).toBe(
      'Logline Pemburu Naga',
    )
    expect(meta.current?.projectId).toBe(client.projects[0]!.id)
    expect(meta.current?.lastSyncedHash).toBe(documentHash(localState))
  })

  it('masuk di HP kosong: proyek cloud diunduh menjadi proyek lokal', async () => {
    const cloudState = makeState('Pemburu Naga', 5802, 7)
    const { client, local, engine } = setup(createEmptyState())
    await client.createProject(USER.id, 'Pemburu Naga', cloudState)
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    expect(engine.getSnapshot().status).toBe('synced')
    expect(local.state.project.projectTitle).toBe('Pemburu Naga')
    expect(local.state.completed).toHaveLength(7)
  })

  it('kedua sisi berisi dan berbeda: pilihan tampil, tidak ada yang ditimpa', async () => {
    const { client, local, engine } = setup(makeState('Versi Laptop', 1000, 6))
    await client.createProject(USER.id, 'Versi Cloud', makeState('Versi Cloud', 2000, 7))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    const snapshot = engine.getSnapshot()
    expect(snapshot.status).toBe('conflict')
    expect(snapshot.pendingChoice?.local.wordCount).toBe(1000)
    expect(snapshot.pendingChoice?.cloud.wordCount).toBe(2000)
    expect(snapshot.pendingChoice?.cloud.completedStages).toBe(7)
    // Lokal dan cloud utuh sebelum pengguna memilih.
    expect(local.state.project.projectTitle).toBe('Versi Laptop')
    expect(client.projects[0]!.document.project.projectTitle).toBe('Versi Cloud')
  })

  it('pilihan simpan keduanya: dua proyek cloud, lokal tetap aktif', async () => {
    const { client, local, engine } = setup(makeState('Versi Laptop', 1000, 6))
    await client.createProject(USER.id, 'Versi Cloud', makeState('Versi Cloud', 2000, 7))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await engine.resolveChoice('both')
    expect(engine.getSnapshot().status).toBe('synced')
    expect(engine.getSnapshot().pendingChoice).toBeNull()
    expect(client.projects).toHaveLength(2)
    expect(local.state.project.projectTitle).toBe('Versi Laptop')
    expect(engine.getSnapshot().projects).toHaveLength(2)
  })

  it('pilihan versi cloud: lokal diganti, versi lama masuk riwayat', async () => {
    const { client, local, engine } = setup(makeState('Versi Laptop', 1000, 6))
    const cloud = await client.createProject(
      USER.id,
      'Versi Cloud',
      makeState('Versi Cloud', 2000, 7),
    )
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await engine.resolveChoice('cloud')
    expect(local.state.project.projectTitle).toBe('Versi Cloud')
    expect(engine.getSnapshot().status).toBe('synced')
    const preserved = client.versions.find((row) => row.projectId === cloud.id)
    expect(preserved?.document.project.projectTitle).toBe('Versi Laptop')
  })

  it('pilihan versi perangkat ini: cloud ditimpa, versi cloud masuk riwayat', async () => {
    const { client, engine } = setup(makeState('Versi Laptop', 1000, 6))
    const cloud = await client.createProject(
      USER.id,
      'Versi Cloud',
      makeState('Versi Cloud', 2000, 7),
    )
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await engine.resolveChoice('local')
    const row = client.projects.find((item) => item.id === cloud.id)!
    expect(row.document.project.projectTitle).toBe('Versi Laptop')
    expect(row.version).toBe(2)
    const preserved = client.versions.find((item) => item.projectId === cloud.id)
    expect(preserved?.document.project.projectTitle).toBe('Versi Cloud')
    expect(client.pruneCalls).toContainEqual({ projectId: cloud.id, keep: 50 })
  })

  it('perubahan lokal terdorong: versi naik dan salinan lama masuk riwayat', async () => {
    const { client, local, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    local.state = makeState('Novel', 250, 2)
    engine.notifyLocalChange()
    await engine.flushPush()
    const row = client.projects[0]!
    expect(row.version).toBe(2)
    expect(row.document.project.outline[0]!.content.text.split(' ')).toHaveLength(250)
    expect(client.versions).toHaveLength(1)
    expect(client.versions[0]!.version).toBe(1)
    expect(engine.getSnapshot().status).toBe('synced')
    expect(engine.getSnapshot().pendingPush).toBe(false)
  })

  it('offline: perubahan antre lalu terdorong otomatis saat online', async () => {
    const ctx = setup(makeState('Novel', 100, 2))
    await ctx.engine.init()
    await ctx.engine.signIn(USER.email, 'rahasia')
    ctx.setOnline(false)
    ctx.local.state = makeState('Novel', 400, 2)
    ctx.engine.notifyLocalChange()
    await ctx.engine.flushPush()
    expect(ctx.engine.getSnapshot().status).toBe('offline')
    expect(ctx.engine.getSnapshot().pendingPush).toBe(true)
    expect(ctx.client.projects[0]!.version).toBe(1)
    ctx.setOnline(true)
    await settle()
    expect(ctx.engine.getSnapshot().status).toBe('synced')
    expect(ctx.client.projects[0]!.version).toBe(2)
  })

  it('realtime tanpa perubahan lokal: diterapkan langsung', async () => {
    const { client, local, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    const projectId = client.projects[0]!.id
    client.simulateRemotePush(projectId, makeState('Novel', 900, 3))
    await settle()
    expect(local.state.completed).toHaveLength(3)
    expect(engine.getSnapshot().status).toBe('synced')
  })

  it('realtime bertabrakan dengan perubahan lokal: salinan konflik dibuat', async () => {
    const { client, local, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    const projectId = client.projects[0]!.id
    // Lokal berubah tetapi belum terdorong (debounce belum jalan).
    local.state = makeState('Novel', 300, 2)
    engine.notifyLocalChange()
    client.simulateRemotePush(projectId, makeState('Novel', 900, 3))
    await settle()
    const snapshot = engine.getSnapshot()
    expect(snapshot.status).toBe('conflict')
    expect(snapshot.notice).toContain('salinan konflik')
    // Versi cloud menjadi aktif; versi lokal utuh sebagai proyek salinan.
    expect(local.state.completed).toHaveLength(3)
    const copy = client.projects.find((row) => row.title?.includes('salinan konflik'))
    expect(copy).toBeDefined()
    expect(copy!.document.project.outline[0]!.content.text.split(' ')).toHaveLength(300)
  })

  it('dorongan kalah versi: salinan konflik, cloud menang, tidak ada yang hilang', async () => {
    const { client, local, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    const projectId = client.projects[0]!.id
    // Perangkat lain mendorong tanpa event realtime sampai ke sini.
    const row = client.projects[0]!
    row.document = makeState('Novel', 900, 3)
    row.version += 1
    local.state = makeState('Novel', 300, 2)
    engine.notifyLocalChange()
    await engine.flushPush()
    expect(engine.getSnapshot().notice).toContain('salinan konflik')
    expect(local.state.completed).toHaveLength(3)
    const copy = client.projects.find((item) => item.title?.includes('salinan konflik'))
    expect(copy!.document.project.outline[0]!.content.text.split(' ')).toHaveLength(300)
    expect(projectId).toBe(client.projects[0]!.id)
  })

  it('tabrakan berulang dokumen sama: salinan konflik tidak beranak', async () => {
    const { client, local, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    const projectId = client.projects[0]!.id
    // Tabrakan pertama: salinan konflik dibuat satu.
    local.state = makeState('Novel', 300, 2)
    engine.notifyLocalChange()
    client.simulateRemotePush(projectId, makeState('Novel', 900, 3))
    await settle()
    expect(client.projects).toHaveLength(2)
    // Tab lain mengulang tabrakan yang sama persis berkali-kali
    // (dokumen lokal sama, cloud berubah lagi): tidak boleh ada
    // baris salinan kedua, ketiga, dan seterusnya.
    for (const words of [950, 1000, 1050]) {
      local.state = makeState('Novel', 300, 2)
      engine.notifyLocalChange()
      client.simulateRemotePush(projectId, makeState('Novel', words, 3))
      await settle()
    }
    expect(client.projects).toHaveLength(2)
  })

  it('dorongan kalah versi tetapi isi sama dengan cloud: tanpa salinan', async () => {
    const { client, local, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    // Tab lain sudah mendorong dokumen yang sama persis dengan lokal.
    const row = client.projects[0]!
    row.document = makeState('Novel', 300, 2)
    row.version += 1
    local.state = makeState('Novel', 300, 2)
    engine.notifyLocalChange()
    await engine.flushPush()
    expect(client.projects).toHaveLength(1)
    expect(engine.getSnapshot().status).toBe('synced')
    expect(engine.getSnapshot().pendingPush).toBe(false)
  })

  it('proyek lokal kosong tidak mengosongkan cloud diam-diam', async () => {
    const { client, local, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    local.state = createEmptyState()
    engine.notifyLocalChange()
    await engine.flushPush()
    expect(engine.getSnapshot().pendingChoice).not.toBeNull()
    expect(client.projects[0]!.document.project.projectTitle).toBe('Novel')
  })

  it('berpindah proyek dari daftar cloud', async () => {
    const { client, local, engine } = setup(makeState('Novel A', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    const other = await client.createProject(USER.id, 'Novel B', makeState('Novel B', 500, 4))
    await engine.switchProject(other.id)
    expect(local.state.project.projectTitle).toBe('Novel B')
    expect(engine.getSnapshot().activeProjectId).toBe(other.id)
    expect(engine.getSnapshot().status).toBe('synced')
  })

  it('daftar basi + dokumen identik di cloud: baris diadopsi, tanpa duplikat', async () => {
    const localState = makeState('Pemburu Naga di Atas Awan', 6054, 7)
    const { client, engine, meta } = setup(localState)
    // Tab/perangkat pertama sudah mengunggah dokumen yang sama persis.
    const existing = await client.createProject(
      USER.id,
      'Pemburu Naga di Atas Awan',
      makeState('Pemburu Naga di Atas Awan', 6054, 7),
    )
    staleFirstList(client)
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    expect(client.projects).toHaveLength(1)
    expect(engine.getSnapshot().status).toBe('synced')
    expect(engine.getSnapshot().pendingChoice).toBeNull()
    expect(engine.getSnapshot().activeProjectId).toBe(existing.id)
    expect(meta.current?.projectId).toBe(existing.id)
  })

  it('daftar basi + proyek cloud berbeda: pilihan konflik, tanpa baris baru', async () => {
    const { client, engine } = setup(makeState('Versi Laptop', 1000, 6))
    await client.createProject(USER.id, 'Versi Cloud', makeState('Versi Cloud', 2000, 7))
    staleFirstList(client)
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    expect(client.projects).toHaveLength(1)
    expect(engine.getSnapshot().status).toBe('conflict')
    expect(engine.getSnapshot().pendingChoice?.local.wordCount).toBe(1000)
    expect(engine.getSnapshot().pendingChoice?.cloud.wordCount).toBe(2000)
  })

  it('dorongan pertama meta-null + dokumen identik di cloud: diadopsi', async () => {
    const { client, local, engine, meta } = setup(createEmptyState())
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    expect(client.projects).toHaveLength(0)
    // Perangkat lain mengunggah dokumen yang sama sebelum perangkat ini
    // sempat mendorong apa pun (meta masih null di sini).
    const existing = await client.createProject(
      USER.id,
      'Pemburu Naga di Atas Awan',
      makeState('Pemburu Naga di Atas Awan', 6054, 7),
    )
    local.state = makeState('Pemburu Naga di Atas Awan', 6054, 7)
    engine.notifyLocalChange()
    await engine.flushPush()
    expect(client.projects).toHaveLength(1)
    expect(engine.getSnapshot().status).toBe('synced')
    expect(engine.getSnapshot().pendingChoice).toBeNull()
    expect(meta.current?.projectId).toBe(existing.id)
  })

  it('hapus proyek cloud non-aktif: berhasil, daftar dan notice diperbarui', async () => {
    const localState = makeState('Pemburu Naga di Atas Awan', 6054, 7)
    const { client, engine } = setup(localState)
    // Duplikat telanjur ada: dua baris identik, yang terbaru jadi aktif.
    const duplicate = await client.createProject(
      USER.id,
      'Pemburu Naga di Atas Awan',
      makeState('Pemburu Naga di Atas Awan', 6054, 7),
    )
    const active = await client.createProject(
      USER.id,
      'Pemburu Naga di Atas Awan',
      makeState('Pemburu Naga di Atas Awan', 6054, 7),
    )
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    expect(engine.getSnapshot().projects).toHaveLength(2)
    expect(engine.getSnapshot().activeProjectId).toBe(active.id)
    await engine.deleteProject(duplicate.id)
    expect(client.deleteCalls).toEqual([duplicate.id])
    expect(client.projects.map((row) => row.id)).toEqual([active.id])
    expect(engine.getSnapshot().projects).toHaveLength(1)
    expect(engine.getSnapshot().activeProjectId).toBe(active.id)
    expect(engine.getSnapshot().notice).toContain('sudah terhapus')
  })

  it('hapus proyek aktif ditolak: baris tetap ada', async () => {
    const { client, engine } = setup(makeState('Novel', 100, 2))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    const activeId = client.projects[0]!.id
    await engine.deleteProject(activeId)
    expect(client.deleteCalls).toEqual([])
    expect(client.projects).toHaveLength(1)
    expect(engine.getSnapshot().activeProjectId).toBe(activeId)
    expect(engine.getSnapshot().notice).toContain('aktif di perangkat ini')
  })

  it('hapus saat pilihan konflik menunggu ditolak', async () => {
    const { client, engine } = setup(makeState('Versi Laptop', 1000, 6))
    const cloud = await client.createProject(
      USER.id,
      'Versi Cloud',
      makeState('Versi Cloud', 2000, 7),
    )
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    expect(engine.getSnapshot().pendingChoice).not.toBeNull()
    await engine.deleteProject(cloud.id)
    expect(client.deleteCalls).toEqual([])
    expect(client.projects).toHaveLength(1)
    expect(engine.getSnapshot().notice).toContain('pilihan versi')
  })

  it('hapus massal: kemajuan dilaporkan, satu gagal tidak menggagalkan sisanya, aktif dilindungi', async () => {
    const localState = makeState('Pemburu Naga dan Pasangan Jiwa', 6502, 8)
    const { client, engine } = setup(localState)
    const copies: CloudProject[] = []
    for (let i = 0; i < 3; i += 1) {
      copies.push(
        await client.createProject(
          USER.id,
          'Pemburu Naga (salinan konflik 23 Desember 2026)',
          makeState('Pemburu Naga dan Pasangan Jiwa', 6502, 8),
        ),
      )
    }
    // Baris identik yang terbaru menjadi aktif perangkat ini.
    const active = await client.createProject(
      USER.id,
      'Pemburu Naga dan Pasangan Jiwa',
      makeState('Pemburu Naga dan Pasangan Jiwa', 6502, 8),
    )
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    expect(engine.getSnapshot().activeProjectId).toBe(active.id)
    const originalDelete = client.deleteProject.bind(client)
    client.deleteProject = async (id: string) => {
      if (id === copies[1]!.id) throw new Error('Jaringan terputus.')
      return originalDelete(id)
    }
    const progress: [number, number][] = []
    const result = await engine.deleteProjects(
      [copies[0]!.id, copies[1]!.id, copies[2]!.id, active.id],
      (done, total) => progress.push([done, total]),
    )
    expect(progress).toEqual([
      [0, 4],
      [1, 4],
      [2, 4],
      [3, 4],
      [4, 4],
    ])
    expect(result.deletedIds).toEqual([copies[0]!.id, copies[2]!.id])
    expect(result.failed.map((item) => item.id)).toEqual([
      copies[1]!.id,
      active.id,
    ])
    // Yang gagal dan yang aktif tetap ada; daftar ringkasan segar.
    expect(client.projects.map((row) => row.id).sort()).toEqual(
      [active.id, copies[1]!.id].sort(),
    )
    expect(engine.getSnapshot().projects).toHaveLength(2)
    expect(engine.getSnapshot().notice).toContain('2 salinan terhapus')
    expect(engine.getSnapshot().notice).toContain('2 gagal')
  })

  it('deteksi proyek kosong: satu logline saja sudah berisi', () => {
    expect(isEmptyProject(createEmptyState())).toBe(true)
    const state = createEmptyState()
    state.project.logline = 'Satu kalimat saja.'
    expect(isEmptyProject(state)).toBe(false)
  })
})

describe('buku baru di rak saat sudah masuk (multi-proyek)', () => {
  it('buku baru menjadi baris cloud baru, buku lama tidak tertimpa', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    expect(client.projects).toHaveLength(1)
    const firstRow = client.projects[0]!

    // Pengguna membuat buku baru di rak: kaitan dilepas, lalu menulis.
    expect(await engine.prepareLocalSwitch()).toBe(true)
    local.state = makeState('Buku Kedua', 100, 1)
    engine.detachForNewProject()
    engine.notifyLocalChange()
    await settle()

    expect(client.projects).toHaveLength(2)
    const firstAfter = client.projects.find((row) => row.id === firstRow.id)!
    expect(firstAfter.document.project.projectTitle).toBe('Buku Pertama')
    expect(firstAfter.version).toBe(firstRow.version)
    const secondRow = client.projects.find((row) => row.id !== firstRow.id)!
    expect(secondRow.document.project.projectTitle).toBe('Buku Kedua')
    expect(engine.getSnapshot().activeProjectId).toBe(secondRow.id)
    expect(engine.getSnapshot().pendingChoice).toBeNull()
  })

  it('buku baru yang masih kosong tidak membuat baris cloud', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    local.state = createEmptyState()
    engine.detachForNewProject()
    engine.notifyLocalChange()
    await settle()
    expect(client.projects).toHaveLength(1)
    expect(engine.getSnapshot().pendingPush).toBe(false)
  })

  it('berpindah kembali ke buku lama menempelkan kaitan cloud-nya', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    const firstRow = client.projects[0]!

    local.state = makeState('Buku Kedua', 100, 1)
    engine.detachForNewProject()
    engine.notifyLocalChange()
    await settle()
    expect(client.projects).toHaveLength(2)

    // Kembali ke buku pertama di rak lokal.
    local.state = structuredClone(firstRow.document)
    await engine.attachLocalProject(firstRow.id)
    await settle()
    expect(engine.getSnapshot().activeProjectId).toBe(firstRow.id)
    expect(engine.getSnapshot().pendingChoice).toBeNull()

    // Tulisan berikutnya mendorong ke baris buku pertama, bukan kedua.
    const versionBefore = client.projects.find((row) => row.id === firstRow.id)!.version
    local.state = makeState('Buku Pertama', 1100, 8)
    engine.notifyLocalChange()
    await settle()
    const firstAfter = client.projects.find((row) => row.id === firstRow.id)!
    expect(firstAfter.version).toBeGreaterThan(versionBefore)
    const secondRow = client.projects.find((row) => row.id !== firstRow.id)!
    expect(secondRow.document.project.projectTitle).toBe('Buku Kedua')
  })

  it('beralih buku berkali-kali tidak menambah baris cloud', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    const firstRow = client.projects[0]!
    local.state = makeState('Buku Kedua', 100, 1)
    engine.detachForNewProject()
    engine.notifyLocalChange()
    await settle()
    const secondRow = client.projects.find((row) => row.id !== firstRow.id)!
    expect(client.projects).toHaveLength(2)
    for (let i = 0; i < 5; i += 1) {
      local.state = structuredClone(
        client.projects.find((row) => row.id === firstRow.id)!.document,
      )
      await engine.attachLocalProject(firstRow.id)
      local.state = structuredClone(
        client.projects.find((row) => row.id === secondRow.id)!.document,
      )
      await engine.attachLocalProject(secondRow.id)
      await settle()
    }
    expect(client.projects).toHaveLength(2)
    expect(engine.getSnapshot().pendingChoice).toBeNull()
  })

  it('kaitan basi: baris identik di tempat lain diadopsi tanpa dialog', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    const staleRow = client.projects[0]!
    // Baris sebenarnya untuk isi lokal saat ini sudah ada terpisah.
    const trueRow = await client.createProject(
      USER.id,
      'Buku Pertama',
      makeState('Buku Pertama', 1200, 8),
    )
    local.state = makeState('Buku Pertama', 1200, 8)
    await engine.attachLocalProject(staleRow.id)
    await settle()
    expect(engine.getSnapshot().activeProjectId).toBe(trueRow.id)
    expect(engine.getSnapshot().pendingChoice).toBeNull()
    expect(client.projects).toHaveLength(2)
  })

  it('lokal bersih, cloud bergerak di perangkat lain: diterapkan tanpa dialog', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    const row = client.projects[0]!
    const syncedHash = documentHash(structuredClone(row.document))

    // Perangkat lain memajukan baris yang sama; rak perangkat ini
    // masih memegang versi sinkron terakhir persis.
    await client.updateProject(
      row.id,
      row.version,
      'Buku Pertama',
      makeState('Buku Pertama', 1200, 8),
    )
    local.state = structuredClone(row.document)
    await engine.attachLocalProject(row.id, syncedHash)
    await settle()

    expect(engine.getSnapshot().pendingChoice).toBeNull()
    expect(engine.getSnapshot().activeProjectId).toBe(row.id)
    expect(local.state.project.outline[0]!.content.text.split(' ')).toHaveLength(
      1200,
    )
    expect(client.projects).toHaveLength(1)
  })

  it('lokal berubah, cloud belum bergerak: didorong tanpa dialog', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    const row = client.projects[0]!
    const syncedHash = documentHash(structuredClone(row.document))
    const versionBefore = row.version

    local.state = makeState('Buku Pertama', 1100, 8)
    await engine.attachLocalProject(row.id, syncedHash)
    await settle()

    expect(engine.getSnapshot().pendingChoice).toBeNull()
    const after = client.projects.find((item) => item.id === row.id)!
    expect(after.version).toBe(versionBefore + 1)
    expect(after.document.project.outline[0]!.content.text.split(' ')).toHaveLength(
      1100,
    )
    expect(client.projects).toHaveLength(1)
  })

  it('dua sisi berubah sejak titik temu: tetap pilihan pengguna', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    const row = client.projects[0]!
    const syncedHash = documentHash(structuredClone(row.document))

    await client.updateProject(
      row.id,
      row.version,
      'Buku Pertama',
      makeState('Buku Pertama', 1200, 8),
    )
    local.state = makeState('Buku Pertama', 1100, 8)
    await engine.attachLocalProject(row.id, syncedHash)
    await settle()

    expect(engine.getSnapshot().pendingChoice).not.toBeNull()
  })

  it('buku lokal lama belum tersinkron diunggah sebagai baris baru saat ditempel', async () => {
    const { client, local, engine } = setup(makeState('Buku Pertama', 1000, 8))
    await engine.init()
    await engine.signIn(USER.email, 'rahasia')
    await settle()
    local.state = makeState('Buku Rak Lama', 200, 2)
    await engine.attachLocalProject(null)
    await settle()
    expect(client.projects).toHaveLength(2)
    expect(
      client.projects.some(
        (row) => row.document.project.projectTitle === 'Buku Rak Lama',
      ),
    ).toBe(true)
    expect(engine.getSnapshot().pendingChoice).toBeNull()
  })
})
