// Screenshot pembersihan massal salinan cloud identik di panel akun.
// Supabase dimock di jaringan; tidak menyentuh akun/data siapa pun.
// Jalankan sesudah build dengan env palsu:
//   VITE_SUPABASE_URL=https://fake.supabase.co \
//   VITE_SUPABASE_ANON_KEY=anon-uji npm run build
//   PLAYWRIGHT_CHROMIUM_PATH=... node verification/pembersihan-massal-screenshots.mjs
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'

const OUT = new URL('.', import.meta.url).pathname
const BASE = 'http://127.0.0.1:4174'
const EXECUTABLE = process.env.PLAYWRIGHT_CHROMIUM_PATH

function makeState(title, words) {
  return {
    schemaVersion: 7,
    project: {
      judul: title,
      projectTitle: title,
      genre: 'Romansa',
      logline: `Logline ${title}`,
      tema: 'Tema',
      targetPembaca: 'Pembaca',
      aturanDunia: 'Aturan',
      lokasi: ['Kota', '', ''],
      characters: [],
      plotBeats: {
        'dunia-awal': '',
        panggilan: '',
        keraguan: '',
        'titik-balik': '',
        'ujian-tengah': '',
        'titik-terendah': '',
        klimaks: '',
        resolusi: '',
      },
      outline: [
        {
          id: 'bab-1',
          judul: 'Bab 1',
          isi: 'Pembuka',
          content: { doc: null, text: Array(words).fill('kata').join(' ') },
        },
      ],
      scenes: [],
      manuscript: { targetBab1Kata: 500 },
      revision: { checks: {}, notes: {} },
      exports: [],
      covers: { front: null, back: null, spine: null },
      storyGraph: { nodes: [], edges: [], dismissedSources: [], dismissedEdges: [] },
      naraReports: [],
    },
    completed: [
      'dermaga-premis',
      'gunung-dunia',
      'kota-karakter',
      'menara-plot',
      'hutan-scene',
      'perpustakaan-draft',
      'cermin-revisi',
      'gerbang-terbit',
    ],
    celebrationSeen: true,
    updatedAt: '2026-12-23T06:30:00.000Z',
  }
}

const shelfDoc = makeState('Pemburu Naga dan Pasangan Jiwa', 1200)
const conflictDoc = makeState('Pemburu Naga dan Pasangan Jiwa', 900)
const rows = [
  {
    id: 'cloud-rak',
    owner_id: 'user-1',
    title: 'Pemburu Naga dan Pasangan Jiwa',
    document: shelfDoc,
    version: 9,
    created_at: '2026-12-22T08:00:00.000Z',
    updated_at: '2026-12-23T06:30:00.000Z',
  },
  // Lima salinan konflik ber-isi identik persis: empat berlebih,
  // satu terbaru disimpan sebagai cadangan.
  ...[39, 31, 25, 18, 10].map((minute, index) => ({
    id: `cloud-konflik-${index}`,
    owner_id: 'user-1',
    title: 'Pemburu Naga (salinan konflik 23 Desember 2026)',
    document: conflictDoc,
    version: 1,
    created_at: '2026-12-23T06:10:00.000Z',
    updated_at: `2026-12-23T06:${minute}:00.000Z`,
  })),
  {
    id: 'cloud-unik',
    owner_id: 'user-1',
    title: 'Pernikahan Kontrak dengan CEO yang Merampas Warisanku',
    document: makeState('Pernikahan Kontrak dengan CEO', 800),
    version: 1,
    created_at: '2026-12-23T04:33:00.000Z',
    updated_at: '2026-12-23T05:46:00.000Z',
  },
]

const server = spawn(
  'npm',
  ['run', 'preview', '--', '--host', '127.0.0.1', '--port', '4174'],
  { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore' },
)

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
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
  EXECUTABLE ? { executablePath: EXECUTABLE } : {},
)
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  await page.route('**/rest/v1/projects*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(rows),
    })
  })
  await page.route('**/auth/v1/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({}),
    })
  })
  await page.addInitScript((doc) => {
    const session = {
      access_token: 'token-uji',
      refresh_token: 'refresh-uji',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: 'user-1',
        email: 'sabil@example.com',
        aud: 'authenticated',
        role: 'authenticated',
      },
    }
    localStorage.setItem('sb-fake-auth-token', JSON.stringify(session))
    localStorage.setItem(
      'petanara-sync-meta',
      JSON.stringify({
        userId: 'user-1',
        projectId: 'cloud-rak',
        version: 9,
        lastSyncedHash: 'apa-saja',
        lastSyncedAt: '2026-12-23T06:30:00.000Z',
      }),
    )
    const request = indexedDB.open('petanara', 2)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('project')) {
        request.result.createObjectStore('project')
      }
    }
    request.onsuccess = () => {
      const tx = request.result.transaction('project', 'readwrite')
      tx.objectStore('project').put(
        {
          version: 1,
          activeId: 'buku-1',
          entries: [
            { id: 'buku-1', cloudProjectId: 'cloud-rak', state: doc },
          ],
        },
        'library',
      )
      tx.objectStore('project').put(doc, 'current')
    }
  }, shelfDoc)
  await page.goto(BASE)
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: /akun/i }).click()
  await page.waitForTimeout(800)
  await page.screenshot({
    path: `${OUT}pembersihan-massal-tombol-desktop.png`,
  })
  await page
    .getByRole('button', { name: /hapus salinan identik/i })
    .click()
  await page.waitForTimeout(500)
  await page.screenshot({
    path: `${OUT}pembersihan-massal-konfirmasi-desktop.png`,
  })
  console.log('screenshot selesai')
} finally {
  await browser.close()
  server.kill()
}
