# Panduan Setup Supabase — PetaNara V2.0 (Akun + Sinkronisasi)

Panduan ini untuk Sabil: membuat proyek Supabase, menjalankan migrasi SQL,
dan menghubungkannya ke PetaNara lokal + Vercel. Semua tombol final
(buat proyek, kata sandi database, simpan environment variable) ditekan
Sabil sendiri — panduan ini hanya urutan langkahnya.

Hasil akhir: progres di laptop bisa dilanjutkan di HP (dan sebaliknya)
tanpa impor/ekspor. Tanpa langkah-langkah ini, PetaNara tetap berjalan
local-first seperti V1 dan tombol akun tidak tampil.

## 1. Buat proyek Supabase

1. Buka [supabase.com](https://supabase.com) dan masuk (atau daftar).
2. **New project**:
   - **Name**: `petanara`
   - **Database password**: buat kata sandi kuat dan simpan di tempat
     amanmu (password manager). Kata sandi ini hanya untuk akses database
     langsung — aplikasi tidak memakainya.
   - **Region**: **Southeast Asia (Singapore)** — paling dekat dari
     Indonesia, sinkronisasi terasa ringan.
   - **Plan**: Free.
3. Klik **Create new project** dan tunggu sampai proyek siap (±1–2 menit).

Catatan tier gratis: proyek di-pause setelah ±1 minggu tanpa aktivitas
dan harus dibangunkan manual dari dashboard. Selama kamu menulis rutin
itu tidak terjadi, dan data tidak hilang saat pause.

## 2. Jalankan migrasi SQL

1. Di dashboard proyek, buka **SQL Editor** → **New query**.
2. Salin seluruh isi berkas
   [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql)
   dari repo ini dan tempel ke editor.
3. Klik **Run**. Hasil yang benar: `Success. No rows returned`.
4. Periksa **Table Editor**: tabel `projects` dan `project_versions`
   sudah ada, keduanya dengan Row Level Security aktif (ikon gembok/RLS).
5. Periksa **Database → Replication** (atau **Realtime**): tabel
   `projects` masuk publikasi `supabase_realtime`. Migrasi sudah
   mengaktifkannya; langkah ini hanya memastikan.

Migrasi aman dijalankan ulang bila perlu (memakai `if not exists` dan
policy dibuat ulang), tetapi sekali saja cukup.

## 3. Ambil URL + anon key

1. Buka **Project Settings → API** (di dashboard baru: **Settings → API Keys**).
2. Catat dua nilai:
   - **Project URL** — bentuknya `https://<ref>.supabase.co`
   - **anon / publishable key** — kunci publik untuk browser.
3. **Jangan pernah** menyalin `service_role` / secret key ke frontend,
   `.env`, Vercel, atau chat. Kunci itu melewati semua keamanan baris.
   Anon key aman di browser karena Row Level Security yang menjaga data:
   pengguna hanya bisa menyentuh proyek miliknya sendiri.

## 4. Pengaturan auth

1. Buka **Authentication → Sign In / Providers → Email**: pastikan
   provider Email aktif.
2. **Confirm email**: untuk pemakaianmu sendiri, boleh dimatikan agar
   daftar langsung bisa masuk tanpa membuka tautan email. Bila kelak
   dibuka untuk pengguna lain, nyalakan kembali agar email terverifikasi.
   Aplikasi menangani kedua keadaan: bila konfirmasi aktif, setelah
   daftar aplikasi memintamu membuka tautan di email lalu masuk.
3. **Authentication → URL Configuration**:
   - **Site URL**: `https://petanara.vercel.app`
   - **Redirect URLs**: tambahkan `https://petanara.vercel.app/**` dan
     untuk pengembangan lokal `http://localhost:5173/**` (sesuaikan port
     Vite-mu bila berbeda).

## 5. Isi environment variable

### Lokal (pengembangan)

Salin `.env.example` menjadi `.env` di akar repo (berkas `.env` sudah
diabaikan Git, tidak akan ter-commit):

```bash
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon/publishable key>
```

Lalu jalankan ulang `npm run dev`. Tombol **Masuk** muncul di topbar.

### Vercel (situs live)

1. Buka proyek PetaNara di Vercel → **Settings → Environment Variables**.
2. Tambahkan dua variabel yang sama persis:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Berlaku untuk **Production** (dan Preview bila mau).
4. **Redeploy** deployment terakhir agar variabel terbaca build baru
   (variabel Vite ditanam saat build, bukan saat runtime).

## 6. Verifikasi dua perangkat (uji nyata pertama)

Urutan ini melindungi proyek laptopmu (7/8 tahap, 5.802 kata) — lakukan
persis berurutan:

1. **Di laptop dulu.** Buka petanara.vercel.app, pastikan proyekmu utuh
   (7 dari 8 tahap). Ekspor JSON sekali sebagai backup sebelum mulai.
2. Klik **Masuk** di topbar → **Belum punya akun? Daftar** → daftar
   dengan email + kata sandi. Bila diminta konfirmasi email, buka tautan
   di email lalu masuk.
3. Setelah masuk, status di panel akun harus menjadi **Tersinkron**
   beserta jamnya. Itu berarti proyek laptopmu sudah terunggah sebagai
   proyek cloud milikmu — tidak ada yang ditimpa.
4. **Di HP.** Buka petanara.vercel.app, masuk dengan akun yang sama.
   Proyek cloud terunduh otomatis: kamu harus melihat 7 dari 8 tahap dan
   naskah yang sama, tanpa impor apa pun.
5. Uji bolak-balik: ubah satu kalimat di HP, tunggu status
   **Tersinkron**, lalu lihat laptop — perubahan muncul sendiri
   (realtime) atau setelah memuat ulang.
6. Uji offline: matikan data/Wi-Fi di HP, tulis beberapa kata (status
   **Offline — perubahan tersimpan di perangkat**), nyalakan lagi —
   status kembali **Tersinkron** tanpa kamu menekan apa pun.

Bila di langkah 4 HP ternyata masih menyimpan proyek lama yang berbeda,
aplikasi **tidak menimpa diam-diam**: muncul dialog pilihan berisi
ringkasan kedua versi (judul, jumlah kata, progres tahap, waktu ubah)
dengan pilihan simpan keduanya / pakai versi cloud / pakai versi
perangkat ini. Pilihan paling aman selalu **Simpan keduanya**.

## 7. Keamanan dan data — yang perlu diketahui

- Naskahmu tersimpan sebagai dokumen JSONB di tabel `projects`, hanya
  bisa dibaca/ditulis akun pemiliknya (RLS `owner_id = auth.uid()`).
- Setiap dorongan sinkronisasi menyimpan salinan versi sebelumnya ke
  `project_versions` (dibatasi 50 versi terakhir per proyek), jadi
  naskah bisa dikembalikan dari riwayat bila terjadi kesalahan.
- Tabrakan dua perangkat yang menulis bersamaan tidak menghilangkan
  data: versi yang kalah disimpan sebagai proyek
  `… (salinan konflik <tanggal>)` dan kamu diberi tahu di aplikasi.
- Ekspor/impor JSON tetap berfungsi penuh sebagai backup milikmu.
  Kebiasaan ekspor berkala tetap disarankan: tier gratis Supabase tidak
  menyediakan backup database yang bisa kamu unduh sendiri.
- Keluar dari akun tidak menghapus proyek di perangkat.
- Menghapus akun/proyek dari dashboard Supabase bersifat permanen;
  ekspor JSON dulu bila suatu saat ingin melakukannya.
