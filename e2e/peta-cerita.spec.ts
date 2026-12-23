import { expect, test } from '@playwright/test'

/**
 * Peta Cerita MVP: proyek lama (skema 5, berisi karakter + lokasi)
 * membuka graph dengan node awal hasil migrasi, tambah tokoh/tujuan/
 * halangan + garis lewat jalur tombol, sunting profil, filter, lalu
 * muat ulang dan data tetap ada.
 */
test('peta cerita graph tokoh tujuan halangan', async ({ page }, testInfo) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Mulai perjalanan' })).toBeVisible()

  await page.evaluate(async () => {
    const legacy = {
      schemaVersion: 5,
      project: {
        judul: 'Pemburu Naga dan Pasangan Jiwa',
        projectTitle: 'Pemburu Naga dan Pasangan Jiwa',
        genre: 'Romansa',
        logline: 'Pemburu naga miskin menerima kontrak membunuh naga terakhir.',
        tema: 'Kita memburu apa yang sebenarnya kita butuhkan.',
        targetPembaca: 'Perempuan dewasa muda',
        aturanDunia: 'Sisik naga yang diberikan mengikat dua jiwa.',
        lokasi: ['Sarang Api Terakhir', 'Kota Seribu Jerat', 'Hutan Abu'],
        characters: [
          {
            id: 'arka', nama: 'Arka', peran: 'protagonis',
            keinginan: 'Melunasi utang', kebutuhan: 'Memilih ikatan',
            luka: '', kebohongan: '', relasi: 'Arka → Kael: pasangan jiwa', catatan: '',
          },
          {
            id: 'kael', nama: 'Kael', peran: 'antagonis',
            keinginan: 'Hidup', kebutuhan: 'Dipercaya',
            luka: '', kebohongan: '', relasi: '', catatan: '',
          },
        ],
        plotBeats: {
          'dunia-awal': 'x', panggilan: 'x', keraguan: 'x', 'titik-balik': 'x',
          'ujian-tengah': 'x', 'titik-terendah': 'x', klimaks: 'x', resolusi: 'x',
        },
        outline: [
          {
            id: 'bab-1', judul: 'Kontrak Terakhir', isi: '',
            content: { doc: null, text: 'Arka memburu naga.' },
            status: 'terbit', targetKata: 1000, revisionChecks: {},
          },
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
        covers: { front: null, back: null, spine: null },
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

  // Pintu masuk: topbar desktop / hamburger HP.
  const menuButton = page.getByRole('button', { name: 'Menu utama' })
  if (await menuButton.isVisible().catch(() => false)) {
    await menuButton.click()
  }
  await page.getByRole('button', { name: 'Peta Cerita' }).first().click()
  await expect(page.getByRole('heading', { name: 'Peta Cerita' })).toBeVisible()

  // Node awal hasil migrasi tampil.
  await expect(page.getByRole('button', { name: 'Tokoh Arka' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tokoh Kael' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tempat Sarang Api Terakhir' })).toBeVisible()
  await expect(page.getByText('5 simpul · 1 garis')).toBeVisible()

  // Tanpa blok footer: kanvas memakai ruang sampai dasar viewport.
  await expect(page.locator('.story-graph-footer')).toHaveCount(0)
  const canvasBox = await page.locator('.story-graph-canvas').boundingBox()
  const viewport = page.viewportSize()!
  expect(canvasBox).not.toBeNull()
  expect(canvasBox!.y + canvasBox!.height).toBeGreaterThanOrEqual(viewport.height - 1)

  if (testInfo.project.name.includes('mobile')) {
    // Mobile: ikon info kecil melayang di sudut peta (target ≥44px,
    // di dalam area kanvas) membuka modal daftar interaksi.
    const infoBtn = page.getByRole('button', { name: 'Cara memakai Peta Cerita' })
    await expect(infoBtn).toBeVisible()
    const btnBox = await infoBtn.boundingBox()
    expect(btnBox!.width).toBeGreaterThanOrEqual(44)
    expect(btnBox!.height).toBeGreaterThanOrEqual(44)
    expect(btnBox!.y).toBeGreaterThanOrEqual(canvasBox!.y)
    expect(btnBox!.y + btnBox!.height).toBeLessThanOrEqual(canvasBox!.y + canvasBox!.height)
    await page.screenshot({
      path: `verification/peta-cerita-ikon-info-${testInfo.project.name}.png`,
    })
    await infoBtn.click()
    const infoDialog = page.getByRole('dialog', { name: 'Cara memakai Peta Cerita' })
    await expect(infoDialog).toBeVisible()
    await expect(infoDialog.getByText(/Seret titik emas/)).toBeVisible()
    await expect(infoDialog.getByText(/Cubit dua jari/)).toBeVisible()
    await expect(infoDialog.getByText(/Hubungkan ke…/)).toBeVisible()
    await page.screenshot({
      path: `verification/peta-cerita-info-${testInfo.project.name}.png`,
    })
    await page.getByRole('button', { name: 'Tutup cara memakai Peta Cerita' }).click()
    await expect(infoDialog).toBeHidden()
  } else {
    // Desktop: petunjuk ringkas melayang di atas kanvas, tanpa ikon
    // info dan tanpa modal.
    await expect(page.getByText(/seret titik emas untuk menghubungkan/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cara memakai Peta Cerita' })).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Cara memakai Peta Cerita' })).toHaveCount(0)
    await page.screenshot({
      path: `verification/peta-cerita-info-${testInfo.project.name}.png`,
    })
  }

  // Tambah tujuan lalu hubungkan dari kartu Arka (jalur tombol).
  await page.getByLabel('Jenis simpul baru').selectOption('tujuan')
  await page.getByLabel('Nama simpul baru').fill('Melindungi Kael')
  await page.getByRole('button', { name: 'Tambah Tujuan' }).click()
  await expect(page.getByRole('button', { name: 'Tujuan Melindungi Kael' })).toBeVisible()

  await page.getByRole('button', { name: /Tutup kartu/ }).click()
  await page.getByRole('button', { name: 'Tokoh Arka' }).click()
  // Form berkelompok dengan petunjuk pemula.
  await expect(page.getByRole('heading', { name: 'Identitas & peran' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tujuan & halangan' })).toBeVisible()
  await expect(page.getByLabel('Keahlian')).toBeVisible()
  // Badge jenis tepat tengah terhadap bordernya: pusat teks badge
  // sejajar pusat kotak badge (vertikal & horizontal).
  const badgeOffset = await page.evaluate(() => {
    const chip = document.querySelector('.story-node-card-chip')!
    const range = document.createRange()
    range.selectNodeContents(chip)
    const text = range.getBoundingClientRect()
    const box = chip.getBoundingClientRect()
    return {
      dx: Math.abs(text.x + text.width / 2 - (box.x + box.width / 2)),
      dy: Math.abs(text.y + text.height / 2 - (box.y + box.height / 2)),
    }
  })
  expect(badgeOffset.dx).toBeLessThan(2)
  expect(badgeOffset.dy).toBeLessThan(2)
  await page.screenshot({
    path: `verification/peta-cerita-kartu-terpilih-${testInfo.project.name}.png`,
  })
  await page.getByLabel('Keahlian').fill('Membaca jejak dan memasang jerat')
  // Di HP kartu profil full screen, bukan bottom sheet separuh.
  if (testInfo.project.name.includes('mobile')) {
    const cardBox = await page.locator('.story-node-card').boundingBox()
    const viewport = page.viewportSize()!
    expect(cardBox?.width).toBeGreaterThanOrEqual(viewport.width - 1)
    expect(cardBox?.height).toBeGreaterThanOrEqual(viewport.height - 1)
  }
  // Pemilih simpul: cari + filter jenis, lalu hubungkan.
  await page.getByRole('button', { name: 'Hubungkan ke…' }).click()
  await expect(page.getByRole('dialog', { name: /Hubungkan Arka/ })).toBeVisible()
  await expect(page.getByText('Terakhir disentuh')).toBeVisible()
  await page.getByLabel('Cari nama simpul tujuan').fill('tidak-ada')
  await expect(page.getByText(/Tidak ada simpul bernama/)).toBeVisible()
  await page.getByLabel('Cari nama simpul tujuan').fill('Melindungi')
  await page.getByRole('group', { name: 'Filter jenis simpul tujuan' }).getByRole('button', { name: '◎ Tujuan' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Melindungi Kael/ }).click()
  await expect(page.getByText('6 simpul · 2 garis')).toBeVisible()
  // Label garis diisi di kartu sesudah garis dibuat.
  await page.getByLabel(/Label garis ke Melindungi Kael/).fill('mengejar')
  await page.getByRole('button', { name: /Tutup kartu/ }).click()

  // Tambah halangan.
  await page.getByLabel('Jenis simpul baru').selectOption('halangan')
  await page.getByLabel('Nama simpul baru').fill('Musim berburu pasangan jiwa')
  await page.getByRole('button', { name: 'Tambah Halangan' }).click()
  await expect(
    page.getByRole('button', { name: 'Halangan Musim berburu pasangan jiwa' }),
  ).toBeVisible()

  await page.getByRole('button', { name: /Tutup kartu/ }).click()

  // Filter tempat saja: tokoh tersembunyi.
  await page.getByRole('button', { name: /Tempat/ }).first().click()
  await expect(page.getByRole('button', { name: 'Tempat Hutan Abu' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tokoh Arka' })).toBeHidden()
  await page.getByRole('button', { name: /Tempat/ }).first().click()
  await expect(page.getByRole('button', { name: 'Tokoh Arka' })).toBeVisible()

  // Rapikan peta: konfirmasi dua langkah, isi & garis utuh.
  await page.getByRole('button', { name: 'Rapikan peta' }).click()
  await expect(page.getByText(/mengganti tata letak manualmu/)).toBeVisible()
  await page.getByRole('button', { name: 'Ya, rapikan' }).click()
  await expect(page.getByText(/Peta dirapikan/)).toBeVisible()
  await expect(page.getByText('7 simpul · 2 garis')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tokoh Arka' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Halangan Musim berburu pasangan jiwa' })).toBeVisible()
  // Klik lagi saat sudah rapi: tidak meminta konfirmasi.
  await page.getByRole('button', { name: 'Rapikan peta' }).click()
  await expect(page.getByText(/Peta sudah rapi/)).toBeVisible()

  await page.screenshot({
    path: `verification/peta-cerita-${testInfo.project.name}.png`,
    fullPage: true,
  })

  // Muat ulang: graph dan profil tetap ada.
  await page.waitForTimeout(900)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Peta Cerita' })).toBeVisible()
  await expect(page.getByText('7 simpul · 2 garis')).toBeVisible()
  await page.getByRole('button', { name: 'Tokoh Arka' }).click()
  await expect(page.getByLabel('Keahlian')).toHaveValue('Membaca jejak dan memasang jerat')
})
