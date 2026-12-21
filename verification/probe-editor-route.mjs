import { chromium } from 'playwright'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  args: ['--use-gl=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const reqs = []
page.on('request', (r) => reqs.push(r.url()))
await page.goto('http://127.0.0.1:4173/#editor')
await page.waitForTimeout(3000)
console.log(reqs.filter((u) => u.includes('assets')).join('\n'))
console.log('canvas', await page.locator('canvas').count())
await browser.close()
