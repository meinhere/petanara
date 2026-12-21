// Verifikasi gelombang UI 2: skala font 0,75, dropdown topbar, header
// editor sticky, indikator kata, sidebar Bab vs Referensi.
// Menjalankan preview lokal, mengimpor backup proyek Sabil (5/8, 331 kata),
// lalu mengambil screenshot desktop 1440 & HP 390 dan mengukur overflow.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const BASE = 'http://127.0.0.1:4173'
const BACKUP = '/home/hatch/workspace/projects/novel-3d/backup-petanara-2026-12-21.json'
const OUT = new URL('.', import.meta.url).pathname

const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_PATH ??
    '/home/hatch/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
})

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}

async function importBackup(page) {
  await page.goto(BASE)
  await page.waitForSelector('.brand-progress')
  await page.setInputFiles('input[type="file"]', BACKUP)
  await page.waitForFunction(
    () => document.querySelector('.brand-progress')?.textContent?.includes('5 dari 8'),
    null,
    { timeout: 15000 },
  )
}

// ---------- Desktop 1440 ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await importBackup(page)
  await page.waitForTimeout(1500)

  // Dropdown Menu desktop terbuka
  await page.getByRole('button', { name: /^Menu/ }).click()
  await page.waitForSelector('.topbar-menu-desktop .topbar-menu-panel')
  await page.screenshot({ path: `${OUT}ui2-desktop-topbar.png` })
  const desktopOverflow = await overflow(page)
  console.log('overflow desktop (dropdown terbuka):', desktopOverflow)
  await page.keyboard.press('Escape')

  // Editor: header sticky + sidebar + indikator
  await page.getByRole('button', { name: 'Editor naskah' }).first().click()
  await page.waitForSelector('.editor-header-sticky')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${OUT}ui2-desktop-editor.png` })

  // Geser naskah: header harus tetap terlihat pada posisi yang sama
  const headerTopBefore = await page.evaluate(() =>
    document.querySelector('.editor-header-sticky')?.getBoundingClientRect().top,
  )
  await page.evaluate(() => {
    const scroller = document.querySelector('.editor-scroll')
    if (scroller) scroller.scrollTop = scroller.scrollHeight
  })
  await page.waitForTimeout(400)
  const headerTopAfter = await page.evaluate(() =>
    document.querySelector('.editor-header-sticky')?.getBoundingClientRect().top,
  )
  console.log(
    'header tetap terlihat setelah geser:',
    headerTopBefore !== undefined && headerTopBefore === headerTopAfter,
    `(top ${headerTopBefore} -> ${headerTopAfter})`,
  )
  await page.screenshot({ path: `${OUT}ui2-desktop-editor-geser.png` })

  // Sidebar digeser ke kartu Referensi
  await page.evaluate(() => {
    const list = document.querySelector('.editor-list')
    if (list) list.scrollTop = list.scrollHeight
  })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}ui2-desktop-referensi.png` })

  // Pemisah scene lewat toolbar lalu ekspor .md harus memuat ***
  await page.locator('.manuscript-prose').click()
  await page.keyboard.press('End')
  await page.getByRole('button', { name: 'Pemisah scene ***' }).click()
  await page.waitForTimeout(900)
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Ekspor .md' }).click()
  const download = await downloadPromise
  const mdPath = `${OUT}ui2-ekspor-uji.md`
  await download.saveAs(mdPath)
  const md = readFileSync(mdPath, 'utf8')
  console.log('ekspor .md memuat ***:', md.includes('\n***\n'))
  console.log('ekspor .md memuat draf 331 kata:', md.includes('Pagi di Kota Seribu Jerat'))
  console.log('overflow desktop editor:', await overflow(page))
  await page.close()
}

// ---------- Rute #editor tidak memuat chunk three ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const requested = []
  page.on('request', (request) => requested.push(request.url()))
  await page.goto(`${BASE}/#editor`)
  await page.waitForTimeout(2000)
  const threeLoaded = requested.some((url) => /three|JourneyMap/.test(url))
  console.log('rute #editor memuat chunk three/JourneyMap:', threeLoaded)
  await page.close()
}

// ---------- HP 390 ----------
{
  const page = await browser.newPage({
    viewport: { width: 390, height: 758 },
    isMobile: true,
    hasTouch: true,
  })
  await importBackup(page)
  await page.waitForTimeout(1500)

  await page.getByRole('button', { name: 'Menu utama' }).click()
  await page.waitForSelector('.topbar-menu-mobile .topbar-menu-panel')
  await page.screenshot({ path: `${OUT}ui2-hp-menu.png` })
  console.log('overflow HP (menu terbuka):', await overflow(page))
  await page.getByRole('button', { name: 'Editor naskah' }).click()

  await page.waitForSelector('.editor-header-sticky')
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${OUT}ui2-hp-editor.png` })
  console.log('overflow HP editor:', await overflow(page))

  await page.getByRole('tab', { name: /Referensi/ }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}ui2-hp-referensi.png` })
  console.log('overflow HP referensi:', await overflow(page))
  await page.close()
}

await browser.close()
console.log('selesai')
