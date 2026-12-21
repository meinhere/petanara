import { chromium } from 'playwright'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
  args: ['--use-gl=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
await page.goto('http://127.0.0.1:4173/#editor')
await page.waitForTimeout(2500)
console.log('heading', await page.getByRole('heading', { name: 'Editor naskah' }).count())
console.log('add buttons', await page.getByRole('button', { name: 'Tambah bab bebas' }).count())
await page.getByRole('button', { name: 'Tambah bab bebas' }).first().click()
await page.waitForTimeout(1000)
console.log('prose', await page.locator('.manuscript-prose').count())
await page.locator('.manuscript-prose').click()
await page.keyboard.type('Bab ini dibuka dengan kabut yang turun perlahan ke dermaga tua.')
await page.waitForTimeout(1500)
await page.screenshot({ path: new URL('desktop-editor.png', import.meta.url).pathname })
console.log('DONE')
await browser.close()
