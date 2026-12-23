# PetaNara

**Delapan tahap menulis novel fiksi, dipetakan sebagai pulau fantasi 3D yang bisa dijelajahi.**

Setiap lokasi di pulau adalah satu tahap membuat novel — premis, dunia, karakter, plot, scene, drafting, revisi, terbit — lengkap dengan pertanyaan terpandu, contoh, dan checklist. Sesudah 8/8, pulau yang sama menjadi rutinitas serial per bab; editor naskah dan Peta Cerita menjaga kontinuitas, dan mentor **Nara** menganalisis pekerjaanmu di dalam aplikasi tanpa pernah menyentuh naskahmu.

**[Buka PetaNara](https://petanara.vercel.app/)** · **[Panduan Supabase](docs/SUPABASE-SETUP.md)** · **[Panduan Nara](docs/NARA-SETUP.md)**

![Status: live](https://img.shields.io/badge/status-live-brightgreen)
![Local-first](https://img.shields.io/badge/local--first-IndexedDB-blue)
![Bahasa Indonesia](https://img.shields.io/badge/bahasa-Indonesia-red)
![Akun opsional](https://img.shields.io/badge/akun-opsional-lightgrey)
[![Lisensi: MIT](https://img.shields.io/badge/lisensi-MIT-yellow)](LICENSE)

Untuk penulis novel fiksi berbahasa Indonesia, dari pemula yang baru punya premis sampai penulis serial yang menerbitkan bab demi bab. Tiga prinsipnya: **local-first** — berfungsi penuh tanpa akun, data tinggal di perangkatmu; **Nara mentor, bukan ghostwriter** — ia memberi laporan, bukti, dan saran; **naskah tidak pernah diubah otomatis** — setiap kata adalah kata yang kamu tulis atau setujui.

| Tangkapan layar | Menunjukkan |
|---|---|
| ![Pulau fantasi 3D PetaNara dengan delapan lokasi tahap dan jalur progress emas](docs/images/pulau-3d.png) | **Pulau 3D** — delapan lokasi tahap, jalur emas progres, lingkaran rutinitas serial sesudah 8/8 |
| ![Editor naskah PetaNara dengan panel bab di kiri dan teks bab di tengah](docs/images/editor-naskah.png) | **Editor naskah** — panel bab, referensi premis dan Peta Cerita, autosave dan hitung kata |
| ![Graph Peta Cerita dengan simpul tokoh, tempat, faksi, tujuan, dan halangan bergaris label](docs/images/peta-cerita.png) | **Peta Cerita** — graph kontinuitas dengan kartu profil tokoh yang terbuka |
| ![Panel Nara in-app berisi laporan analisis bab dan usulan fakta Terima atau Tolak](docs/images/nara-in-app.png) | **Nara in-app** — laporan temuan, bukti, saran, dan usulan fakta yang kamu putuskan |
| ![Rak buku 3D PetaNara dengan buku aktif tertarik keluar dan cincin emas](docs/images/rak-buku-3d.png) | **Rak buku 3D** — buku aktif tertarik keluar; sampul tiga sisi dan penampil buku 3D |

## Highlights

| | |
|---|---|
| **8 tahap di pulau 3D** — pulau prosedural dengan 8 node tahap, jalur progress emas, kamera terbang, kehidupan ambient, mode 2D dan Atlas Malam, sampai perayaan 8/8. | **Editor & mode serial** — editor TipTap layar penuh (autosave, hitung kata, mode fokus; di HP tab Editor \| Bab \| Referensi), lalu rutinitas per bab Scene → Draft → Revisi → Terbit. |
| **Peta Cerita** — graph Tokoh / Tempat / Faksi / Tujuan / Halangan bergaris label, kartu profil, pemilih simpul cari + filter, dan Rapikan peta. | **Nara in-app** — analisis bab, cek konsistensi Peta Cerita, uji hook, analisis mendalam, tanya bebas; usulan fakta masuk hanya sesudah kamu menekan Terima. |
| **Rak buku multi-proyek** — beberapa buku satu rak, rak 3D, sampul depan/belakang/punggung, penampil buku 3D. | **Sinkron local-first** — akun Supabase opsional untuk lanjut laptop ↔ HP tanpa impor/ekspor: RLS khusus pemilik, riwayat 50 versi, dialog konflik, antiduplikat. |
| **Ekspor lengkap** — PDF, EPUB 3, DOCX, Markdown, teks, HTML mandiri, JSON, plus pembaca `#baca` berhalaman. | **Ritme menulis** — target harian, streak, kalender 30 hari, progres bulan, pengingat backup JSON yang bisa ditunda/disembunyikan hari ini. |

## Getting Started

Memakai PetaNara cukup browser modern: buka **[petanara.vercel.app](https://petanara.vercel.app/)**, tanpa memasang apa pun dan tanpa wajib akun; data tersimpan di IndexedDB perangkatmu (ekspor JSON berkala disarankan sebagai backup). Mengembangkan dari source butuh Node.js 20+ dan npm:

```bash
npm install
npm run dev        # server pengembangan
npm run build      # build produksi ke dist/
npm run preview    # pratinjau build produksi
```

Sinkron dan Nara opsional: salin [`.env.example`](.env.example) menjadi `.env`, isi `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`, lalu ikuti [`docs/SUPABASE-SETUP.md`](docs/SUPABASE-SETUP.md) (proyek Supabase + migrasi `0001_init.sql`) dan [`docs/NARA-SETUP.md`](docs/NARA-SETUP.md) (migrasi kuota `0002_nara.sql`, deploy Edge Function, secret token model). Bila env kosong, tombol akun tidak tampil dan aplikasi berjalan lokal penuh.

> Jangan menaruh secret apa pun di variabel `VITE_*` atau kode frontend — semua nilai frontend dapat dibaca pengunjung. Di frontend hanya URL proyek dan anon/publishable key; `service_role` key dan token model tinggal sebagai secret di dashboard Supabase, tidak pernah di repo.

## Usage

Alur pertama kali, dari premis sampai terbit:

1. **Buka pulau** — lokasi tahap berikutnya yang menyala adalah langkahmu; jalur emas menunjukkan progres. Mode 2D tersedia bila 3D terasa berat.
2. **Selesaikan 8 tahap** — Dermaga Premis, Gunung Dunia, Kota Karakter, Menara Plot, Hutan Scene, Perpustakaan Draft, Cermin Revisi, Gerbang Terbit. Tiap tahap punya pertanyaan terpandu, contoh, dan checklist penyelesaian yang jelas.
3. **Tulis di editor** — bab mengikuti outline, scene menjadi bagian naskah, autosave dan hitung kata per bab; panel bab menggulir ke bab aktif dan muat pertama langsung menuju bab terakhir. Sesudah 8/8, mode serial mengelola bab berikutnya (status, target kata, checklist revisi ringkas), dan rak buku menampung proyek lain tanpa menimpa yang lama.
4. **Jaga kontinuitas di Peta Cerita** (`#peta-cerita`) — seret simpul, seret titik emas atau "Hubungkan ke…" untuk menghubungkan, ketuk kartu untuk profil, saring/cari, **Rapikan peta** bila berantakan. Simpul dari tahap Dunia/Karakter tertaut ke sumbernya; panel Referensi editor menampilkan simpul relevan scene aktif.
5. **Minta Nara menganalisis** — ikon melayang di tepi kanan: *Uji tahap ini*, *Apa yang kurang*, *Tantang keputusanku* di panel tahap; *Analisis bab*, *Cek konsistensi Peta Cerita*, *Uji hook pembuka*, *Analisis mendalam* di editor; tanya bebas selalu ada. Hasilnya kartu temuan + bukti + saran; usulan fakta kamu **Terima**/**Tolak**. Prompt siap salin tetap jadi fallback.
6. **Ekspor & baca** — di Gerbang Terbit: PDF (cetak), EPUB 3, DOCX, Markdown, teks, HTML mandiri, JSON. Rute `#baca` membuka pembaca berhalaman (daftar isi, halaman x/total, zoom, fit, rotate).

## Deployment

- **Frontend (Vercel):** repo `meinhere/petanara` ter-deploy otomatis setiap push ke `main` ke [petanara.vercel.app](https://petanara.vercel.app/); build `npm run build`, output `dist`, rute SPA di-rewrite ke `/index.html`.
- **Env opsional:** `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` di Vercel bila sinkron/Nara dipakai; tanpa keduanya aplikasi tetap live local-first.
- **Backend opsional (manual):** migrasi dan Edge Function `supabase/functions/nara` dipasang pemilik lewat dashboard Supabase mengikuti kedua panduan setup; secret token model hanya di dashboard.

## Built Using

- [Vite](https://vite.dev/) + [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) (strict) + [Tailwind CSS 4](https://tailwindcss.com/) — kerangka aplikasi dan gaya
- [three.js](https://threejs.org/) + [React Three Fiber](https://r3f.docs.pmnd.rs/) + [drei](https://github.com/pmndrs/drei) — pulau 3D, rak dan buku 3D (chunk lazy, tidak dimuat di editor)
- [TipTap 3](https://tiptap.dev/) — editor naskah; [Zustand](https://zustand.docs.pmnd.rs/) — state; [idb](https://github.com/jakearchibald/idb) — IndexedDB
- [Supabase](https://supabase.com/) — akun, sinkronisasi (RLS), Edge Function Nara (opsional)
- [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) + [Groq](https://groq.com/) — model gratis Nara (utama + cadangan)
- [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/) + [Playwright](https://playwright.dev/) — unit, komponen, E2E desktop + mobile

Versi persis terkunci di `package-lock.json`.

## Known limitations

- **Model Nara gratis, fase pengguna tunggal.** Cloudflare Workers AI (Gemma 4 harian, Gemma-SEA-LION berat) + Groq `gpt-oss-120b` cadangan, kuota **150 kredit/pengguna/hari** (tanya bebas 1, analisis 3, mendalam 5; reset tengah malam WIB; kredit kembali bila kedua penyedia gagal). Belum teruji untuk banyak pengguna.
- **EPUB/DOCX belum teruji di semua aplikasi pembaca.** Ditulis manual (ZIP store-only, tanpa dependensi baru) dan lolos tes struktur.
- **Sinkron dan Nara butuh proyek Supabase sendiri.** Tidak ada backend bersama; tiap pemasangan memakai proyek dan token milik pemasangnya.
- **Data lokal bisa hilang.** Tanpa akun, proyek hanya di IndexedDB browser; membersihkan penyimpanan tanpa backup JSON berarti kehilangan data.

## Architecture

```mermaid
flowchart TD
    Pulau["Pulau 3D & panel 8 tahap"] --> Store["Store Zustand"]
    Editor["Editor naskah & mode serial"] --> Store
    Peta["Peta Cerita (graph)"] --> Store
    Store --> IDB[("IndexedDB — dokumen skema v7")]
    Store -. "sinkron opsional, bila masuk akun" .-> Supa[("Supabase: projects + project_versions, RLS pemilik")]
    Nara["Panel Nara in-app"] --> Edge["Edge Function supabase/functions/nara"]
    Edge --> CF["Cloudflare Workers AI (utama)"]
    Edge -. "cadangan" .-> Groq["Groq gpt-oss-120b"]
    Nara -. "usulan fakta Terima/Tolak" .-> Peta
```

SPA local-first: satu dokumen proyek (skema v7, migrasi deterministik v1–v6 yang menjaga naskah) di store Zustand, disimpan ke IndexedDB; chunk 3D dan editor terpisah agar layar menulis tidak menanggung three.js. Sinkron adalah lapisan opsional di atas dokumen yang sama (penguncian versi optimistis, riwayat 50 versi, dialog konflik, antrean offline, antiduplikat), aktif hanya bila env Supabase diatur. Nara lewat Edge Function Deno yang memeriksa kuota lalu memanggil penyedia model; jawabannya kartu laporan terstruktur, tidak pernah suntingan naskah.

### Inside the code

| Folder | Tujuan |
|---|---|
| `src/features/journey-map/` + `stage-wizard/` | Scene R3F pulau, node tahap, kamera, daftar 2D; kurikulum 8 tahap dan checklist |
| `src/features/manuscript/` + `serial/` + `rhythm/` | Editor TipTap, bab & scene; mode serial pascaterbit; ritme menulis |
| `src/features/story-graph/` + `mentor/` | Peta Cerita (kanvas, kartu, pemilih simpul); panel Nara dan prompt siap salin |
| `src/features/bookshelf3d/` + `publish/` | Rak/buku 3D; ekspor dan halaman baca/cetak (`story-bible/` masih placeholder) |
| `src/lib/` + `src/lib/sync/` | Skema v7, repository IndexedDB, store, logika graph/serial/sampul/backup, klien Nara, ZIP store-only; mesin sinkron Supabase |
| `src/app/` + `components/` + `styles/` | Kerangka aplikasi; rak buku, panel akun, banner backup, ikon; design tokens |
| `supabase/` | `migrations/` (`0001_init.sql`, `0002_nara.sql`) dan `functions/nara/` (Edge Function) |
| `tests/` + `e2e/` + `docs/` | Unit/komponen Vitest; Playwright desktop + mobile; spesifikasi dan panduan |

## Verification

```bash
npm run test       # unit & komponen Vitest
npm run typecheck  # TypeScript tanpa emit
npm run lint       # ESLint
npm run build      # build produksi ke dist/
npm run test:e2e   # Playwright desktop + mobile (butuh build dulu)
```

Suite mencakup kurikulum tahap, editor, Peta Cerita, serial dan rak buku, ritme, ekspor, migrasi skema, mesin sinkron, panel akun, serta logika/panel/Edge Function Nara; E2E menjalankan alur emas 8 tahap, panel bab, Peta Cerita, rak/serial/sampul 3D, dan Nara dengan Edge Function dimock. Tanpa browser Playwright terunduh, arahkan `PLAYWRIGHT_CHROMIUM_PATH` ke biner Chromium yang tersedia.

## Status

Per 23 Desember 2026; nama **PetaNara** dan mentor **Nara** final sejak 21 Desember 2026.

| Area | Status |
|---|---|
| Pulau 3D, 8 tahap, editor & serial, Peta Cerita, rak buku/3D/sampul | Live, bisa dimainkan penuh sampai 8/8 |
| Akun & sinkron Supabase (V2.0) | Live sebagai fitur opsional local-first |
| Nara in-app | Live, model gratis, 150 kredit/hari fase pengguna tunggal |
| Ekspor & halaman baca `#baca` | Live (PDF/EPUB/DOCX/MD/TXT/HTML/JSON) |
| Lisensi | MIT |

## Design documents

- [`docs/SPEC.md`](docs/SPEC.md) — spesifikasi V1 yang disetujui (21 Desember 2026)
- [`docs/DESIGN.md`](docs/DESIGN.md) — design system "Atlas Hidup di Meja Penulis" (WCAG AA), token di `src/styles/design-tokens.css`
- [`docs/SUPABASE-SETUP.md`](docs/SUPABASE-SETUP.md) · [`docs/NARA-SETUP.md`](docs/NARA-SETUP.md) — panduan setup sinkron dan Nara

## Privasi

Local-first: data di IndexedDB perangkat pengguna, berfungsi penuh tanpa akun, tanpa analitik. Sinkron cloud hanya bila pengguna masuk akun Supabase-nya sendiri; RLS memastikan tiap pengguna hanya menyentuh proyek miliknya. Teks analisis Nara dikirim ke penyedia model gratis hanya saat pengguna meminta analisis — Cloudflare utama (menurut riset proyek: prompt tidak melatih model, retensi nol), Groq cadangan. Karya tidak dipakai melatih AI; usulan fakta masuk Peta Cerita hanya sesudah Terima; editor dan Nara tidak pernah mengubah naskah otomatis.

## Lisensi

[MIT](LICENSE) — bebas dipakai, diubah, dan didistribusikan dengan menyertakan pemberitahuan hak cipta dan lisensinya.
