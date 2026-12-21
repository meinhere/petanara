// Bukti gerakan ambient: pasangan screenshot sebelum drift kamera aktif,
// pasangan reduced-motion, dan statistik render.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'

const OUT = new URL('.', import.meta.url).pathname
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4174'], {
  cwd: new URL('..', import.meta.url).pathname,
  stdio: 'ignore',
})
const BASE = 'http://127.0.0.1:4174'

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE)
      if (res.ok) return
    } catch {
      // belum siap
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('Server preview tidak siap')
}

await waitForServer()
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
    : {},
)
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(BASE)
  await page.waitForSelector('canvas')
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}ambient-t0.png` })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${OUT}ambient-t1.png` })
  await page.waitForTimeout(6000)
  console.log('RENDER_INFO', JSON.stringify(await page.evaluate(() => window.__petanaraInfo ?? null)))

  const reduced = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  })
  await reduced.goto(BASE)
  await reduced.waitForSelector('canvas')
  await reduced.waitForTimeout(2500)
  await reduced.evaluate(() => {
    const el = [...document.querySelectorAll('button')].find((b) =>
      b.textContent.includes('Lihat peta dulu'),
    )
    el?.click()
  })
  await reduced.waitForTimeout(300)
  await reduced.screenshot({ path: `${OUT}reduced-t0.png` })
  await reduced.waitForTimeout(2500)
  await reduced.screenshot({ path: `${OUT}reduced-t1.png` })
} finally {
  await browser.close()
  server.kill()
}
console.log('SELESAI')
