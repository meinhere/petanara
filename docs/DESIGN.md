# Design System: PetaNara — V1

Status: menunggu persetujuan Sabil bersama SPEC.md
Tanggal: 21 Desember 2026
Token siap pakai: `design-tokens.css`
Mode permukaan: **Experience** (peta/landing), **Operate** (wizard, editor), **Read** (manuskrip, wiki)

## 1. Arah visual: "Atlas Hidup di Meja Penulis"

Mekanisme unik produk dalam satu kalimat: *kemajuan menulis novel terlihat sebagai perjalanan yang menyala di peta dunia fiksi pengguna sendiri.*

Dunia visualnya adalah atlas fantasi cetak yang hidup: pulau low-poly berwarna seperti ilustrasi buku anak premium (referensi: thumbnail VVD "Elden Island Map"), di atasnya panel-panel perkamen modern tempat pengguna benar-benar bekerja. 3D adalah panggung dan penunjuk arah; pekerjaan menulis terjadi di permukaan 2D yang tenang, terbaca lama, dan tidak melelahkan mata.

### Turunan arah (metode Impeccable, dijalankan manual)

Catatan metode: skrip `concept-seed` upstream tidak terpasang di skill ini (semua skrip upstream dikecualikan saat instalasi), jadi langkah 1–3 `new-work-world` dijalankan manual dan dicatat di sini. Arah visual juga terpin oleh brief Sabil (fantasy 3D seperti reel VVD) dan blueprint yang sudah diserahkan.

- **Adegan nyata audiens:** penulis pemula di kamar kos/rumah, malam hari, HP atau laptop kelas menengah, membuka aplikasi untuk "melanjutkan novelku" dalam sesi 20–40 menit.
- **Rumah budaya:** peta dunia fantasi di halaman depan novel (Tolkien, Narnia), atlas sekolah, sampul novel fantasi Indonesia, UI game petualangan ringan, buku catatan penulis.
- **Rut kategori (dihindari):** dashboard SaaS ungu-biru generik dengan kartu statistik; kebalikannya, situs "dark fantasy" hitam-emas yang berat dan sulit dibaca. Keduanya bukan arah ini.
- **Kandidat sistem visual dari dunia audiens:** (1) peta endpaper novel fantasi — garis pantai, label serif, jalur putus-putus; (2) atlas anak berwarna — terrain datar cerah, ikon lokasi; (3) buku catatan perjalanan — perkamen, cap lilin, stempel progress; (4) diorama low-poly game — bentuk chunky, bayangan lembut; (5) wiki fandom — kartu entri, tautan biru; (6) papan corkboard penulis — kartu scene yang bisa digeser; (7) perpustakaan tua — kayu, kuningan, lampu baca.
- **Arah terpilih:** gabungan (1) + (2) + (4) untuk peta 3D, (3) + (6) untuk panel kerja, (7) hanya sebagai atmosfer layar pembuka. Yang diambil dari kandidat yang kalah: disiplin wiki fandom (tautan antarentri selalu terlihat) dan keberanian warna atlas anak (terrain tidak takut cerah).

### Dials antislop (core)

- **Liveliness: tinggi di peta, rendah di editor.** Peta boleh playful dan bergerak; editor harus setenang kertas.
- **Density: rendah.** Satu keputusan per layar; wizard satu pertanyaan besar per langkah.
- **Craft signal:** label lokasi serif di peta, jalur progress yang menyala, cap/stempel "tahap selesai" — detail dari subjeknya, bukan ornamen generik.

## 2. Warna

Palet diambil dari subjeknya (laut, pasir, hutan, perkamen, emas lilin), bukan gradien ungu-biru bawaan AI. Semua pasangan teks di bawah sudah dihitung rasio kontrasnya (WCAG) pada 21 Desember 2026.

### Mode terang — "Perkamen Siang" (default aplikasi & editor)

| Token | Nilai | Pakai untuk | Kontras terverifikasi |
|---|---|---|---|
| `--bg` | `#F7F0DE` | latar aplikasi | — |
| `--surface` | `#FFFDF6` | panel, kartu, editor | — |
| `--ink` | `#21312B` | teks utama | 12.00:1 di `--bg`, 13.41:1 di `--surface` |
| `--muted` | `#5C6B62` | teks sekunder | 4.95:1 di `--bg`, 5.52:1 di `--surface` |
| `--sea` | `#0E6E6B` | tombol primer, tautan aktif | teks putih di atasnya 6.07:1 |
| `--sea-deep` | `#083F4A` | header peta, label penting | teks putih 11.54:1 |
| `--forest` | `#2F613C` | sukses, node selesai (teks/ikon) | 6.38:1 di `--bg` |
| `--gold` | `#C08A2D` | jalur aktif, aksen grafis besar | hanya grafis besar/dekorasi |
| `--gold-text` | `#8A5A12` | teks emas (label tahap aktif) | 5.20:1 di `--bg` |
| `--danger` | `#B3402A` | error, hapus | 5.60:1 di `--surface` |
| `--sky` | `#7FC8BC` | chip info | teks `--ink` di atasnya 7.08:1 |
| `--line` | `#E3D7B8` | garis pemisah perkamen | dekorasi |

### Mode gelap — "Atlas Malam" (peta malam & mode fokus malam)

| Token | Nilai | Kontras |
|---|---|---|
| `--bg` | `#0B1D24` | — |
| `--surface` | `#122A33` | — |
| `--ink` | `#F2EAD2` | 14.38:1 di `--bg` |
| `--muted` | `#B9C4B8` | 9.59:1 di `--bg` |
| `--gold` | `#E3B34C` | 8.90:1 di `--bg` |
| `--teal` | `#3FB8A6` | 7.09:1 di `--bg` |

### Warna terrain 3D (material, bukan teks)

Air dangkal `#3FA7C4`, air dalam `#166B8F`, pasir `#E8D29A`, rumput `#6FA85C`, hutan `#3E7C4F`, batu `#9A8F7D`, salju `#F4EFE3`, atap tanah liat `#C4664A`, jalur aktif `#E3B34C` (emissive ringan), jalur terkunci `#8A94A0` (redup, tanpa emissive).

Aturan: emas `#C08A2D` tidak pernah menjadi teks kecil di latar terang (gagal AA); teks emas memakai `--gold-text`. Warna tidak pernah satu-satunya penanda state — node selalu disertai ikon + label teks.

## 3. Tipografi

Tiga suara, masing-masing satu pekerjaan (mengikuti pasangan katalog UI UX Pro Max "Academia" Cormorant + Crimson + Cinzel untuk RPG/knowledge, disesuaikan untuk UI Indonesia):

| Peran | Font | Pakai untuk |
|---|---|---|
| Display peta | **Cinzel** (600–700) | Nama lokasi di peta & judul tahap saja. Hemat, huruf kapital kecil terasa terukir. |
| Judul editorial | **Cormorant Garamond** (600) | Judul landing, judul bab di pratinjau, kutipan mentor. |
| UI & isi | **Plus Jakarta Sans** (400–700) | Semua antarmuka, form, tombol, bantuan. Relevan Indonesia, terbaca di HP. |
| Manuskrip | **Crimson Pro** (400–600) | Isi editor & wiki. Serif baca untuk sesi menulis panjang. |

Skala (rem, basis 16px): display 2.5 / judul 1.75 / subjudul 1.25 / isi 1.0 / kecil 0.875 / label 0.75 (kapital, letter-spacing 0.08em). Manuskrip: 1.125rem, line-height 1.75, lebar baris maksimal 68ch. Font dimuat dengan `font-display: swap`, subset latin, maksimal 3 file per keluarga di jalur kritis; Cinzel hanya dimuat di layar peta/landing.

## 4. Ruang, bentuk, bayangan

- Skala spasi 4px: 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: panel 16px, kartu 12px, tombol 10px, chip 999px. Bentuk membulat lembut (soft 3D/clay) — ramah pemula, bukan korporat kaku.
- Bayangan: dua lapis lembut (claymorphism ringan): `0 1px 2px rgba(33,49,43,.08), 0 8px 24px rgba(33,49,43,.10)`. Tanpa bayangan keras, tanpa glow neon.
- Panel perkamen: `--surface` di atas `--bg` dengan garis `--line` 1px; tekstur kertas sangat halus boleh (noise opacity ≤ 4%), tidak pernah mengganggu kontras teks.
- Target sentuh ≥ 44px; jarak antar-target ≥ 8px.

## 5. Komponen inti

### Node tahap di peta (signature component)
- **Terkunci:** siluet lokasi redup, ikon gembok, label Cinzel abu; klik membuka penjelasan syarat, bukan panel kosong.
- **Aktif:** warna penuh, cincin emas berdenyut pelan (dimatikan saat reduced-motion), label "Mulai di sini" untuk tahap pertama yang belum selesai.
- **Selesai:** cap stempel lingkaran hijau `--forest` + tanda centang; jalur ke node berikutnya menyala emas.
- Label nama selalu terbaca: label HTML overlay mengikuti posisi 3D (bukan teks di dalam tekstur), dengan latar `--sea-deep` 85% dan teks perkamen di mode peta.

### Jalur progress
Garis putus-putus mengikuti kontur pulau; segmen selesai berwarna `--gold` menyala, segmen berikutnya redup. Jalur adalah data (progress), bukan dekorasi.

### Panel tahap
- Desktop: panel kanan 420px meluncur masuk setelah kamera tiba. HP: bottom sheet dengan handle, bisa ditarik penuh.
- Isi berurutan: nama lokasi (Cinzel) → tujuan satu kalimat → pertanyaan wizard → contoh isian (dapat dilipat) → checklist → kartu mentor → tombol langkah berikutnya yang menyebut tujuan ("Lanjut ke Kota Karakter").

### Kartu mentor (Nara)
Mentor di dalam produk bernama **Nara** (final, 21 Desember 2026); kartu berjudul "Nara — mentor menulismu". Permukaan `--surface`, aksen kiri emas 3px, avatar bulat sederhana (bukan wajah realistis), teks pertanyaan dalam Cormorant Garamond miring untuk kutipan, tombol "Salin prompt untuk Nara" sekunder. Nada: bertanya dan menyemangati, tidak pernah mengklaim menuliskan bab pengguna.

### Checklist tahap
Kotak centang besar (24px), item selesai dicoret halus + stempel mini. Checklist inti menentukan status selesai; item opsional ditandai "bonus".

### Story bible card
Kartu entri: ikon tipe (karakter/lokasi/faksi/aturan), nama, ringkasan 2 baris, chip tautan ke entri terkait. Di sidebar editor, kartu muncul untuk nama yang disebut di bab aktif.

### Editor manuskrip
Kertas `--surface` di tengah, Crimson Pro, toolbar minimal (tebal, miring, judul bab, mode fokus), indikator autosave jujur ("Menyimpan…" → "Tersimpan 14.32"), hitung kata bab + total selalu terlihat. Tanpa peta, tanpa animasi dekoratif.

### Tombol & form
Primer `--sea` teks putih; sekunder permukaan terang garis `--line` teks `--ink`; destruktif `--danger` hanya untuk hapus. Fokus: cincin 2px `--gold-text` offset 2px, terlihat di kedua mode. Input: label di atas, bantuan di bawah, error Bahasa Indonesia yang menyebut cara memperbaiki ("Logline masih kosong — tulis satu kalimat: siapa, ingin apa, dihalangi apa").

### Keadaan kosong & error
Setiap layar kosong punya satu tindakan pertama yang jelas (proyek baru → "Mulai dari Dermaga Premis"). Error penyimpanan menampilkan status jujur dan tombol ekspor JSON darurat — data pengguna tidak boleh hilang diam-diam.

## 6. Scene 3D (spesifikasi visual & teknis)

- **Pulau:** terrain low-poly dari heightmap satu pulau; delapan lokasi ditempatkan mengikuti geografi tahap (dermaga di pantai selatan, gunung di utara, perpustakaan di dataran tengah, gerbang terbit di puncak timur — urutan perjalanan terasa menanjak).
- **Objek:** pohon, batu, rumah, menara, perpustakaan mini — geometri sederhana bersama (shared geometry/material), pohon & batu via InstancedMesh. Model eksternal hanya GLB terkompresi Draco/Meshopt bila prosedural tidak cukup.
- **Cahaya:** satu directional + ambient/hemisphere; bayangan dibake/blob, bukan shadow map real-time di HP. Tone mapping ACES, output sRGB.
- **Kamera:** sudut miring atlas (±45°), orbit terbatas (tidak bisa terbalik ke bawah pulau), zoom terbatas. Klik node: terbang 900–1200ms ease-out cubic menuju framing lokasi; klik latar: kembali ke pandangan pulau. Reduced-motion: lompat langsung.
- **Anggaran:** draw calls < 50 HP / < 100 desktop; segitiga < 150 ribu HP; DPR ≤ 2 (turun ke 1.25 saat frame terlambat); tekstur KTX2; render berhenti saat tab tersembunyi; chunk three.js lazy.
- **Fallback 2D:** ilustrasi peta statis (render satu frame scene yang sama) + daftar tahap vertikal dengan state yang sama persis. Fallback bukan versi kelas dua: semua fungsi tercapai.

## 7. Gerak (motion)

Mengikuti disiplin Emil Kowalski: gerak hanya bila menjelaskan, mengorientasikan, atau mengonfirmasi.

- Masuk panel: 240ms ease-out, geser 12px + fade; dapat diinterupsi.
- Kamera terbang: 900–1200ms, satu-satunya gerak "sinematik" yang diizinkan.
- Stempel selesai: 300ms, skala dari 0.9 → 1 (tidak pernah dari 0), disertai bunyi? Tidak — tanpa bunyi di V1.
- Hover node: naik 2px + cincin menebal, 150ms.
- `prefers-reduced-motion`: semua fly-through, denyut, dan stempel menjadi perubahan state instan.
- Tidak ada animasi loop dekoratif selain denyut node aktif dan air yang sangat pelan (dan air berhenti di mode hemat).

## 8. Responsif & aksesibilitas

- Breakpoint berdasarkan kebutuhan konten: panel samping ≥ 1024px; bottom sheet < 1024px; editor satu kolom < 768px.
- Navigasi keyboard penuh tanpa menyentuh peta: daftar tahap (fallback 2D) selalu tersedia sebagai jalur setara, fokus kembali ke node setelah panel ditutup.
- Semua ikon punya label teks; state tidak pernah hanya warna; kontras sesuai tabel §2.
- Ukuran teks tidak di bawah 12px; label peta tidak di bawah 12px di HP (label HTML, bukan tekstur).

## 9. Page overrides

- **Landing (Persuade):** satu subjek dominan — pulau 3D (atau render statisnya) + satu kalimat janji "Selesaikan novel pertamamu, selangkah demi selangkah di peta duniamu sendiri" + tombol "Mulai perjalanan". Tanpa tumpukan kartu fitur generik; bukti berupa contoh proyek yang sudah terisi.
- **Aplikasi peta (Experience→Operate):** peta memenuhi layar, chrome minimal (judul proyek, progress "3 dari 8 tahap", tombol mode 2D, ekspor).
- **Editor (Operate/Read):** peta hilang total; kertas dan kata-kata saja.
- **Wiki publik (Read):** tata letak editorial tenang, peta 2D di atas, entri saling bertaut; tanpa elemen aplikasi (tidak ada tombol edit).
- **Halaman baca & cetak (Read, amandemen tahap 7–8):** halaman baca memakai kartu perkamen yang sama dengan aplikasi — halaman judul, ringkasan story bible, lalu bab-bab Crimson Pro; catatan jujur bahwa tautan #baca hanya bekerja di perangkat ini selalu terlihat. Tampilan cetak adalah kertas A4 polos: halaman judul, bab mulai di halaman baru, tanpa chrome aplikasi.
- **Perayaan 8/8:** kartu perkamen di atas peta dengan partikel emas CSS sederhana; partikel mati saat gerakan pulau mati atau `prefers-reduced-motion`, dan kartu hanya tampil sekali (flag tersimpan).

## 10. Anti-slop gate (diperiksa sebelum rilis)

- [ ] Tidak ada gradien ungu-biru, glassmorphism generik, atau kartu statistik SaaS.
- [ ] Setiap warna berasal dari palet §2; emas tidak menjadi teks kecil di latar terang.
- [ ] Cinzel hanya untuk nama lokasi/judul tahap; tidak ada teks body berfont display.
- [ ] Satu subjek dominan per layar pembuka; janji produk terbaca dalam 3 detik.
- [ ] Semua state komponen lengkap: hover, fokus, aktif, nonaktif, memuat, kosong, error.
- [ ] Kontras lulus AA pada pasangan teks yang dipakai (tabel §2).
- [ ] Reduced-motion dan fallback 2D teruji, bukan diasumsikan.
- [ ] Screenshot HP + desktop dibandingkan dengan dokumen ini; temuan pemblokir diperbaiki dulu.
- [ ] Tidak ada klaim/angka/testimoni karangan di landing; contoh proyek ditandai sebagai contoh.

Catatan kejujuran metode: pemeriksaan gate di atas adalah audit manual terhadap katalog antislop (skrip detektor upstream tidak terpasang di skill ini), bukan hasil pemindaian skrip.
