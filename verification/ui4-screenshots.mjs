// Verifikasi gelombang UI 4: tombol tahap sebelumnya/sesudahnya di panel tahap.
// Preview lokal, impor backup proyek Sabil (6/8, Bab 1 1.199 kata),
// screenshot desktop 1440 & HP 390, ukur overflow horizontal dan
// buktikan klik navigasi benar-benar berpindah tahap.
import { chromium } from 'playwright'

const BASE = 'http://127.0.0.1:4173'
const BACKUP = '/home/hatch/workspace/projects/novel-3d/backup-petanara-2026-12-21-1199kata.json'
const OUT = new URL('.', import.meta.url).pathname

const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_PATH ??
    '/home/hatch/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
})

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}

async function panelOverflow(page) {
  return page.evaluate(() => {
    const body = document.querySelector('.stage-panel-body')
    if (!body) return null
    return body.scrollWidth - body.clientWidth
  })
}

async function navMetrics(page) {
  return page.evaluate(() => {
    const nav = document.querySelector('.stage-nav')
    if (!nav) return null
    const buttons = [...nav.querySelectorAll('button')].map((btn) => {
      const rect = btn.getBoundingClientRect()
      return {
        label: btn.getAttribute('aria-label') ?? btn.textContent.trim(),
        disabled: btn.disabled,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        inViewport: rect.left >= 0 && rect.right <= window.innerWidth,
      }
    })
    return {
      navOverflow: nav.scrollWidth - nav.clientWidth,
      buttons,
    }
  })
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
  await page.waitForTimeout(1200)
}

async function openStage(page, namePattern) {
  // Label peta bergerak (proyeksi 3D), jadi klik lewat dispatchEvent.
  await page.getByRole('button', { name: namePattern }).first().dispatchEvent('click')
  await page.waitForSelector('.stage-nav')
  await page.waitForTimeout(700)
}

async function heading(page) {
  return page.locator('.stage-title').textContent()
}

// ---------- Desktop 1440 ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await importBackup(page)

  await openStage(page, /Perpustakaan Draft/)
  console.log('desktop: panel terbuka di tahap', await heading(page))
  console.log('desktop: metrik navigasi', JSON.stringify(await navMetrics(page)))
  await page.screenshot({ path: `${OUT}ui4-desktop-panel-navigasi.png` })
  console.log(
    'overflow desktop (panel tahap 6):',
    await overflow(page),
    'panel-body:',
    await panelOverflow(page),
  )

  // Klik "sesudahnya" menuju Cermin Revisi (tahap aktif berikutnya).
  await page
    .getByRole('button', { name: 'Ke tahap sesudahnya: Cermin Revisi' })
    .click()
  await page.waitForFunction(
    () => document.querySelector('.stage-title')?.textContent === 'Cermin Revisi',
    null,
    { timeout: 10000 },
  )
  console.log('desktop: setelah klik sesudahnya ->', await heading(page))
  console.log('desktop: metrik navigasi tahap 7', JSON.stringify(await navMetrics(page)))

  // Klik "sebelumnya" kembali ke Perpustakaan Draft.
  await page
    .getByRole('button', { name: 'Ke tahap sebelumnya: Perpustakaan Draft' })
    .click()
  await page.waitForFunction(
    () => document.querySelector('.stage-title')?.textContent === 'Perpustakaan Draft',
    null,
    { timeout: 10000 },
  )
  console.log('desktop: setelah klik sebelumnya ->', await heading(page))

  // Tahap 1: tombol sebelumnya nonaktif.
  await openStage(page, /Dermaga Premis/)
  console.log('desktop: panel tahap 1, metrik navigasi', JSON.stringify(await navMetrics(page)))
  await page.screenshot({ path: `${OUT}ui4-desktop-panel-tahap1.png` })
  console.log(
    'overflow desktop (panel tahap 1):',
    await overflow(page),
    'panel-body:',
    await panelOverflow(page),
  )
  await page.close()
}

// ---------- HP 390 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await importBackup(page)

  await openStage(page, /Perpustakaan Draft/)
  console.log('HP: panel terbuka di tahap', await heading(page))
  console.log('HP: metrik navigasi', JSON.stringify(await navMetrics(page)))
  await page.screenshot({ path: `${OUT}ui4-hp-panel-navigasi.png` })
  console.log(
    'overflow HP (panel tahap 6):',
    await overflow(page),
    'panel-body:',
    await panelOverflow(page),
  )

  await page
    .getByRole('button', { name: 'Ke tahap sesudahnya: Cermin Revisi' })
    .click()
  await page.waitForFunction(
    () => document.querySelector('.stage-title')?.textContent === 'Cermin Revisi',
    null,
    { timeout: 10000 },
  )
  console.log('HP: setelah klik sesudahnya ->', await heading(page))
  console.log('overflow HP (panel tahap 7):', await overflow(page))
  await page.close()
}

await browser.close()
console.log('selesai')
