// Verifikasi penyesuaian gelombang UI 5: kedua tombol unduh (Unduh HTML
// dan Ekspor PDF) di kanan topbar pembaca, judul novel setelah tombol
// Kembali ke peta, drawer tanpa tombol unduh. Preview lokal port
// 4174, impor backup proyek Sabil dengan judul sementara terisi, screenshot
// desktop 1440 & HP 390, ukur overflow dan tumpang tindih topbar termasuk
// judul sangat panjang.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const BASE = 'http://127.0.0.1:4174'
const BACKUP =
  '/home/hatch/workspace/projects/novel-3d/backup-petanara-2026-12-21-1199kata.json'
const OUT = new URL('.', import.meta.url).pathname

// Backup Sabil belum punya judul sementara; isi judul rekomendasi agar
// topbar terverifikasi seperti keadaan nyata nanti.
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

// Ukur overflow halaman dan susunan topbar: judul di kiri setelah kembali,
// kontrol tengah, unduh di kanan; tidak ada yang tumpang tindih.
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
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      innerWidth: window.innerWidth,
      titleText: title?.textContent?.trim(),
      titleInLeft: Boolean(title?.closest('.reader-topbar-left')),
      downloadLabels: downloads.map((el) => el.getAttribute('aria-label')),
      downloadsInRight: downloads.every((el) =>
        Boolean(el.closest('.reader-topbar-right')),
      ),
      back: rect('.reader-back-btn'),
      title: rect('.reader-topbar-title'),
      center: rect('.reader-topbar-center'),
      downloadFirst: downloads[0]
        ? (() => {
            const r = downloads[0].getBoundingClientRect()
            return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }
          })()
        : null,
      downloadLast: downloads.at(-1)
        ? (() => {
            const r = downloads.at(-1).getBoundingClientRect()
            return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }
          })()
        : null,
    }
  })
}

function checkLayout(label, m) {
  const ok =
    m.overflow === 0 &&
    m.titleInLeft &&
    m.downloadsInRight &&
    JSON.stringify(m.downloadLabels) ===
      JSON.stringify(['Unduh HTML', 'Ekspor PDF']) &&
    m.back.right <= m.title.left + 1 &&
    m.title.right <= m.center.left + 1 &&
    m.center.right <= m.downloadFirst.left + 1 &&
    m.downloadLast.right <= m.innerWidth
  console.log(label, ok ? 'OK' : 'GAGAL', JSON.stringify(m))
  if (!ok) process.exitCode = 1
}

// ---------- Desktop 1440 ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await importBackup(page)
  await openReader(page)
  checkLayout('desktop topbar:', await measureTopbar(page))
  await page.screenshot({ path: `${OUT}ui5c-desktop-baca-topbar.png` })

  // Judul sangat panjang: harus terpotong ellipsis, bukan mendorong kontrol.
  await page.evaluate(() => {
    document.querySelector('.reader-topbar-title').textContent =
      'Dijodohkan Takdir dengan Naga Terakhir di Sarang Api Terakhir — Kisah Pemburu Naga dan Pasangan Jiwanya yang Sangat Panjang Sekali'
  })
  await page.waitForTimeout(200)
  checkLayout('desktop judul sangat panjang:', await measureTopbar(page))

  // Drawer: tidak ada tombol unduh sama sekali di dalamnya.
  await page.getByRole('button', { name: 'Daftar isi' }).click()
  await page.waitForSelector('.reader-toc')
  const drawerText = await page.locator('.reader-toc').textContent()
  const drawerDownloads = await page
    .locator('.reader-toc .reader-download-btn')
    .count()
  console.log(
    'desktop drawer tanpa unduh:',
    drawerDownloads === 0 &&
      !drawerText.includes('Unduh HTML') &&
      !drawerText.includes('Ekspor PDF')
      ? 'OK'
      : 'GAGAL',
  )
  if (
    drawerDownloads !== 0 ||
    drawerText.includes('Unduh HTML') ||
    drawerText.includes('Ekspor PDF')
  ) {
    process.exitCode = 1
  }
  await page.close()
}

// ---------- HP 390 ----------
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await importBackup(page)
  await openReader(page)
  checkLayout('hp topbar:', await measureTopbar(page))
  await page.screenshot({ path: `${OUT}ui5c-hp-baca-topbar.png` })

  await page.evaluate(() => {
    document.querySelector('.reader-topbar-title').textContent =
      'Dijodohkan Takdir dengan Naga Terakhir di Sarang Api Terakhir — Kisah Pemburu Naga dan Pasangan Jiwanya yang Sangat Panjang Sekali'
  })
  await page.waitForTimeout(200)
  checkLayout('hp judul sangat panjang:', await measureTopbar(page))
  await page.close()
}

await browser.close()
preview?.kill()
console.log('selesai')
