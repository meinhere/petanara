// Verifikasi visual V2.0 akun + sinkronisasi Supabase tanpa kredensial
// asli: build dengan env Supabase palsu, endpoint Auth/REST di-mock lewat
// intersepsi rute Playwright, proyek lokal diisi backup Sabil (1.199 kata).
// Mengambil panel akun desktop, status tersinkron, panel akun HP, dan
// dialog pilihan konflik; mengukur overflow horizontal di 1440 & 390.
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const ROOT = new URL('..', import.meta.url).pathname
const OUT = new URL('.', import.meta.url).pathname
const BASE = 'http://127.0.0.1:4174'
const BACKUP =
  '/home/hatch/workspace/projects/novel-3d/backup-petanara-2026-12-21-1199kata.json'

// Backup Sabil + judul sementara, seperti verifikasi gelombang sebelumnya.
const localData = JSON.parse(readFileSync(BACKUP, 'utf8'))
localData.project.projectTitle = 'Dijodohkan Takdir dengan Naga Terakhir'
localData.project.judul = 'Dijodohkan Takdir dengan Naga Terakhir'
const titledBackup = '/tmp/petanara-backup-berjudul.json'
writeFileSync(titledBackup, JSON.stringify(localData))

// Versi cloud yang berbeda untuk dialog konflik: judul lain, 7/8 tahap.
const cloudData = structuredClone(localData)
cloudData.project.projectTitle = 'Pemburu Naga dan Pasangan Jiwa'
cloudData.project.judul = 'Pemburu Naga dan Pasangan Jiwa'
if (!cloudData.completed.includes('cermin-revisi')) {
  cloudData.completed.push('cermin-revisi')
}
cloudData.updatedAt = '2026-12-22T08:00:00.000Z'

console.log('Build dengan env Supabase palsu…')
execFileSync('npm', ['run', 'build'], {
  cwd: ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_SUPABASE_URL: 'https://petanara-uji.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'anon-key-uji-bukan-rahasia',
  },
})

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
    { cwd: ROOT, stdio: 'ignore' },
  )
  for (let i = 0; i < 60; i++) {
    if (await serverReady()) break
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}
if (!(await serverReady())) throw new Error(`Preview tidak terjangkau di ${BASE}`)

const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_PATH ??
    '/home/hatch/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome',
})

const USER = {
  id: '00000000-0000-4000-8000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'sabil@example.com',
}

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

/**
 * Pasang mock Supabase. `cloudProjects` menentukan isi tabel projects
 * yang dikembalikan GET; POST membuat baris baru dari body permintaan.
 */
async function mockSupabase(page, cloudProjects) {
  await page.route('**petanara-uji.supabase.co/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: cors })
    }
    if (url.pathname.startsWith('/auth/v1/token')) {
      return route.fulfill({
        status: 200,
        headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify({
          access_token: 'token-uji',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          refresh_token: 'refresh-uji',
          user: USER,
        }),
      })
    }
    if (url.pathname.startsWith('/auth/v1/user')) {
      return route.fulfill({
        status: 200,
        headers: { ...cors, 'content-type': 'application/json' },
        body: JSON.stringify(USER),
      })
    }
    if (url.pathname.startsWith('/rest/v1/projects')) {
      if (method === 'GET') {
        return route.fulfill({
          status: 200,
          headers: { ...cors, 'content-type': 'application/json' },
          body: JSON.stringify(cloudProjects),
        })
      }
      if (method === 'POST') {
        const body = JSON.parse(request.postData() ?? '{}')
        const row = {
          id: '00000000-0000-4000-8000-000000000101',
          owner_id: USER.id,
          title: body.title ?? null,
          document: body.document,
          version: 1,
          created_at: '2026-12-22T08:20:00.000Z',
          updated_at: '2026-12-22T08:20:00.000Z',
        }
        cloudProjects.push(row)
        return route.fulfill({
          status: 201,
          headers: { ...cors, 'content-type': 'application/json' },
          body: JSON.stringify(row),
        })
      }
      if (method === 'PATCH') {
        const body = JSON.parse(request.postData() ?? '{}')
        const row = { ...cloudProjects[0], ...body, updated_at: '2026-12-22T08:21:00.000Z' }
        return route.fulfill({
          status: 200,
          headers: { ...cors, 'content-type': 'application/json' },
          body: JSON.stringify(row),
        })
      }
    }
    if (url.pathname.startsWith('/rest/v1/project_versions')) {
      return route.fulfill({
        status: method === 'GET' ? 200 : 201,
        headers: { ...cors, 'content-type': 'application/json' },
        body: method === 'GET' ? '[]' : '{}',
      })
    }
    return route.fulfill({ status: 404, headers: cors, body: '{}' })
  })
  // Realtime: terima websocket dan diam; UI tidak bergantung padanya.
  await page.routeWebSocket(/petanara-uji\.supabase\.co/, (ws) => {
    ws.onMessage(() => {})
  })
}

async function overflow(page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
}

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
  await page.waitForTimeout(600)
}

async function signIn(page) {
  await page.getByRole('button', { name: /^masuk$/i }).first().click()
  await page.getByLabel('Email').fill('sabil@example.com')
  await page.getByLabel('Kata sandi').fill('rahasia123')
  await page.getByRole('button', { name: /masuk dan sinkronkan/i }).click()
}

const results = []

// 1) Desktop: panel akun (formulir masuk)
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await mockSupabase(page, [])
  await page.goto(BASE)
  await page.waitForSelector('.brand-progress')
  await page.getByRole('button', { name: /^masuk$/i }).first().click()
  await page.waitForSelector('.account-panel')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}v2-desktop-panel-akun.png` })
  results.push(['v2-desktop-panel-akun', await overflow(page)])
  await context.close()
}

// 2) Desktop: status tersinkron setelah unggah pertama dari laptop berisi
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await mockSupabase(page, [])
  await importBackup(page)
  await signIn(page)
  await page.waitForFunction(
    () => document.body.textContent?.includes('Tersinkron'),
    null,
    { timeout: 15000 },
  )
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}v2-desktop-status-sinkron.png` })
  results.push(['v2-desktop-status-sinkron', await overflow(page)])
  await context.close()
}

// 3) HP: bagian akun di menu hamburger
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  await mockSupabase(page, [])
  await page.goto(BASE)
  await page.waitForSelector('.brand-progress')
  await page.getByRole('button', { name: /menu utama/i }).click()
  await page.waitForSelector('.account-section')
  await page.locator('.account-section').scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}v2-hp-panel-akun.png` })
  results.push(['v2-hp-panel-akun', await overflow(page)])
  await context.close()
}

// 4) Desktop: dialog pilihan konflik (lokal dan cloud sama-sama berisi)
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await mockSupabase(page, [
    {
      id: '00000000-0000-4000-8000-000000000201',
      owner_id: USER.id,
      title: 'Pemburu Naga dan Pasangan Jiwa',
      document: cloudData,
      version: 3,
      created_at: '2026-12-21T08:00:00.000Z',
      updated_at: '2026-12-22T08:00:00.000Z',
    },
  ])
  await importBackup(page)
  await signIn(page)
  await page.waitForSelector('.conflict-dialog', { timeout: 15000 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}v2-desktop-pilihan-konflik.png` })
  results.push(['v2-desktop-pilihan-konflik', await overflow(page)])
  await context.close()
}

await browser.close()
if (preview) preview.kill()

for (const [name, value] of results) {
  console.log(`${name}: overflow horizontal = ${value}px`)
}
if (results.some(([, value]) => value > 0)) {
  throw new Error('Ada overflow horizontal pada screenshot V2')
}
console.log('Screenshot V2 selesai, overflow 0 di semua ukuran.')
