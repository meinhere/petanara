# Panduan Memasang Nara In-App

Nara in-app memakai model AI **gratis**: Cloudflare Workers AI sebagai
utama dan Groq sebagai cadangan. Keduanya dipilih karena prompt tidak
dipakai melatih model — naskahmu tidak menjadi bahan latih. Kuota:
**150 kredit per pengguna per hari** (fase pengguna tunggal; turunkan saat pengguna bertambah) (tanya bebas 1, analisis bab 3,
analisis mendalam 5), reset tengah malam WIB.

Kunci API hanya disimpan sebagai **secret Edge Function** di Supabase.
Jangan pernah menaruhnya di frontend, repo, atau chat.

## 1. Akun Cloudflare + API token Workers AI (gratis, tanpa kartu)

1. Daftar di https://dash.cloudflare.com/sign-up (email + kata sandi).
2. Di dashboard, catat **Account ID**: halaman utama akun menampilkan
   Account ID di sisi kanan (atau Workers & Pages → ringkasan akun).
3. Buat token dari halaman **Workers AI → Use REST API → Create a
   Workers AI API Token** (izin terisi otomatis **Workers AI Read +
   Edit** — keduanya perlu untuk menjalankan model lewat REST).
   Bila membuat manual lewat **My Profile → API Tokens**, beri izin
   **Account → Workers AI → Read** dan **Account → Workers AI →
   Edit**. Salin tokennya — hanya ditampilkan sekali.

## 2. (Opsional, cadangan) Akun Groq + API key

1. Daftar di https://console.groq.com.
2. **API Keys → Create API Key**, salin kuncinya.
3. Tanpa Groq pun Nara jalan; Groq hanya dipakai bila jatah gratis
   Cloudflare hari itu habis atau gangguannya.

## 3. Jalankan migrasi kuota di Supabase

1. Buka proyek Supabase PetaNara → **SQL Editor → New query**.
2. Tempel seluruh isi `supabase/migrations/0002_nara.sql`, klik **Run**.
3. Ini membuat tabel `nara_usage` + fungsi potong/kembalikan kredit.
   Aman dijalankan ulang.

## 4. Deploy Edge Function `nara`

Pilih salah satu:

**Lewat dashboard (tanpa CLI):**

1. Supabase Dashboard → **Edge Functions → Deploy a new function**
   (atau **Create function**), beri nama persis `nara`.
2. Hapus isi editor, tempel seluruh isi
   `supabase/functions/nara/index.ts`, lalu **Deploy**.

**Lewat CLI (bila Supabase CLI terpasang):**

```bash
supabase functions deploy nara --project-ref <project-ref>
```

## 5. Isi secret Edge Function

Supabase Dashboard → **Edge Functions → nara → Secrets** (atau
**Project Settings → Edge Functions → Secrets**), tambahkan:

| Nama secret | Isi |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | Account ID Cloudflare dari langkah 1 |
| `CLOUDFLARE_API_TOKEN` | Token Workers AI dari langkah 1 |
| `GROQ_API_KEY` | API key Groq dari langkah 2 (opsional) |

Opsional, hanya bila model katalog berubah:
`NARA_MODEL_DAILY` (bawaan `@cf/google/gemma-4-26b-a4b-it`),
`NARA_MODEL_HEAVY` (bawaan `@cf/aisingapore/gemma-sea-lion-v4-27b-it`),
`GROQ_MODEL` (bawaan `openai/gpt-oss-120b`).

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY`
disediakan otomatis oleh Supabase — tidak perlu diisi.

## 6. Uji

1. Buka https://petanara.vercel.app, masuk dengan akunmu.
2. Buka tahap mana pun → tombol **Nara** di tepi kanan layar → **Uji tahap ini**
   (1 kredit). Laporan terstruktur muncul dan kredit tersisa tampil.
3. Di editor, tombol **Nara** di tepi kanan layar → **Analisis bab**
   (3 kredit). Usulan fakta bisa kamu Terima (masuk Peta Cerita)
   atau Tolak.
4. Bila muncul pesan "belum selesai dipasang", periksa: migrasi
   0002 sudah Run, fungsi bernama persis `nara`, dan secret terisi
   tanpa spasi. Bila "kuota habis", jatah gratis penyedia hari itu
   memang habis — salin-prompt tetap bisa dipakai.
5. Bila penyedia gagal, panel menampilkan baris kecil
   **Diagnostik:** berisi penyedia, model, status HTTP/kode error,
   atau alasan format (mis. "Cloudflare HTTP 401 · kode 10000",
   "Cloudflare: jawaban bukan JSON", "timeout"). Baris itu aman
   dilaporkan apa adanya — tidak memuat kunci atau naskah. Arti
   cepat: HTTP 401/403 = token/account ID/izin token; HTTP 429 =
   jatah gratis penyedia habis; jawaban bukan JSON/laporan tidak
   valid = model menjawab di luar format (satu percobaan perbaikan
   otomatis sudah dilakukan); timeout = penyedia lambat.
   `FunctionsFetchError` = permintaan tidak sampai ke Edge Function
   (jaringan/CORS/preflight ditolak platform, sesi kedaluwarsa, atau
   fungsi tidak ditemukan) — log fungsi akan kosong; periksa nama
   fungsi persis `nara`, status deploy, dan bahwa kamu masih masuk
   akun. `FunctionsHttpError · HTTP 500 · badan respons bukan JSON`
   = fungsi/platform gagal sebelum mengembalikan JSON kita.
   `Edge Function error: …` = error tak terduga di dalam fungsi,
   tercatat juga di log.

## Catatan jujur

- Jatah gratis Cloudflare (10.000 neuron/hari) reset 00.00 UTC
  (07.00 WIB); kredit PetaNara reset tengah malam WIB. Keduanya
  dijaga: bila penyedia habis, Groq mengambil alih, lalu Nara
  menjawab jujur dan salin-prompt menjadi jalan keluar.
- Konteks yang dikirim hanya ringkasan proyek + Peta Cerita + bab
  aktif, dan hanya saat kamu menekan aksi. Tidak ada pengiriman
  otomatis.
- Model gratis bisa berubah/hilang dari katalog; ganti lewat secret
  `NARA_MODEL_*` tanpa mengubah kode.
