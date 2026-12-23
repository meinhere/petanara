# Spec: PetaNara — Website 3D Proses Pembuatan Novel Fiksi — V1

Status: **disetujui Sabil pada 21 Desember 2026** ("Setujui spec, lanjut prototipe peta 3D") — implementasi berjalan di repo produksi. Nama produk **PetaNara** dan persona mentor **Nara** dikunci final oleh Sabil pada 21 Desember 2026 (Open Questions 1–2 terjawab); aset 3D prosedural. Tahap 7 Cermin Revisi dan tahap 8 Gerbang Terbit terimplementasi 21 Desember 2026: checklist revisi bab 1 (10 butir, gerbang teks), pusat ekspor PDF/EPUB/DOCX/Markdown/teks/halaman baca HTML, rute #baca dan #cetak tanpa three.js, perayaan 8/8 sekali tampil, dan skema data v3 dengan migrasi dari v1–v2. Pembaruan 23 Desember 2026 (gesekan pascaterbit Sabil): rak buku multi-proyek lokal (buku baru tidak menghapus buku lama; impor menjadi buku baru; hapus hanya buku non-aktif dengan konfirmasi berjudul), mode serial pascaterbit sesudah 8/8 (siklus per bab Scene → Draft → Revisi → Terbit, target kata per bab, checklist revisi ringkas 5 butir, ringkasan bab berikutnya menyatu ritme harian), skema data v4 dengan migrasi v1–v3; proyek tunggal lama menjadi buku pertama di rak apa adanya dan kunci IndexedDB lama 'current' tetap ditulis sebagai cermin buku aktif. Sinkronisasi: buku baru saat sudah masuk membuat baris cloud baru (antiduplikat dokumen identik tetap diadopsi), berpindah buku menempelkan kembali kaitan cloud masing-masing buku. Pembaruan 23 Desember 2026 (permintaan 3D Sabil): lapisan serial di pulau yang sama sesudah 8/8 — lingkaran rutinitas mengelilingi pulau dengan empat penanda fase Scene → Draft → Revisi → Terbit, fase bab berikutnya berdenyut, klik penanda membuka panel serial terfokus pada fase itu (keputusan: bukan peta/pulau kedua, karena rutinitas adalah lingkaran harian, bukan perjalanan sekali jalan); rak buku 3D opsional dari dialog rak (punggung berjudul/berwarna, buku aktif tertarik keluar, klik berpindah lewat jalur aman yang sama, rak 2D tetap bawaan dan fallback tanpa WebGL); sampul depan/belakang/punggung per buku diunggah dan dikompres di klien (sisi terpanjang maks 1024px, data URL maks ~620 ribu karakter per sisi) lalu dilihat sebagai buku 3D yang bisa diputar, dengan sampul bawaan dari judul + warna khas bila belum diunggah; skema data v5 dengan migrasi deterministik v1–v4 (dokumen tanpa sampul tetap valid, naskah tidak berubah).
Tanggal: 21 Desember 2026
Nama: **PetaNara** (peta + nara) — final. Mentor di dalam produk: **Nara** — final.
Blueprint asal: `blueprint-website-novel-3d.md`
Design system pendamping: `DESIGN.md` + `design-tokens.css`

## Objective

Membangun website berbahasa Indonesia yang memandu penulis pemula menyelesaikan novel fiksi pertamanya lewat perjalanan di peta 3D sebuah pulau fantasi. Delapan lokasi di peta adalah delapan tahap membuat novel (premis → dunia → karakter → plot → scene → drafting → revisi → terbit). Setiap tahap memberi pertanyaan terpandu, contoh, checklist penyelesaian, dan mentor AI sebagai co-pilot — bukan ghostwriter.

Pengguna utama: penulis pemula Indonesia (pelajar, mahasiswa, penulis platform web-novel) yang punya ide cerita tetapi berhenti di tengah karena tidak tahu urutan langkah dan kehilangan konsistensi dunia/karakter.

Keberhasilan V1 diukur dari: pengguna menyelesaikan tahap 1–3 dan menulis bab pertamanya di dalam aplikasi, bukan dari jumlah kunjungan halaman.

### Asumsi yang dibuat (koreksi bila keliru)

1. Aplikasi web responsif, bukan aplikasi mobile native. HP adalah perangkat uji utama.
2. V1 **tanpa akun dan tanpa backend**: data tersimpan lokal di perangkat (IndexedDB), ekspor-impor JSON untuk pindah perangkat. Akun/cloud adalah V2.
3. V1 **tanpa biaya API AI**: mentor bekerja lewat template pertanyaan + tombol salin-prompt. Integrasi API AI (BYOK) adalah V1.5/V2.
4. Bahasa antarmuka dan kurikulum: Bahasa Indonesia. Genre fokus V1: fantasi (sesuai referensi), tetapi struktur tahap tetap berlaku untuk fiksi umum.
5. Deploy V1: statis (Vercel), biaya Rp0, sebagai demo portofolio + uji pengguna.
6. Nama produk, persona mentor, dan harga belum dikunci; spec memakai nama kerja.

## Capability Map (Phase 0)

V1 terdiri dari modul-modul yang bisa diuji sendiri-sendiri:

| Module id | Tanggung jawab | Bergantung pada |
|---|---|---|
| `journey-map` | Peta 3D pulau, 8 node tahap, kamera, jalur progress, fallback 2D | `project-core` |
| `project-core` | Model data proyek, penyimpanan lokal, ekspor-impor JSON | — |
| `stage-wizard` | Wizard 8 tahap: pertanyaan, contoh, checklist, aturan selesai | `project-core` |
| `story-bible` | Entri dunia/karakter/lore yang saling terhubung, sidebar referensi | `project-core`, `stage-wizard` |
| `manuscript-editor` | Editor bab, autosave, hitung kata, target harian | `project-core`, `story-bible` |
| `mentor-ai` | Prompt terpandu per tahap, salin-prompt (V1), kontrak API (V2) | `stage-wizard`, `story-bible` |
| `publish-export` | Ekspor PDF/Word/EPUB, wiki publik read-only | `project-core`, `manuscript-editor` |

Urutan bangun: `project-core` → `journey-map` → `stage-wizard` → `story-bible` → `manuscript-editor` → `mentor-ai` → `publish-export`.

## Tech Stack

- **Frontend:** Vite + React 19 + TypeScript + Tailwind CSS 4 (selaras ArenaKu/LaundryKu production).
- **3D:** three + @react-three/fiber + @react-three/drei, di-lazy-load sebagai chunk terpisah. Versi persis diverifikasi ke dokumentasi resmi saat scaffold (kompatibilitas React 19).
- **State:** Zustand (state aplikasi), TanStack Query hanya bila backend V2 masuk.
- **Editor:** TipTap (rich text, autosave, hitung kata).
- **Penyimpanan:** IndexedDB (via `idb` atau Dexie — pilih satu saat scaffold, catat alasannya).
- **Ekspor:** tanpa dependensi baru — PDF lewat tampilan cetak + `window.print()`, EPUB 3 dan DOCX dibangun manual dengan penulis ZIP store-only sendiri (`src/lib/zip.ts`, CRC32 + central directory), Markdown/teks dari model naskah, dan halaman baca sebagai satu berkas HTML mandiri.
- **Backend V2 (bukan V1):** Laravel API + Sanctum + PostgreSQL, pola ArenaKu/LaundryKu.
- **Testing:** Vitest + Testing Library (unit/komponen), Playwright (alur utama di browser nyata).

## Commands

```bash
npm run dev          # server pengembangan Vite
npm run build        # build produksi
npm run preview      # pratinjau build produksi
npm run test         # Vitest (unit + komponen)
npm run test:e2e     # Playwright alur utama
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
```

## Project Structure

```
src/
  app/              → routing, layout, layar (landing, peta, tahap, editor, wiki)
  features/
    journey-map/    → scene R3F, node tahap, kamera, fallback 2D
    stage-wizard/   → definisi 8 tahap, form wizard, checklist
    story-bible/    → entri dunia/karakter, tautan antarentri, sidebar
    manuscript/     → editor TipTap, bab, target kata
    mentor/         → kurikulum prompt, salin-prompt, (V2) klien API
    publish/        → ekspor, wiki publik
  lib/              → storage IndexedDB, ekspor-impor JSON, util kata
  components/       → komponen UI bersama (tombol, panel, kartu, input)
  styles/           → design tokens (dari design-tokens.css), font
tests/              → unit & komponen
e2e/                → Playwright
docs/               → SPEC.md, DESIGN.md (salinan kerja di repo)
public/models/      → GLB terkompresi (Draco/Meshopt), tekstur KTX2
```

## Code Style

- TypeScript strict; komponen fungsi; tidak ada `any` tanpa alasan tertulis.
- Di dalam `useFrame` R3F: mutasi `ref`, jangan `setState` per frame; alokasi vektor sekali dengan `useMemo`.
- Copy antarmuka Bahasa Indonesia, label di samping kontrol, nama aksi menyebut langkah berikutnya ("Lanjut ke Kota Karakter", bukan "Next").
- Commit: Conventional Commits berbahasa Indonesia (`feat(peta): ...`, `fix(editor): ...`) sesuai konvensi workspace Sabil.
- Komentar menjelaskan *mengapa*, bukan menarasikan *apa* (skill `anti_slop_code`).

Contoh pola yang diharapkan:

```tsx
function StageNode({ stage, state, onSelect }: StageNodeProps) {
  const group = useRef<THREE.Group>(null)
  // Node aktif berdenyut pelan agar mata tahu tujuan berikutnya;
  // denyut dimatikan total saat prefers-reduced-motion.
  useFrame(({ clock }) => {
    if (!group.current || state !== 'current') return
    const s = 1 + Math.sin(clock.elapsedTime * 2) * 0.04
    group.current.scale.setScalar(s)
  })
  return (
    <group ref={group} position={stage.position} onClick={() => onSelect(stage.id)}>
      <NodeMarker state={state} />
    </group>
  )
}
```

## Functional Requirements

### FR-1 `project-core`
- Pengguna membuat proyek novel (judul kerja, genre, bahasa) tanpa akun.
- Semua data tersimpan otomatis ke IndexedDB; memuat ulang halaman tidak menghilangkan pekerjaan.
- Ekspor seluruh proyek sebagai satu file JSON; impor memulihkan proyek utuh (termasuk progress tahap).
- Acceptance: buat proyek → isi tahap 1 → reload → data dan progress tetap; ekspor → hapus → impor → proyek kembali identik.

### FR-2 `journey-map`
- Peta 3D pulau low-poly dengan 8 node tahap bernama (Dermaga Premis, Gunung Dunia, Kota Karakter, Menara Plot, Hutan Scene, Perpustakaan Draft, Cermin Revisi, Gerbang Terbit).
- Node punya tiga state visual: terkunci, aktif, selesai. Jalur antar-node menyala mengikuti progress.
- Klik node aktif/selesai: kamera terbang mendekat, panel tahap terbuka. Node terkunci menampilkan syarat membuka ("Selesaikan Kota Karakter dulu").
- Fallback 2D: gambar peta statis + daftar tahap yang tetap bisa diklik bila WebGL tidak tersedia, perangkat lemah, atau pengguna memilih mode hemat.
- Acceptance: di HP Android kelas menengah, peta interaktif dalam < 3 detik setelah halaman termuat; memilih node dari daftar 2D mencapai panel tahap yang sama.

### FR-3 `stage-wizard` — kurikulum 8 tahap

Setiap tahap: tujuan satu kalimat, 3–7 pertanyaan terpandu, satu contoh isian berkualitas, checklist penyelesaian, dan tombol mentor. Tahap dianggap selesai bila checklist intinya terpenuhi; pengguna boleh kembali mengedit tahap selesai kapan pun (progress tidak hilang).

1. **Dermaga Premis** — genre & subgenre; logline satu kalimat (siapa, ingin apa, dihalangi apa, taruhannya apa); tema; target pembaca; janji cerita. Selesai bila logline + tema terisi.
2. **Gunung Dunia** — aturan dunia/sihir (boleh, dilarang, harga); geografi & lokasi penting (menjadi node wiki); faksi; budaya singkat; timeline awal. Selesai bila ≥1 aturan dunia + ≥2 lokasi terisi.
3. **Kota Karakter** — protagonis (keinginan vs kebutuhan, luka, kebohongan yang dipercaya); antagonis; 2 tokoh pendukung; relasi antar-tokoh. Selesai bila protagonis + antagonis terisi.
4. **Menara Plot** — struktur 3 babak; 8 beat kunci; outline bab (judul kerja + satu kalimat isi). Selesai bila 8 beat terisi.
5. **Hutan Scene** — kartu scene per bab: POV, tujuan scene, konflik, hasil/kejutan. Selesai bila bab 1 punya ≥3 kartu scene.
6. **Perpustakaan Draft** — editor bab; target kata harian yang bisa diatur; mode fokus; sidebar story bible. Selesai (milestone) bila bab 1 mencapai target kata yang pengguna tetapkan sendiri.
7. **Cermin Revisi** — checklist revisi (konsistensi nama/aturan, pacing, dialog, lubang plot); daftar temuan manual + prompt mentor untuk cek konsistensi. Selesai bila checklist revisi bab 1 tuntas.
8. **Gerbang Terbit** — pratinjau naskah; ekspor; brief cover (judul, penulis, mood, referensi visual); pilihan wiki publik. Selesai bila ≥1 ekspor berhasil dibuat.

### FR-4 `story-bible`
- Entri bertipe: Karakter, Lokasi, Faksi, Aturan Dunia, Artefak, Peristiwa. Setiap entri bisa menaut ke entri lain.
- Entri dibuat dari wizard tahap 2–3 dan bisa ditambah kapan pun.
- Sidebar di editor menampilkan entri yang disebut dalam bab aktif (pencocokan nama/alias sederhana di V1).
- Acceptance: mengubah nama lokasi di bible memperbarui tampilannya di wiki dan sidebar tanpa mengedit bab manual.

### FR-5 `manuscript-editor`
- Editor rich text per bab: judul bab, isi, autosave (indikator "tersimpan"), hitung kata bab + total.
- Daftar bab mengikuti outline tahap 4; bab baru bisa ditambah di luar outline.
- Mode fokus menyembunyikan peta dan panel lain.
- Acceptance: mengetik → autosave < 2 detik setelah berhenti; reload memulihkan teks persis.

### FR-6 `mentor-ai` (V1: Fase 0)
- Setiap tahap punya 2–4 prompt mentor siap salin, terisi otomatis dari data proyek pengguna (mis. logline dan aturan dunia mereka sendiri masuk ke prompt cek konsistensi).
- Tombol "Salin prompt" + penjelasan singkat cara memakainya di AI pilihan pengguna.
- Pagar: mentor tidak menuliskan bab untuk pengguna di dalam aplikasi; semua saran AI dari luar ditempel manual oleh pengguna. Halaman privasi menyatakan karya tidak dipakai melatih model.
- Kontrak V2 (didokumentasikan sekarang, dibangun nanti): endpoint mentor menerima `{stage, projectContext, question}` dan mengembalikan saran terstruktur; BYOK didahulukan.

### FR-7 `publish-export`
- Ekspor naskah ke PDF (tampilan cetak), EPUB 3, DOCX, Markdown, dan teks dari data lokal; setiap ekspor berhasil tercatat sebagai peristiwa `{format, waktu}` dan riwayatnya tampil di panel Gerbang Terbit.
- Halaman baca read-only: rute #baca menampilkan halaman judul, ringkasan story bible (logline, tema, aturan dunia, lokasi, karakter), dan bab-bab berurutan tanpa Canvas; tautan #baca hanya bekerja di perangkat ini karena data lokal, sedangkan berkas HTML mandiri adalah artefak yang bisa dibagikan.
- Acceptance: ekspor PDF bab 1 terbuka rapi di pembaca PDF HP; EPUB/DOCX terbukti ZIP valid dengan XML well-formed; halaman baca menampilkan karakter, lokasi, dan teks bab proyek.

## Non-Functional Requirements

- **Performa 3D:** draw calls < 50 (HP) / < 100 (desktop); segitiga scene < 150 ribu (HP); DPR dibatasi ≤ 2 dan turun otomatis di perangkat lemah; InstancedMesh untuk pohon/batu/rumah; tekstur KTX2; model GLB Draco/Meshopt; render berhenti saat tab tersembunyi.
- **Performa halaman:** chunk 3D di-lazy-load; layar editor tidak memuat three.js; LCP landing < 2,5 dtk di koneksi 4G (diukur, bukan diasumsikan).
- **Aksesibilitas:** WCAG 2.1 AA untuk UI 2D (kontras terverifikasi di DESIGN.md, fokus terlihat, navigasi keyboard penuh tanpa peta 3D, label nyata); `prefers-reduced-motion` mematikan fly-through dan denyut node.
- **Responsif:** panel tahap menjadi bottom sheet di HP; tidak ada overflow horizontal; target sentuh ≥ 44px.
- **Keamanan & privasi V1:** tidak ada data meninggalkan perangkat; tidak ada analitik pihak ketiga di V1; impor JSON divalidasi skemanya sebelum disimpan.
- **Kualitas:** test unit untuk logika progress tahap, penyimpanan, dan ekspor-impor; Playwright untuk alur "buat proyek → selesaikan tahap 1 → tulis bab 1 → ekspor".

## Testing Strategy

- Unit (Vitest): aturan penyelesaian tahap, serialisasi proyek, hitung kata, pencocokan entri bible.
- Komponen (Testing Library): wizard, panel tahap, state node (2D fallback), editor autosave.
- E2E (Playwright): alur emas di atas + mode fallback 2D + reduced-motion.
- Verifikasi visual: screenshot desktop + HP untuk landing, peta, panel tahap, editor; dibandingkan dengan DESIGN.md sebelum disebut selesai.
- Verifikasi lingkungan target: build produksi dibuka di HP Android nyata (atau emulasi throttling setara) untuk membuktikan anggaran performa, mengikuti skill `verify_in_target_environment`.

## Boundaries

- **Always:** jalankan test + typecheck sebelum commit; verifikasi visual di ukuran HP & desktop; simpan keputusan arsitektur ke spec ini; copy UI Bahasa Indonesia.
- **Ask first:** menambah dependensi baru; mengubah model data proyek; mengubah kurikulum 8 tahap; memakai aset 3D berbayar/berlisensi tidak jelas; mengaktifkan analitik atau API AI berbayar.
- **Never:** menimpa manuskrip pengguna otomatis; mengirim data proyek ke server tanpa persetujuan eksplisit; menjanjikan fitur AI yang belum ada; memuat three.js di layar editor; mengorbankan fallback 2D demi efek 3D.

## Success Criteria (V1)

1. Pengguna baru menyelesaikan tahap 1 (logline + tema) dalam < 10 menit tanpa panduan eksternal (diuji ke 3–5 penulis pemula).
2. Alur emas tuntas: proyek → tahap 1–3 selesai → bab 1 tertulis → PDF terunduh, tanpa kehilangan data setelah reload di setiap langkah.
3. Peta 3D interaktif < 3 detik di HP Android kelas menengah; fallback 2D mencapai semua fungsi yang sama.
4. Anggaran performa terpenuhi pada build produksi (draw calls, DPR, lazy chunk terbukti dari pengukuran).
5. Minimal 3 dari 5 penguji menyatakan akan kembali memakai untuk bab berikutnya (sinyal retensi awal, dicatat apa adanya).

## Out of Scope (Deferred)

- Akun, login, sinkronisasi cloud — V2 dengan Laravel, setelah retensi terbukti.
- API AI terintegrasi & kuota berbayar — V1.5/V2 (BYOK lebih dulu).
- Kolaborasi multi-penulis, komentar pembaca, marketplace — V2+.
- Generator peta prosedural dari deskripsi pengguna — V2+; V1 memakai satu pulau dirancang tangan.
- Aplikasi mobile native — web responsif cukup untuk validasi.
- Pembayaran/langganan — setelah ada pengguna yang kembali; harga belum dikunci.
- Genre di luar fantasi sebagai kurikulum khusus — struktur tahap V1 generik, contoh-contohnya fantasi.

## Open Questions

1. ~~Nama produk final~~ — **terjawab 21 Desember 2026: PetaNara.**
2. ~~Persona mentor di aplikasi~~ — **terjawab 21 Desember 2026: Nara, nama khusus produk agar PetaNara berdiri sendiri.**
3. Target pembaca pertama untuk uji: komunitas penulis kampus, penulis Wattpad/Fizzo, atau lingkaran Sabil dulu?
4. Apakah V1 perlu halaman landing publik untuk portofolio sejak awal, atau langsung aplikasi (landing menyusul setelah uji pengguna)?
5. Aset 3D: prosedural penuh (terrain + instancing, tanpa modeling eksternal) sebagai dasar — setuju, atau Sabil ingin mencoba aset GLB CC0 untuk kota/pohon?

## Urutan implementasi (setelah spec disetujui)

1. Scaffold + design tokens + `project-core` (model data, IndexedDB, ekspor-impor).
2. `journey-map`: pulau 3D + node + kamera + fallback 2D.
3. `stage-wizard` tahap 1–3, lalu 4–5.
4. `story-bible` + sidebar editor.
5. `manuscript-editor` + target kata.
6. `mentor-ai` Fase 0 (prompt per tahap).
7. `publish-export` + wiki read-only.
8. Uji pengguna 3–5 penulis, catat temuan, putuskan V2.

## Peta Cerita MVP (23 Desember 2026, skema 6)

Graph 2D tokoh/tempat/faksi/tujuan/halangan dengan edge berlabel
hubungan/tujuan/halangan, dibangun atas perintah Sabil dari
rancangan `rancangan-peta-cerita-graph.md`. Keputusan arsitektur:
node tertaut sumber tahap 2–3 lewat `sourceKey` deterministik;
nama node tertaut mengikuti sumbernya dan mengganti nama di peta
ikut menyunting sumber (satu sumber kebenaran). Node/edge semaian
yang dihapus dicatat di `dismissedSources`/`dismissedEdges` agar
migrasi idempoten tidak menumbuhkannya lagi. Batas: 300 node,
600 edge, profil maks 24 field × 2.000 karakter. Ringkasan graph
masuk prompt Nara; panel Referensi editor menampilkan node relevan
scene aktif. Kanvas SVG buatan sendiri, tanpa dependensi baru dan
tanpa three.js.

## Nara In-App (23 Desember 2026, skema 7)

Pendekatan C: panel Nara sadar konteks dibuka dari tombol ikon
melayang di tepi kanan layar pulau/tahap dan editor, sebagai
drawer kanan (layar penuh di HP), berbasis aksi terstruktur (uji tahap, apa
yang kurang, tantang keputusan; analisis bab, cek konsistensi Peta
Cerita, uji hook, analisis mendalam) + tanya bebas pelengkap.
Laporan JSON terstruktur (ringkasan, temuan berbukti, pertanyaan,
usulan fakta); usulan hanya masuk Peta Cerita lewat kartu
Terima/Tolak pengguna. Nara tidak pernah menulis/menimpa naskah.
Riwayat maks 20 laporan per proyek (skema 7, migrasi deterministik
dari v1–v6, naskah tidak berubah). Backend: Supabase Edge Function
`nara` (verifikasi JWT, kuota 150 kredit/pengguna/hari (fase pengguna tunggal) reset tengah
malam WIB lewat tabel `nara_usage` + RPC atomik, kredit dikembalikan
bila semua penyedia gagal) memanggil Cloudflare Workers AI gratis
(Gemma 4 26B harian, Gemma-SEA-LION-v4-27B untuk analisis mendalam)
lalu Groq `openai/gpt-oss-120b` sebagai cadangan; keduanya tidak
melatih model dari prompt. Kunci hanya di secret Edge Function.
Keadaan belum login/belum dikonfigurasi/kuota habis jujur, dan
salin-prompt lama tetap menjadi jalan keluar. Panduan pasang:
`docs/NARA-SETUP.md`.
