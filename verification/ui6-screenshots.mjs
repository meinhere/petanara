// Verifikasi gelombang UI 6: editor naskah mobile satu tampilan penuh
// (tab bawah Editor | Bab | Referensi). Preview lokal, impor backup
// proyek Sabil (1.199 kata), ukur overflow + tinggi area ketik di 390,
// screenshot HP & desktop. Mode "sebelum" via argumen: node ui6-screenshots.mjs sebelum
import { chromium } from 'playwright'

const BASE = 'http://127.0.0.1:4173'
const BACKUP = '/home/hatch/workspace/projects/novel-3d/backup-petanara-2026-12-21-1199kata.json'
const OUT = new URL('.', import.meta.url).pathname
const BEFORE = process.argv[2] === 'sebelum'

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
    () => document.querySelector('.brand-progress')?.textContent?.includes('6 dari 8'),
    null,
    { timeout: 15000 },
  )
  await page.waitForTimeout(1000)
}

async function measure(page, label) {
  const data = await page.evaluate(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { top: Math.round(r.top), height: Math.round(r.height), bottom: Math.round(r.bottom) }
    }
    return {
      viewport: window.innerHeight,
      mobileArea: rect('.editor-mobile-area'),
      header: rect('.editor-header-sticky'),
      scroll: rect('.editor-scroll'),
      paper: rect('.editor-paper'),
      prose: rect('.manuscript-prose'),
      bottomNav: rect('.editor-bottom-nav'),
    }
  })
  console.log(label, JSON.stringify(data))
  console.log(label, 'overflow horizontal:', await overflow(page))
}

// ---------- HP 390 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await importBackup(page)
  await page.goto(`${BASE}/#editor`)
  await page.waitForSelector('.editor-stats')
  await page.waitForTimeout(800)

  if (BEFORE) {
    await measure(page, 'HP sebelum:')
    await page.screenshot({ path: `${OUT}ui6-hp-editor-sebelum.png` })
    await page.close()
    await browser.close()
    console.log('selesai (sebelum)')
    process.exit(0)
  }

  await measure(page, 'HP editor:')
  await page.screenshot({ path: `${OUT}ui6-hp-editor.png` })

  // Ketik di area editor: kursor harus bisa masuk dan teks bertambah.
  await page.locator('.manuscript-prose').click()
  await page.keyboard.type(' Kalimat uji mobile.')
  await page.waitForTimeout(900)
  const stats = await page.locator('.editor-stats').getAttribute('aria-label')
  console.log('HP setelah mengetik, statistik:', stats)

  await page.getByRole('tab', { name: /Bab/ }).click()
  await page.waitForTimeout(400)
  await measure(page, 'HP tab Bab:')
  await page.screenshot({ path: `${OUT}ui6-hp-editor-bab.png` })

  // Pilih scene lain dari tab Bab -> kembali ke Editor.
  const entries = page.locator('.editor-mobile-panel .editor-entry')
  const count = await entries.count()
  console.log('HP tab Bab, jumlah entri:', count)
  await entries.nth(Math.min(1, count - 1)).click()
  await page.waitForTimeout(500)
  const editorVisible = await page.locator('.manuscript-prose').isVisible()
  const title = await page.locator('.editor-title').textContent()
  console.log('HP pilih scene -> editor tampil?', editorVisible, '| judul:', title)

  await page.getByRole('tab', { name: /Referensi/ }).click()
  await page.waitForTimeout(400)
  await measure(page, 'HP tab Referensi:')
  await page.screenshot({ path: `${OUT}ui6-hp-editor-referensi.png` })

  await page.getByRole('tab', { name: /Editor/ }).click()
  await page.waitForTimeout(400)
  console.log('HP kembali ke tab Editor, prose tampil?', await page.locator('.manuscript-prose').isVisible())
  await page.close()
}

// ---------- Desktop 1440 ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await importBackup(page)
  await page.goto(`${BASE}/#editor`)
  await page.waitForSelector('.editor-stats')
  await page.waitForTimeout(800)
  await measure(page, 'Desktop editor:')
  const sidebar = await page.locator('.editor-list').isVisible()
  const bottomNav = await page.locator('.editor-bottom-nav').isVisible().catch(() => false)
  console.log('Desktop sidebar tampil?', sidebar, '| nav bawah tampil?', bottomNav)
  await page.screenshot({ path: `${OUT}ui6-desktop-editor.png` })
  await page.close()
}

await browser.close()
console.log('selesai')
