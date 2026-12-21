// Verifikasi perbaikan 2: label HP multi-sudut, strip chip, hamburger,
// toggle gerakan (Selalu hidup vs Mati), kunang-kunang Atlas Malam.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const OUT = new URL('.', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })

const server = spawn(
  'npm',
  ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4180', '--bypass-lock'],
  { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' },
)
const BASE = 'http://127.0.0.1:4180'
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

async function measureVisibleLabels(page, vw) {
  return page.evaluate((vw) => {
    const els = [...document.querySelectorAll('.map-label')]
    const visible = els
      .map((el) => {
        const r = el.getBoundingClientRect()
        const opacity = Number.parseFloat(getComputedStyle(el).opacity)
        return {
          name: el.getAttribute('aria-label') ?? '',
          pin: el.classList.contains('map-label-pin'),
          opacity,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
        }
      })
      .filter((l) => l.opacity > 0.05 && l.right > l.left)
    const overlaps = []
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const a = visible[i]
        const b = visible[j]
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (ox > 0 && oy > 0) overlaps.push(`${a.name} <> ${b.name}: ${Math.round(ox)}x${Math.round(oy)}`)
      }
    }
    return {
      total: els.length,
      visible: visible.length,
      pins: visible.filter((l) => l.pin).length,
      overlaps,
      allInside: visible.every((l) => l.left >= -0.5 && l.right <= vw + 0.5 && l.top >= -0.5),
      overflowX: document.documentElement.scrollWidth - vw,
    }
  }, vw)
}

async function dragOrbit(page, from, to) {
  await page.mouse.move(from[0], from[1])
  await page.mouse.down()
  await page.mouse.move(to[0], to[1], { steps: 16 })
  await page.mouse.up()
  await page.waitForTimeout(900)
}

await waitForServer()
const browser = await chromium.launch(EXECUTABLE ? { executablePath: EXECUTABLE } : {})
const results = {}
try {
  // ---------- HP 390px: label multi-sudut ----------
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const mobile = await mobileCtx.newPage()
  await mobile.goto(BASE)
  await mobile.waitForSelector('canvas')
  await mobile.waitForTimeout(3500)
  await mobile.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await mobile.waitForTimeout(700)

  results.sudut1 = await measureVisibleLabels(mobile, 390)
  await mobile.screenshot({ path: `${OUT}hp-sudut1.png` })
  await dragOrbit(mobile, [70, 320], [300, 320])
  results.sudut2 = await measureVisibleLabels(mobile, 390)
  await mobile.screenshot({ path: `${OUT}hp-sudut2.png` })
  await dragOrbit(mobile, [300, 520], [90, 380])
  results.sudut3 = await measureVisibleLabels(mobile, 390)
  await mobile.screenshot({ path: `${OUT}hp-sudut3.png` })

  // ---------- Strip chip ----------
  const chips = mobile.locator('.stage-chips')
  results.chipsVisible = await chips.isVisible()
  await chips.getByRole('button', { name: /Gunung Dunia/ }).click()
  await mobile.waitForTimeout(1400)
  results.chipLockedPanel =
    (await mobile.getByRole('heading', { name: 'Gunung Dunia' }).isVisible().catch(() => false)) &&
    (await mobile.locator('.locked-note').isVisible().catch(() => false))
  await mobile.screenshot({ path: `${OUT}hp-chip-terkunci.png` })
  await mobile.getByRole('button', { name: 'Tutup panel tahap' }).click()
  await mobile.waitForTimeout(400)

  await chips.getByRole('button', { name: /Dermaga Premis/ }).click()
  await mobile.waitForTimeout(1400)
  await mobile.getByLabel(/Logline/).fill(
    'Seorang penjaga mercusuar harus menyalakan api terakhir sebelum armada bayangan tiba.',
  )
  await mobile.getByLabel(/^Tema$/).fill('keberanian melepaskan masa lalu')
  await mobile.getByRole('button', { name: /Selesaikan & lanjut ke Gunung Dunia/ }).click()
  await mobile.waitForTimeout(1600)
  results.progressSetelahTahap1 = await mobile
    .getByText('1 dari 8 tahap')
    .isVisible()
    .catch(() => false)
  await mobile.getByRole('button', { name: 'Tutup panel tahap' }).click()
  await mobile.waitForTimeout(400)
  results.chipGunungAktif = await chips
    .locator('.stage-chip-current')
    .getByText('Dunia')
    .isVisible()
    .catch(() => false)
  await mobile.screenshot({ path: `${OUT}hp-chip-aktif.png` })

  // ---------- Hamburger HP ----------
  await mobile.getByRole('button', { name: 'Menu utama' }).click()
  await mobile.waitForTimeout(300)
  results.menuTerbuka = await mobile.locator('#menu-utama').isVisible()
  await mobile.screenshot({ path: `${OUT}hp-hamburger.png` })
  await mobile.locator('#menu-utama').getByRole('button', { name: 'Atlas Malam' }).click()
  await mobile.waitForTimeout(300)
  results.temaMalamDariMenu = await mobile.evaluate(
    () => document.documentElement.dataset.theme === 'night',
  )
  await mobile
    .locator('#menu-utama')
    .getByRole('group', { name: 'Gerakan pulau' })
    .getByRole('button', { name: 'Mati', exact: true })
    .click()
  results.gerakanMatiTersimpan = await mobile.evaluate(
    () => localStorage.getItem('petanara-motion') === 'off',
  )
  await mobile.keyboard.press('Escape')
  await mobile.waitForTimeout(300)
  results.menuTertutupEscape = !(await mobile.locator('#menu-utama').isVisible().catch(() => false))
  await mobileCtx.close()

  // ---------- Desktop 1440: label penuh + nol tumpang tindih ----------
  const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const desktop = await desktopCtx.newPage()
  await desktop.goto(BASE)
  await desktop.waitForSelector('canvas')
  await desktop.waitForTimeout(3500)
  await desktop.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await desktop.waitForTimeout(700)
  results.desktop = await measureVisibleLabels(desktop, 1440)
  await desktop.screenshot({ path: `${OUT}desktop-label.png` })
  results.renderInfo = await desktop.evaluate(() => window.__petanaraInfo ?? null)
  await desktopCtx.close()

  // ---------- Gerakan Selalu hidup walau OS reduced-motion ----------
  const onCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  })
  await onCtx.addInitScript(() => localStorage.setItem('petanara-motion', 'on'))
  const onPage = await onCtx.newPage()
  await onPage.goto(BASE)
  await onPage.waitForSelector('canvas')
  await onPage.waitForTimeout(3000)
  await onPage.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await onPage.waitForTimeout(600)
  await onPage.screenshot({ path: `${OUT}gerakan-hidup-t0.png` })
  await onPage.waitForTimeout(3000)
  await onPage.screenshot({ path: `${OUT}gerakan-hidup-t1.png` })
  await onCtx.close()

  // ---------- Gerakan Mati: scene statis ----------
  const offCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'no-preference',
  })
  await offCtx.addInitScript(() => localStorage.setItem('petanara-motion', 'off'))
  const offPage = await offCtx.newPage()
  await offPage.goto(BASE)
  await offPage.waitForSelector('canvas')
  await offPage.waitForTimeout(3000)
  await offPage.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await offPage.waitForTimeout(600)
  await offPage.screenshot({ path: `${OUT}gerakan-mati-t0.png` })
  await offPage.waitForTimeout(3000)
  await offPage.screenshot({ path: `${OUT}gerakan-mati-t1.png` })
  await offCtx.close()

  // ---------- Atlas Malam: kunang-kunang + denyut jalur ----------
  const nightCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const night = await nightCtx.newPage()
  await night.goto(BASE)
  await night.waitForSelector('canvas')
  await night.waitForTimeout(3000)
  await night.getByRole('button', { name: 'Atlas Malam' }).click()
  await night.getByRole('button', { name: 'Lihat peta dulu' }).click()
  await night.waitForTimeout(2500)
  await night.screenshot({ path: `${OUT}malam-kunang.png` })
  await nightCtx.close()
} finally {
  await browser.close()
  server.kill()
}
console.log(JSON.stringify(results, null, 1))
console.log('SELESAI')
