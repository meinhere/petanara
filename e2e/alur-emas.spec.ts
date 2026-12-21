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

test('peta 3D termuat dengan delapan label lokasi', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Mulai perjalanan' })).toBeVisible()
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
    await expect(page.getByRole('button', { name: new RegExp(name) }).first()).toBeVisible()
  }
  await expect(page.locator('canvas')).toBeVisible()
})
