// Verifikasi visual PetaNara: screenshot desktop/mobile, pengukuran label,
// bukti gerakan ambient (dua screenshot berjeda), reduced-motion, draw call.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const OUT = new URL('.', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })

const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4174'], {
  cwd: new URL('..', import.meta.url).pathname,
  stdio: 'ignore',
})

const BASE = 'http://127.0.0.1:4174'
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM_PATH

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

async function measureLabels(page, viewportWidth) {
  return page.evaluate((vw) => {
    const labels = [...document.querySelectorAll('.map-label')]
    return {
      count: labels.length,
      allInside: labels.every((el) => {
        const r = el.getBoundingClientRect()
        return r.left >= 0 && r.right <= vw && r.top >= 0
      }),
      overflowX: document.documentElement.scrollWidth - vw,
      menara: (() => {
        const el = labels.find((l) => l.textContent.includes('Menara Plot'))
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { left: Math.round(r.left), right: Math.round(r.right) }
      })(),
    }
  }, viewportWidth)
}

await waitForServer()
const browser = await chromium.launch(EXECUTABLE ? { executablePath: EXECUTABLE } : {})

try {
  // --- Desktop: pembuka + bukti gerakan ambient ---
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const consoleErrors = []
  desktop.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  desktop.on('pageerror', (err) => consoleErrors.push(String(err)))
  await desktop.goto(BASE)
  await desktop.waitForSelector('canvas')
  await desktop.waitForTimeout(3500)
  await desktop.screenshot({ path: `${OUT}desktop-pembuka.png` })

  // Dua screenshot berjeda 3 detik pada sudut sama: awan/burung/perahu harus berpindah.
  await desktop.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await desktop.waitForTimeout(600)
  await desktop.screenshot({ path: `${OUT}ambient-t0.png` })
  await desktop.waitForTimeout(3000)
  await desktop.screenshot({ path: `${OUT}ambient-t1.png` })

  const info = await desktop.evaluate(() => window.__petanaraInfo ?? null)
  console.log('RENDER_INFO', JSON.stringify(info))
  console.log(
    'CONSOLE_ERRORS',
    JSON.stringify(
      consoleErrors.filter((e) => !e.includes('ERR_TUNNEL') && !e.includes('fonts.g')),
    ),
  )

  // Panel tahap 1 (klik DOM: label bergerak mengikuti kamera, Playwright
  // menolak klik pada elemen yang tidak stabil)
  await desktop.evaluate(() => {
    const el = [...document.querySelectorAll('.map-label')].find((l) =>
      l.textContent.includes('Dermaga Premis'),
    )
    el?.click()
  })
  await desktop.waitForTimeout(1600)
  await desktop.screenshot({ path: `${OUT}desktop-panel-tahap1.png` })

  // --- Reduced motion: dua screenshot berjeda harus identik (scene statis) ---
  const reduced = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  })
  await reduced.goto(BASE)
  await reduced.waitForSelector('canvas')
  await reduced.waitForTimeout(3000)
  await reduced.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await reduced.waitForTimeout(600)
  await reduced.screenshot({ path: `${OUT}reduced-t0.png` })
  await reduced.waitForTimeout(3000)
  await reduced.screenshot({ path: `${OUT}reduced-t1.png` })

  // --- Mobile: label terjepit + klik Menara Plot ---
  const mobile = await browser.newPage({ viewport: { width: 390, height: 758 } })
  await mobile.goto(BASE)
  await mobile.waitForSelector('canvas')
  await mobile.waitForTimeout(3500)
  await mobile.screenshot({ path: `${OUT}mobile-peta.png` })
  console.log('MOBILE_CHECK', JSON.stringify(await measureLabels(mobile, 390)))
  await mobile.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await mobile.waitForTimeout(600)
  console.log('MOBILE_CHECK_PETA', JSON.stringify(await measureLabels(mobile, 390)))
  await mobile.screenshot({ path: `${OUT}mobile-peta-penuh.png` })
  await mobile.evaluate(() => {
    const el = [...document.querySelectorAll('.map-label')].find((l) =>
      l.textContent.includes('Menara Plot'),
    )
    el?.click()
  })
  await mobile.waitForTimeout(1600)
  await mobile.screenshot({ path: `${OUT}mobile-menara-plot.png` })
  const panelVisible = await mobile
    .getByRole('heading', { name: /Menara Plot/ })
    .isVisible()
    .catch(() => false)
  console.log('MENARA_PANEL_VISIBLE', panelVisible)
} finally {
  await browser.close()
  server.kill()
}
console.log('SELESAI')
