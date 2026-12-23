// Screenshot Peta Cerita (form kartu + hasil Rapikan) desktop & HP.
// Pakai: node verification/peta-cerita-screenshots.mjs [sebelum]
// Tanpa argumen menulis nama final; dengan "sebelum" menambah akhiran -sebelum.
// Data contoh lokal di IndexedDB konteks browser sekali pakai — bukan data Sabil.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'

const suffix = process.argv[2] === 'sebelum' ? '-sebelum' : ''
const port = 4181
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--bypass-lock'], {
  stdio: 'ignore',
  detached: true,
})
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`)
      if (res.ok) return
    } catch { /* belum siap */ }
    await wait(500)
  }
  throw new Error('server preview tidak siap')
}

const seed = async (page) => {
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.evaluate(async () => {
    const node = (id, kind, name, x, y, profile = {}, extra = {}) => ({ id, kind, name, x, y, profile, ...extra })
    const state = {
      schemaVersion: 7,
      project: {
        judul: 'Pemburu Naga dan Pasangan Jiwa',
        projectTitle: 'Pemburu Naga dan Pasangan Jiwa',
        genre: 'Romansa Fantasi',
        logline: 'Pemburu naga miskin menerima kontrak membunuh naga terakhir.',
        tema: 'Kita memburu apa yang sebenarnya kita butuhkan.',
        targetPembaca: 'Perempuan dewasa muda',
        aturanDunia: 'Sisik naga yang diberikan mengikat dua jiwa.',
        lokasi: ['Sarang Api Terakhir', 'Kota Seribu Jerat', 'Hutan Abu'],
        characters: [
          { id: 'arka', nama: 'Arka', peran: 'protagonis', keinginan: 'Melunasi utang', kebutuhan: 'Memilih ikatan', luka: '', kebohongan: '', relasi: '', catatan: '' },
          { id: 'kael', nama: 'Kael', peran: 'antagonis', keinginan: 'Hidup', kebutuhan: 'Dipercaya', luka: '', kebohongan: '', relasi: '', catatan: '' },
          { id: 'sinta', nama: 'Sinta', peran: 'pendukung', keinginan: 'Naik pangkat', kebutuhan: 'Berani membelot', luka: '', kebohongan: '', relasi: '', catatan: '' },
        ],
        plotBeats: {},
        outline: [],
        scenes: [],
        manuscript: { targetBab1Kata: 500 },
        revision: { checks: {}, notes: {} },
        exports: [],
        covers: { front: null, back: null, spine: null },
        storyGraph: {
          nodes: [
            node('node:karakter:arka', 'tokoh', 'Arka', 210, 150, {
              peran: 'Protagonis — pemburu naga',
              latar: 'Anak yatim dari kampung jerat; utang keluarga membuatnya menerima kontrak apa pun.',
              sifatKuat: 'Tenang saat terdesak, setia pada janji.',
              sifatCacat: 'Mengukur semua orang dari harga buruannya.',
              keahlian: 'Membaca jejak dan memasang jerat',
              tujuanLuar: 'Melunasi utang dan membeli kembali rumah ibu',
              kebutuhanBatin: 'Berani memilih ikatan, bukan menjualnya',
              ketakutan: 'Menjadi seperti ayahnya yang menghilang',
              rahasia: 'Sisik pemberian Kael sudah terikat di pergelangannya',
              caraBicara: 'Pendek, tajam, jarang menyebut nama orang',
              penandaVisual: 'Syal abu dan pisau jerat berukir sisik',
            }, { sourceKey: 'karakter:arka', status: 'Hidup' }),
            node('node:karakter:kael', 'tokoh', 'Kael', 560, 420, { peran: 'Naga terakhir' }, { sourceKey: 'karakter:kael' }),
            node('node:karakter:sinta', 'tokoh', 'Sinta', 330, 520, { peran: 'Pemburu saingan' }, { sourceKey: 'karakter:sinta' }),
            node('faksi-1', 'faksi', 'Serikat Pemburu Jerat', 820, 160, { deskripsi: 'Serikat yang memegang kontrak buruan.' }),
            node('node:lokasi:0', 'tempat', 'Sarang Api Terakhir', 700, 560, {}, { sourceKey: 'lokasi:0' }),
            node('node:lokasi:1', 'tempat', 'Kota Seribu Jerat', 150, 430, {}, { sourceKey: 'lokasi:1' }),
            node('node:lokasi:2', 'tempat', 'Hutan Abu', 920, 380, {}, { sourceKey: 'lokasi:2' }),
            node('tujuan-1', 'tujuan', 'Melindungi Kael', 470, 230, { taruhan: 'Kael mati, ikatan putus' }),
            node('tujuan-2', 'tujuan', 'Melunasi utang keluarga', 90, 300, {}),
            node('halangan-1', 'halangan', 'Musim berburu pasangan jiwa', 640, 90, {}),
            node('halangan-2', 'halangan', 'Kontrak darah Serikat', 980, 560, {}),
          ],
          edges: [
            { id: 'e1', from: 'node:karakter:arka', to: 'node:karakter:kael', kind: 'hubungan', label: 'pasangan jiwa' },
            { id: 'e2', from: 'node:karakter:arka', to: 'tujuan-1', kind: 'tujuan', label: 'mengejar' },
            { id: 'e3', from: 'halangan-1', to: 'tujuan-1', kind: 'halangan', label: 'menghalangi' },
            { id: 'e4', from: 'faksi-1', to: 'node:karakter:arka', kind: 'hubungan', label: 'memegang kontraknya' },
            { id: 'e5', from: 'node:karakter:sinta', to: 'node:karakter:arka', kind: 'hubungan', label: 'saingan lama' },
          ],
          dismissedSources: [],
          dismissedEdges: [],
        },
        naraReports: [],
      },
      completed: ['dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot', 'hutan-scene', 'perpustakaan-draft', 'cermin-revisi', 'gerbang-terbit'],
      celebrationSeen: true,
      updatedAt: '2026-12-23T00:00:00.000Z',
    }
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('petanara', 2)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('project', 'readwrite')
        tx.objectStore('project').delete('library')
        tx.objectStore('project').put(state, 'current')
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
      request.onerror = () => reject(request.error)
    })
    localStorage.setItem('petanara-mode', '2d')
  })
  await page.reload()
  await page.getByText('8 dari 8 tahap', { exact: true }).waitFor()
  const menu = page.getByRole('button', { name: 'Menu utama' })
  if (await menu.isVisible().catch(() => false)) await menu.click()
  await page.getByRole('button', { name: 'Peta Cerita' }).first().click()
  await page.getByRole('heading', { name: 'Peta Cerita' }).waitFor()
  await wait(400)
}

try {
  await waitServer()
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
  })
  for (const [name, contextOptions] of [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['hp', { viewport: { width: 390, height: 758 }, isMobile: true, hasTouch: true }],
  ]) {
    const context = await browser.newContext(contextOptions)
    const page = await context.newPage()
    await seed(page)
    await page.getByRole('button', { name: 'Tokoh Arka' }).click()
    await wait(350)
    await page.screenshot({ path: `verification/peta-cerita-form-${name}${suffix}.png` })
    await page.getByRole('button', { name: 'Hubungkan ke…' }).click()
    await wait(350)
    await page.screenshot({ path: `verification/peta-cerita-pemilih-${name}${suffix}.png` })
    await page.getByRole('button', { name: 'Tutup pemilih simpul' }).click()
    await wait(200)
    await page.getByRole('button', { name: /Tutup kartu/ }).click()
    await wait(250)
    const rapikan = page.getByRole('button', { name: /Rapikan peta|Ya, rapikan/ })
    if (await rapikan.isVisible().catch(() => false)) {
      await rapikan.click()
      await wait(200)
      const confirm = page.getByRole('button', { name: 'Ya, rapikan' })
      if (await confirm.isVisible().catch(() => false)) await confirm.click()
      await wait(800)
    }
    await page.screenshot({ path: `verification/peta-cerita-rapikan-${name}${suffix}.png` })
    await context.close()
    console.log(`selesai ${name}${suffix}`)
  }
  await browser.close()
} finally {
  try { process.kill(-server.pid) } catch { server.kill() }
}
