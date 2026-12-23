import type { ProjectState } from '../types'

/**
 * Kontrak modul sinkronisasi. Seluruh kode Supabase terisolasi di
 * src/lib/sync/ — komponen hanya mengenal tipe-tipe ini dan store
 * sinkronisasi, tidak pernah mengimpor @supabase/supabase-js langsung.
 */

export interface SyncUser {
  id: string
  email: string
}

/** Satu baris tabel `projects` di cloud. */
export interface CloudProject {
  id: string
  ownerId: string
  title: string | null
  document: ProjectState
  version: number
  createdAt: string
  updatedAt: string
}

export type SyncStatus =
  | 'disabled' // env Supabase kosong: fitur akun nonaktif, aplikasi seperti V1
  | 'signed-out'
  | 'syncing'
  | 'synced'
  | 'offline' // perubahan antre di perangkat, terdorong saat online lagi
  | 'conflict' // ada pilihan konflik / salinan konflik yang perlu diketahui pengguna
  | 'error'

/** Ringkasan pembeda untuk dialog pilihan konflik dan daftar proyek. */
export interface ProjectSummary {
  title: string
  wordCount: number
  completedStages: number
  updatedAt: string | null
}

export interface CloudProjectSummary extends ProjectSummary {
  id: string
  version: number
  /** Sidik jari isi dokumen; baris ber-hash sama adalah duplikat identik. */
  documentHash: string
}

/** Pilihan yang menunggu keputusan pengguna; tidak ada yang ditimpa sebelum dipilih. */
export interface PendingChoice {
  local: ProjectSummary
  cloud: CloudProjectSummary
}

export interface SyncSnapshot {
  status: SyncStatus
  user: SyncUser | null
  /** Waktu sinkronisasi berhasil terakhir (ISO 8601). */
  lastSyncedAt: string | null
  /** Ada perubahan lokal yang belum terdorong ke cloud. */
  pendingPush: boolean
  pendingChoice: PendingChoice | null
  /** Pemberitahuan jujur, mis. salinan konflik dibuat. Ditutup pengguna. */
  notice: string | null
  errorMessage: string | null
  /** Daftar proyek cloud (untuk berpindah bila > 1). */
  projects: CloudProjectSummary[]
  activeProjectId: string | null
}

export type ConflictChoice = 'cloud' | 'local' | 'both'

export interface SignUpResult {
  /** True bila Supabase meminta konfirmasi email sebelum bisa masuk. */
  needsEmailConfirmation: boolean
}

/**
 * Klien cloud yang dibutuhkan mesin sinkronisasi. Implementasi nyata
 * membungkus @supabase/supabase-js (supabaseClient.ts); test memakai mock
 * dengan kontrak yang sama persis.
 */
export interface SyncClient {
  getCurrentUser(): Promise<SyncUser | null>
  signIn(email: string, password: string): Promise<SyncUser>
  signUp(email: string, password: string): Promise<SignUpResult>
  signOut(): Promise<void>
  onAuthChange(callback: (user: SyncUser | null) => void): () => void
  listProjects(ownerId: string): Promise<CloudProject[]>
  createProject(
    ownerId: string,
    title: string,
    document: ProjectState,
  ): Promise<CloudProject>
  /**
   * Update optimistis: hanya berhasil bila version di server masih sama
   * dengan expectedVersion. Mengembalikan null bila version sudah berubah
   * (perangkat lain mendorong lebih dulu) — pemanggil menangani konflik.
   */
  updateProject(
    id: string,
    expectedVersion: number,
    title: string,
    document: ProjectState,
  ): Promise<CloudProject | null>
  /**
   * Hapus satu baris proyek cloud milik pengguna. RLS delete-own menjaga
   * hanya pemilik yang bisa; riwayat versinya ikut terhapus lewat
   * cascade di skema. Mesin menolak menghapus proyek aktif perangkat ini.
   */
  deleteProject(id: string): Promise<void>
  insertVersion(
    projectId: string,
    ownerId: string,
    version: number,
    document: ProjectState,
  ): Promise<void>
  /** Sisakan `keep` versi riwayat terbaru per proyek, hapus sisanya. */
  pruneVersions(projectId: string, keep: number): Promise<void>
  /** Langganan perubahan baris projects milik pengguna (Realtime). */
  subscribeProjects(
    ownerId: string,
    callback: (project: CloudProject) => void,
  ): () => void
}

/** Jembatan ke penyimpanan lokal aplikasi (store + IndexedDB). */
export interface LocalProjectAdapter {
  getState(): ProjectState
  /**
   * Terapkan dokumen dari cloud ke perangkat ini (tersimpan lokal juga).
   * cloudProjectId menandai baris asal dokumen agar rak buku lokal
   * menaruhnya di buku yang benar, bukan menimpa buku aktif lain.
   */
  applyState(state: ProjectState, cloudProjectId?: string): Promise<void>
  /**
   * Tempelkan buku lokal yang isinya cocok dengan documentHash ke
   * baris cloud ini (rak buku). Hash dipakai agar penempelan async
   * yang mendarat sesudah pengguna berpindah buku tidak menempel ke
   * buku yang salah.
   */
  linkCloudProject?(cloudProjectId: string, documentHash?: string): Promise<void>
}

/** Meta sinkronisasi per perangkat: proyek cloud mana yang menempel di sini. */
export interface SyncMeta {
  userId: string
  projectId: string
  version: number
  /** Hash dokumen terakhir yang diketahui sama antara lokal dan cloud. */
  lastSyncedHash: string
  lastSyncedAt: string | null
  /**
   * Buku lokal aktif adalah buku baru yang belum punya baris cloud:
   * dorongan pertamanya harus membuat baris baru, bukan menimpa baris
   * buku sebelumnya dan bukan memicu dialog konflik antiduplikat.
   * Saat flag ini hidup, projectId kosong.
   */
  pendingNewProject?: boolean
}

export interface SyncMetaStorage {
  load(): SyncMeta | null
  save(meta: SyncMeta | null): void
}
