import { expect, test } from '@playwright/test'

test('alur emas 2D: tahap 1 selesai, tahap 2 terbuka, progress bertahan setelah reload', async ({
  page,
}) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    // Kegagalan memuat font Google adalah masalah jaringan lingkungan uji,
    // bukan error aplikasi; font jatuh ke fallback dan halaman tetap bekerja.
    if (text.includes('ERR_TUNNEL_CONNECTION_FAILED') || text.includes('fonts.g')) return
    consoleErrors.push(text)
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Mulai perjalanan' })).toBeVisible()

  // Mode 2D memberi jalur setara tanpa bergantung pada gestur kanvas WebGL.
  await page.getByRole('button', { name: 'Pakai mode 2D' }).click()
  await page.getByRole('button', { name: /Tahap 1 dari 8: Dermaga Premis/ }).click()

  await page.getByLabel(/Logline/).fill(
    'Seorang penjaga mercusuar harus menyalakan api terakhir sebelum armada bayangan tiba.',
  )
  await page.getByLabel(/^Tema$/).fill('keberanian melepaskan masa lalu')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Gunung Dunia/ }).click()

  await expect(page.getByText('1 dari 8 tahap')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Gunung Dunia' })).toBeVisible()

  await page.getByLabel(/Aturan dunia/).fill('Setiap mantra menghapus satu ingatan pemakainya.')
  await page.getByLabel(/Lokasi penting 1/).fill('Mercusuar Terakhir')
  await page.getByLabel(/Lokasi penting 2/).fill('Kota Garam')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Kota Karakter/ }).click()

  await expect(page.getByText('2 dari 8 tahap')).toBeVisible()
  await expect(page.getByText(/Tersimpan/)).toBeVisible()

  await page.reload()
  await expect(page.getByText('2 dari 8 tahap')).toBeVisible()

  expect(consoleErrors).toEqual([])
})

test('navigasi tahap sebelum/sesudah di panel berpindah tahap dan nonaktif di ujung', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Pakai mode 2D' }).click()
  await page.getByRole('button', { name: /Tahap 1 dari 8: Dermaga Premis/ }).click()

  // Tahap 1: tidak ada tahap sebelumnya.
  await expect(page.getByRole('button', { name: /Tahap sebelumnya/ })).toBeDisabled()

  // Ke tahap sesudahnya yang masih terkunci: panel berganti dan syarat
  // membuka tampil, sama seperti mengklik lokasinya di peta.
  await page
    .getByRole('button', { name: 'Ke tahap sesudahnya: Gunung Dunia (terkunci)' })
    .click()
  await expect(page.getByRole('heading', { name: 'Gunung Dunia' })).toBeVisible()
  await expect(
    page.getByText(/Selesaikan Dermaga Premis dulu untuk membuka tahap ini/),
  ).toBeVisible()

  // Kembali ke tahap sebelumnya.
  await page
    .getByRole('button', { name: 'Ke tahap sebelumnya: Dermaga Premis' })
    .click()
  await expect(page.getByRole('heading', { name: 'Dermaga Premis' })).toBeVisible()
  await expect(page.getByLabel(/Logline/)).toBeVisible()
})

test('peta 3D termuat dengan delapan label lokasi', async ({ page }) => {
  // WebGL perangkat lunak lambat saat dua worker berjalan bersamaan;
  // beri waktu muat lebih panjang tanpa mengubah isi assertion.
  test.setTimeout(120_000)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Mulai perjalanan' })).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })
  for (const name of [
    'Dermaga Premis',
    'Gunung Dunia',
    'Kota Karakter',
    'Menara Plot',
    'Hutan Scene',
    'Perpustakaan Draft',
    'Cermin Revisi',
    'Gerbang Terbit',
  ]) {
    await expect(page.getByRole('button', { name: new RegExp(name) }).first()).toBeVisible({
      timeout: 30_000,
    })
  }
})

test('zoom in/out: klik tempat membuka panel, klik lagi menutup dan kamera pulang', async ({
  page,
}) => {
  // Render WebGL perangkat lunak di lingkungan uji lambat; beri ruang ekstra.
  test.setTimeout(120_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Lihat peta dulu' }).click()

  const dermaga = page.getByRole('button', { name: /Tahap 1 dari 8: Dermaga Premis/ }).first()
  // Label peta bergerak mengikuti proyeksi 3D tiap frame; peristiwa klik
  // dikirim langsung ke elemen agar uji tidak bergantung pada hit-test
  // koordinat yang bergerak (pengguna nyata mengklik label yang sama).
  await dermaga.dispatchEvent('click')
  await expect(page.getByRole('heading', { name: 'Dermaga Premis' })).toBeVisible()
  await page.waitForTimeout(2500)

  // Klik tempat yang sama sekali lagi: panel tertutup, pulau utuh lagi.
  await dermaga.dispatchEvent('click')
  await expect(page.getByRole('heading', { name: 'Dermaga Premis' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Lihat seluruh pulau' })).toBeVisible()
  await expect(dermaga).toBeVisible()

  // Klik lagi membuka kembali; tombol tutup panel juga memulangkan kamera.
  await page.waitForTimeout(2500)
  await dermaga.dispatchEvent('click')
  await expect(page.getByRole('heading', { name: 'Dermaga Premis' })).toBeVisible()
  // Peristiwa klik langsung: render WebGL perangkat lunak membuat
  // pemeriksaan stabilitas Playwright tidak andal di halaman peta.
  await page.getByRole('button', { name: 'Tutup panel tahap' }).dispatchEvent('click')
  await expect(page.getByRole('heading', { name: 'Dermaga Premis' })).toBeHidden()
})

test('alur emas 0/8 ke 8/8: tahap 3–8, editor, revisi, ekspor, dan perayaan', async ({
  page,
}) => {
  // Alur 8 tahap penuh di emulasi HP lebih lama dari batas bawaan 60 detik.
  test.setTimeout(180_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Pakai mode 2D' }).click()
  await page.getByRole('button', { name: /Tahap 1 dari 8: Dermaga Premis/ }).click()

  await page.getByLabel(/Logline/).fill(
    'Seorang penjaga mercusuar harus menyalakan api terakhir sebelum armada bayangan tiba.',
  )
  await page.getByLabel(/^Tema$/).fill('keberanian melepaskan masa lalu')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Gunung Dunia/ }).click()
  await expect(page.getByRole('heading', { name: 'Gunung Dunia' })).toBeVisible()

  await page.getByLabel(/Aturan dunia/).fill('Setiap mantra menghapus satu ingatan pemakainya.')
  await page.getByLabel(/Lokasi penting 1/).fill('Mercusuar Terakhir')
  await page.getByLabel(/Lokasi penting 2/).fill('Kota Garam')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Kota Karakter/ }).click()
  await expect(page.getByRole('heading', { name: 'Kota Karakter' })).toBeVisible()

  // Tahap 3: protagonis + antagonis.
  await page.getByRole('button', { name: 'Tambah protagonis' }).click()
  await page.getByLabel(/Nama protagonis/).fill('Nara')
  await page.getByLabel(/Keinginan Nara/).fill('membuktikan dirinya layak menjaga mercusuar')
  await page.getByRole('button', { name: 'Tambah antagonis' }).click()
  await page.getByLabel(/Nama antagonis/).fill('Sang Laksamana')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Menara Plot/ }).click()
  await expect(page.getByRole('heading', { name: 'Menara Plot' })).toBeVisible()
  await expect(page.getByText('3 dari 8 tahap')).toBeVisible()

  // Tahap 4: 8 beat + outline 2 bab.
  const beats: [string, string][] = [
    ['Dunia Awal', 'Nara menjaga mercusuar yang hampir tidak pernah menyala.'],
    ['Panggilan', 'Armada bayangan terlihat di cakrawala saat fajar.'],
    ['Keraguan', 'Nara takut api mercusuar menuntut ingatan tentang ibunya.'],
    ['Titik Balik', 'Api padam total dan Nara tidak bisa lagi menunggu.'],
    ['Ujian Tengah', 'Nara menyalakan api kecil dan kehilangan ingatan pertamanya.'],
    ['Titik Terendah', 'Kota Garam menyerah dan Nara ditinggal penjaga lama.'],
    ['Klimaks', 'Nara menyalakan api terakhir dengan ingatan tentang ibunya.'],
    ['Resolusi', 'Mercusuar menyala dan Nara belajar hidup tanpa ingatan itu.'],
  ]
  for (const [index, [label, text]] of beats.entries()) {
    await page.getByLabel(new RegExp(`Beat ${index + 1}: ${label}`)).fill(text)
  }
  await page.getByRole('button', { name: 'Tambah bab outline' }).click()
  await page.getByRole('button', { name: 'Tambah bab outline' }).click()
  await page.getByLabel(/Judul kerja bab 1/).fill('Kabut pertama')
  await page.getByLabel(/Isi bab 1/).fill('Nara menyalakan api sebelum senja.')
  await page.getByLabel(/Judul kerja bab 2/).fill('Armada tiba')
  await page.getByLabel(/Isi bab 2/).fill('Layar hitam muncul di cakrawala.')
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Hutan Scene/ }).click()
  await expect(page.getByRole('heading', { name: 'Hutan Scene' })).toBeVisible()
  await expect(page.getByText('4 dari 8 tahap')).toBeVisible()

  // Tahap 5: 3 kartu scene bab 1 bertujuan + berkonflik.
  const scenes: [string, string, string][] = [
    ['Kabut turun', 'menyalakan api sebelum senja', 'sumbu basah oleh kabut'],
    ['Api padam', 'mencari sumbu kering', 'penjaga lama melarangnya naik'],
    ['Pilihan pertama', 'memilih ingatan yang dikorbankan', 'api menuntut harga'],
  ]
  for (const [index, [judul, tujuan, konflik]] of scenes.entries()) {
    await page.getByRole('button', { name: 'Tambah scene di bab 1' }).click()
    const card = page.getByRole('article', {
      name: new RegExp(`Kartu Scene ${index + 1} bab 1`),
    })
    await card.getByLabel(/Tujuan scene/).fill(tujuan)
    await card.getByLabel(/Konflik \(halangan\)/).fill(konflik)
    await card.getByLabel(new RegExp(`Judul Scene ${index + 1} bab 1`)).fill(judul)
  }
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Perpustakaan Draft/ }).click()
  await expect(page.getByRole('heading', { name: 'Perpustakaan Draft' })).toBeVisible()
  await expect(page.getByText('5 dari 8 tahap')).toBeVisible()

  // Reload: karakter, beat, outline, dan scene bertahan.
  await page.waitForTimeout(1200)
  await page.reload()
  await expect(page.getByText('5 dari 8 tahap')).toBeVisible()
  await page.getByRole('button', { name: /Tahap 5 dari 8: Hutan Scene/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Hutan Scene' })).toBeVisible()
  await expect(page.getByLabel(/Tujuan scene/).first()).toHaveValue(
    'menyalakan api sebelum senja',
  )

  // Editor: tulis scene pertama, reload, teks bertahan, ekspor .md berisi teks.
  const writeButton = page.getByRole('button', { name: 'Tulis scene ini' }).first()
  await writeButton.scrollIntoViewIfNeeded()
  await writeButton.click({ force: true })
  // Header editor kini menyebut bab dan scene aktif.
  await expect(page.getByRole('heading', { name: /Bab 1 ·/ })).toBeVisible()
  await page.locator('.manuscript-prose').click()
  await page.keyboard.type('Kabut turun ke dermaga sebelum fajar menyingsing.')
  await expect(page.getByRole('status', { name: /Scene ini 7 kata/ })).toBeVisible()
  await page.waitForTimeout(1600)
  await page.reload()
  // Reload adalah muat pertama editor: langsung ke bab terakhir
  // (Bab 2), lalu kembali ke scene Bab 1 untuk memeriksa teksnya.
  await expect(
    page.getByRole('heading', { name: /Bab 2 · Armada tiba/ }),
  ).toBeVisible()
  if ((page.viewportSize()?.width ?? 1440) <= 1023) {
    await page.getByRole('tab', { name: /Bab/ }).click()
    await page
      .locator('.editor-mobile-panel')
      .getByRole('button', { name: /Kabut turun/ })
      .click()
  } else {
    await page
      .locator('.editor-list')
      .getByRole('button', { name: /Kabut turun/ })
      .click()
  }
  await expect(page.getByRole('heading', { name: /Bab 1 ·/ })).toBeVisible()
  await expect(page.locator('.manuscript-prose')).toContainText(
    'Kabut turun ke dermaga sebelum fajar menyingsing.',
  )

  // Mobile: ekspor hidup di tab Bab (header diringkas); desktop di header.
  if ((page.viewportSize()?.width ?? 1440) <= 1023) {
    await page.getByRole('tab', { name: /Bab/ }).click()
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /Ekspor \.md/ }).click(),
  ])
  const stream = await download.createReadStream()
  const decoder = new TextDecoder()
  let exported = ''
  for await (const chunk of stream) {
    exported += decoder.decode(chunk as Uint8Array, { stream: true })
  }
  exported += decoder.decode()
  expect(exported).toContain('Bab 1 — Kabut pertama')
  expect(exported).toContain('Kabut turun ke dermaga sebelum fajar menyingsing.')
  if ((page.viewportSize()?.width ?? 1440) <= 1023) {
    await page.getByRole('tab', { name: /Editor/ }).click()
  }

  // Tahap 6: target 5 kata tercapai oleh 7 kata di editor.
  await page.getByRole('button', { name: 'Kembali ke peta' }).click()
  await page
    .getByRole('button', { name: /Tahap 6 dari 8: Perpustakaan Draft/ })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: 'Perpustakaan Draft' })).toBeVisible()
  await page.getByLabel(/Target kata bab 1/).fill('5')
  await expect(page.getByText(/7 dari 5 kata/)).toBeVisible()
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Cermin Revisi/ }).click()
  await expect(page.getByText('6 dari 8 tahap')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cermin Revisi' })).toBeVisible()

  // Tahap 7: centang 10 butir revisi bab 1 + satu catatan perubahan.
  const revisionItems = [
    'Pembuka langsung menarik: pembaca tahu siapa, di mana, dan ada yang tidak beres dalam halaman pertama',
    'Konflik atau pertanyaan utama bab muncul sebelum bab berakhir',
    'Akhir bab membuat pembaca ingin lanjut (pertanyaan terbuka atau taruhan naik)',
    'Setiap scene mengubah sesuatu — tidak ada scene yang bisa dihapus tanpa akibat',
    'Keinginan protagonis terlihat dari tindakannya, bukan hanya diceritakan',
    'Dialog tiap karakter tetap bisa dibedakan bila nama penuturnya dihapus',
    'Antagonis atau halangan terasa nyata di bab ini',
    'Kalimat berulang dan kata pengisi sudah dipangkas',
    'Adegan penting ditunjukkan lewat aksi dan detail, bukan diringkas',
    'Tidak ada lompatan sudut pandang yang membingungkan',
  ]
  for (const item of revisionItems) {
    await page.getByRole('checkbox', { name: item }).check()
  }
  await page
    .getByLabel(/Catatan revisi: Pembuka langsung menarik/)
    .fill('Bunyi lonceng dipindah ke paragraf kedua.')
  await expect(page.getByText('10 dari 10', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Selesaikan & lanjut ke Gerbang Terbit/ }).click()
  await expect(page.getByText('7 dari 8 tahap')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Gerbang Terbit' })).toBeVisible()

  // Tahap 8: judul novel, tampilan cetak PDF, EPUB, DOCX, halaman baca.
  await page.getByLabel(/Judul novel \(sementara\)/).fill('Api Terakhir di Mercusuar')

  await page.getByRole('button', { name: 'Ekspor PDF' }).click()
  await expect(page.getByRole('heading', { name: 'Api Terakhir di Mercusuar' })).toBeVisible()
  await expect(page.getByText('Kabut turun ke dermaga sebelum fajar menyingsing.')).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: /Cetak \/ simpan PDF/ })).toBeHidden()
  await expect(page.getByText('Bab 1 — Kabut pertama')).toBeVisible()
  const pdf = await page.pdf({ format: 'A4', printBackground: true })
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
  await page.emulateMedia({ media: 'screen' })
  await page.getByRole('button', { name: 'Kembali ke peta' }).click()
  await page.getByRole('button', { name: /Tahap 8 dari 8: Gerbang Terbit/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Gerbang Terbit' })).toBeVisible()

  const downloadBytes = async (buttonName: string) => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: buttonName }).click(),
    ])
    const stream = await download.createReadStream()
    const chunks: Uint8Array[] = []
    let total = 0
    for await (const chunk of stream) {
      const bytes = chunk as Uint8Array
      chunks.push(bytes)
      total += bytes.length
    }
    const merged = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.length
    }
    return { bytes: merged, filename: download.suggestedFilename() }
  }

  const epub = await downloadBytes('Ekspor EPUB')
  expect(epub.filename).toBe('api-terakhir-di-mercusuar.epub')
  expect(new TextDecoder().decode(epub.bytes.subarray(0, 2))).toBe('PK')
  const docx = await downloadBytes('Ekspor DOCX')
  expect(docx.filename).toBe('api-terakhir-di-mercusuar.docx')
  expect(new TextDecoder().decode(docx.bytes.subarray(0, 2))).toBe('PK')

  const history = page.getByLabel('Riwayat ekspor')
  await expect(history.getByText('EPUB')).toBeVisible()
  await expect(history.getByText('DOCX')).toBeVisible()
  await expect(history.getByText('Markdown')).toBeVisible()

  await page.getByRole('button', { name: 'Lihat halaman baca' }).click()
  await expect(page.getByRole('heading', { name: 'Halaman baca' })).toBeVisible()
  // Pembaca berhalaman: judul, ringkasan, lalu 2 bab outline = 4 halaman.
  await expect(page.getByLabel('Halaman 1 dari 4', { exact: true })).toBeVisible()
  const isMobileViewport = (page.viewportSize()?.width ?? 1440) <= 767
  if (isMobileViewport) {
    // Mobile: tanpa judul novel; unduhan dalam dropdown titik tiga.
    await expect(page.locator('.reader-topbar-title')).toHaveCount(0)
    await page.getByRole('button', { name: 'Menu unduh' }).click()
    const downloadMenu = page.getByRole('menu', { name: 'Unduh naskah' })
    await expect(
      downloadMenu.getByRole('menuitem', { name: 'Unduh HTML' }),
    ).toBeVisible()
    await expect(
      downloadMenu.getByRole('menuitem', { name: 'Ekspor PDF' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(downloadMenu).toHaveCount(0)
  } else {
    // Desktop: judul novel setelah tombol kembali; kedua tombol unduh
    // langsung di kanan topbar.
    await expect(page.locator('.reader-topbar-title')).toHaveText(
      'Api Terakhir di Mercusuar',
    )
    await expect(
      page.locator('.reader-topbar-right').getByRole('button', { name: 'Unduh HTML' }),
    ).toBeVisible()
    await expect(
      page.locator('.reader-topbar-right').getByRole('button', { name: 'Ekspor PDF' }),
    ).toBeVisible()
  }
  await page.getByRole('button', { name: 'Daftar isi' }).click()
  // Drawer daftar isi tidak lagi berisi tombol unduh.
  const drawer = page.getByRole('complementary', { name: 'Daftar isi' })
  await expect(drawer.getByRole('button', { name: 'Unduh HTML' })).toHaveCount(0)
  await expect(drawer.getByRole('button', { name: 'Ekspor PDF' })).toHaveCount(0)
  await page.getByRole('button', { name: /Bab 1 — Kabut pertama/ }).click()
  await expect(page.getByLabel('Halaman 3 dari 4', { exact: true })).toBeVisible()
  await expect(page.getByText('Kabut turun ke dermaga sebelum fajar menyingsing.')).toBeVisible()
  await page.getByRole('button', { name: 'Zoom masuk' }).click()
  await expect(page.getByRole('button', { name: /Zoom 110 persen/ })).toBeVisible()
  await page.getByRole('button', { name: /Putar halaman/ }).click()
  await expect(
    page.getByRole('button', { name: 'Putar halaman. Sekarang 90 derajat' }),
  ).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.getByRole('button', { name: 'Kembali ke peta' }).click()
  await page.getByRole('button', { name: /Tahap 8 dari 8: Gerbang Terbit/ }).first().click()

  await page.getByRole('button', { name: 'Selesaikan tahap ini' }).click()
  await expect(page.getByRole('banner').getByText('8 dari 8 tahap')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: /Perjalananmu tuntas — bab 1 siap dibagikan/ }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unduh naskah' })).toBeVisible()
  await page.getByRole('button', { name: 'Tutup perayaan' }).click()
  await expect(
    page.getByRole('heading', { name: /Perjalananmu tuntas/ }),
  ).toBeHidden()

  // Reload: 8/8, centang revisi, catatan, dan riwayat ekspor bertahan;
  // perayaan tidak muncul lagi.
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByRole('banner').getByText('8 dari 8 tahap')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Perjalananmu tuntas/ })).toBeHidden()
  await page.getByRole('button', { name: /Tahap 7 dari 8: Cermin Revisi/ }).first().click()
  await expect(page.getByRole('checkbox', { name: revisionItems[0] })).toBeChecked()
  await expect(page.getByLabel(/Catatan revisi: Pembuka langsung menarik/)).toHaveValue(
    'Bunyi lonceng dipindah ke paragraf kedua.',
  )
  // Di HP panel bawah menutupi daftar tahap; tutup dulu seperti pengguna nyata.
  await page.getByRole('button', { name: 'Tutup panel tahap' }).click()
  await page.getByRole('button', { name: /Tahap 8 dari 8: Gerbang Terbit/ }).first().click()
  await expect(page.getByLabel('Riwayat ekspor').getByText('EPUB')).toBeVisible()
})

test('rute editor tidak memuat chunk three.js dan tidak me-render Canvas', async ({
  page,
}) => {
  const requested: string[] = []
  page.on('request', (request) => requested.push(request.url()))
  await page.goto('/#editor')
  await expect(page.getByRole('heading', { name: 'Editor naskah' })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  expect(requested.some((url) => url.includes('ManuscriptEditor-'))).toBe(true)
  expect(requested.some((url) => url.includes('three-'))).toBe(false)
  expect(requested.some((url) => url.includes('JourneyMap-'))).toBe(false)
})

test('rute baca dan cetak tidak memuat chunk three.js dan tidak me-render Canvas', async ({
  page,
}) => {
  const requested: string[] = []
  page.on('request', (request) => requested.push(request.url()))

  await page.goto('/#baca')
  await expect(page.getByRole('heading', { name: 'Halaman baca' })).toBeVisible()
  await expect(page.getByLabel('Halaman 1 dari 3', { exact: true })).toBeVisible()
  await expect(page.getByText(/hanya bekerja di perangkat ini/)).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)

  await page.goto('/#cetak')
  await expect(page.getByRole('heading', { name: 'Naskah PetaNara' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Cetak \/ simpan PDF/ })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)

  expect(requested.some((url) => url.includes('three-'))).toBe(false)
  expect(requested.some((url) => url.includes('JourneyMap-'))).toBe(false)
  expect(requested.some((url) => url.includes('ManuscriptEditor-'))).toBe(false)
})
