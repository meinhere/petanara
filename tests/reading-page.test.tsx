import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ReadingPage from '../src/features/publish/ReadingPage'
import {
  buildReaderPages,
  clampZoom,
  fitZoom,
  nextRotation,
  rotationScale,
  stepZoom,
} from '../src/features/publish/readerPages'
import { useAppStore } from '../src/lib/store'
import { createEmptyState, type ProjectData } from '../src/lib/types'

function seedProject(): ProjectData {
  const state = createEmptyState()
  return {
    ...state.project,
    projectTitle: 'Api Terakhir di Mercusuar',
    logline: 'Penjaga mercusuar menyalakan api terakhir.',
    tema: 'keberanian melepaskan',
    outline: [
      {
        id: 'bab-1',
        judul: 'Kabut pertama',
        isi: 'Kabut turun.',
        content: { doc: null, text: '' },
      },
      {
        id: 'bab-2',
        judul: 'Api biru',
        isi: 'Api menyala biru.',
        content: { doc: null, text: 'Dua kata.' },
      },
    ],
    scenes: [
      {
        id: 'scene-1',
        babId: 'bab-1',
        urutan: 1,
        judul: 'Dermaga',
        lokasi: 'Dermaga',
        tujuan: 'Berangkat',
        halangan: 'Kabut',
        hasil: 'Berlayar',
        content: { doc: null, text: 'Kabut turun ke dermaga sebelum fajar.' },
      },
    ],
  }
}

function seedReader(project: ProjectData = seedProject()) {
  const state = createEmptyState()
  useAppStore.setState({
    data: { ...state, project },
    loaded: true,
  })
}

describe('model halaman pembaca', () => {
  it('menyusun halaman judul, ringkasan, lalu satu halaman per bab', () => {
    const pages = buildReaderPages(seedProject())
    expect(pages.map((page) => page.label)).toEqual([
      'Halaman judul',
      'Ringkasan cerita',
      'Bab 1 — Kabut pertama',
      'Bab 2 — Api biru',
    ])
    expect(pages[2]?.wordCount).toBe(6)
    expect(pages[3]?.wordCount).toBe(2)
  })

  it('proyek tanpa bab mendapat halaman keadaan kosong', () => {
    const pages = buildReaderPages(createEmptyState().project)
    expect(pages.map((page) => page.kind)).toEqual(['judul', 'ringkasan', 'kosong'])
  })
})

describe('zoom pembaca', () => {
  it('melangkah 10% dan berhenti di batas 50–200%', () => {
    expect(stepZoom(100, 1)).toBe(110)
    expect(stepZoom(100, -1)).toBe(90)
    expect(stepZoom(200, 1)).toBe(200)
    expect(stepZoom(50, -1)).toBe(50)
    expect(clampZoom(999)).toBe(200)
    expect(clampZoom(1)).toBe(50)
  })

  it('fit di HP mendekati 100%, di desktop di atas 100% sampai batas', () => {
    expect(fitZoom(358)).toBe(100)
    expect(fitZoom(1408)).toBe(185)
    expect(fitZoom(4000)).toBe(200)
    expect(fitZoom(0)).toBe(100)
  })

  it('putaran bersiklus 0-90-180-270-0 dan skala hanya turun saat menyamping', () => {
    expect(nextRotation(0)).toBe(90)
    expect(nextRotation(90)).toBe(180)
    expect(nextRotation(180)).toBe(270)
    expect(nextRotation(270)).toBe(0)
    expect(rotationScale(0, 760, 800, 1408, 780)).toBe(1)
    expect(rotationScale(180, 760, 800, 1408, 780)).toBe(1)
    // HP: lembar 358x660 diputar di panggung 358x660 → diskalakan 358/660.
    expect(rotationScale(90, 358, 660, 358, 660)).toBeCloseTo(358 / 660)
    expect(rotationScale(270, 760, 780, 1408, 780)).toBe(1)
  })
})

describe('halaman baca berhalaman', () => {
  beforeEach(() => {
    window.localStorage.clear()
    seedReader()
  })

  afterEach(() => {
    // Hapus mock matchMedia mobile agar tes lain kembali ke desktop.
    delete (window as { matchMedia?: unknown }).matchMedia
  })

  it('menampilkan indikator halaman dan berpindah dengan tombol serta panah keyboard', async () => {
    const user = userEvent.setup()
    render(<ReadingPage />)

    expect(screen.getByLabelText('Halaman 1 dari 4')).toHaveTextContent('1 / 4')
    expect(screen.getByRole('button', { name: 'Halaman sebelumnya' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Halaman berikutnya' }))
    expect(screen.getByLabelText('Halaman 2 dari 4')).toHaveTextContent('2 / 4')
    expect(screen.getByRole('heading', { name: 'Dunia cerita' })).toBeInTheDocument()

    await user.keyboard('{ArrowRight}')
    expect(screen.getByLabelText('Halaman 3 dari 4')).toBeInTheDocument()
    expect(
      screen.getByText('Kabut turun ke dermaga sebelum fajar.'),
    ).toBeInTheDocument()

    await user.keyboard('{ArrowLeft}')
    expect(screen.getByLabelText('Halaman 2 dari 4')).toBeInTheDocument()
  })

  it('daftar isi melompat ke bab, menandai halaman aktif, dan menutup dengan Escape', async () => {
    const user = userEvent.setup()
    render(<ReadingPage />)

    const hamburger = screen.getByRole('button', { name: 'Daftar isi' })
    expect(hamburger).toHaveAttribute('aria-expanded', 'false')
    await user.click(hamburger)
    expect(hamburger).toHaveAttribute('aria-expanded', 'true')

    const chapterItem = screen.getByRole('button', {
      name: /Bab 2 — Api biru.*2 kata/,
    })
    await user.click(chapterItem)
    expect(screen.getByLabelText('Halaman 4 dari 4')).toBeInTheDocument()
    expect(hamburger).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('button', { name: /Bab 2 — Api biru/ }),
    ).not.toBeInTheDocument()

    await user.click(hamburger)
    expect(
      screen.getByRole('button', { name: /Bab 2 — Api biru/ }),
    ).toHaveAttribute('aria-current', 'page')
    await user.keyboard('{Escape}')
    expect(hamburger).toHaveAttribute('aria-expanded', 'false')
  })

  it('zoom naik turun, persentase kembali ke 100%, dan tersimpan', async () => {
    const user = userEvent.setup()
    render(<ReadingPage />)

    expect(screen.getByRole('button', { name: /Zoom 100 persen/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Zoom masuk' }))
    await user.click(screen.getByRole('button', { name: 'Zoom masuk' }))
    expect(screen.getByRole('button', { name: /Zoom 120 persen/ })).toBeInTheDocument()
    expect(window.localStorage.getItem('petanara-reader-zoom')).toBe('120')

    await user.click(screen.getByRole('button', { name: 'Zoom keluar' }))
    expect(screen.getByRole('button', { name: /Zoom 110 persen/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Zoom 110 persen/ }))
    expect(screen.getByRole('button', { name: /Zoom 100 persen/ })).toBeInTheDocument()
  })

  it('tombol putar bersiklus dan menyebut derajat sekarang', async () => {
    const user = userEvent.setup()
    render(<ReadingPage />)

    await user.click(
      screen.getByRole('button', { name: 'Putar halaman. Sekarang 0 derajat' }),
    )
    expect(
      screen.getByRole('button', { name: 'Putar halaman. Sekarang 90 derajat' }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Putar halaman. Sekarang 90 derajat' }),
    )
    expect(
      screen.getByRole('button', { name: 'Putar halaman. Sekarang 180 derajat' }),
    ).toBeInTheDocument()
  })

  it('judul novel setelah tombol kembali, kedua tombol unduh di kanan topbar, drawer tanpa tombol unduh', async () => {
    const user = userEvent.setup()
    const { container } = render(<ReadingPage />)

    const backButton = screen.getByRole('button', { name: 'Kembali ke peta' })
    const title = container.querySelector('.reader-topbar-title')
    expect(title).toHaveTextContent('Api Terakhir di Mercusuar')
    expect(title?.closest('.reader-topbar-left')).not.toBeNull()
    expect(
      backButton.compareDocumentPosition(title as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // Kedua tombol unduh selalu terlihat di kanan topbar tanpa membuka drawer.
    const downloadButton = screen.getByRole('button', { name: 'Unduh HTML' })
    expect(downloadButton.closest('.reader-topbar-right')).not.toBeNull()
    const pdfButton = screen.getByRole('button', { name: 'Ekspor PDF' })
    expect(pdfButton.closest('.reader-topbar-right')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Daftar isi' }))
    const drawer = screen.getByRole('complementary', { name: 'Daftar isi' })
    expect(
      within(drawer).queryByRole('button', { name: 'Unduh HTML' }),
    ).not.toBeInTheDocument()
    expect(
      within(drawer).queryByRole('button', { name: 'Ekspor PDF' }),
    ).not.toBeInTheDocument()
  })

  it('mobile: tanpa judul novel, unduhan dalam dropdown titik tiga', async () => {
    const user = userEvent.setup()
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(max-width: 767px)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const openPrint = vi.fn()
    useAppStore.setState({ openPrint })
    const { container } = render(<ReadingPage />)

    // Judul novel hilang di mobile; tombol unduh langsung tidak tampil.
    expect(container.querySelector('.reader-topbar-title')).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Unduh HTML' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Ekspor PDF' }),
    ).not.toBeInTheDocument()

    const trigger = screen.getByRole('button', { name: 'Menu unduh' })
    expect(trigger.closest('.reader-topbar-right')).not.toBeNull()
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('menu', { name: 'Unduh naskah' })
    expect(
      within(menu).getByRole('menuitem', { name: 'Unduh HTML' }),
    ).toBeInTheDocument()
    expect(
      within(menu).getByRole('menuitem', { name: 'Ekspor PDF' }),
    ).toBeInTheDocument()

    // Escape menutup menu dan fokus kembali ke tombol titik tiga.
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()

    // Klik di luar menu menutupnya.
    await user.click(trigger)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.click(screen.getByLabelText('Halaman 1 dari 4'))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    // Memilih item menjalankan unduhnya dan menutup menu.
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Ekspor PDF' }))
    expect(openPrint).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('keadaan kosong tetap jujur dengan jalan ke editor', async () => {
    const user = userEvent.setup()
    seedReader(createEmptyState().project)
    render(<ReadingPage />)

    expect(screen.getByLabelText('Halaman 1 dari 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Daftar isi' }))
    await user.click(
      screen.getByRole('button', { name: 'Naskah masih kosong' }),
    )
    expect(
      screen.getByRole('button', { name: 'Buka editor naskah' }),
    ).toBeInTheDocument()
  })
})
