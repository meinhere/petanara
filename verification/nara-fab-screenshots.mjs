import { chromium, devices } from '@playwright/test'

const out = process.argv[2]
const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    '/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
})
const context = await browser.newContext({
  ...devices['Pixel 7'],
  viewport: { width: 390, height: 758 },
})
const page = await context.newPage()
await page.goto('http://127.0.0.1:4173/')
await page.evaluate(async () => {
  const chapter = (index) => ({
    id: `bab-${index}`,
    judul: `Judul ${index}`,
    isi: '',
    content: {
      doc: null,
      text: Array(60).fill('Arka melangkah menyusuri hutan abu yang sunyi.').join(' '),
    },
  })
  const legacy = {
    schemaVersion: 3,
    project: {
      judul: 'Buku Uji', projectTitle: 'Buku Uji', genre: 'Romansa',
      logline: 'x', tema: 'x', targetPembaca: 'x', aturanDunia: 'x',
      lokasi: ['Desa Penebus'], characters: [],
      plotBeats: {
        'dunia-awal': 'x', panggilan: 'x', keraguan: 'x', 'titik-balik': 'x',
        'ujian-tengah': 'x', 'titik-terendah': 'x', klimaks: 'x', resolusi: 'x',
      },
      outline: Array.from({ length: 10 }, (_, i) => chapter(i + 1)),
      scenes: [], manuscript: { targetBab1Kata: 500 },
      revision: { checks: {}, notes: {} }, exports: [],
    },
    completed: [], celebrationSeen: true,
    updatedAt: '2026-12-23T08:00:00.000Z',
  }
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('petanara', 2)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('project', 'readwrite')
      tx.objectStore('project').delete('library')
      tx.objectStore('project').put(legacy, 'current')
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => reject(tx.error)
    }
    request.onerror = () => reject(request.error)
  })
  localStorage.setItem('petanara-mode', '2d')
})
await page.goto('http://127.0.0.1:4173/#editor')
await page.reload()
await page.getByRole('heading', { name: /Bab 1/ }).waitFor()
const fab = page.getByRole('button', { name: 'Buka Nara' })
await fab.waitFor()
const box = await fab.boundingBox()
console.log('fab box', JSON.stringify(box))
await page.screenshot({ path: out })
await browser.close()
