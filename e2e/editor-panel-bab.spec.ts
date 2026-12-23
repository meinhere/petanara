import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * Panel bab editor: membuka panel (tab Bab mobile / sidebar desktop)
 * langsung menuju bab aktif, bukan kembali ke atas daftar.
 * Buku uji 24 bab; muat pertama editor langsung ke bab terakhir
 * (Bab 24), lalu bab aktif Bab 18 yang jauh di bawah dipilih.
 */

async function seedBook(page: Page) {
  await page.goto('/')
  // Tunggu aplikasi selesai memuat agar semaian tidak ditimpa init.
  await expect(
    page.getByRole('button', { name: 'Mulai perjalanan' }),
  ).toBeVisible()
  await page.evaluate(async () => {
    const chapter = (index: number) => ({
      id: `bab-${index}`,
      judul: `Judul ${index}`,
      isi: '',
      content: {
        doc: null,
        text: `Isi bab ${index}. Arka melangkah lebih jauh dari kemarin.`,
      },
    })
    const legacy = {
      schemaVersion: 3,
      project: {
        judul: 'Buku Uji Panel Bab',
        projectTitle: 'Buku Uji Panel Bab',
        genre: 'Romansa',
        logline: 'Pemburu naga menerima kontrak terakhir.',
        tema: 'Kita memburu apa yang sebenarnya kita butuhkan.',
        targetPembaca: 'Perempuan dewasa muda',
        aturanDunia: 'Sisik naga yang diberikan mengikat dua jiwa.',
        lokasi: ['Desa Penebus'],
        characters: [],
        plotBeats: {
          'dunia-awal': 'x', panggilan: 'x', keraguan: 'x', 'titik-balik': 'x',
          'ujian-tengah': 'x', 'titik-terendah': 'x', klimaks: 'x', resolusi: 'x',
        },
        outline: Array.from({ length: 24 }, (_, index) => chapter(index + 1)),
        scenes: [],
        manuscript: { targetBab1Kata: 500 },
        revision: { checks: {}, notes: {} },
        exports: [],
      },
      completed: [],
      celebrationSeen: true,
      updatedAt: '2026-12-23T08:00:00.000Z',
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
  // Muat ulang agar data semaian terbaca, lalu masuk rute editor.
  // Muat pertama editor langsung menuju bab terakhir (Bab 24).
  await page.reload()
  await page.goto('/#editor')
  await expect(
    page.getByRole('heading', { name: /Bab 24 · Judul 24/ }),
  ).toBeVisible()
}

/** Entri bab aktif harus utuh di dalam kotak wadah gulir panel. */
async function expectActiveEntryVisible(panel: Locator) {
  const active = panel.locator('.editor-entry-selected')
  await expect(active).toHaveCount(1)
  const panelBox = await panel.boundingBox()
  const activeBox = await active.boundingBox()
  expect(panelBox).not.toBeNull()
  expect(activeBox).not.toBeNull()
  expect(activeBox!.y).toBeGreaterThanOrEqual(panelBox!.y)
  expect(activeBox!.y + activeBox!.height).toBeLessThanOrEqual(
    panelBox!.y + panelBox!.height,
  )
  return active
}

test('panel bab langsung menuju bab aktif saat dibuka lagi', async ({
  page,
}, testInfo) => {
  await seedBook(page)
  const isMobile = testInfo.project.name === 'mobile'

  if (isMobile) {
    // Lingkaran ikon Nara mobile 48×48: nyaman disentuh, tidak
    // mendominasi layar editor.
    const fabBox = await page
      .getByRole('button', { name: 'Buka Nara' })
      .boundingBox()
    expect(fabBox).not.toBeNull()
    expect(Math.round(fabBox!.width)).toBe(48)
    expect(Math.round(fabBox!.height)).toBe(48)

    // Pilih Bab 18 dari tab Bab (Playwright menggulir untuk klik),
    // panel tertutup kembali ke editor seperti laporan Sabil.
    await page.getByRole('tab', { name: /Bab/ }).click()
    const panel = page.locator('.editor-mobile-panel')
    await panel.getByRole('button', { name: /Judul 18/ }).click()
    await expect(
      page.getByRole('heading', { name: /Bab 18 · Judul 18/ }),
    ).toBeVisible()
    await expect(panel).toHaveCount(0)

    // Buka lagi: Bab 18 langsung terlihat tanpa scroll manual.
    await page.getByRole('tab', { name: /Bab/ }).click()
    const reopened = page.locator('.editor-mobile-panel')
    const active = await expectActiveEntryVisible(reopened)
    await expect(active).toContainText('Judul 18')
    await page.screenshot({
      path: 'verification/editor-panel-bab-mobile.png',
    })

    // Tutup-buka sekali lagi tetap menuju bab aktif.
    await page.getByRole('tab', { name: /Editor/ }).click()
    await page.getByRole('tab', { name: /Bab/ }).click()
    await expectActiveEntryVisible(page.locator('.editor-mobile-panel'))
  } else {
    const sidebar = page.locator('.editor-list')
    await sidebar.getByRole('button', { name: /Judul 18/ }).click()
    await expect(
      page.getByRole('heading', { name: /Bab 18 · Judul 18/ }),
    ).toBeVisible()
    await expectActiveEntryVisible(sidebar)

    // Mode fokus menyembunyikan sidebar; keluar darinya membuka lagi
    // panel dan bab aktif tetap langsung terlihat.
    await page.getByRole('button', { name: 'Mode fokus' }).click()
    await expect(sidebar).toBeHidden()
    await page.getByRole('button', { name: 'Keluar mode fokus' }).click()
    await expect(sidebar).toBeVisible()
    const active = await expectActiveEntryVisible(sidebar)
    await expect(active).toContainText('Judul 18')
    await page.screenshot({
      path: 'verification/editor-panel-bab-desktop.png',
    })
  }
})

test('editor pertama dimuat ke bab terakhir; sesi sama tetap di bab pilihan; reload kembali ke bab terakhir', async ({
  page,
}, testInfo) => {
  await seedBook(page)
  const isMobile = testInfo.project.name === 'mobile'

  // Bab terakhir aktif dan terlihat di panel tanpa scroll manual.
  if (isMobile) {
    await page.screenshot({
      path: 'verification/editor-bab-terakhir-mobile.png',
    })
    await page.getByRole('tab', { name: /Bab/ }).click()
    const panel = page.locator('.editor-mobile-panel')
    const active = await expectActiveEntryVisible(panel)
    await expect(active).toContainText('Judul 24')
    // Penulis memilih Bab 3 untuk dikerjakan.
    await panel.getByRole('button', { name: /Judul 3/ }).click()
  } else {
    const sidebar = page.locator('.editor-list')
    const active = await expectActiveEntryVisible(sidebar)
    await expect(active).toContainText('Judul 24')
    await page.screenshot({
      path: 'verification/editor-bab-terakhir-desktop.png',
    })
    await sidebar.getByRole('button', { name: /Judul 3/ }).click()
  }
  await expect(
    page.getByRole('heading', { name: /Bab 3 · Judul 3/ }),
  ).toBeVisible()

  // Keluar ke peta lalu masuk editor lagi dalam sesi yang sama:
  // tetap Bab 3, tidak melompat ke bab terakhir.
  await page.getByRole('button', { name: 'Kembali ke peta' }).click()
  const menuButton = page.getByRole('button', { name: 'Menu utama' })
  if (await menuButton.isVisible().catch(() => false)) {
    await menuButton.click()
  }
  await page.getByRole('button', { name: 'Editor naskah' }).first().click()
  await expect(
    page.getByRole('heading', { name: /Bab 3 · Judul 3/ }),
  ).toBeVisible()

  // Reload adalah muat pertama lagi: kembali ke bab terakhir.
  await page.reload()
  await expect(
    page.getByRole('heading', { name: /Bab 24 · Judul 24/ }),
  ).toBeVisible()
})

test('drawer Nara: body terkunci, tinggi stabil saat isi digulir', async ({
  page,
}, testInfo) => {
  await seedBook(page)
  await page.getByRole('button', { name: 'Buka Nara' }).click()
  const drawer = page.locator('.nara-drawer')
  await expect(drawer).toHaveClass(/nara-drawer-open/)
  await page.waitForTimeout(350)

  // Body terkunci selama drawer terbuka.
  const bodyPosition = await page.evaluate(
    () => document.body.style.position,
  )
  expect(bodyPosition).toBe('fixed')

  await page.screenshot({
    path: `verification/nara-drawer-scroll-${testInfo.project.name}.png`,
  })

  // Header panel berada di luar area scroll (bukan sticky di
  // dalamnya): sticky di kontainer scroll membuat topbar panel
  // berkedip hilang-muncul di HP saat isi digulir.
  const head = drawer.locator('.mentor-head')
  const headInsideScroll = await head.evaluate(
    (element) => element.closest('.nara-scroll') !== null,
  )
  expect(headInsideScroll).toBe(false)
  const headBoxBefore = await head.boundingBox()
  expect(headBoxBefore).not.toBeNull()

  // Isi panel dibuat panjang, lalu digulir naik-turun: hanya area
  // scroll yang bergerak, tinggi drawer, posisi halaman, dan
  // posisi header tidak berubah sedikit pun.
  const panel = drawer.locator('.nara-scroll')
  await panel.evaluate((element) => {
    const spacer = document.createElement('div')
    spacer.style.height = '1600px'
    element.appendChild(spacer)
  })
  const drawerBoxBefore = await drawer.boundingBox()
  await panel.evaluate((element) => {
    element.scrollTop = 900
  })
  await page.waitForTimeout(150)
  const panelScrollTop = await panel.evaluate(
    (element) => element.scrollTop,
  )
  expect(panelScrollTop).toBeGreaterThan(0)
  const headBoxScrolled = await head.boundingBox()
  expect(headBoxScrolled).toEqual(headBoxBefore)
  await expect(head).toBeVisible()
  await panel.evaluate((element) => {
    element.scrollTop = 0
  })
  await page.waitForTimeout(150)
  expect(await head.boundingBox()).toEqual(headBoxBefore)
  const drawerBoxAfter = await drawer.boundingBox()
  expect(drawerBoxAfter!.height).toBe(drawerBoxBefore!.height)
  expect(drawerBoxAfter!.y).toBe(drawerBoxBefore!.y)
  const windowScrollY = await page.evaluate(() => window.scrollY)
  expect(windowScrollY).toBe(0)

  // Header panel tetap di atas drawer sesudah scroll naik-turun.
  const headBox = await head.boundingBox()
  expect(headBox).not.toBeNull()
  expect(headBox!.y).toBeGreaterThanOrEqual(drawerBoxAfter!.y)
  expect(headBox!.y).toBeLessThan(drawerBoxAfter!.y + 80)

  // Menutup drawer memulihkan scroll body.
  await page.getByRole('button', { name: 'Tutup Nara' }).click()
  const restored = await page.evaluate(() => document.body.style.position)
  expect(restored).toBe('')
})
