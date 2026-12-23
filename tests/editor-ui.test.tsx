import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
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
  useAppStore.setState({
    loaded: true,
    data: state,
    activeBookId: null,
    editorEntryId: 'scene:s1',
    editorWorkingEntry: null,
  })
}

/** Buku berbab banyak tanpa scene; editor belum pernah dibuka sesi ini. */
function seedChapters(count: number, bookId: string | null, prefix = 'Judul') {
  const state = createEmptyState()
  state.project.manuscript = { targetBab1Kata: 1000 }
  state.project.outline = Array.from({ length: count }, (_, index) => ({
    id: `bab${index + 1}`,
    judul: `${prefix} ${index + 1}`,
    isi: '',
    content: { doc: null, text: `Isi bab ${index + 1}.` },
  }))
  state.project.scenes = []
  useAppStore.setState({
    loaded: true,
    data: state,
    activeBookId: bookId,
    editorEntryId: null,
    editorWorkingEntry: null,
  })
  return state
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

  it('panel Bab yang dibuka langsung menggulir ke bab aktif yang jauh di bawah', () => {
    // Buku 24 bab, bab aktif Bab 18: membuka tab Bab tidak boleh
    // kembali ke atas daftar.
    const state = createEmptyState()
    state.project.manuscript = { targetBab1Kata: 1000 }
    state.project.outline = Array.from({ length: 24 }, (_, index) => ({
      id: `bab${index + 1}`,
      judul: `Judul ${index + 1}`,
      isi: '',
      content: { doc: null, text: `Isi bab ${index + 1}.` },
    }))
    state.project.scenes = []
    useAppStore.setState({
      loaded: true,
      data: state,
      activeBookId: null,
      editorEntryId: 'chapter:bab18',
      editorWorkingEntry: null,
    })

    // Geometri panel 600px, entri aktif 1.200px dari atas wadah gulir.
    const scrollTo = vi.fn()
    Element.prototype.scrollTo = scrollTo as unknown as Element['scrollTo']
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return this.classList?.contains('editor-mobile-panel') ||
          this.classList?.contains('editor-list')
          ? 600
          : 0
      },
    })
    Element.prototype.getBoundingClientRect = function () {
      const base = {
        x: 0,
        y: 0,
        left: 0,
        right: 300,
        width: 300,
        toJSON: () => ({}),
      }
      if (
        this.classList?.contains('editor-mobile-panel') ||
        this.classList?.contains('editor-list')
      ) {
        return { ...base, top: 0, bottom: 600, height: 600 } as DOMRect
      }
      if (this.classList?.contains('editor-entry-selected')) {
        return { ...base, top: 1200, bottom: 1252, height: 52 } as DOMRect
      }
      return { ...base, top: 0, bottom: 0, height: 0 } as DOMRect
    }

    const { container } = render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 18 · Judul 18/ }),
    ).toBeInTheDocument()

    const tabBab = screen.getByRole('tab', { name: /Bab/ })
    const tabEditor = screen.getByRole('tab', { name: /Editor/ })
    // Gulir yang diharapkan: entri aktif di tengah panel 600px.
    const expectedTop = 1200 - (600 - 52) / 2

    scrollTo.mockClear()
    fireEvent.click(tabBab)
    const panel = container.querySelector('.editor-mobile-panel')
    expect(panel).not.toBeNull()
    expect(scrollTo).toHaveBeenCalledWith({
      top: expectedTop,
      behavior: 'auto',
    })
    expect(
      within(panel as HTMLElement).getByRole('button', {
        name: /Judul 18/,
      }),
    ).toHaveAttribute('aria-current', 'true')

    // Tutup lalu buka lagi: tetap langsung menuju bab aktif,
    // dan bab aktif tidak berubah.
    fireEvent.click(tabEditor)
    scrollTo.mockClear()
    fireEvent.click(tabBab)
    expect(scrollTo).toHaveBeenCalledWith({
      top: expectedTop,
      behavior: 'auto',
    })
    fireEvent.click(tabEditor)
    expect(
      screen.getByRole('heading', { name: /Bab 18 · Judul 18/ }),
    ).toBeInTheDocument()

    // Kembalikan geometri kosong bawaan berkas tes ini.
    Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight')
    Element.prototype.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        bottom: 0,
        right: 0,
        width: 0,
        height: 0,
        toJSON: () => ({}),
      }) as DOMRect
  })

  it('muat pertama langsung ke bab terakhir; sesi yang sama menghormati pilihan; reload kembali ke bab terakhir', () => {
    seedChapters(12, 'buku-a')
    const first = render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 12 · Judul 12/ }),
    ).toBeInTheDocument()
    const sidebar = within(screen.getByLabelText('Panel bab dan referensi'))
    expect(sidebar.getByRole('button', { name: 'Judul 123 kata' })).toHaveAttribute(
      'aria-current',
      'true',
    )

    // Penulis memilih Bab 3, keluar, lalu masuk lagi dalam sesi yang
    // sama: tetap Bab 3, tidak melompat ke bab terakhir.
    fireEvent.click(sidebar.getByRole('button', { name: 'Judul 33 kata' }))
    expect(
      screen.getByRole('heading', { name: /Bab 3 · Judul 3/ }),
    ).toBeInTheDocument()
    first.unmount()
    const second = render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 3 · Judul 3/ }),
    ).toBeInTheDocument()
    second.unmount()

    // Reload mengosongkan ingatan sesi: kembali ke bab terakhir.
    useAppStore.setState({ editorEntryId: null, editorWorkingEntry: null })
    render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 12 · Judul 12/ }),
    ).toBeInTheDocument()
  })

  it('beralih buku membuka bab terakhir buku itu', () => {
    seedChapters(10, 'buku-a')
    const first = render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 10 · Judul 10/ }),
    ).toBeInTheDocument()
    const sidebar = within(screen.getByLabelText('Panel bab dan referensi'))
    fireEvent.click(sidebar.getByRole('button', { name: 'Judul 43 kata' }))
    expect(
      screen.getByRole('heading', { name: /Bab 4 · Judul 4/ }),
    ).toBeInTheDocument()
    first.unmount()

    // switchBook mengganti data/buku aktif dan mengosongkan sesi editor.
    seedChapters(5, 'buku-b', 'Buku B')
    render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 5 · Buku B 5/ }),
    ).toBeInTheDocument()
  })

  it('dokumen sinkron yang menambah bab tidak memindahkan penulis', () => {
    const state = seedChapters(10, 'buku-a')
    render(<ManuscriptEditor />)
    const sidebar = within(screen.getByLabelText('Panel bab dan referensi'))
    fireEvent.click(sidebar.getByRole('button', { name: 'Judul 33 kata' }))
    expect(
      screen.getByRole('heading', { name: /Bab 3 · Judul 3/ }),
    ).toBeInTheDocument()

    // Bab 11 tiba dari perangkat lain selagi menulis Bab 3.
    act(() => {
      useAppStore.setState({
        data: {
          ...state,
          project: {
            ...state.project,
            outline: [
              ...state.project.outline,
              {
                id: 'bab11',
                judul: 'Judul 11',
                isi: '',
                content: { doc: null, text: 'Isi bab 11.' },
              },
            ],
          },
        },
      })
    })
    expect(
      screen.getByRole('heading', { name: /Bab 3 · Judul 3/ }),
    ).toBeInTheDocument()
  })

  it('permintaan eksplisit menang atas entri sesi; satu bab dan buku kosong tetap normal', () => {
    seedChapters(12, 'buku-a')
    useAppStore.setState({
      editorEntryId: 'chapter:bab2',
      editorWorkingEntry: { bookId: 'buku-a', entryId: 'chapter:bab3' },
    })
    const explicit = render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 2 · Judul 2/ }),
    ).toBeInTheDocument()
    explicit.unmount()

    // Satu bab: entri terakhirnya adalah scene terakhir bab itu.
    seedProject()
    useAppStore.setState({ editorEntryId: null, editorWorkingEntry: null })
    const single = render(<ManuscriptEditor />)
    expect(
      screen.getByRole('heading', { name: /Bab 1 · Hutan Abu/ }),
    ).toBeInTheDocument()
    single.unmount()

    const empty = createEmptyState()
    empty.project.outline = []
    empty.project.scenes = []
    useAppStore.setState({
      loaded: true,
      data: empty,
      activeBookId: 'buku-kosong',
      editorEntryId: null,
      editorWorkingEntry: null,
    })
    render(<ManuscriptEditor />)
    expect(screen.getByText('Naskahmu masih kosong')).toBeInTheDocument()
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
