// Verifikasi gelombang UI 5: pembaca dokumen berhalaman di #baca.
// Preview lokal port 4174, impor backup proyek Sabil (5 bab -> 7 halaman),
// screenshot desktop 1440 & HP 390, ukur overflow horizontal di semua
// keadaan, dan buktikan daftar isi/zoom/rotate benar-benar bekerja.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'

const BASE = 'http://127.0.0.1:4174'
const BACKUP = '/home/hatch/workspace/projects/novel-3d/backup-petanara-2026-12-21-1199kata.json'
const OUT = new URL('.', import.meta.url).pathname

let preview = null
async function serverReady() {
  try {
    const res = await fetch(BASE)
    return res.ok
  } catch {
    return false
  }
}
if (!(await serverReady())) {
  preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4174'],
    { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' },
  )
  for (let i = 0; i < 60; i++) {
    if (await serverReady()) break
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}
if (!(await serverReady())) {
  throw new Error(`Preview tidak bisa dijangkau di ${BASE}`)
}

const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_PATH ??
    '/home/hatch/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
})

async function overflow(page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
}

async function importBackup(page) {
  await page.goto(BASE)
  await page.waitForSelector('.brand-progress')
  await page.setInputFiles('input[type="file"]', BACKUP)
  await page.waitForFunction(
    () => document.querySelector('.brand-progress')?.textContent?.includes('6 dari 8'),
    null,
    { timeout: 15000 },
  )
  await page.waitForTimeout(800)
}

async function openReader(page) {
  await page.goto(`${BASE}/#baca`)
  await page.waitForSelector('.reader-topbar')
  await page.waitForTimeout(400)
}

async function indicator(page) {
  return page.locator('.reader-page-indicator').textContent()
}

// ---------- Desktop 1440 ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await importBackup(page)
  await openReader(page)
  console.log('desktop: indikator awal', await indicator(page))
  console.log('overflow desktop (halaman judul):', await overflow(page))
  await page.screenshot({ path: `${OUT}ui5-desktop-baca-topbar.png` })

  await page.getByRole('button', { name: 'Daftar isi' }).click()
  await page.waitForSelector('.reader-toc')
  await page.waitForTimeout(350)
  const tocItems = await page.locator('.reader-toc-item').allTextContents()
  console.log('desktop: daftar isi', JSON.stringify(tocItems.map((t) => t.trim())))
  console.log('overflow desktop (daftar isi terbuka):', await overflow(page))
  await page.screenshot({ path: `${OUT}ui5-desktop-baca-daftar-isi.png` })

  await page.getByRole('button', { name: /Bab 1/ }).click()
  await page.waitForTimeout(350)
  console.log('desktop: setelah lompat Bab 1, indikator', await indicator(page))
  console.log('overflow desktop (halaman bab):', await overflow(page))
  await page.screenshot({ path: `${OUT}ui5-desktop-baca-bab.png` })

  // Zoom ke 150% (5x zoom masuk dari 100%).
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Zoom masuk' }).click()
  }
  await page.waitForTimeout(300)
  console.log(
    'desktop: zoom sekarang',
    await page.locator('.reader-zoom-value').textContent(),
    'overflow:',
    await overflow(page),
  )

  // Fit-to-screen di desktop harus di atas 100%.
  await page.getByRole('button', { name: 'Pas ke lebar layar' }).click()
  await page.waitForTimeout(300)
  console.log(
    'desktop: setelah fit zoom',
    await page.locator('.reader-zoom-value').textContent(),
    'overflow:',
    await overflow(page),
  )
  await page.getByRole('button', { name: /Zoom \d+ persen/ }).click()
  await page.waitForTimeout(200)

  // Rotate 90: lembar menyamping, tetap muat, gulir roda tetikus bekerja.
  await page.getByRole('button', { name: /Putar halaman/ }).click()
  await page.waitForTimeout(450)
  const rotated = await page.evaluate(() => {
    const wrap = document.querySelector('.reader-sheet-wrap')
    const rect = wrap.getBoundingClientRect()
    return {
      transform: getComputedStyle(wrap).transform,
      rect: {
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        top: Math.round(rect.top),
        bottom: Math.round(rect.bottom),
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    }
  })
  console.log('desktop: setelah rotate 90', JSON.stringify(rotated))
  console.log('overflow desktop (setelah rotate):', await overflow(page))
  const scrollBefore = await page.evaluate(
    () => document.querySelector('.reader-sheet').scrollTop,
  )
  await page.mouse.move(720, 450)
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(400)
  const scrollAfter = await page.evaluate(
    () => document.querySelector('.reader-sheet').scrollTop,
  )
  console.log('desktop: gulir lembar terputar', scrollBefore, '->', scrollAfter)
  await page.screenshot({ path: `${OUT}ui5-desktop-baca-rotate.png` })
  await page.close()
}

// ---------- HP 390 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await importBackup(page)
  await openReader(page)
  console.log('hp: indikator awal', await indicator(page))
  console.log('overflow hp (halaman judul):', await overflow(page))
  await page.screenshot({ path: `${OUT}ui5-hp-baca.png` })

  await page.getByRole('button', { name: 'Daftar isi' }).click()
  await page.waitForSelector('.reader-toc')
  await page.waitForTimeout(350)
  console.log('overflow hp (daftar isi terbuka):', await overflow(page))
  await page.screenshot({ path: `${OUT}ui5-hp-baca-daftar-isi.png` })

  await page.getByRole('button', { name: /Bab 1/ }).click()
  await page.waitForTimeout(350)
  console.log('hp: setelah lompat Bab 1, indikator', await indicator(page))
  console.log('overflow hp (halaman bab):', await overflow(page))

  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Zoom masuk' }).click()
  }
  await page.waitForTimeout(300)
  console.log(
    'hp: zoom sekarang',
    await page.locator('.reader-zoom-value').textContent(),
    'overflow:',
    await overflow(page),
  )

  await page.getByRole('button', { name: 'Pas ke lebar layar' }).click()
  await page.waitForTimeout(300)
  console.log(
    'hp: setelah fit zoom',
    await page.locator('.reader-zoom-value').textContent(),
    'overflow:',
    await overflow(page),
  )

  await page.getByRole('button', { name: /Putar halaman/ }).click()
  await page.waitForTimeout(450)
  const rotated = await page.evaluate(() => {
    const wrap = document.querySelector('.reader-sheet-wrap')
    const rect = wrap.getBoundingClientRect()
    return {
      rect: {
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        top: Math.round(rect.top),
        bottom: Math.round(rect.bottom),
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    }
  })
  console.log('hp: setelah rotate 90', JSON.stringify(rotated))
  console.log('overflow hp (setelah rotate):', await overflow(page))
  await page.screenshot({ path: `${OUT}ui5-hp-baca-rotate.png` })
  await page.close()
}

await browser.close()
preview?.kill()
console.log('selesai')
