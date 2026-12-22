// Verifikasi penyesuaian gelombang UI 5: di mobile judul novel hilang dari
// topbar pembaca dan kedua unduhan menjadi dropdown titik tiga di kanan;
// desktop tidak berubah (judul setelah tombol kembali, dua tombol unduh
// langsung). Preview lokal port 4174, impor backup proyek Sabil dengan
// judul sementara terisi, screenshot desktop 1440 & HP 390 (termasuk menu
// titik tiga terbuka), ukur overflow dan tumpang tindih topbar.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const BASE = 'http://127.0.0.1:4174'
const BACKUP =
  '/home/hatch/workspace/projects/novel-3d/backup-petanara-2026-12-21-1199kata.json'
const OUT = new URL('.', import.meta.url).pathname

// Backup Sabil belum punya judul sementara; isi judul rekomendasi agar
// topbar desktop terverifikasi seperti keadaan nyata nanti.
const data = JSON.parse(readFileSync(BACKUP, 'utf8'))
data.project.projectTitle = 'Dijodohkan Takdir dengan Naga Terakhir'
const titledBackup = '/tmp/petanara-backup-berjudul.json'
writeFileSync(titledBackup, JSON.stringify(data))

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

async function importBackup(page) {
  await page.goto(BASE)
  await page.waitForSelector('.brand-progress')
  await page.setInputFiles('input[type="file"]', titledBackup)
  await page.waitForFunction(
    () =>
      document.querySelector('.brand-progress')?.textContent?.includes('6 dari 8'),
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

async function measureTopbar(page) {
  return page.evaluate(() => {
    const rect = (selector) => {
      const el = document.querySelector(selector)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
      }
    }
    const title = document.querySelector('.reader-topbar-title')
    const downloads = [...document.querySelectorAll('.reader-download-btn')]
    const menu = document.querySelector('.reader-download-menu')
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      innerWidth: window.innerWidth,
      titleText: title?.textContent?.trim() ?? null,
      titleInLeft: Boolean(title?.closest('.reader-topbar-left')),
      downloadLabels: downloads.map((el) => el.getAttribute('aria-label')),
      downloadsInRight: downloads.every((el) =>
        Boolean(el.closest('.reader-topbar-right')),
      ),
      trigger: rect('.reader-download-trigger'),
      triggerExpanded:
        document
          .querySelector('.reader-download-trigger')
          ?.getAttribute('aria-expanded') ?? null,
      menuItems: menu
        ? [...menu.querySelectorAll('[role="menuitem"]')].map((el) =>
            el.textContent.trim(),
          )
        : null,
      menu: rect('.reader-download-menu'),
      left: rect('.reader-topbar-left'),
      back: rect('.reader-back-btn'),
      title: rect('.reader-topbar-title'),
      center: rect('.reader-topbar-center'),
      right: rect('.reader-topbar-right'),
    }
  })
}

function checkDesktop(label, m) {
  const ok =
    m.overflow === 0 &&
    m.titleInLeft &&
    m.downloadsInRight &&
    JSON.stringify(m.downloadLabels) ===
      JSON.stringify(['Unduh HTML', 'Ekspor PDF']) &&
    m.trigger === null &&
    m.back.right <= m.title.left + 1 &&
    m.title.right <= m.center.left + 1 &&
    m.center.right <= m.right.left + 1 &&
    m.right.right <= m.innerWidth
  console.log(label, ok ? 'OK' : 'GAGAL', JSON.stringify(m))
  if (!ok) process.exitCode = 1
}

function checkMobile(label, m, menuOpen) {
  const ok =
    m.overflow === 0 &&
    m.title === null &&
    m.downloadLabels.length === 0 &&
    m.trigger !== null &&
    m.trigger.width >= 40 &&
    m.left.right <= m.center.left + 1 &&
    m.center.right <= m.right.left + 1 &&
    m.right.right <= m.innerWidth &&
    (menuOpen
      ? m.triggerExpanded === 'true' &&
        JSON.stringify(m.menuItems) ===
          JSON.stringify(['Unduh HTML', 'Ekspor PDF']) &&
        m.menu.left >= 0 &&
        m.menu.right <= m.innerWidth
      : m.triggerExpanded === 'false' && m.menu === null)
  console.log(label, ok ? 'OK' : 'GAGAL', JSON.stringify(m))
  if (!ok) process.exitCode = 1
}

// ---------- Desktop 1440 ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await importBackup(page)
  await openReader(page)
  checkDesktop('desktop topbar:', await measureTopbar(page))
  await page.screenshot({ path: `${OUT}ui5d-desktop-baca-topbar.png` })
  await page.close()
}

// ---------- HP 390 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await importBackup(page)
  await openReader(page)
  checkMobile('hp topbar:', await measureTopbar(page), false)
  await page.screenshot({ path: `${OUT}ui5d-hp-baca-topbar.png` })

  await page.getByRole('button', { name: 'Menu unduh' }).click()
  await page.waitForSelector('.reader-download-menu')
  await page.waitForTimeout(200)
  checkMobile('hp menu titik tiga terbuka:', await measureTopbar(page), true)
  await page.screenshot({ path: `${OUT}ui5d-hp-baca-menu-unduh.png` })

  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  checkMobile('hp menu tertutup Escape:', await measureTopbar(page), false)
  await page.close()
}

await browser.close()
preview?.kill()
console.log('selesai')
