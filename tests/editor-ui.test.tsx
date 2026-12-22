import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import ManuscriptEditor from '../src/features/manuscript/ManuscriptEditor'
import { useAppStore } from '../src/lib/store'
import { createEmptyState } from '../src/lib/types'

function seedProject() {
  const state = createEmptyState()
  state.project.logline = 'Pemburu naga menerima kontrak terakhir.'
  state.project.tema = 'Kita memburu apa yang sebenarnya kita butuhkan.'
  state.project.manuscript = { targetBab1Kata: 1000 }
  state.project.outline = [
    {
      id: 'bab1',
      judul: 'Kontrak Terakhir',
      isi: 'Arka menandatangani kontrak darah.',
      content: { doc: null, text: '' },
    },
  ]
  state.project.scenes = [
    {
      id: 's1',
      babId: 'bab1',
      urutan: 1,
      judul: 'Papan kontrak',
      lokasi: 'Kota Seribu Jerat',
      tujuan: 'Mengambil kontrak',
      halangan: 'Penagih memberi seminggu',
      hasil: 'Kontrak ditandatangani',
      content: { doc: null, text: 'Pagi di kota itu berbau besi panas.' },
    },
    {
      id: 's2',
      babId: 'bab1',
      urutan: 2,
      judul: 'Hutan Abu',
      lokasi: 'Hutan Abu',
      tujuan: 'Memburu naga',
      halangan: 'Api biru',
      hasil: 'Pisau berhenti',
      content: { doc: null, text: 'Abu turun seperti salju kotor.' },
    },
  ]
  state.completed = ['dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot', 'hutan-scene']
  useAppStore.setState({ loaded: true, data: state, editorEntryId: 'scene:s1' })
}

// jsdom tidak menyediakan geometri layout yang dibutuhkan ProseMirror
// saat menggulir ke seleksi; beri rect kosong agar transaksi berjalan.
beforeAll(() => {
  const rect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  }
  Element.prototype.getClientRects = () =>
    ({
      length: 1,
      0: rect,
      item: () => rect,
      [Symbol.iterator]: function* () {
        yield rect
      },
    }) as unknown as DOMRectList
  Element.prototype.getBoundingClientRect = () => rect as DOMRect
  Range.prototype.getClientRects = Element.prototype.getClientRects
  Range.prototype.getBoundingClientRect = () => rect as DOMRect
})

describe('UI editor naskah', () => {
  beforeEach(() => {
    window.localStorage.clear()
    seedProject()
  })

  it('header sticky memuat judul aktif, chip statistik berikon, dan toolbar', () => {
    render(<ManuscriptEditor />)
    expect(screen.getByRole('heading', { name: /Bab 1 · Papan kontrak/ })).toBeInTheDocument()
    const stats = screen.getByRole('status', { name: /Scene ini 7 kata/ })
    expect(stats).toHaveTextContent('Scene 7')
    expect(stats).toHaveTextContent('Bab 12')
    expect(stats).toHaveTextContent('Total 12')
    expect(stats).toHaveTextContent('Target 1%')
    // Editor disederhanakan: tanpa strip ritme/kalender dan tanpa
    // indikator melayang; statistik hidup di header sticky.
    expect(screen.queryByText('Kalender 30 hari')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Indikator kata')).not.toBeInTheDocument()

    const toolbar = screen.getByRole('toolbar', { name: 'Format teks' })
    expect(toolbar).toBeInTheDocument()
    for (const label of [
      'Urungkan',
      'Ulangi',
      'Tebal',
      'Miring',
      'Garis bawah',
      'Judul bab',
      'Kutipan',
      'Pemisah scene ***',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Urungkan' })).toBeDisabled()

  })

  it('sidebar memisahkan kartu Bab dan Referensi dengan sub-bagian yang bisa dilipat', () => {
    render(<ManuscriptEditor />)
    const sidebar = within(screen.getByLabelText('Panel bab dan referensi'))
    expect(sidebar.getByRole('heading', { name: 'Bab' })).toBeInTheDocument()
    expect(sidebar.getByRole('heading', { name: 'Referensi' })).toBeInTheDocument()
    expect(
      sidebar.getByRole('progressbar', { name: /Kemajuan Bab 1/ }),
    ).toBeInTheDocument()

    const premis = sidebar.getByRole('button', { name: /Premis & tema/ })
    expect(premis).toHaveAttribute('aria-expanded', 'true')
    expect(sidebar.getByText(/Pemburu naga menerima kontrak terakhir/)).toBeInTheDocument()

    const aturan = sidebar.getByRole('button', { name: /Aturan dunia/ })
    expect(aturan).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(aturan)
    expect(aturan).toHaveAttribute('aria-expanded', 'true')
    expect(sidebar.getByText(/Belum diisi di Gunung Dunia/)).toBeInTheDocument()
  })

  it('ukuran teks naskah bisa diganti dan tersimpan', () => {
    render(<ManuscriptEditor />)
    const besar = screen.getByRole('button', { name: 'Besar' })
    fireEvent.click(besar)
    expect(besar).toHaveAttribute('aria-pressed', 'true')
    expect(window.localStorage.getItem('petanara-manuscript-size')).toBe('besar')
  })

  it('mobile: tab bawah Editor/Bab/Referensi, satu tampilan penuh pada satu waktu', () => {
    const { container } = render(<ManuscriptEditor />)
    const tabEditor = screen.getByRole('tab', { name: /Editor/ })
    const tabBab = screen.getByRole('tab', { name: /Bab/ })
    const tabReferensi = screen.getByRole('tab', { name: /Referensi/ })
    // Bawaan: langsung area ketik, tanpa panel Bab/Referensi bertumpuk.
    expect(tabEditor).toHaveAttribute('aria-selected', 'true')
    expect(container.querySelector('.editor-mobile-panel')).toBeNull()
    expect(container.querySelector('.editor-body')).not.toHaveClass(
      'editor-body-mobile-hidden',
    )

    fireEvent.click(tabBab)
    expect(tabBab).toHaveAttribute('aria-selected', 'true')
    const panel = container.querySelector('.editor-mobile-panel')
    expect(panel).not.toBeNull()
    expect(container.querySelector('.editor-body')).toHaveClass(
      'editor-body-mobile-hidden',
    )

    // Memilih scene dari tab Bab langsung kembali ke Editor.
    fireEvent.click(within(panel as HTMLElement).getByRole('button', { name: /Hutan Abu/ }))
    expect(tabEditor).toHaveAttribute('aria-selected', 'true')
    expect(container.querySelector('.editor-mobile-panel')).toBeNull()
    expect(
      screen.getByRole('heading', { name: /Bab 1 · Hutan Abu/ }),
    ).toBeInTheDocument()

    fireEvent.click(tabReferensi)
    const refPanel = container.querySelector('.editor-mobile-panel')
    expect(
      within(refPanel as HTMLElement).getByRole('heading', { name: 'Referensi' }),
    ).toBeInTheDocument()
    fireEvent.click(tabEditor)
    expect(container.querySelector('.editor-mobile-panel')).toBeNull()
  })

  it('pemisah scene masuk ke teks naskah sebagai ***', async () => {
    render(<ManuscriptEditor />)
    fireEvent.click(screen.getByRole('button', { name: 'Pemisah scene ***' }))
    // Autosave editor ber-debounce 450ms sebelum menulis ke store.
    await new Promise((resolve) => setTimeout(resolve, 700))
    const text = useAppStore.getState().data.project.scenes[0]?.content.text ?? ''
    expect(text).toContain('***')
  })
})
