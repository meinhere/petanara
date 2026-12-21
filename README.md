# PetaNara

Website 3D proses pembuatan novel fiksi berbahasa Indonesia. Delapan lokasi di peta pulau fantasi adalah delapan tahap membuat novel — premis, dunia, karakter, plot, scene, drafting, revisi, terbit — masing-masing dengan pertanyaan terpandu, contoh, checklist, dan mentor yang memberi prompt siap salin.

## Status

Nama produk **PetaNara** dan mentor di dalam produk bernama **Nara** — keduanya final (keputusan Sabil, 21 Desember 2026).

Prototipe produksi (hasil porting dari prototipe Space, 21 Desember 2026):

- Pulau 3D prosedural (React Three Fiber) dengan 8 node tahap, jalur progress emas, kamera terbang zoom in/out per tempat, label pin/declutter, dan kehidupan ambient (air, awan, burung, ikan melompat, kapal layar).
- Delapan tahap bisa dimainkan penuh: premis, dunia, karakter (kartu tokoh + relasi), plot (8 beat + outline bab), scene (kartu per bab outline), draft (target kata bab 1), revisi (checklist 10 butir bab 1 dengan catatan perubahan), dan terbit (pusat ekspor + riwayat ekspor).
- Editor naskah TipTap layar penuh (chunk terpisah dari peta 3D): bab editor = bab outline, scene menjadi bagian naskah, autosave IndexedDB, hitung kata, mode fokus, ekspor .md/.txt.
- Gerbang Terbit: judul novel sementara, ekspor PDF (tampilan cetak), EPUB 3 dan DOCX (ZIP store-only manual, tanpa dependensi baru), Markdown, teks, halaman baca HTML mandiri yang bisa dibagikan, rute #baca di perangkat ini, dan perayaan sekali saat perjalanan mencapai 8/8.
- Kartu Nara, mentor menulismu, dengan prompt siap salin terisi data pengguna (3 varian per tahap 3–5 dan 7–8; varian revisi menyertakan kutipan bab 1 maksimal 1.500 karakter).
- Persistensi IndexedDB skema v3 dengan migrasi dari v1–v2 (tanpa akun, tanpa server), ekspor-impor JSON (format lama tetap diterima), mode 2D, mode Atlas Malam, reset demo.

## Cara menjalankan

Butuh Node.js 20+ dan npm.

```bash
npm install
npm run dev        # server pengembangan
npm run build      # build produksi ke dist/
npm run preview    # pratinjau build produksi
npm run test       # unit test Vitest
npm run test:e2e   # Playwright (butuh build dulu: npm run build)
npm run lint       # ESLint
npm run typecheck  # TypeScript tanpa emit
```

Untuk e2e di mesin tanpa browser Playwright terunduh, arahkan `PLAYWRIGHT_CHROMIUM_PATH` ke biner Chromium yang tersedia.

## Stack

- Vite 8 + React 19 + TypeScript (strict) + Tailwind CSS 4
- three 0.188 + @react-three/fiber 9.8 + @react-three/drei 10.7 (chunk 3D di-lazy-load)
- Zustand 5 (state), idb 8 (IndexedDB)
- Vitest 5 + Testing Library (unit/komponen), Playwright (e2e)
- Font: Cinzel, Cormorant Garamond, Plus Jakarta Sans, Crimson Pro (Google Fonts)

Versi persis terkunci di `package-lock.json`; kompatibilitas fiber 9.8 ↔ React 19.3 dan drei 10.7 ↔ fiber 9 diverifikasi ke metadata npm saat scaffold.

## Struktur

```
src/
  app/              → kerangka aplikasi & layar pembuka
  features/
    journey-map/    → scene R3F, node tahap, kamera, daftar 2D
    stage-wizard/   → kurikulum 8 tahap, panel tahap, checklist
    story-bible/    → placeholder (FR-4 menyusul)
    manuscript/     → editor TipTap, bab & scene, target kata
    mentor/         → kartu mentor & kurikulum prompt
    publish/        → ekspor PDF/EPUB/DOCX/MD/TXT/HTML, halaman baca & cetak
  lib/              → tipe, repository IndexedDB, store Zustand, ZIP store-only
  components/       → ikon SVG & komponen bersama
  styles/           → design tokens + gaya aplikasi
tests/              → unit & komponen
e2e/                → Playwright alur emas
docs/               → SPEC.md & DESIGN.md (salinan kerja)
```

## Dokumen

- `docs/SPEC.md` — spesifikasi V1 yang disetujui Sabil (21 Desember 2026)
- `docs/DESIGN.md` — design system "Atlas Hidup di Meja Penulis" (palet terverifikasi WCAG AA)
- `src/styles/design-tokens.css` — token desain siap pakai

## Deploy

Preview Vercel siap tanpa perubahan manual (`vercel.json` sudah termasuk):

- Framework preset: **Vite**
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: tidak ada yang wajib untuk V1 (aplikasi lokal-first, tanpa backend)
- Semua rute di-rewrite ke `/index.html` (SPA), aset di `/assets/*` memakai cache immutable

## Privasi

Semua data proyek tersimpan lokal di IndexedDB perangkat pengguna. Tidak ada akun, tidak ada analitik, tidak ada data yang dikirim ke server. Karya pengguna tidak dipakai melatih model AI; Nara hanya memberi prompt yang disalin manual oleh pengguna, dan editor tidak pernah mengubah tulisan pengguna sendiri.
