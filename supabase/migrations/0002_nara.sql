-- PetaNara V2.1 — kuota kredit Nara in-app
--
-- Jalankan sekali di Supabase Dashboard → SQL Editor → New query → Run,
-- sesudah 0001_init.sql. Panduan lengkap: docs/NARA-SETUP.md.
--
-- Satu baris = pemakaian kredit satu pengguna pada satu tanggal
-- Asia/Jakarta (reset tengah malam WIB: pengalaman pengguna Indonesia;
-- jatah gratis penyedia reset 00.00 UTC, Edge Function menjaga
-- keduanya lewat fallback). Pengguna hanya bisa MEMBACA barisnya;
-- penulisan hanya lewat fungsi security definer di bawah yang hanya
-- boleh dipanggil service_role (Edge Function), jadi kredit tidak
-- bisa dimanipulasi dari browser.

create table if not exists public.nara_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  tanggal date not null,
  kredit_terpakai integer not null default 0 check (kredit_terpakai >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, tanggal)
);

alter table public.nara_usage enable row level security;

drop policy if exists "nara_usage_select_own" on public.nara_usage;
create policy "nara_usage_select_own"
  on public.nara_usage for select
  using (user_id = auth.uid());

-- Potong kredit secara atomik: kembalikan sisa kredit, atau -1 bila
-- jatah hari ini tidak cukup (tidak ada pemotongan sebagian).
create or replace function public.nara_consume_credit(
  p_user_id uuid,
  p_tanggal date,
  p_kredit integer,
  p_batas integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  terpakai integer;
begin
  if p_kredit <= 0 or p_batas <= 0 then
    return -1;
  end if;
  insert into public.nara_usage (user_id, tanggal, kredit_terpakai)
  values (p_user_id, p_tanggal, 0)
  on conflict (user_id, tanggal) do nothing;

  select kredit_terpakai into terpakai
  from public.nara_usage
  where user_id = p_user_id and tanggal = p_tanggal
  for update;

  if terpakai + p_kredit > p_batas then
    return -1;
  end if;

  update public.nara_usage
  set kredit_terpakai = terpakai + p_kredit,
      updated_at = now()
  where user_id = p_user_id and tanggal = p_tanggal;

  return p_batas - (terpakai + p_kredit);
end;
$$;

-- Kembalikan kredit bila semua penyedia gagal menjawab, agar pengguna
-- tidak membayar untuk laporan yang tidak pernah ia terima.
create or replace function public.nara_refund_credit(
  p_user_id uuid,
  p_tanggal date,
  p_kredit integer,
  p_batas integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  terpakai integer;
begin
  update public.nara_usage
  set kredit_terpakai = greatest(0, kredit_terpakai - p_kredit),
      updated_at = now()
  where user_id = p_user_id and tanggal = p_tanggal
  returning kredit_terpakai into terpakai;

  if terpakai is null then
    return p_batas;
  end if;
  return p_batas - terpakai;
end;
$$;

-- Hanya Edge Function (service_role) yang boleh memotong/mengembalikan
-- kredit; anon dan pengguna biasa tidak.
revoke all on function public.nara_consume_credit(uuid, date, integer, integer)
  from public, anon, authenticated;
revoke all on function public.nara_refund_credit(uuid, date, integer, integer)
  from public, anon, authenticated;
grant execute on function public.nara_consume_credit(uuid, date, integer, integer)
  to service_role;
grant execute on function public.nara_refund_credit(uuid, date, integer, integer)
  to service_role;
