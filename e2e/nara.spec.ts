import { expect, test } from '@playwright/test'

/**
 * Nara in-app dengan Edge Function di-mock lewat intercept jaringan.
 * Butuh build dengan env Supabase mock:
 *   VITE_SUPABASE_URL=https://mock.supabase.co VITE_SUPABASE_ANON_KEY=mock npm run build
 * Sesi pengguna disemai di localStorage; panggilan pertama sukses
 * (laporan + usulan), panggilan kedua kuota habis (fallback jujur).
 */
test('nara in-app analisis bab, terima usulan, kuota habis', async ({ page }, testInfo) => {
  let naraCalls = 0
  await page.route('**/rest/v1/projects**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  })
  await page.route('**/functions/v1/nara', async (route) => {
    naraCalls += 1
    if (naraCalls === 1) {
      // Tahan jawaban sebentar agar keadaan berjalan bisa diperiksa:
      // kontrol nonaktif dan klik berulang tidak mengirim dua kali.
      await new Promise((resolve) => setTimeout(resolve, 2500))
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          laporan: {
            ringkasan: 'Hook kuat, taruhan belum terasa.',
            temuan: [
              {
                kategori: 'Taruhan',
                keparahan: 'tinggi',
                bukti: 'Arka memburu naga.',
                saran: 'Sebutkan harga kegagalan lebih awal.',
              },
            ],
            pertanyaan: ['Apa yang hilang bila Arka gagal?'],
            usulan_fakta: [
              {
                jenis: 'node',
                isi: 'Darma, pemburu senior, perlu masuk Peta Cerita.',
                node_kind: 'tokoh',
                nama: 'Darma',
              },
            ],
          },
          kredit_tersisa: 147,
          penyedia: 'Cloudflare · mock',
        }),
      })
    } else {
      await route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'kuota-habis',
          pesan: 'Jatah kredit Nara hari ini habis. Kembali besok, atau gunakan salin-prompt.',
          kredit_tersisa: 0,
        }),
      })
    }
  })

  await page.goto('/')
  // Tunggu aplikasi selesai memuat agar seeding IndexedDB tidak
  // ditimpa autosave proyek kosong (flake seeding).
  await expect(page.getByText(/dari 8 tahap/).first()).toBeVisible()
  await page.waitForTimeout(500)
  await page.evaluate(async () => {
    const legacy = {
      schemaVersion: 6,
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
            content: { doc: null, text: 'Arka memburu naga terakhir di Sarang Api.' },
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
        storyGraph: { nodes: [], edges: [], dismissedSources: [], dismissedEdges: [] },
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
    const session = {
      access_token: 'mock-access-token',
      refresh_token: 'mock-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: '00000000-0000-4000-8000-000000000001',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'admin@petanara.local',
      },
    }
    localStorage.setItem('sb-mock-auth-token', JSON.stringify(session))
  })

  await page.reload()
  await expect(page.getByText('8 dari 8 tahap', { exact: true })).toBeVisible()

  // Tombol ikon Nara menempel di tepi kanan layar pulau/tahap;
  // klik membuka drawer berisi aksi tahap, tombol tutup menutupnya.
  const fabPulau = page.getByRole('button', { name: 'Buka Nara' })
  await expect(fabPulau).toBeVisible()
  const fabBox = await fabPulau.boundingBox()
  const viewportAwal = page.viewportSize()
  expect(fabBox).not.toBeNull()
  expect(viewportAwal).not.toBeNull()
  expect(fabBox!.x + fabBox!.width).toBeGreaterThan(viewportAwal!.width - 40)
  await page.screenshot({
    path: `verification/nara-fab-${testInfo.project.name}.png`,
  })
  await fabPulau.click()
  await expect(page.getByRole('button', { name: /Uji tahap ini/ })).toBeVisible()
  await expect(page.getByText(/Konteks aktif:/)).toBeVisible()
  await page.screenshot({
    path: `verification/nara-drawer-tahap-${testInfo.project.name}.png`,
  })
  await page.getByRole('button', { name: 'Tutup Nara' }).click()
  await expect(page.getByRole('button', { name: /Uji tahap ini/ })).toBeHidden()

  const menuButton = page.getByRole('button', { name: 'Menu utama' })
  if (await menuButton.isVisible().catch(() => false)) {
    await menuButton.click()
  }
  await page.getByRole('button', { name: 'Editor naskah' }).first().click()

  // Editor: tombol ikon kanan yang sama membuka drawer Nara
  // (bukan lagi di bawah tab Referensi / sidebar kiri).
  const fabEditor = page.getByRole('button', { name: 'Buka Nara' })
  await expect(fabEditor).toBeVisible()
  await fabEditor.click()
  await expect(page.getByText(/Konteks aktif: Bab 1/)).toBeVisible()

  // Fokus/blur kolom tanya (keyboard virtual naik-turun di HP)
  // tidak menggeser header panel.
  await page.waitForTimeout(350)
  const head = page.locator('.nara-drawer .mentor-head')
  const headBoxBefore = await head.boundingBox()
  expect(headBoxBefore).not.toBeNull()
  await page.getByLabel(/Tanya Nara/).click()
  await page.waitForTimeout(250)
  expect(await head.boundingBox()).toEqual(headBoxBefore)
  await page.getByLabel(/Tanya Nara/).blur()
  await page.waitForTimeout(250)
  expect(await head.boundingBox()).toEqual(headBoxBefore)
  await expect(head).toBeVisible()

  const analisisBtn = page.locator('.nara-drawer-open').getByRole('button', { name: /Analisis bab/ })
  await analisisBtn.click()
  // Selama permintaan berjalan: semua aksi + kolom tanya nonaktif,
  // indikator tampil, klik paksa berulang tidak menambah panggilan.
  await expect(page.getByText(/sedang membaca… tunggu/).first()).toBeVisible()
  await expect(page.locator('.nara-drawer-open').getByRole('button', { name: /Nara membaca/ })).toBeDisabled()
  await expect(page.locator('.nara-drawer-open').getByRole('button', { name: /Cek konsistensi/ })).toBeDisabled()
  await expect(page.getByLabel(/Tanya Nara/)).toBeDisabled()
  await page.locator('.nara-drawer-open').getByRole('button', { name: /Nara membaca/ }).dispatchEvent('click')
  await page.locator('.nara-drawer-open').getByRole('button', { name: /Uji hook/ }).dispatchEvent('click')
  await expect(page.getByText('Hook kuat, taruhan belum terasa.').first()).toBeVisible()
  expect(naraCalls).toBe(1)
  await expect(analisisBtn).toBeEnabled()
  await expect(page.getByLabel(/Tanya Nara/)).toBeEnabled()
  await expect(page.getByText('147/150 kredit').first()).toBeVisible()
  // Header satu baris: pil kredit dan tombol X sejajar, X tidak turun.
  const kreditBox = await page.getByText('147/150 kredit').first().boundingBox()
  const closeBox = await page.getByRole('button', { name: 'Tutup Nara' }).boundingBox()
  const headBox = await head.boundingBox()
  expect(kreditBox).not.toBeNull()
  expect(closeBox).not.toBeNull()
  expect(headBox).not.toBeNull()
  const centerY = (box: { y: number; height: number }) => box.y + box.height / 2
  expect(Math.abs(centerY(closeBox!) - centerY(kreditBox!))).toBeLessThan(6)
  expect(closeBox!.x).toBeGreaterThan(kreditBox!.x + kreditBox!.width - 1)
  expect(headBox!.height).toBeLessThan(90)
  await head.screenshot({
    path: `verification/nara-header-kredit-${testInfo.project.name}.png`,
  })
  await expect(page.getByText(/Darma, pemburu senior/).first()).toBeVisible()

  await page.screenshot({
    path: `verification/nara-${testInfo.project.name}.png`,
  })

  // Terima usulan → node masuk Peta Cerita.
  await page.getByRole('button', { name: /Terima/ }).first().click()
  await expect(page.getByText(/Diterima — masuk Peta Cerita/).first()).toBeVisible()

  // Panggilan kedua: kuota habis → pesan jujur.
  await page.getByRole('button', { name: /Analisis bab/ }).first().click()
  await expect(page.getByRole('alert').first()).toContainText('Jatah kredit Nara hari ini habis')

  // Tutup drawer: editor utuh, teks bab tetap, ikon kanan kembali.
  await page.getByRole('button', { name: 'Tutup Nara' }).click()
  await expect(page.getByRole('button', { name: /Analisis bab/ }).first()).toBeHidden()
  await expect(page.getByText('Arka memburu naga terakhir di Sarang Api.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Buka Nara' })).toBeVisible()
})
