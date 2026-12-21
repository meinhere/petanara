// Verifikasi visual gelombang tahap 7–8: panel revisi & terbit di HP,
// halaman baca, tampilan cetak, dan perayaan 8/8 di desktop.
import { chromium } from 'playwright'

const BASE = 'http://127.0.0.1:4173'
const OUT = new URL('.', import.meta.url).pathname

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  args: ['--use-gl=swiftshader'],
})

const REVISION_ITEMS = [
  'Pembuka langsung menarik: pembaca tahu siapa, di mana, dan ada yang tidak beres dalam halaman pertama',
  'Konflik atau pertanyaan utama bab muncul sebelum bab berakhir',
  'Akhir bab membuat pembaca ingin lanjut (pertanyaan terbuka atau taruhan naik)',
  'Setiap scene mengubah sesuatu — tidak ada scene yang bisa dihapus tanpa akibat',
  'Keinginan protagonis terlihat dari tindakannya, bukan hanya diceritakan',
  'Dialog tiap karakter tetap bisa dibedakan bila nama penuturnya dihapus',
  'Antagonis atau halangan terasa nyata di bab ini',
  'Kalimat berulang dan kata pengisi sudah dipangkas',
  'Adegan penting ditunjukkan lewat aksi dan detail, bukan diringkas',
  'Tidak ada lompatan sudut pandang yang membingungkan',
]

async function completeThroughStage6(page) {
  await page.goto(BASE)
  await page.getByRole('button', { name: 'Pakai mode 2D' }).click()
  await page.getByRole('button', { name: /Tahap 1 dari 8: Dermaga Premis/ }).click()
  await page.getByLabel(/Logline/).fill(
    'Seorang penjaga mercusuar harus menyalakan api terakhir sebelum armada bayangan tiba.',
  )
  await page.getByLabel(/^Tema$/).fill('keberanian melepaskan masa lalu')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Gunung Dunia/ }).click()

  await page.getByLabel(/Aturan dunia/).fill('Setiap mantra menghapus satu ingatan pemakainya.')
  await page.getByLabel(/Lokasi penting 1/).fill('Mercusuar Terakhir')
  await page.getByLabel(/Lokasi penting 2/).fill('Kota Garam')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Kota Karakter/ }).click()

  await page.getByRole('button', { name: 'Tambah protagonis' }).click()
  await page.getByLabel(/Nama protagonis/).fill('Nara')
  await page.getByLabel(/Keinginan Nara/).fill('membuktikan dirinya layak menjaga mercusuar')
  await page.getByRole('button', { name: 'Tambah antagonis' }).click()
  await page.getByLabel(/Nama antagonis/).fill('Sang Laksamana')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Menara Plot/ }).click()

  const beats = [
    ['Dunia Awal', 'Nara menjaga mercusuar yang hampir tidak pernah menyala.'],
    ['Panggilan', 'Armada bayangan terlihat di cakrawala saat fajar.'],
    ['Keraguan', 'Nara takut api mercusuar menuntut ingatan tentang ibunya.'],
    ['Titik Balik', 'Api padam total dan Nara tidak bisa lagi menunggu.'],
    ['Ujian Tengah', 'Nara menyalakan api kecil dan kehilangan ingatan pertamanya.'],
    ['Titik Terendah', 'Kota Garam menyerah dan Nara ditinggal penjaga lama.'],
    ['Klimaks', 'Nara menyalakan api terakhir dengan ingatan tentang ibunya.'],
    ['Resolusi', 'Mercusuar menyala dan Nara belajar hidup tanpa ingatan itu.'],
  ]
  for (const [index, [label, text]] of beats.entries()) {
    await page.getByLabel(new RegExp(`Beat ${index + 1}: ${label}`)).fill(text)
  }
  await page.getByRole('button', { name: 'Tambah bab outline' }).click()
  await page.getByLabel(/Judul kerja bab 1/).fill('Kabut pertama')
  await page.getByLabel(/Isi bab 1/).fill('Nara menyalakan api sebelum senja.')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Hutan Scene/ }).click()

  const scenes = [
    ['Kabut turun', 'menyalakan api sebelum senja', 'sumbu basah oleh kabut'],
    ['Api padam', 'mencari sumbu kering', 'penjaga lama melarangnya naik'],
    ['Pilihan pertama', 'memilih ingatan yang dikorbankan', 'api menuntut harga'],
  ]
  for (const [index, [judul, tujuan, konflik]] of scenes.entries()) {
    await page.getByRole('button', { name: 'Tambah scene di bab 1' }).click()
    const card = page.getByRole('article', {
      name: new RegExp(`Kartu Scene ${index + 1} bab 1`),
    })
    await card.getByLabel(/Tujuan scene/).fill(tujuan)
    await card.getByLabel(/Konflik \(halangan\)/).fill(konflik)
    await card.getByLabel(new RegExp(`Judul Scene ${index + 1} bab 1`)).fill(judul)
  }
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Perpustakaan Draft/ }).click()

  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'Tutup panel tahap' }).dispatchEvent('click')
  await page.getByRole('button', { name: /Tahap 5 dari 8: Hutan Scene/ }).first().click()
  const writeButton = page.getByRole('button', { name: 'Tulis scene ini' }).first()
  await writeButton.scrollIntoViewIfNeeded()
  await writeButton.dispatchEvent('click')
  await page.locator('.manuscript-prose').click()
  await page.keyboard.type(
    'Kabut turun ke dermaga sebelum fajar menyingsing. Nara memegang sumbu kering itu erat-erat, mendengar lonceng armada dari kejauhan.',
  )
  await page.waitForTimeout(1600)
  await page.getByRole('button', { name: 'Kembali ke peta' }).click()
  await page.getByRole('button', { name: /Tahap 6 dari 8: Perpustakaan Draft/ }).first().click()
  await page.getByLabel(/Target kata bab 1/).fill('10')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Cermin Revisi/ }).click()
  await page.getByRole('heading', { name: 'Cermin Revisi' }).waitFor()
}

async function completeStage7(page) {
  for (const item of REVISION_ITEMS) {
    await page.getByRole('checkbox', { name: item }).check()
  }
  await page
    .getByLabel(/Catatan revisi: Pembuka langsung menarik/)
    .fill('Bunyi lonceng dipindah ke paragraf kedua.')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Gerbang Terbit/ }).click()
  await page.getByRole('heading', { name: 'Gerbang Terbit' }).waitFor()
}

// --- HP: panel tahap 7 dan 8 ---
const phone = await browser.newPage({
  viewport: { width: 390, height: 758 },
  isMobile: true,
  hasTouch: true,
})
await completeThroughStage6(phone)
await phone.getByRole('checkbox', { name: REVISION_ITEMS[0] }).scrollIntoViewIfNeeded()
await phone.waitForTimeout(400)
await phone.screenshot({ path: `${OUT}hp-tahap7-revisi.png` })
await completeStage7(phone)
await phone.getByLabel(/Judul novel \(sementara\)/).fill('Api Terakhir di Mercusuar')
const [phoneDownload] = await Promise.all([
  phone.waitForEvent('download'),
  phone.getByRole('button', { name: 'Ekspor EPUB' }).click(),
])
console.log('HP_EPUB_FILE', phoneDownload.suggestedFilename())
await phone.getByRole('button', { name: 'Ekspor EPUB' }).scrollIntoViewIfNeeded()
await phone.waitForTimeout(400)
await phone.screenshot({ path: `${OUT}hp-tahap8-terbit.png` })
await phone.close()

// --- Desktop: halaman baca, cetak, perayaan ---
const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await completeThroughStage6(desktop)
await completeStage7(desktop)
await desktop.getByLabel(/Judul novel \(sementara\)/).fill('Api Terakhir di Mercusuar')
const [desktopDownload] = await Promise.all([
  desktop.waitForEvent('download'),
  desktop.getByRole('button', { name: 'Ekspor EPUB' }).click(),
])
console.log('DESKTOP_EPUB_FILE', desktopDownload.suggestedFilename())

await desktop.getByRole('button', { name: 'Lihat halaman baca' }).click()
await desktop.getByRole('heading', { name: 'Halaman baca' }).waitFor()
await desktop.waitForTimeout(600)
await desktop.screenshot({ path: `${OUT}desktop-halaman-baca.png` })
await desktop.getByRole('button', { name: 'Kembali ke peta' }).click()
await desktop.getByRole('button', { name: /Tahap 8 dari 8: Gerbang Terbit/ }).first().click()

await desktop.getByRole('button', { name: 'Ekspor PDF' }).click()
await desktop.getByRole('heading', { name: 'Api Terakhir di Mercusuar' }).waitFor()
await desktop.waitForTimeout(400)
await desktop.screenshot({ path: `${OUT}desktop-cetak.png` })
await desktop.emulateMedia({ media: 'print' })
const pdf = await desktop.pdf({ format: 'A4', printBackground: true })
console.log('PDF_HEADER', pdf.subarray(0, 4).toString(), 'PDF_BYTES', pdf.length)
await desktop.emulateMedia({ media: 'screen' })
await desktop.getByRole('button', { name: 'Kembali ke peta' }).click()
await desktop.getByRole('button', { name: /Tahap 8 dari 8: Gerbang Terbit/ }).first().click()

await desktop.getByRole('button', { name: 'Selesaikan tahap ini' }).click()
await desktop.getByRole('heading', { name: /Perjalananmu tuntas/ }).waitFor()
await desktop.waitForTimeout(900)
await desktop.screenshot({ path: `${OUT}desktop-perayaan-8-8.png` })
const progress = await desktop.getByRole('banner').getByText('8 dari 8 tahap').textContent()
console.log('PROGRESS', progress)

await browser.close()
console.log('DONE')
