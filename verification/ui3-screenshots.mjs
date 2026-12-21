// Verifikasi gelombang UI 3: topbar semula + dropdown Ekspor/Impor,
// overflow panel tahap 6, editor sederhana dengan chip statistik berikon.
// Preview lokal, impor backup proyek Sabil (6/8, Bab 1 1.199 kata),
// screenshot desktop 1440 & HP 390, ukur overflow horizontal.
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

async function openStage6(page) {
  // Label peta bergerak (proyeksi 3D), jadi klik lewat dispatchEvent.
  await page.getByRole('button', { name: /Perpustakaan Draft/ }).first().dispatchEvent('click')
  await page.waitForSelector('.rhythm-panel')
  await page.waitForTimeout(600)
}

// ---------- Desktop 1440 ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await importBackup(page)

  await page.screenshot({ path: `${OUT}ui3-desktop-topbar.png` })
  console.log('overflow desktop (topbar):', await overflow(page))

  await page.getByRole('button', { name: /Ekspor\/Impor/ }).click()
  await page.waitForSelector('.topbar-menu-compact .topbar-menu-panel')
  await page.screenshot({ path: `${OUT}ui3-desktop-dropdown-ekspor.png` })
  console.log('overflow desktop (dropdown Ekspor/Impor):', await overflow(page))
  await page.keyboard.press('Escape')

  await openStage6(page)
  await page.screenshot({ path: `${OUT}ui3-desktop-panel-tahap6.png` })
  console.log('overflow desktop (panel tahap 6):', await overflow(page), 'panel-body:', await panelOverflow(page))

  await page.getByRole('button', { name: 'Editor naskah' }).first().click()
  await page.waitForSelector('.editor-stats')
  await page.waitForTimeout(800)
  const hasStrip = await page.evaluate(() => Boolean(document.querySelector('.rhythm-strip')))
  const hasIndicator = await page.evaluate(() => Boolean(document.querySelector('.word-indicator')))
  console.log('editor: rhythm-strip ada?', hasStrip, '| word-indicator ada?', hasIndicator)
  await page.screenshot({ path: `${OUT}ui3-desktop-editor.png` })
  console.log('overflow desktop (editor):', await overflow(page))
  await page.close()
}

// ---------- HP 390 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await importBackup(page)

  await openStage6(page)
  await page.screenshot({ path: `${OUT}ui3-hp-panel-tahap6.png` })
  console.log('overflow HP (panel tahap 6):', await overflow(page), 'panel-body:', await panelOverflow(page))

  await page.getByRole('button', { name: 'Menu utama' }).click()
  await page.getByRole('button', { name: 'Editor naskah', exact: true }).click()
  await page.waitForSelector('.editor-stats')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${OUT}ui3-hp-editor.png` })
  console.log('overflow HP (editor):', await overflow(page))
  await page.close()
}

await browser.close()
console.log('selesai')
