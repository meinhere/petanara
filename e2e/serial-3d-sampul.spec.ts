import { expect, test } from '@playwright/test'

/**
 * Lapisan serial 3D + rak 3D + sampul: proyek 8/8 menampilkan
 * lingkaran fase di pulau, klik fase membuka panel terfokus, rak 3D
 * bisa berpindah buku, dan sampul unggahan tampil di penampil buku 3D.
 */

// Berkas sampul uji: e2e/sampul-uji.png (PNG 1x1).

test('lapisan serial pulau, rak 3D, dan sampul buku 3D', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const suffix = testInfo.project.name === 'mobile' ? 'hp' : 'desktop'
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Mulai perjalanan' })).toBeVisible()

  await page.evaluate(async () => {
    const chapter = (
      id: string,
      judul: string,
      words: number,
      status: string,
    ) => ({
      id,
      judul,
      isi: '',
      content: { doc: null, text: Array(words).fill('kata').join(' ') },
      status,
      targetKata: 1300,
      revisionChecks: {},
    })
    const makeState = (title: string, completed: string[]) => ({
      schemaVersion: 4,
      project: {
        judul: title,
        projectTitle: title,
        genre: 'Romansa',
        logline: 'Logline uji',
        tema: 'Tema uji',
        targetPembaca: 'Pembaca uji',
        aturanDunia: 'Aturan uji',
        lokasi: ['A', 'B', 'C'],
        characters: [],
        plotBeats: {
          'dunia-awal': 'x', panggilan: 'x', keraguan: 'x', 'titik-balik': 'x',
          'ujian-tengah': 'x', 'titik-terendah': 'x', klimaks: 'x', resolusi: 'x',
        },
        outline: [
          chapter('bab-1', 'Kontrak Terakhir', 120, 'terbit'),
          chapter('bab-2', 'Manusia dari Api', 110, 'draft'),
          chapter('bab-3', 'Kota Seribu Jerat', 0, 'scene'),
        ],
        scenes: [],
        manuscript: { targetBab1Kata: 500 },
        revision: {
          checks: Object.fromEntries(
            Array.from({ length: 10 }, (_, i) => [`revisi-${i + 1}`, true]),
          ),
          notes: {},
        },
        exports: [{ format: 'pdf', waktu: '2026-12-22T12:00:00.000Z' }],
      },
      completed,
      celebrationSeen: true,
      updatedAt: '2026-12-22T12:00:00.000Z',
    })
    const allStages = [
      'dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot',
      'hutan-scene', 'perpustakaan-draft', 'cermin-revisi', 'gerbang-terbit',
    ]
    const library = {
      version: 1,
      activeId: 'buku-1',
      entries: [
        {
          id: 'buku-1',
          cloudProjectId: null,
          state: makeState('Pemburu Naga dan Pasangan Jiwa', allStages),
        },
        {
          id: 'buku-2',
          cloudProjectId: null,
          state: makeState('Buku Kedua Uji', []),
        },
      ],
    }
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('petanara', 2)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('project', 'readwrite')
        tx.objectStore('project').put(library, 'library')
        tx.objectStore('project').put(library.entries[0]!.state, 'current')
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      request.onerror = () => reject(request.error)
    })
    localStorage.setItem('petanara-mode', '3d')
    localStorage.setItem('petanara-motion', 'off')
  })

  await page.reload()
  await expect(page.getByText('8 dari 8 tahap', { exact: true })).toBeVisible()

  // Lapisan serial: empat label fase mengelilingi pulau.
  for (const phase of ['Scene', 'Draft', 'Revisi', 'Terbit']) {
    await expect(
      page.getByRole('button', { name: new RegExp(`^Fase ${phase},`) }),
    ).toBeVisible({ timeout: 15_000 })
  }
  await expect(
    page.getByRole('button', { name: /Fase Draft, 1 bab, berikutnya Bab 2/ }),
  ).toBeVisible()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `verification/serial3d-pulau-${suffix}.png` })

  // Klik fase Draft membuka panel Gerbang Terbit terfokus.
  // Label berdenyut mengikuti penanda; klik paksa seperti ketukan pengguna.
  await page.getByRole('button', { name: /^Fase Draft,/ }).click({ force: true })
  await expect(page.getByText('Mode serial — bab demi bab')).toBeVisible()
  await expect(page.locator('.serial-phase-focus')).toContainText('Menyorot fase Draft')
  await expect(page.getByText(/1 dari 3 bab terbit/)).toBeVisible()

  // Rak buku 3D.
  const isMobile = (page.viewportSize()?.width ?? 1440) < 900
  if (isMobile) {
    await page.getByRole('button', { name: 'Menu utama' }).click()
  }
  await page.getByRole('button', { name: 'Rak buku' }).click()
  await expect(page.getByRole('dialog', { name: /rak bukumu/i })).toBeVisible()
  await page.getByRole('button', { name: 'Lihat rak 3D' }).click()
  await expect(page.getByTestId('shelf-3d')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Buka Buku Kedua Uji' }),
  ).toBeVisible()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `verification/rak3d-${suffix}.png` })

  // Unggah sampul depan buku aktif, lalu lihat buku 3D-nya.
  await page
    .getByLabel('Pilih gambar sampul depan')
    .setInputFiles('e2e/sampul-uji.png')
  await expect(page.getByAltText(/Pratinjau sampul depan/)).toBeVisible()
  await page.getByRole('button', { name: 'Lihat buku 3D' }).click()
  await expect(page.getByTestId('book-viewer-3d')).toBeVisible()
  await page.getByTestId('book-viewer-3d').scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `verification/buku3d-sampul-${suffix}.png` })

  // Berpindah buku dari rak 3D (chip judul = jalur klik yang sama).
  await page.getByRole('button', { name: 'Buka Buku Kedua Uji' }).click()
  await expect(page.getByRole('status').filter({ hasText: '0 dari 8 tahap' })).toBeVisible({ timeout: 30_000 })
})
