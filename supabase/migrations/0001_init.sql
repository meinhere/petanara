-- PetaNara V2.0 — akun + sinkronisasi proyek (Supabase / PostgreSQL)
--
-- Jalankan sekali di Supabase Dashboard → SQL Editor → New query → Run.
-- Skema sengaja PostgreSQL biasa (dokumen proyek sebagai JSONB berversi)
-- agar portabel: kelak Laravel bisa membaca tabel yang sama tanpa migrasi
-- data. Keamanan bertumpu pada Row Level Security berbasis pemilik;
-- anon/publishable key aman berada di browser karena RLS yang menjaga,
-- bukan kerahasiaan kuncinya. JANGAN pernah memakai service_role key
-- di frontend.

create extension if not exists pgcrypto;

-- Satu baris = satu proyek novel milik satu pengguna.
-- `document` adalah ProjectState PetaNara utuh (skema v3) sebagai JSONB.
-- `version` naik setiap dorongan sinkronisasi yang berhasil dan dipakai
-- klien sebagai kunci optimistis (update hanya bila version cocok),
-- sehingga dua perangkat yang menulis bersamaan tidak saling menimpa
-- diam-diam.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text,
  document jsonb not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_owner_id_idx
  on public.projects (owner_id, updated_at desc);

-- Riwayat versi: sebelum dokumen ditimpa dorongan baru, salinan dokumen
-- sebelumnya masuk ke sini. Klien membatasi riwayat 50 versi terakhir
-- per proyek (dibersihkan saat menulis versi baru) agar database tier
-- gratis tidak membengkak oleh dokumen ratusan kilobyte.
create table if not exists public.project_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  version integer not null,
  document jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists project_versions_project_idx
  on public.project_versions (project_id, created_at desc);

-- updated_at selalu segar dari server, bukan dari jam perangkat klien.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- Row Level Security: pengguna hanya bisa menyentuh baris miliknya.
alter table public.projects enable row level security;
alter table public.project_versions enable row level security;

drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own"
  on public.projects for select
  using (owner_id = auth.uid());

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own"
  on public.projects for insert
  with check (owner_id = auth.uid());

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own"
  on public.projects for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own"
  on public.projects for delete
  using (owner_id = auth.uid());

drop policy if exists "project_versions_select_own" on public.project_versions;
create policy "project_versions_select_own"
  on public.project_versions for select
  using (owner_id = auth.uid());

drop policy if exists "project_versions_insert_own" on public.project_versions;
create policy "project_versions_insert_own"
  on public.project_versions for insert
  with check (owner_id = auth.uid());

drop policy if exists "project_versions_update_own" on public.project_versions;
create policy "project_versions_update_own"
  on public.project_versions for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "project_versions_delete_own" on public.project_versions;
create policy "project_versions_delete_own"
  on public.project_versions for delete
  using (owner_id = auth.uid());

-- Realtime: perangkat lain menerima perubahan projects tanpa refresh.
-- RLS tetap berlaku untuk event realtime (hanya pemilik yang menerima).
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'projects'
  ) then
    alter publication supabase_realtime add table public.projects;
  end if;
end;
$$;
