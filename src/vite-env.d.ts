/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL proyek Supabase untuk akun + sinkronisasi V2.0 (opsional). */
  readonly VITE_SUPABASE_URL?: string
  /** Anon/publishable key Supabase — aman di browser, RLS yang menjaga. */
  readonly VITE_SUPABASE_ANON_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
