import type { ProjectState } from '../types'
import {
  conflictCopyTitle,
  documentHash,
  documentsEqual,
  isEmptyProject,
  projectTitle,
  summarizeCloudProject,
  summarizeState,
} from './document'
import type { BulkDeleteResult } from './cleanup'
import type {
  CloudProject,
  ConflictChoice,
  LocalProjectAdapter,
  SignUpResult,
  SyncClient,
  SyncMeta,
  SyncMetaStorage,
  SyncSnapshot,
  SyncUser,
} from './types'

/** Riwayat versi yang dipertahankan per proyek di cloud. */
export const HISTORY_KEEP = 50

const META_KEY = 'petanara-sync-meta'

export function localStorageMeta(): SyncMetaStorage {
  return {
    load() {
      try {
        const raw = localStorage.getItem(META_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as Partial<SyncMeta>
        if (
          typeof parsed.userId !== 'string' ||
          typeof parsed.projectId !== 'string' ||
          typeof parsed.version !== 'number' ||
          typeof parsed.lastSyncedHash !== 'string'
        ) {
          return null
        }
        return {
          userId: parsed.userId,
          projectId: parsed.projectId,
          version: parsed.version,
          lastSyncedHash: parsed.lastSyncedHash,
          lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
          pendingNewProject: parsed.pendingNewProject === true,
        }
      } catch {
        return null
      }
    },
    save(meta) {
      try {
        if (meta) localStorage.setItem(META_KEY, JSON.stringify(meta))
        else localStorage.removeItem(META_KEY)
      } catch {
        // Meta hilang hanya berarti rekonsiliasi berikutnya lebih hati-hati
        // (pilihan konflik), bukan data hilang.
      }
    },
  }
}

export interface SyncEngineOptions {
  /** Null berarti env Supabase kosong: fitur akun nonaktif rapi. */
  client: SyncClient | null
  local: LocalProjectAdapter
  metaStorage?: SyncMetaStorage
  isOnline?: () => boolean
  debounceMs?: number
  now?: () => Date
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return (
    message.includes('fetch') ||
    message.includes('network') ||
    message.includes('offline') ||
    message.includes('failed to load')
  )
}

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  if (/invalid login credentials/i.test(message)) {
    return 'Email atau kata sandi tidak cocok. Periksa lagi, atau daftar bila belum punya akun.'
  }
  if (/email not confirmed/i.test(message)) {
    return 'Email belum dikonfirmasi. Buka tautan konfirmasi di emailmu, lalu masuk lagi.'
  }
  if (/already registered|already been registered/i.test(message)) {
    return 'Email ini sudah terdaftar. Langsung masuk saja dengan kata sandimu.'
  }
  if (/password/i.test(message) && /least|short|weak/i.test(message)) {
    return 'Kata sandi terlalu pendek. Pakai minimal 6 karakter.'
  }
  if (isNetworkError(error)) {
    return 'Tidak bisa menjangkau server sinkronisasi. Perubahanmu aman tersimpan di perangkat ini.'
  }
  return message || 'Sinkronisasi gagal. Perubahanmu aman tersimpan di perangkat ini.'
}

/**
 * Mesin sinkronisasi local-first PetaNara.
 *
 * Prinsip yang tidak boleh dilanggar:
 * 1. Lokal selalu ditulis dulu (IndexedDB lewat adapter); cloud menyusul.
 * 2. Tidak ada penimpaan diam-diam: tabrakan antarperangkat menghasilkan
 *    pilihan pengguna atau salinan konflik, tidak pernah data hilang.
 * 3. Dokumen yang sedang antre offline adalah dokumen lokal itu sendiri —
 *    flag pendingPush + meta cukup, tidak ada antrean salinan terpisah
 *    yang bisa basi.
 *
 * Semua operasi async diserialkan lewat satu rantai promise agar
 * rekonsiliasi, dorongan, dan event realtime tidak saling menyela.
 */
export class SyncEngine {
  private readonly client: SyncClient | null
  private readonly local: LocalProjectAdapter
  private readonly metaStorage: SyncMetaStorage
  private readonly isOnline: () => boolean
  private readonly debounceMs: number
  private readonly now: () => Date

  private snapshot: SyncSnapshot
  private readonly listeners = new Set<() => void>()
  private meta: SyncMeta | null = null
  private cloudCache: CloudProject[] = []
  private pendingCloudId: string | null = null
  private chain: Promise<void> = Promise.resolve()
  private pushTimer: ReturnType<typeof setTimeout> | null = null
  private unsubscribeAuth: (() => void) | null = null
  private unsubscribeRealtime: (() => void) | null = null
  private initialized = false
  /** Rekonsiliasi masuk yang sedang berjalan, agar signIn bisa menunggunya. */
  private authTask: Promise<void> | null = null

  constructor(options: SyncEngineOptions) {
    this.client = options.client
    this.local = options.local
    this.metaStorage = options.metaStorage ?? localStorageMeta()
    this.isOnline =
      options.isOnline ??
      (() => typeof navigator === 'undefined' || navigator.onLine !== false)
    this.debounceMs = options.debounceMs ?? 1500
    this.now = options.now ?? (() => new Date())
    this.snapshot = {
      status: this.client ? 'signed-out' : 'disabled',
      user: null,
      lastSyncedAt: null,
      pendingPush: false,
      pendingChoice: null,
      notice: null,
      errorMessage: null,
      projects: [],
      activeProjectId: null,
    }
  }

  getSnapshot(): SyncSnapshot {
    return this.snapshot
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(patch: Partial<SyncSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const run = this.chain.then(task, task)
    // Rantai tidak boleh putus oleh satu kegagalan; error ditangani di tugas.
    this.chain = run.catch(() => undefined)
    return run
  }

  async init(): Promise<void> {
    if (this.initialized || !this.client) return
    this.initialized = true
    const client = this.client
    this.unsubscribeAuth = client.onAuthChange((user) => {
      void this.handleAuthChange(user)
    })
    try {
      const user = await client.getCurrentUser()
      await this.handleAuthChange(user)
    } catch (error) {
      this.emit({ status: 'error', errorMessage: friendlyError(error) })
    }
  }

  dispose() {
    this.unsubscribeAuth?.()
    this.unsubscribeRealtime?.()
    if (this.pushTimer) clearTimeout(this.pushTimer)
  }

  private async handleAuthChange(user: SyncUser | null): Promise<void> {
    const current = this.snapshot.user
    if (user && current && user.id === current.id) {
      // Refresh token, atau signIn yang balapan dengan event auth:
      // tunggu rekonsiliasi yang sama, jangan mulai yang kedua.
      if (this.authTask) await this.authTask
      return
    }
    if (!user) {
      if (current) this.handleSignedOut()
      return
    }
    this.emit({ user, status: 'syncing', errorMessage: null })
    this.startRealtime(user)
    const task = this.enqueue(() => this.reconcile(user))
    this.authTask = task
    try {
      await task
    } finally {
      if (this.authTask === task) this.authTask = null
    }
  }

  private handleSignedOut() {
    this.unsubscribeRealtime?.()
    this.unsubscribeRealtime = null
    if (this.pushTimer) clearTimeout(this.pushTimer)
    this.meta = null
    this.cloudCache = []
    this.pendingCloudId = null
    this.emit({
      status: 'signed-out',
      user: null,
      pendingPush: false,
      pendingChoice: null,
      projects: [],
      activeProjectId: null,
      errorMessage: null,
    })
  }

  private startRealtime(user: SyncUser) {
    if (!this.client) return
    this.unsubscribeRealtime?.()
    this.unsubscribeRealtime = this.client.subscribeProjects(user.id, (row) => {
      void this.enqueue(() => this.handleRealtimeRow(row))
    })
  }

  async signIn(email: string, password: string): Promise<void> {
    if (!this.client) throw new Error('Fitur akun belum aktif di situs ini.')
    const user = await this.client.signIn(email, password)
    await this.handleAuthChange(user)
  }

  async signUp(email: string, password: string): Promise<SignUpResult> {
    if (!this.client) throw new Error('Fitur akun belum aktif di situs ini.')
    const result = await this.client.signUp(email, password)
    if (!result.needsEmailConfirmation) {
      const user = await this.client.getCurrentUser()
      if (user) await this.handleAuthChange(user)
    }
    return result
  }

  async signOut(): Promise<void> {
    if (!this.client) return
    // Dorong perubahan terakhir sebelum keluar bila masih bisa, agar
    // perangkat lain tidak tertinggal; kegagalan tidak menghalangi keluar.
    if (this.snapshot.pendingPush && this.isOnline()) {
      await this.enqueue(() => this.pushNow()).catch(() => undefined)
    }
    await this.client.signOut()
    this.handleSignedOut()
  }

  dismissNotice() {
    this.emit({
      notice: null,
      status:
        this.snapshot.status === 'conflict' && !this.snapshot.pendingChoice
          ? 'synced'
          : this.snapshot.status,
    })
  }

  /**
   * Dipanggil wiring aplikasi setiap dokumen lokal berubah. Perubahan
   * yang berasal dari penerapan dokumen cloud dikenali lewat hash yang
   * sama dengan meta, jadi tidak memantul balik menjadi dorongan.
   */
  notifyLocalChange() {
    const { user, pendingChoice } = this.snapshot
    if (!this.client || !user || pendingChoice) return
    const hash = documentHash(this.local.getState())
    if (this.meta?.pendingNewProject && isEmptyProject(this.local.getState())) {
      if (this.snapshot.pendingPush) this.emit({ pendingPush: false })
      return
    }
    if (this.meta && !this.meta.pendingNewProject && hash === this.meta.lastSyncedHash) {
      if (this.snapshot.pendingPush) this.emit({ pendingPush: false })
      return
    }
    this.emit({
      pendingPush: true,
      status: this.isOnline() ? 'syncing' : 'offline',
    })
    this.schedulePush()
  }

  private schedulePush() {
    if (this.pushTimer) clearTimeout(this.pushTimer)
    this.pushTimer = setTimeout(() => {
      void this.enqueue(() => this.pushNow())
    }, this.debounceMs)
  }

  /** Dorong sekarang (mis. koneksi kembali online atau tab akan ditutup). */
  flushPush(): Promise<void> {
    if (this.pushTimer) clearTimeout(this.pushTimer)
    return this.enqueue(() => this.pushNow())
  }

  setOnline(online: boolean) {
    if (!this.snapshot.user) return
    if (online) {
      if (this.snapshot.pendingPush) void this.flushPush()
    } else if (this.snapshot.pendingPush) {
      this.emit({ status: 'offline' })
    }
  }

  private refreshSummaries() {
    const sorted = [...this.cloudCache].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    )
    this.emit({ projects: sorted.map(summarizeCloudProject) })
  }

  private setMeta(meta: SyncMeta | null) {
    this.meta = meta
    this.metaStorage.save(meta)
    this.emit({
      activeProjectId: meta?.projectId ?? null,
      lastSyncedAt: meta?.lastSyncedAt ?? this.snapshot.lastSyncedAt,
    })
  }

  private markSynced(row: CloudProject, hash: string) {
    // Rak buku lokal menempelkan buku yang isinya cocok dengan hash
    // ini ke baris tersebut agar berpindah buku nanti tahu kaitan
    // cloud masing-masing — bukan sekadar buku aktif saat penempelan
    // async ini mendarat, yang bisa sudah berganti.
    void this.local.linkCloudProject?.(row.id, hash).catch(() => undefined)
    this.setMeta({
      userId: row.ownerId,
      projectId: row.id,
      version: row.version,
      lastSyncedHash: hash,
      lastSyncedAt: this.now().toISOString(),
    })
    this.emit({ status: 'synced', pendingPush: false, errorMessage: null })
  }

  /** Terapkan dokumen cloud ke lokal; meta dipasang dulu agar tidak memantul. */
  private async applyCloudRow(row: CloudProject) {
    // Dorongan terjadwal untuk dokumen lama tidak relevan lagi dan
    // tidak boleh menimpa status konflik/tersinkron sesudahnya.
    if (this.pushTimer) clearTimeout(this.pushTimer)
    const hash = documentHash(row.document)
    this.meta = {
      userId: row.ownerId,
      projectId: row.id,
      version: row.version,
      lastSyncedHash: hash,
      lastSyncedAt: this.now().toISOString(),
    }
    await this.local.applyState(row.document, row.id)
    this.setMeta(this.meta)
    this.emit({ status: 'synced', pendingPush: false, errorMessage: null })
  }

  /**
   * Rekonsiliasi saat masuk: tentukan hubungan proyek lokal dan cloud
   * tanpa menimpa apa pun secara diam-diam.
   */
  private async reconcile(user: SyncUser): Promise<void> {
    if (!this.client) return
    this.emit({ status: 'syncing', errorMessage: null })
    try {
      this.cloudCache = await this.client.listProjects(user.id)
      this.refreshSummaries()
      const localState = this.local.getState()
      const localHash = documentHash(localState)
      const storedMeta = this.metaStorage.load()
      const meta =
        storedMeta && storedMeta.userId === user.id ? storedMeta : null
      const metaRow = meta
        ? this.cloudCache.find((row) => row.id === meta.projectId)
        : undefined

      if (meta?.pendingNewProject) {
        // Buku baru yang dibuat saat sudah masuk: ia bukan versi lain
        // dari buku cloud mana pun. Kosong = diam; berisi = baris baru.
        this.meta = meta
        this.emit({ activeProjectId: null, lastSyncedAt: meta.lastSyncedAt })
        if (isEmptyProject(localState)) {
          this.emit({ status: 'synced', pendingPush: false })
          return
        }
        await this.createNewProjectFromLocal(user, localState)
        return
      }

      if (meta && metaRow) {
        // Perangkat ini sudah pernah tersinkron ke proyek tersebut.
        this.meta = meta
        this.emit({
          activeProjectId: meta.projectId,
          lastSyncedAt: meta.lastSyncedAt,
        })
        const localDirty = localHash !== meta.lastSyncedHash
        if (!localDirty) {
          if (metaRow.version > meta.version) {
            await this.applyCloudRow(metaRow)
          } else {
            this.emit({ status: 'synced', pendingPush: false })
          }
          return
        }
        if (metaRow.version === meta.version) {
          // Hanya lokal yang berubah sejak sinkron terakhir: dorong.
          this.emit({ pendingPush: true })
          await this.pushNow()
          return
        }
        // Keduanya berubah sejak titik temu terakhir: pengguna memilih.
        this.raiseChoice(localState, metaRow)
        return
      }

      // Belum pernah tersinkron di perangkat ini (atau proyek cloud-nya hilang).
      if (this.cloudCache.length === 0) {
        if (isEmptyProject(localState)) {
          // Belum ada apa-apa di mana pun; baris cloud dibuat saat
          // pengguna mulai menulis, bukan proyek kosong yang menghalangi
          // perangkat lain yang berisi.
          this.emit({ status: 'synced', pendingPush: false })
          return
        }
        // Kasus laptop Sabil: proyek lokal berisi diunggah apa adanya,
        // lewat pengaman antiduplikat (daftar ulang sebelum insert).
        await this.createInitialProject(user, localState)
        return
      }

      const latest = [...this.cloudCache].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      )[0]!
      if (isEmptyProject(localState)) {
        // Kasus HP Sabil: perangkat kosong menerima proyek cloud.
        await this.applyCloudRow(latest)
        return
      }
      if (documentsEqual(localState, latest.document)) {
        this.markSynced(latest, localHash)
        return
      }
      this.raiseChoice(localState, latest)
    } catch (error) {
      this.emit({
        status: this.isOnline() && !isNetworkError(error) ? 'error' : 'offline',
        errorMessage: friendlyError(error),
        pendingPush: true,
      })
    }
  }

  /**
   * Unggahan pertama dari perangkat yang belum punya meta: daftar ulang
   * proyek cloud tepat sebelum insert, jangan percaya daftar yang
   * mungkin basi. Tab/perangkat kedua yang tadi membaca cloud kosong
   * bisa saja sudah mengunggah dokumen yang sama persis — baris itu
   * diadopsi sebagai proyek aktif, bukan diduplikat. Bila cloud berisi
   * proyek yang berbeda, tidak ada baris baru yang dibuat diam-diam:
   * pengguna memilih lewat dialog konflik yang sudah ada.
   *
   * Batas jujurnya: dua insert yang benar-benar simultan (keduanya
   * daftar ulang sebelum salah satu insert mendarat) masih bisa
   * menghasilkan duplikat — menutup itu butuh kunci unik di database.
   * Pengaman ini menutup jalur nyata tab/perangkat kedua yang membaca
   * daftar basi, dan duplikat yang telanjur ada bisa dihapus aman dari
   * panel akun (deleteProject).
   */
  private async createInitialProject(
    user: SyncUser,
    localState: ProjectState,
  ): Promise<void> {
    if (!this.client) return
    const localHash = documentHash(localState)
    this.cloudCache = await this.client.listProjects(user.id)
    this.refreshSummaries()
    const byNewest = [...this.cloudCache].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    )
    const identical = byNewest.find((row) =>
      documentsEqual(localState, row.document),
    )
    if (identical) {
      this.markSynced(identical, localHash)
      return
    }
    if (byNewest.length > 0) {
      this.raiseChoice(localState, byNewest[0]!)
      return
    }
    const row = await this.client.createProject(
      user.id,
      projectTitle(localState),
      localState,
    )
    this.cloudCache = [row]
    this.refreshSummaries()
    this.markSynced(row, localHash)
  }

  private raiseChoice(localState: ProjectState, cloudRow: CloudProject) {
    if (this.pushTimer) clearTimeout(this.pushTimer)
    this.pendingCloudId = cloudRow.id
    this.emit({
      status: 'conflict',
      pendingPush: true,
      pendingChoice: {
        local: summarizeState(localState, localState.updatedAt),
        cloud: summarizeCloudProject(cloudRow),
      },
    })
  }

  async resolveChoice(choice: ConflictChoice): Promise<void> {
    await this.enqueue(async () => {
      const user = this.snapshot.user
      if (!this.client || !user || !this.pendingCloudId) return
      const cloudRow = this.cloudCache.find((row) => row.id === this.pendingCloudId)
      if (!cloudRow) return
      const localState = this.local.getState()
      this.emit({ status: 'syncing', errorMessage: null })
      try {
        if (choice === 'cloud') {
          // Versi perangkat ini tetap disimpan di riwayat versi cloud
          // sebelum lokal diganti, agar pilihan ini bisa dibatalkan.
          await this.client.insertVersion(
            cloudRow.id,
            user.id,
            cloudRow.version,
            localState,
          )
          this.pendingCloudId = null
          this.emit({ pendingChoice: null })
          await this.applyCloudRow(cloudRow)
          await this.pruneQuietly(cloudRow.id)
          return
        }
        if (choice === 'local') {
          await this.client.insertVersion(
            cloudRow.id,
            user.id,
            cloudRow.version,
            cloudRow.document,
          )
          const updated = await this.client.updateProject(
            cloudRow.id,
            cloudRow.version,
            projectTitle(localState),
            localState,
          )
          if (!updated) {
            // Cloud berubah lagi di tengah pilihan: tampilkan pilihan segar.
            this.cloudCache = await this.client.listProjects(user.id)
            this.refreshSummaries()
            const fresh = this.cloudCache.find((row) => row.id === cloudRow.id)
            if (fresh) this.raiseChoice(this.local.getState(), fresh)
            return
          }
          this.replaceCacheRow(updated)
          this.pendingCloudId = null
          this.emit({ pendingChoice: null })
          this.markSynced(updated, documentHash(localState))
          await this.pruneQuietly(updated.id)
          return
        }
        // both: versi perangkat ini menjadi proyek cloud terpisah dan
        // tetap aktif di sini; versi cloud lama bisa dipilih dari
        // daftar. Bila baris ber-isi identik sudah ada (mis. pilihan
        // yang sama pernah diambil di tab lain), baris itu diadopsi —
        // jangan membuat duplikat baru setiap kali.
        this.cloudCache = await this.client.listProjects(user.id)
        this.refreshSummaries()
        const identical = this.cloudCache.find((row) =>
          documentsEqual(localState, row.document),
        )
        const created =
          identical ??
          (await this.client.createProject(
            user.id,
            projectTitle(localState),
            localState,
          ))
        if (!identical) {
          this.cloudCache = [...this.cloudCache, created]
          this.refreshSummaries()
        }
        this.pendingCloudId = null
        this.emit({
          pendingChoice: null,
          notice: identical
            ? 'Versi perangkat ini sudah ada di cloud sebagai baris yang sama, jadi tidak dibuat duplikat baru.'
            : 'Kedua versi tersimpan sebagai proyek terpisah. Buku-bukunya ada di Rak buku; salinan cloud lain bisa dibuka dari menu Akun.',
        })
        this.markSynced(created, documentHash(localState))
      } catch (error) {
        this.emit({
          status: this.isOnline() && !isNetworkError(error) ? 'conflict' : 'offline',
          errorMessage: friendlyError(error),
        })
      }
    })
  }

  private replaceCacheRow(row: CloudProject) {
    const index = this.cloudCache.findIndex((item) => item.id === row.id)
    if (index >= 0) this.cloudCache[index] = row
    else this.cloudCache.push(row)
    this.refreshSummaries()
  }

  private async pruneQuietly(projectId: string) {
    try {
      await this.client?.pruneVersions(projectId, HISTORY_KEEP)
    } catch {
      // Riwayat yang belum terpangkas bukan kegagalan sinkronisasi.
    }
  }

  private async pushNow(): Promise<void> {
    const user = this.snapshot.user
    if (!this.client || !user || this.snapshot.pendingChoice) return
    const localState = this.local.getState()
    const localHash = documentHash(localState)
    if (
      this.meta &&
      !this.meta.pendingNewProject &&
      localHash === this.meta.lastSyncedHash
    ) {
      this.emit({ pendingPush: false, status: 'synced' })
      return
    }
    if (!this.isOnline()) {
      this.emit({ pendingPush: true, status: 'offline' })
      return
    }
    this.emit({ status: 'syncing', pendingPush: true, errorMessage: null })
    try {
      if (!this.meta || this.meta.pendingNewProject) {
        if (isEmptyProject(localState)) {
          this.emit({ pendingPush: false, status: 'synced' })
          return
        }
        if (this.meta?.pendingNewProject) {
          // Buku baru yang disengaja: baris cloud baru, buku lama utuh.
          await this.createNewProjectFromLocal(user, localState)
          return
        }
        // Unggahan pertama dari perangkat ini: pengaman yang sama
        // seperti rekonsiliasi, jangan membuat baris baru membabi buta.
        await this.createInitialProject(user, localState)
        return
      }

      // Ambil keadaan cloud segar agar riwayat versi dan kunci
      // optimistis memakai versi yang benar-benar ada di server.
      this.cloudCache = await this.client.listProjects(user.id)
      this.refreshSummaries()
      const cloudRow = this.cloudCache.find((row) => row.id === this.meta!.projectId)
      if (!cloudRow) {
        // Proyek cloud terhapus dari perangkat lain: unggah ulang lokal
        // sebagai proyek baru, jangan menghilang.
        const row = await this.client.createProject(
          user.id,
          projectTitle(localState),
          localState,
        )
        this.cloudCache = [...this.cloudCache, row]
        this.refreshSummaries()
        this.markSynced(row, localHash)
        return
      }

      if (isEmptyProject(localState) && !isEmptyProject(cloudRow.document)) {
        // Reset demo / proyek kosong tidak boleh mengosongkan cloud
        // diam-diam; pengguna yang memutuskan.
        this.raiseChoice(localState, cloudRow)
        return
      }

      if (documentsEqual(localState, cloudRow.document)) {
        // Tab/perangkat lain sudah mendorong isi yang sama persis:
        // adopsi versi cloud-nya, jangan membuat salinan konflik.
        this.markSynced(cloudRow, localHash)
        return
      }

      await this.client.insertVersion(
        cloudRow.id,
        user.id,
        cloudRow.version,
        cloudRow.document,
      )
      const updated = await this.client.updateProject(
        cloudRow.id,
        this.meta.version,
        projectTitle(localState),
        localState,
      )
      if (!updated) {
        await this.handlePushConflict(user)
        return
      }
      this.replaceCacheRow(updated)
      this.markSynced(updated, localHash)
      await this.pruneQuietly(updated.id)
    } catch (error) {
      const offline = !this.isOnline() || isNetworkError(error)
      this.emit({
        pendingPush: true,
        status: offline ? 'offline' : 'error',
        errorMessage: friendlyError(error),
      })
    }
  }

  /**
   * Dorongan kalah dari perangkat lain: versi cloud menjadi yang aktif,
   * versi lokal disimpan utuh sebagai proyek salinan konflik.
   */
  private async handlePushConflict(user: SyncUser): Promise<void> {
    if (!this.client || !this.meta) return
    this.cloudCache = await this.client.listProjects(user.id)
    this.refreshSummaries()
    const cloudRow = this.cloudCache.find((row) => row.id === this.meta!.projectId)
    if (!cloudRow) return
    await this.saveConflictCopy(user, cloudRow)
  }

  private async saveConflictCopy(user: SyncUser, cloudRow: CloudProject) {
    if (!this.client) return
    const localState = this.local.getState()
    if (documentsEqual(localState, cloudRow.document)) {
      // Isi sama persis dengan cloud: bukan konflik, cukup adopsi.
      await this.applyCloudRow(cloudRow)
      return
    }
    // Antiduplikat salinan: tabrakan yang sama bisa berulang di
    // banyak tab/perangkat. Bila baris ber-isi identik dengan versi
    // lokal sudah ada di cloud, pakai baris itu — jangan beranak.
    this.cloudCache = await this.client.listProjects(user.id)
    this.refreshSummaries()
    const existing = this.cloudCache.find((row) =>
      documentsEqual(localState, row.document),
    )
    const title = existing
      ? summarizeCloudProject(existing).title
      : conflictCopyTitle(localState, this.now())
    if (!existing) {
      const copy = await this.client.createProject(user.id, title, localState)
      this.cloudCache = [...this.cloudCache, copy]
      this.refreshSummaries()
    }
    await this.applyCloudRow(cloudRow)
    this.emit({
      status: 'conflict',
      notice: existing
        ? `Perangkat lain mengubah proyek ini saat kamu juga menulis. Versi perangkat ini sudah tersimpan sebagai "${title}", jadi tidak dibuat salinan baru.`
        : `Perangkat lain mengubah proyek ini saat kamu juga menulis. Versi perangkat ini tersimpan sebagai "${title}" dan bisa dibuka dari menu Akun.`,
    })
  }

  private async handleRealtimeRow(row: CloudProject): Promise<void> {
    const user = this.snapshot.user
    if (!user || row.ownerId !== user.id) return
    this.replaceCacheRow(row)
    if (!this.meta || row.id !== this.meta.projectId) return
    if (row.version <= this.meta.version) return // gema dorongan sendiri
    if (this.snapshot.pendingChoice) return
    const localHash = documentHash(this.local.getState())
    if (localHash === this.meta.lastSyncedHash) {
      // Tidak ada perubahan lokal yang belum terdorong: terapkan langsung.
      await this.applyCloudRow(row)
      return
    }
    // Bertabrakan: lokal belum terdorong, cloud sudah berubah.
    try {
      await this.saveConflictCopy(user, row)
    } catch (error) {
      this.emit({
        status: 'error',
        errorMessage: friendlyError(error),
        pendingPush: true,
      })
    }
  }

  /**
   * Membuat baris cloud baru untuk buku lokal aktif yang memang buku
   * baru. Antiduplikat tetap dijaga: daftar ulang dulu, dan dokumen
   * yang identik persis dengan baris yang sudah ada diadopsi, bukan
   * diduplikat. Bedanya dengan createInitialProject: baris lain yang
   * berbeda tidak memicu dialog konflik — buku ini memang terpisah.
   */
  private async createNewProjectFromLocal(
    user: SyncUser,
    localState: ProjectState,
  ): Promise<void> {
    if (!this.client) return
    const localHash = documentHash(localState)
    this.cloudCache = await this.client.listProjects(user.id)
    this.refreshSummaries()
    const identical = this.cloudCache.find((row) =>
      documentsEqual(localState, row.document),
    )
    if (identical) {
      this.markSynced(identical, localHash)
      return
    }
    const row = await this.client.createProject(
      user.id,
      projectTitle(localState),
      localState,
    )
    this.cloudCache = [...this.cloudCache, row]
    this.refreshSummaries()
    this.markSynced(row, localHash)
  }

  /**
   * Siapkan berpindah/membuat buku lokal: dorong perubahan buku yang
   * sedang aktif dulu. Mengembalikan false bila perubahan belum bisa
   * terdorong (mis. offline) — pemanggil membatalkan perpindahan agar
   * tidak ada tulisan yang tertinggal tanpa kaitan cloud-nya.
   */
  async prepareLocalSwitch(): Promise<boolean> {
    if (!this.client || !this.snapshot.user) return true
    if (this.snapshot.pendingChoice) {
      this.emit({
        notice: 'Selesaikan dulu pilihan versi yang sedang menunggu, baru berpindah buku.',
      })
      return false
    }
    if (this.snapshot.pendingPush) {
      await this.flushPush()
      if (this.snapshot.pendingPush) {
        this.emit({
          notice:
            'Perubahan buku ini belum tersinkron, jadi buku belum bisa diganti. Periksa koneksimu lalu coba lagi.',
        })
        return false
      }
    }
    return true
  }

  /**
   * Lepas kaitan cloud sesudah buku baru dibuat/diimpor di rak lokal:
   * dorongan pertama buku ini membuat baris baru, tidak menimpa buku
   * sebelumnya. Tanpa pengguna masuk, ini tidak melakukan apa-apa dan
   * rekonsiliasi masuk berikutnya yang memutuskan.
   */
  detachForNewProject() {
    const user = this.snapshot.user
    if (!this.client || !user) return
    if (this.pushTimer) clearTimeout(this.pushTimer)
    this.setMeta({
      userId: user.id,
      projectId: '',
      version: 0,
      lastSyncedHash: '',
      lastSyncedAt: this.snapshot.lastSyncedAt,
      pendingNewProject: true,
    })
    this.emit({ status: 'synced', pendingPush: false, errorMessage: null })
  }

  /**
   * Tempelkan kembali kaitan cloud sesudah berpindah ke buku lokal
   * lain. Buku tanpa kaitan diperlakukan sebagai buku baru; buku
   * terkait dibandingkan dengan baris cloud-nya — sama berarti
   * tersinkron. Bila hash terakhir tersinkron buku ini diketahui,
   * perbedaan satu sisi bukan konflik: lokal bersih menerima versi
   * cloud yang lebih baru, lokal berubah mendorong ke cloud yang
   * belum bergerak. Hanya perubahan dua sisi (atau hash tidak
   * diketahui, data lama) yang menjadi pilihan pengguna — tidak
   * pernah penimpaan diam-diam atas tulisan yang belum tersinkron.
   */
  async attachLocalProject(
    cloudProjectId: string | null,
    lastSyncedHash?: string | null,
  ): Promise<void> {
    const user = this.snapshot.user
    if (!this.client || !user) return
    if (!cloudProjectId) {
      this.detachForNewProject()
      // Buku lama yang belum pernah tersinkron dan sudah berisi:
      // dorong sebagai baris baru sekarang juga.
      if (!isEmptyProject(this.local.getState())) {
        this.emit({ pendingPush: true, status: 'syncing' })
        this.schedulePush()
      }
      return
    }
    await this.enqueue(async () => {
      if (!this.client) return
      try {
        this.emit({ status: 'syncing', errorMessage: null })
        this.cloudCache = await this.client.listProjects(user.id)
        this.refreshSummaries()
        const row = this.cloudCache.find((item) => item.id === cloudProjectId)
        const localState = this.local.getState()
        if (!row) {
          // Baris cloud-nya sudah terhapus: buku ini menjadi buku baru
          // yang akan diunggah ulang, bukan hilang.
          this.detachForNewProject()
          if (!isEmptyProject(localState)) {
            this.emit({ pendingPush: true })
            await this.pushNow()
          }
          return
        }
        if (documentsEqual(localState, row.document)) {
          this.markSynced(row, documentHash(localState))
          return
        }
        // Kaitan buku ini mungkin basi (barisnya sudah berganti lewat
        // pilihan konflik di tab lain). Bila ada baris lain yang
        // isinya identik dengan buku lokal, itulah barisnya yang
        // sebenarnya: adopsi dan perbaiki kaitan, tanpa dialog dan
        // tanpa baris baru.
        const identical = this.cloudCache.find(
          (item) =>
            item.id !== row.id && documentsEqual(localState, item.document),
        )
        if (identical) {
          this.markSynced(identical, documentHash(localState))
          return
        }
        if (lastSyncedHash && documentHash(localState) === lastSyncedHash) {
          // Lokal persis seperti sinkron terakhir buku ini; yang
          // bergerak hanya cloud (perangkat lain). Terapkan versi
          // cloud tanpa dialog — tidak ada tulisan lokal yang hilang.
          await this.applyCloudRow(row)
          return
        }
        if (lastSyncedHash && documentHash(row.document) === lastSyncedHash) {
          // Cloud persis seperti sinkron terakhir; yang bergerak
          // hanya lokal. Dorong seperti biasa dengan kunci optimistis
          // versi cloud saat ini.
          this.meta = {
            userId: user.id,
            projectId: row.id,
            version: row.version,
            lastSyncedHash,
            lastSyncedAt: this.snapshot.lastSyncedAt,
          }
          this.emit({ activeProjectId: row.id, pendingPush: true })
          await this.pushNow()
          return
        }
        this.meta = {
          userId: user.id,
          projectId: row.id,
          version: row.version,
          lastSyncedHash: documentHash(row.document),
          lastSyncedAt: this.snapshot.lastSyncedAt,
        }
        this.emit({ activeProjectId: row.id })
        this.raiseChoice(localState, row)
      } catch (error) {
        this.emit({
          status: this.isOnline() && !isNetworkError(error) ? 'error' : 'offline',
          errorMessage: friendlyError(error),
          pendingPush: true,
        })
      }
    })
  }

  /** Berpindah ke proyek cloud lain dari daftar sederhana di panel akun. */
  async switchProject(projectId: string): Promise<void> {
    await this.enqueue(async () => {
      const user = this.snapshot.user
      if (!this.client || !user) return
      if (this.meta?.projectId === projectId) return
      if (this.snapshot.pendingChoice) {
        this.emit({
          notice: 'Selesaikan dulu pilihan versi yang sedang menunggu, baru berpindah proyek.',
        })
        return
      }
      if (this.snapshot.pendingPush || !this.meta) {
        await this.pushNow()
        if (this.snapshot.pendingPush) {
          this.emit({
            notice:
              'Perubahan di perangkat ini belum tersinkron, jadi proyek belum bisa diganti. Periksa koneksimu lalu coba lagi.',
          })
          return
        }
      }
      try {
        this.emit({ status: 'syncing', errorMessage: null })
        this.cloudCache = await this.client.listProjects(user.id)
        this.refreshSummaries()
        const row = this.cloudCache.find((item) => item.id === projectId)
        if (!row) {
          this.emit({ status: 'error', errorMessage: 'Proyek itu tidak ditemukan di cloud.' })
          return
        }
        await this.applyCloudRow(row)
      } catch (error) {
        this.emit({
          status: this.isOnline() && !isNetworkError(error) ? 'error' : 'offline',
          errorMessage: friendlyError(error),
        })
      }
    })
  }

  /**
   * Hapus proyek cloud yang tidak aktif di perangkat ini — jalan aman
   * membersihkan duplikat unggahan pertama. Proyek aktif tidak pernah
   * bisa dihapus dari sini (berpindah dulu bila memang itu maunya),
   * dan penghapusan menunggu bila pilihan konflik belum diputuskan,
   * agar baris yang sedang dipertimbangkan tidak hilang di tengah jalan.
   */
  async deleteProject(projectId: string): Promise<void> {
    await this.enqueue(async () => {
      const user = this.snapshot.user
      if (!this.client || !user) return
      if (this.snapshot.pendingChoice) {
        this.emit({
          notice:
            'Selesaikan dulu pilihan versi yang sedang menunggu, baru menghapus proyek cloud.',
        })
        return
      }
      if (
        this.meta?.projectId === projectId ||
        this.snapshot.activeProjectId === projectId
      ) {
        this.emit({
          notice:
            'Proyek yang sedang aktif di perangkat ini tidak bisa dihapus. Berpindah ke proyek lain dulu bila memang ingin menghapusnya.',
        })
        return
      }
      const row = this.cloudCache.find((item) => item.id === projectId)
      const title = row ? summarizeCloudProject(row).title : null
      try {
        await this.client.deleteProject(projectId)
        this.cloudCache = this.cloudCache.filter((item) => item.id !== projectId)
        this.refreshSummaries()
        this.emit({
          notice: title
            ? `Proyek cloud "${title}" sudah terhapus.`
            : 'Proyek cloud itu sudah terhapus.',
          errorMessage: null,
        })
      } catch (error) {
        this.emit({
          status: this.isOnline() && !isNetworkError(error) ? 'error' : 'offline',
          errorMessage: friendlyError(error),
        })
      }
    })
  }

  /**
   * Hapus banyak baris cloud sekaligus (pembersihan salinan identik).
   * Berurutan satu per satu agar kemajuan bisa dilaporkan dan satu
   * kegagalan tidak menggagalkan sisanya; hasil per baris dikembalikan
   * jujur agar yang gagal bisa diulang. Perlindungan sama seperti
   * deleteProject: proyek aktif dan pilihan konflik yang menunggu
   * tidak pernah disentuh.
   */
  async deleteProjects(
    projectIds: string[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<BulkDeleteResult> {
    const result: BulkDeleteResult = { deletedIds: [], failed: [] }
    await this.enqueue(async () => {
      const user = this.snapshot.user
      const total = projectIds.length
      let done = 0
      const report = () => onProgress?.(done, total)
      report()
      for (const projectId of projectIds) {
        const row = this.cloudCache.find((item) => item.id === projectId)
        const title = row
          ? summarizeCloudProject(row).title
          : 'Salinan cloud'
        const fail = (message: string) =>
          result.failed.push({ id: projectId, title, message })
        if (!this.client || !user) {
          fail('Belum masuk akun.')
        } else if (this.snapshot.pendingChoice) {
          fail('Selesaikan dulu pilihan versi yang sedang menunggu.')
        } else if (
          this.meta?.projectId === projectId ||
          this.snapshot.activeProjectId === projectId
        ) {
          fail('Proyek aktif di perangkat ini tidak bisa dihapus.')
        } else {
          try {
            await this.client.deleteProject(projectId)
            this.cloudCache = this.cloudCache.filter(
              (item) => item.id !== projectId,
            )
            this.refreshSummaries()
            result.deletedIds.push(projectId)
          } catch (error) {
            fail(friendlyError(error))
          }
        }
        done += 1
        report()
      }
      if (result.deletedIds.length > 0 || result.failed.length > 0) {
        this.emit({
          notice:
            result.failed.length === 0
              ? `${result.deletedIds.length} salinan cloud identik sudah terhapus.`
              : `${result.deletedIds.length} salinan terhapus, ${result.failed.length} gagal dan tetap ada di daftar untuk diulang.`,
          errorMessage:
            result.failed.length > 0
              ? result.failed[0]!.message
              : null,
        })
      }
    })
    return result
  }
}
