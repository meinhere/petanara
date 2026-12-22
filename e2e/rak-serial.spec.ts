import { expect, test } from '@playwright/test'

/**
 * Rak buku + mode serial: data lama proyek tunggal (skema 3, 8/8)
 * dimigrasikan menjadi buku pertama, mode serial tampil di Gerbang
 * Terbit, buku kedua bisa dibuat tanpa menghapus buku pertama, dan
 * berpindah kembali memulihkan buku pertama utuh.
 */
test('rak buku dan mode serial pascaterbit', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Mulai perjalanan' })).toBeVisible()

  // Tanam proyek lama bentuk skema 3 di kunci tunggal 'current',
  // seperti data pengguna sebelum multi-proyek ada.
  await page.evaluate(async () => {
    const chapter = (id: string, judul: string, words: number) => ({
      id,
      judul,
      isi: '',
      content: { doc: null, text: Array(words).fill('kata').join(' ') },
    })
    const legacy = {
      schemaVersion: 3,
      project: {
        judul: 'Pemburu Naga dan Pasangan Jiwa',
        projectTitle: 'Pemburu Naga dan Pasangan Jiwa',
        genre: 'Romansa',
        logline: 'Pemburu naga miskin menerima kontrak membunuh naga terakhir.',
        tema: 'Kita memburu apa yang sebenarnya kita butuhkan.',
        targetPembaca: 'Perempuan dewasa muda',
        aturanDunia: 'Sisik naga yang diberikan mengikat dua jiwa.',
        lokasi: ['Sarang Api Terakhir', 'Kota Seribu Jerat', 'Hutan Abu'],
        characters: [],
        plotBeats: {
          'dunia-awal': 'x', panggilan: 'x', keraguan: 'x', 'titik-balik': 'x',
          'ujian-tengah': 'x', 'titik-terendah': 'x', klimaks: 'x', resolusi: 'x',
        },
        outline: [
          chapter('bab-1', 'Kontrak Terakhir', 120),
          chapter('bab-2', 'Manusia dari Api', 110),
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
      completed: [
        'dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot',
        'hutan-scene', 'perpustakaan-draft', 'cermin-revisi', 'gerbang-terbit',
      ],
      celebrationSeen: true,
      updatedAt: '2026-12-22T12:00:00.000Z',
    }
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('petanara', 2)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('project', 'readwrite')
        tx.objectStore('project').delete('library')
        tx.objectStore('project').put(legacy, 'current')
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      request.onerror = () => reject(request.error)
    })
    localStorage.setItem('petanara-mode', '2d')
  })

  await page.reload()
  await expect(page.getByText('8 dari 8 tahap', { exact: true })).toBeVisible()

  // Mode serial tampil di panel Gerbang Terbit.
  await page.getByRole('button', { name: /Tahap 8 dari 8: Gerbang Terbit/ }).click()
  await expect(page.getByRole('heading', { name: 'Gerbang Terbit' })).toBeVisible()
  await expect(page.getByText('Mode serial — bab demi bab')).toBeVisible()
  await expect(page.getByText(/0 dari 2 bab terbit/)).toBeVisible()

  // Tandai Bab 1 terbit lewat siklus statusnya.
  await page.getByRole('button', { name: /Bab 1 — Kontrak Terakhir/ }).click()
  await page
    .getByRole('group', { name: 'Status Bab 1' })
    .getByRole('button', { name: 'Terbit' })
    .click()
  await expect(page.getByText(/1 dari 2 bab terbit/)).toBeVisible()
  await expect(page.getByText(/berikutnya Bab 2/)).toBeVisible()

  // Buku baru dari rak: buku pertama tetap ada.
  const isMobile = (page.viewportSize()?.width ?? 1440) < 900
  if (isMobile) {
    await page.getByRole('button', { name: 'Menu utama' }).click()
  }
  await page.getByRole('button', { name: 'Rak buku' }).click()
  await expect(page.getByRole('dialog', { name: /rak bukumu/i })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Pemburu Naga dan Pasangan Jiwa/ }),
  ).toBeVisible()
  await page.getByRole('button', { name: /Buku baru/ }).click()
  await expect(page.getByText('0 dari 8 tahap', { exact: true })).toBeVisible()

  // Berpindah kembali: buku pertama utuh dengan status serialnya.
  if (isMobile) {
    await page.getByRole('button', { name: 'Menu utama' }).click()
  }
  await page.getByRole('button', { name: 'Rak buku' }).click()
  await page
    .getByRole('button', { name: /Pemburu Naga dan Pasangan Jiwa 230 kata/ })
    .click()
  await expect(page.getByText('8 dari 8 tahap', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Tahap 8 dari 8: Gerbang Terbit/ }).click()
  await expect(page.getByText(/1 dari 2 bab terbit/)).toBeVisible()
})
