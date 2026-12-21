import { chromium } from 'playwright'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  args: ['--use-gl=swiftshader'],
})
const page = await browser.newPage({
  viewport: { width: 390, height: 758 },
  isMobile: true,
  hasTouch: true,
})
await page.goto('http://127.0.0.1:4173/')
await page.getByRole('button', { name: 'Lihat peta dulu' }).click()
await page.getByRole('button', { name: /Tahap 1 dari 8: Dermaga Premis/ }).first().dispatchEvent('click')
await page.waitForTimeout(1600)
const info = await page.evaluate(() => {
  const btn = document.querySelector('[aria-label="Tutup panel tahap"]')
  if (!btn) return 'no button'
  const r = btn.getBoundingClientRect()
  const cx = r.left + r.width / 2
  const cy = r.top + r.height / 2
  const hit = document.elementFromPoint(cx, cy)
  return {
    rect: { x: r.x, y: r.y, w: r.width, h: r.height },
    hit: hit ? `${hit.tagName}.${hit.className}` : 'none',
    hitIsButton: hit === btn || btn.contains(hit),
  }
})
console.log(JSON.stringify(info))
await browser.close()
