import { chromium } from 'playwright'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  args: ['--use-gl=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto('http://127.0.0.1:4173/')
await page.getByRole('button', { name: 'Lihat peta dulu' }).click()
await page.waitForTimeout(2000)
for (let i = 1; i <= 14; i++) {
  await page.screenshot({ path: new URL(`ikan-dekat-${i}.png`, import.meta.url).pathname })
  await page.waitForTimeout(300)
}
console.log('DONE')
await browser.close()
