// Verifikasi visual gelombang A/B/C: ikan & kapal bergerak, panel tahap
// 3–5 di HP, editor desktop+HP, kemajuan kata tahap 6, draw calls.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const BASE = 'http://127.0.0.1:4173'
const OUT = new URL('.', import.meta.url).pathname
await mkdir(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  args: ['--use-gl=swiftshader'],
})

async function pixelDiff(page, a, b) {
  return page.evaluate(
    async ([x, y]) => {
      const load = (src) =>
        new Promise((resolve) => {
          const img = new Image()
          img.onload = () => resolve(img)
          img.src = `data:image/png;base64,${src}`
        })
      const [ia, ib] = await Promise.all([load(x), load(y)])
      const canvas = document.createElement('canvas')
      canvas.width = ia.width
      canvas.height = ia.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(ia, 0, 0)
      const da = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      ctx.drawImage(ib, 0, 0)
      const db = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      let diff = 0
      for (let i = 0; i < da.length; i += 16) {
        if (Math.abs(da[i] - db[i]) > 12) diff++
      }
      return (diff / (da.length / 16)) * 100
    },
    [a.toString('base64'), b.toString('base64')],
  )
}

// --- Desktop: laut hidup (ikan melompat + kapal berlayar) ---
const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await desktop.goto(BASE)
await desktop.getByRole('button', { name: 'Lihat peta dulu' }).click()
await desktop.waitForTimeout(2500)
const t0 = await desktop.screenshot({ path: `${OUT}laut-t0.png` })
await desktop.waitForTimeout(1800)
await desktop.screenshot({ path: `${OUT}laut-tengah.png` })
await desktop.waitForTimeout(2200)
const t1 = await desktop.screenshot({ path: `${OUT}laut-t1.png` })
// Rangkaian frame rapat untuk menangkap ikan di udara.
for (let i = 1; i <= 6; i++) {
  await desktop.screenshot({ path: `${OUT}laut-ikan-${i}.png` })
  await desktop.waitForTimeout(450)
}
const seaDiff = await pixelDiff(desktop, t0, t1)
const info = await desktop.evaluate(() => window.__petanaraInfo ?? null)
console.log('SEA_DIFF_PCT', seaDiff.toFixed(2))
console.log('RENDERER_INFO', JSON.stringify(info))

// --- Alur 2D sampai tahap 5 di HP untuk screenshot panel ---
const phone = await browser.newPage({
  viewport: { width: 390, height: 758 },
  isMobile: true,
  hasTouch: true,
})
await phone.goto(BASE)
await phone.getByRole('button', { name: 'Pakai mode 2D' }).click()
await phone.getByRole('button', { name: /Tahap 1 dari 8: Dermaga Premis/ }).click()
await phone.getByLabel(/Logline/).fill('Seorang penjaga mercusuar harus menyalakan api terakhir.')
await phone.getByLabel(/^Tema$/).fill('keberanian melepaskan masa lalu')
await phone.getByRole('button', { name: /Selesaikan & lanjut ke Gunung Dunia/ }).click()
await phone.getByLabel(/Aturan dunia/).fill('Setiap mantra menghapus satu ingatan pemakainya.')
await phone.getByLabel(/Lokasi penting 1/).fill('Mercusuar Terakhir')
await phone.getByLabel(/Lokasi penting 2/).fill('Kota Garam')
await phone.getByRole('button', { name: /Selesaikan & lanjut ke Kota Karakter/ }).click()

await phone.getByRole('button', { name: 'Tambah protagonis' }).click()
await phone.getByLabel(/Nama protagonis/).fill('Nara')
await phone.getByLabel(/Keinginan Nara/).fill('membuktikan dirinya layak menjaga mercusuar')
await phone.getByLabel(/Kebutuhan Nara/).fill('berani melepaskan ingatan tentang ibunya')
await phone.getByRole('button', { name: 'Tambah antagonis' }).click()
await phone.getByLabel(/Nama antagonis/).fill('Sang Laksamana')
await phone.evaluate(() => document.querySelector('.stage-panel-body')?.scrollTo(0, 0))
await phone.screenshot({ path: `${OUT}hp-tahap3-karakter.png` })
await phone.getByRole('button', { name: /Selesaikan & lanjut ke Menara Plot/ }).click()

const beats = [
  'Nara menjaga mercusuar yang hampir tidak pernah menyala.',
  'Armada bayangan terlihat di cakrawala saat fajar.',
  'Nara takut api mercusuar menuntut ingatan tentang ibunya.',
  'Api padam total dan Nara tidak bisa lagi menunggu.',
  'Nara menyalakan api kecil dan kehilangan ingatan pertamanya.',
  'Kota Garam menyerah dan Nara ditinggal penjaga lama.',
  'Nara menyalakan api terakhir dengan ingatan tentang ibunya.',
  'Mercusuar menyala dan Nara belajar hidup tanpa ingatan itu.',
]
const beatLabels = ['Dunia Awal', 'Panggilan', 'Keraguan', 'Titik Balik', 'Ujian Tengah', 'Titik Terendah', 'Klimaks', 'Resolusi']
for (const [i, label] of beatLabels.entries()) {
  await phone.getByLabel(new RegExp(`Beat ${i + 1}: ${label}`)).fill(beats[i])
}
await phone.getByRole('button', { name: 'Tambah bab outline' }).click()
await phone.getByLabel(/Judul kerja bab 1/).fill('Kabut pertama')
await phone.getByLabel(/Isi bab 1/).fill('Nara menyalakan api sebelum senja.')
await phone.evaluate(() => document.querySelector('.stage-panel-body')?.scrollTo(0, 0))
await phone.screenshot({ path: `${OUT}hp-tahap4-plot.png` })
await phone.getByRole('button', { name: /Selesaikan & lanjut ke Hutan Scene/ }).click()

const scenes = [
  ['Kabut turun', 'menyalakan api sebelum senja', 'sumbu basah oleh kabut'],
  ['Api padam', 'mencari sumbu kering', 'penjaga lama melarangnya naik'],
  ['Pilihan pertama', 'memilih ingatan yang dikorbankan', 'api menuntut harga'],
]
for (const [i, [judul, tujuan, konflik]] of scenes.entries()) {
  await phone.getByRole('button', { name: 'Tambah scene di bab 1' }).click()
  const card = phone.getByRole('article', { name: new RegExp(`Kartu Scene ${i + 1} bab 1`) })
  await card.getByLabel(/Tujuan scene/).fill(tujuan)
  await card.getByLabel(/Konflik \(halangan\)/).fill(konflik)
  await card.getByLabel(new RegExp(`Judul Scene ${i + 1} bab 1`)).fill(judul)
}
await phone.evaluate(() => document.querySelector('.stage-panel-body')?.scrollTo(0, 0))
await phone.screenshot({ path: `${OUT}hp-tahap5-scene.png` })
await phone.getByRole('button', { name: /Selesaikan & lanjut ke Perpustakaan Draft/ }).click()

// Editor di HP: tulis scene pertama.
await phone.waitForTimeout(1500)
await phone.getByRole('button', { name: 'Tutup panel tahap' }).dispatchEvent('click')
await phone.getByRole('button', { name: /Tahap 5 dari 8: Hutan Scene/ }).first().click()
const writeBtn = phone.getByRole('button', { name: 'Tulis scene ini' }).first()
await writeBtn.scrollIntoViewIfNeeded()
await writeBtn.dispatchEvent('click')
await phone.locator('.manuscript-prose').click()
await phone.keyboard.type('Kabut turun ke dermaga sebelum fajar menyingsing di ufuk timur.')
await phone.waitForTimeout(1600)
await phone.screenshot({ path: `${OUT}hp-editor.png` })

// Tahap 6: kemajuan kata.
await phone.getByRole('button', { name: 'Kembali ke peta' }).click()
await phone.getByRole('button', { name: /Tahap 6 dari 8: Perpustakaan Draft/ }).first().dispatchEvent('click')
await phone.getByLabel(/Target kata bab 1/).fill('10')
await phone.waitForTimeout(900)
await phone.screenshot({ path: `${OUT}hp-tahap6-kemajuan.png` })
const progressText = await phone.getByText(/dari 10 kata/).textContent()
console.log('STAGE6_PROGRESS', progressText)

// Editor desktop dengan data yang sama (konteks terpisah: buat bab bebas).
await desktop.goto(`${BASE}/#editor`)
await desktop.getByRole('button', { name: 'Tambah bab bebas' }).first().click()
await desktop.locator('.manuscript-prose').click()
await desktop.keyboard.type('Bab ini dibuka dengan kabut yang turun perlahan ke dermaga tua.')
await desktop.waitForTimeout(1200)
await desktop.screenshot({ path: `${OUT}desktop-editor.png` })

await browser.close()
console.log('DONE')
