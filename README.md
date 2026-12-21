# PetaNara

Website 3D proses pembuatan novel fiksi berbahasa Indonesia. Delapan lokasi di peta pulau fantasi adalah delapan tahap membuat novel — premis, dunia, karakter, plot, scene, drafting, revisi, terbit — masing-masing dengan pertanyaan terpandu, contoh, checklist, dan mentor yang memberi prompt siap salin.

## Status

Prototipe produksi minggu 1 (hasil porting dari prototipe Space, 21 Desember 2026):

- Pulau 3D prosedural (React Three Fiber) dengan 8 node tahap, jalur progress emas, kamera terbang, dan label yang dijepit ke viewport.
- Tahap 1 (Dermaga Premis) dan Tahap 2 (Gunung Dunia) bisa dimainkan penuh; Tahap 3–8 berupa pratinjau tujuan + syarat membuka.
- Kartu Mentor PetaNara dengan tombol salin prompt terisi data pengguna.
- Persistensi IndexedDB (tanpa akun, tanpa server), ekspor-impor JSON, mode 2D, mode Atlas Malam, reset demo.
- Belum termasuk: editor manuskrip, story bible penuh, ekspor PDF/EPUB, wiki publik (menyusul sesuai `docs/SPEC.md`).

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
    manuscript/     → placeholder (FR-5 menyusul)
    mentor/         → kartu mentor & kurikulum prompt
    publish/        → placeholder (FR-7 menyusul)
  lib/              → tipe, repository IndexedDB, store Zustand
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

Semua data proyek tersimpan lokal di IndexedDB perangkat pengguna. Tidak ada akun, tidak ada analitik, tidak ada data yang dikirim ke server. Karya pengguna tidak dipakai melatih model AI; mentor hanya memberi prompt yang disalin manual oleh pengguna.
