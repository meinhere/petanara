// Verifikasi visual ritme menulis + pengingat ekspor JSON:
// seed proyek 3.150 kata dengan snapshot ritme 5 hari (streak 2, hari ini
// 650 kata) dan ekspor JSON terakhir 9 hari lalu, lalu screenshot banner
// dan kalender streak di desktop (1440px) dan HP (390px).
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'

const OUT = new URL('.', import.meta.url).pathname
const BASE = 'http://127.0.0.1:4174'
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM_PATH

const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4174'], {
  cwd: new URL('..', import.meta.url).pathname,
  stdio: 'ignore',
})

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE)
      if (res.ok) return
    } catch {
      // server belum siap
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('Server preview tidak siap')
}

const jakartaKey = (date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)

function addDays(key, days) {
  const [y, m, d] = key.split('-').map(Number)
  const shifted = new Date(Date.UTC(y, m - 1, d) + days * 86_400_000)
  return shifted.toISOString().slice(0, 10)
}

const today = jakartaKey(new Date())
const snapshots = {
  [addDays(today, -4)]: 0,
  [addDays(today, -3)]: 200,
  [addDays(today, -2)]: 1300,
  [addDays(today, -1)]: 2500,
  [today]: 3150,
}
// 9 kata per kalimat × 350 kalimat = 3.150 kata persis.
const sentence = 'Kabut turun ke dermaga sebelum fajar menyingsing di mercusuar.'
const paragraphs = Array.from({ length: 35 }, () => Array(10).fill(sentence).join(' '))
const manuscriptText = paragraphs.join('\n\n')

const projectState = {
  schemaVersion: 3,
  project: {
    judul: 'Api Terakhir di Mercusuar',
    projectTitle: 'Api Terakhir di Mercusuar',
    genre: 'Fantasi',
    logline: 'Seorang penjaga mercusuar harus menyalakan api terakhir sebelum armada bayangan tiba.',
    tema: 'keberanian melepaskan masa lalu',
    targetPembaca: 'pembaca fantasi remaja',
    aturanDunia: 'Setiap mantra menghapus satu ingatan pemakainya.',
    lokasi: ['Mercusuar Terakhir', 'Kota Garam', ''],
    characters: [],
    plotBeats: {
      'dunia-awal': 'Nara menjaga mercusuar yang hampir tidak pernah menyala.',
      panggilan: 'Armada bayangan terlihat di cakrawala saat fajar.',
      keraguan: 'Nara takut api mercusuar menuntut ingatan tentang ibunya.',
      'titik-balik': 'Api padam total dan Nara tidak bisa lagi menunggu.',
      'ujian-tengah': 'Nara menyalakan api kecil dan kehilangan ingatan pertamanya.',
      'titik-terendah': 'Kota Garam menyerah dan Nara ditinggal penjaga lama.',
      klimaks: 'Nara menyalakan api terakhir dengan ingatan tentang ibunya.',
      resolusi: 'Mercusuar menyala dan Nara belajar hidup tanpa ingatan itu.',
    },
    outline: [
      {
        id: 'bab1',
        judul: 'Kabut pertama',
        isi: 'Nara menyalakan api sebelum senja.',
        content: { doc: null, text: manuscriptText },
      },
    ],
    scenes: [],
    manuscript: { targetBab1Kata: 500 },
    revision: {
      checks: Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [`revisi-${i + 1}`, false]),
      ),
      notes: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`revisi-${i + 1}`, ''])),
    },
    exports: [],
  },
  completed: ['dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot', 'hutan-scene'],
  celebrationSeen: false,
  updatedAt: new Date().toISOString(),
}

async function seed(page) {
  await page.goto(BASE)
  await page.waitForTimeout(800)
  await page.evaluate(
    async ({ state, rhythm, backup }) => {
      localStorage.setItem('petanara-mode', '2d')
      localStorage.setItem('petanara-theme', 'day')
      localStorage.setItem('petanara-rhythm', JSON.stringify(rhythm))
      localStorage.setItem('petanara-json-backup', JSON.stringify(backup))
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('petanara', 2)
        request.onupgradeneeded = () => request.result.createObjectStore('project')
        request.onsuccess = () => {
          const tx = request.result.transaction('project', 'readwrite')
          tx.objectStore('project').put(state, 'current')
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        }
        request.onerror = () => reject(request.error)
      })
    },
    {
      state: projectState,
      rhythm: { targetHarian: 1000, snapshots },
      backup: {
        lastExportAt: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString(),
        snoozeUntil: null,
      },
    },
  )
  await page.reload()
  await page.waitForTimeout(1200)
}

await waitForServer()
const browser = await chromium.launch(EXECUTABLE ? { executablePath: EXECUTABLE } : {})
const report = { consoleErrors: [], checks: {} }

try {
  // --- Desktop ---
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  desktop.on('console', (msg) => {
    if (msg.type() === 'error') report.consoleErrors.push(msg.text())
  })
  desktop.on('pageerror', (err) => report.consoleErrors.push(String(err)))
  await seed(desktop)

  const banner = desktop.getByRole('status', { name: 'Pengingat cadangan JSON' })
  await banner.waitFor({ state: 'visible', timeout: 10000 })
  report.checks.bannerDesktop = await banner.innerText()
  await desktop.screenshot({ path: `${OUT}ritme-desktop-banner.png` })

  await desktop.getByRole('button', { name: /Tahap 6 dari 8: Perpustakaan Draft/ }).first().click()
  await desktop.getByRole('heading', { name: 'Perpustakaan Draft' }).waitFor()
  await desktop.locator('.rhythm-panel').scrollIntoViewIfNeeded()
  await desktop.waitForTimeout(600)
  report.checks.streakDesktop = await desktop
    .locator('.rhythm-panel .rhythm-streak')
    .innerText()
  report.checks.metDaysDesktop = await desktop
    .locator('.rhythm-day-met')
    .count()
  await desktop.screenshot({ path: `${OUT}ritme-desktop-kalender.png` })

  // Ekspor dari banner: unduhan terjadi dan banner hilang.
  const [download] = await Promise.all([
    desktop.waitForEvent('download'),
    desktop.getByRole('button', { name: /Ekspor JSON sekarang/ }).click(),
  ])
  report.checks.downloadName = download.suggestedFilename()
  await desktop.waitForTimeout(600)
  report.checks.bannerAfterExport = await banner.isVisible().catch(() => false)

  // Editor: strip ritme tampil.
  await desktop.getByRole('button', { name: 'Editor naskah' }).first().click()
  await desktop.getByRole('heading', { name: 'Editor naskah' }).waitFor()
  await desktop.waitForTimeout(800)
  report.checks.editorStrip = await desktop.locator('.rhythm-strip').innerText()
  await desktop.screenshot({ path: `${OUT}ritme-desktop-editor.png` })

  // --- HP 390px ---
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
  mobile.on('pageerror', (err) => report.consoleErrors.push(String(err)))
  await seed(mobile)

  const mobileBanner = mobile.getByRole('status', { name: 'Pengingat cadangan JSON' })
  await mobileBanner.waitFor({ state: 'visible', timeout: 10000 })
  report.checks.bannerHp = await mobileBanner.innerText()
  await mobile.screenshot({ path: `${OUT}ritme-hp-banner.png` })

  await mobile.getByRole('button', { name: /Tahap 6 dari 8: Perpustakaan Draft/ }).first().click()
  await mobile.getByRole('heading', { name: 'Perpustakaan Draft' }).waitFor()
  await mobile.locator('.rhythm-calendar').scrollIntoViewIfNeeded()
  await mobile.waitForTimeout(600)
  report.checks.streakHp = await mobile.locator('.rhythm-panel .rhythm-streak').innerText()
  report.checks.overflowHp = await mobile.evaluate(
    () => document.documentElement.scrollWidth - 390,
  )
  await mobile.screenshot({ path: `${OUT}ritme-hp-kalender.png` })
} finally {
  await browser.close()
  server.kill()
}

report.consoleErrors = report.consoleErrors.filter(
  (e) => !e.includes('ERR_TUNNEL') && !e.includes('fonts.g'),
)
console.log('REPORT', JSON.stringify(report, null, 2))
console.log('SELESAI')
