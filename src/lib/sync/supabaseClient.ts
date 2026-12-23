import type { ProjectState } from '../types'
import { migrateState } from '../repository'
import type { CloudProject, SyncClient, SyncUser } from './types'

/**
 * Satu-satunya berkas yang mengimpor @supabase/supabase-js. Dimuat
 * dinamis hanya bila env terisi, agar bundle mode tanpa akun tetap
 * seringan V1. Hanya URL proyek + anon/publishable key yang dipakai;
 * keamanan dijaga Row Level Security, bukan kerahasiaan kunci.
 */

interface ProjectRow {
  id: string
  owner_id: string
  title: string | null
  document: unknown
  version: number
  created_at: string
  updated_at: string
}

function toCloudProject(row: ProjectRow): CloudProject {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    // Dokumen cloud divalidasi/dimigrasikan dengan aturan yang sama
    // seperti impor JSON, agar skema lama tidak merusak aplikasi.
    document: migrateState(row.document),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function readSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null
  return { url, anonKey }
}

type SupabaseClientInstance = ReturnType<
  // Skema tabel tidak digenerate; RLS + validasi dokumen menjaga keamanan.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  typeof import('@supabase/supabase-js').createClient<any, any, any>
>

let sharedClient: Promise<SupabaseClientInstance> | null = null
let sharedClientKey = ''

/** Satu instance klien Supabase untuk sinkronisasi + Edge Function Nara. */
export function getSupabaseClient(
  url: string,
  anonKey: string,
): Promise<SupabaseClientInstance> {
  const key = `${url}|${anonKey}`
  if (!sharedClient || sharedClientKey !== key) {
    sharedClientKey = key
    sharedClient = import('@supabase/supabase-js').then(({ createClient }) =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      createClient<any, any, any>(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }),
    )
  }
  return sharedClient
}

export async function createSupabaseSyncClient(
  url: string,
  anonKey: string,
): Promise<SyncClient> {
  const supabase = await getSupabaseClient(url, anonKey)

  const toUser = (user: { id: string; email?: string } | null): SyncUser | null =>
    user ? { id: user.id, email: user.email ?? '' } : null

  return {
    async getCurrentUser() {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      return toUser(data.session?.user ?? null)
    },

    async signIn(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      if (error) throw error
      const user = toUser(data.user)
      if (!user) throw new Error('Masuk gagal. Coba lagi sebentar lagi.')
      return user
    },

    async signUp(email, password) {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      return { needsEmailConfirmation: !data.session }
    },

    async signOut() {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    },

    onAuthChange(callback) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        callback(toUser(session?.user ?? null))
      })
      return () => data.subscription.unsubscribe()
    },

    async listProjects(ownerId) {
      const { data, error } = await supabase
        .from('projects')
        .select('id, owner_id, title, document, version, created_at, updated_at')
        .eq('owner_id', ownerId)
        .order('updated_at', { ascending: false })
      if (error) throw error
      return (data as ProjectRow[]).map(toCloudProject)
    },

    async createProject(ownerId, title, document: ProjectState) {
      const { data, error } = await supabase
        .from('projects')
        .insert({ owner_id: ownerId, title, document, version: 1 })
        .select('id, owner_id, title, document, version, created_at, updated_at')
        .single()
      if (error) throw error
      return toCloudProject(data as ProjectRow)
    },

    async updateProject(id, expectedVersion, title, document: ProjectState) {
      const { data, error } = await supabase
        .from('projects')
        .update({ title, document, version: expectedVersion + 1 })
        .eq('id', id)
        .eq('version', expectedVersion)
        .select('id, owner_id, title, document, version, created_at, updated_at')
        .maybeSingle()
      if (error) throw error
      return data ? toCloudProject(data as ProjectRow) : null
    },

    async deleteProject(id) {
      // RLS projects_delete_own membatasi ke baris milik pengguna;
      // project_versions ikut terhapus lewat on delete cascade.
      const { error } = await supabase.from('projects').delete().eq('id', id)
      if (error) throw error
    },

    async insertVersion(projectId, ownerId, version, document: ProjectState) {
      const { error } = await supabase.from('project_versions').insert({
        project_id: projectId,
        owner_id: ownerId,
        version,
        document,
      })
      if (error) throw error
    },

    async pruneVersions(projectId, keep) {
      const { data, error } = await supabase
        .from('project_versions')
        .select('id')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .range(keep, keep + 999)
      if (error) throw error
      const staleIds = (data as { id: string }[]).map((row) => row.id)
      if (staleIds.length === 0) return
      const { error: deleteError } = await supabase
        .from('project_versions')
        .delete()
        .in('id', staleIds)
      if (deleteError) throw deleteError
    },

    subscribeProjects(ownerId, callback) {
      const channel = supabase
        .channel(`petanara-projects-${ownerId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'projects',
            filter: `owner_id=eq.${ownerId}`,
          },
          (payload) => {
            const row = payload.new as Partial<ProjectRow>
            if (!row.id || !row.document) return
            try {
              callback(toCloudProject(row as ProjectRow))
            } catch {
              // Dokumen tidak valid dari realtime diabaikan; rekonsiliasi
              // berikutnya mengambil keadaan server yang sebenarnya.
            }
          },
        )
        .subscribe()
      return () => {
        void supabase.removeChannel(channel)
      }
    },
  }
}

/**
 * Panggil Edge Function "nara" dengan sesi pengguna yang sedang masuk.
 * Kunci penyedia AI tidak pernah ada di frontend — hanya di secret
 * Edge Function. Mengembalikan { data, error } apa adanya dari
 * supabase-js agar pemanggil bisa membedakan kuota habis vs gangguan.
 */
export async function invokeNaraFunction(
  payload: unknown,
): Promise<{ data: unknown; error: unknown }> {
  const env = readSupabaseEnv()
  if (!env) return { data: null, error: new Error('supabase-belum-dikonfigurasi') }
  const supabase = await getSupabaseClient(env.url, env.anonKey)
  const { data, error } = await supabase.functions.invoke('nara', {
    body: payload as Record<string, unknown>,
  })
  return { data, error }
}
