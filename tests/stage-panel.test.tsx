import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import StagePanel from '../src/features/stage-wizard/StagePanel'
import { useAppStore } from '../src/lib/store'
import { createEmptyState } from '../src/lib/types'

function seedPanel() {
  useAppStore.setState({
    data: createEmptyState(),
    loaded: true,
    panelOpen: true,
    selectedStageId: 'dermaga-premis',
    justCompleted: null,
    saveStatus: 'idle',
    savedAt: null,
  })
}

describe('panel tahap 1', () => {
  beforeEach(() => {
    seedPanel()
  })

  it('menyebut kekurangan isian secara spesifik dan menonaktifkan tombol selesai', () => {
    render(<StagePanel />)
    expect(screen.getByText(/Belum bisa diselesaikan/)).toHaveTextContent(
      'logline cerita terisi',
    )
    expect(screen.getByText(/Belum bisa diselesaikan/)).toHaveTextContent('tema cerita terisi')
    expect(screen.getByRole('button', { name: /Selesaikan & lanjut/ })).toBeDisabled()
  })

  it('mengaktifkan tombol selesai setelah logline dan tema terisi', async () => {
    const user = userEvent.setup()
    render(<StagePanel />)
    await user.type(
      screen.getByLabelText(/Logline/),
      'Seorang penjaga mercusuar harus menyalakan api terakhir sebelum fajar.',
    )
    await user.type(screen.getByLabelText(/^Tema$/), 'keberanian melepaskan masa lalu')
    expect(screen.getByRole('button', { name: /Selesaikan & lanjut ke Gunung Dunia/ })).toBeEnabled()
  })

  it('tidak lagi memuat kartu mentor — Nara pindah ke drawer kanan', () => {
    render(<StagePanel />)
    expect(
      screen.queryByRole('region', { name: 'Nara, mentor menulismu' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Salin prompt/ })).not.toBeInTheDocument()
  })
})

describe('navigasi antar-tahap', () => {
  beforeEach(() => {
    seedPanel()
  })

  it('tahap 1: tombol sebelumnya nonaktif, sesudahnya menuju Gunung Dunia', async () => {
    const user = userEvent.setup()
    render(<StagePanel />)
    const prev = screen.getByRole('button', { name: /Tahap sebelumnya/ })
    expect(prev).toBeDisabled()
    expect(prev).toHaveTextContent('Awal perjalanan')
    const next = screen.getByRole('button', {
      name: 'Ke tahap sesudahnya: Gunung Dunia (terkunci)',
    })
    expect(next).toBeEnabled()
    await user.click(next)
    const state = useAppStore.getState()
    expect(state.selectedStageId).toBe('gunung-dunia')
    expect(state.panelOpen).toBe(true)
    expect(state.focusRequest.target).toBe('gunung-dunia')
    expect(screen.getByRole('heading', { name: 'Gunung Dunia' })).toBeInTheDocument()
  })

  it('tahap tengah: sebelumnya dan sesudahnya berpindah ke tahap tetangga', async () => {
    const user = userEvent.setup()
    const data = createEmptyState()
    data.completed = ['dermaga-premis', 'gunung-dunia']
    useAppStore.setState({ data, selectedStageId: 'kota-karakter' })
    render(<StagePanel />)
    await user.click(
      screen.getByRole('button', { name: 'Ke tahap sebelumnya: Gunung Dunia' }),
    )
    expect(useAppStore.getState().selectedStageId).toBe('gunung-dunia')
    await user.click(
      screen.getByRole('button', { name: 'Ke tahap sesudahnya: Kota Karakter' }),
    )
    expect(useAppStore.getState().selectedStageId).toBe('kota-karakter')
    expect(useAppStore.getState().panelOpen).toBe(true)
  })

  it('tahap terkunci tetap bisa dituju dan menampilkan syarat membuka', async () => {
    const user = userEvent.setup()
    const data = createEmptyState()
    data.completed = ['dermaga-premis', 'gunung-dunia']
    useAppStore.setState({ data, selectedStageId: 'kota-karakter' })
    render(<StagePanel />)
    const next = screen.getByRole('button', {
      name: 'Ke tahap sesudahnya: Menara Plot (terkunci)',
    })
    await user.click(next)
    expect(useAppStore.getState().selectedStageId).toBe('menara-plot')
    expect(useAppStore.getState().panelOpen).toBe(true)
    expect(
      screen.getByText(/Selesaikan Kota Karakter dulu untuk membuka tahap ini/),
    ).toBeInTheDocument()
  })

  it('tahap 8: tombol sesudahnya nonaktif, sebelumnya menuju Cermin Revisi', async () => {
    const user = userEvent.setup()
    const data = createEmptyState()
    data.completed = [
      'dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot',
      'hutan-scene', 'perpustakaan-draft', 'cermin-revisi',
    ]
    useAppStore.setState({ data, selectedStageId: 'gerbang-terbit' })
    render(<StagePanel />)
    const next = screen.getByRole('button', { name: /Tahap sesudahnya/ })
    expect(next).toBeDisabled()
    expect(next).toHaveTextContent('Akhir perjalanan')
    await user.click(
      screen.getByRole('button', { name: 'Ke tahap sebelumnya: Cermin Revisi' }),
    )
    expect(useAppStore.getState().selectedStageId).toBe('cermin-revisi')
    expect(useAppStore.getState().focusRequest.target).toBe('cermin-revisi')
  })
})

describe('panel tahap 7–8', () => {
  beforeEach(() => {
    seedPanel()
  })

  it('tahap 7 menonaktifkan checklist dan mengarahkan ke editor bila bab 1 kosong', () => {
    const data = createEmptyState()
    data.completed = [
      'dermaga-premis', 'gunung-dunia', 'kota-karakter',
      'menara-plot', 'hutan-scene', 'perpustakaan-draft',
    ]
    useAppStore.setState({ data, selectedStageId: 'cermin-revisi' })
    render(<StagePanel />)
    expect(
      screen.getByText(/Tulis dulu bab 1-mu di Perpustakaan Draft/),
    ).toBeInTheDocument()
    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(10)
    for (const checkbox of checkboxes) expect(checkbox).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Buka editor naskah' })).toBeEnabled()
  })

  it('tahap 7 mengaktifkan checklist, catatan, dan kemajuan bila bab 1 berisi', async () => {
    const user = userEvent.setup()
    const data = createEmptyState()
    data.completed = [
      'dermaga-premis', 'gunung-dunia', 'kota-karakter',
      'menara-plot', 'hutan-scene', 'perpustakaan-draft',
    ]
    data.project.outline = [
      {
        id: 'bab1', judul: 'Kabut pertama', isi: '',
        content: { doc: null, text: 'Kabut turun ke dermaga sebelum fajar.' },
      },
    ]
    useAppStore.setState({ data, selectedStageId: 'cermin-revisi' })
    render(<StagePanel />)
    const first = screen.getByRole('checkbox', { name: /Pembuka langsung menarik/ })
    expect(first).toBeEnabled()
    await user.click(first)
    expect(screen.getByText(/1 dari 10/)).toBeInTheDocument()
    await user.type(
      screen.getByLabelText(/Catatan revisi: Pembuka langsung menarik/),
      'Bunyi lonceng dipindah ke paragraf kedua.',
    )
    expect(useAppStore.getState().data.project.revision.notes['revisi-1']).toContain(
      'paragraf kedua',
    )
  })

  it('tahap 8 mencatat ekspor EPUB ke riwayat dan mengaktifkan tombol selesai', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn(() => 'blob:petanara-test')
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true })
    const anchorClick = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    const data = createEmptyState()
    data.completed = [
      'dermaga-premis', 'gunung-dunia', 'kota-karakter', 'menara-plot',
      'hutan-scene', 'perpustakaan-draft', 'cermin-revisi',
    ]
    data.project.outline = [
      {
        id: 'bab1', judul: 'Kabut pertama', isi: '',
        content: { doc: null, text: 'Kabut turun ke dermaga sebelum fajar.' },
      },
    ]
    useAppStore.setState({ data, selectedStageId: 'gerbang-terbit' })
    render(<StagePanel />)
    await user.type(
      screen.getByLabelText(/Judul novel \(sementara\)/),
      'Api Terakhir di Mercusuar',
    )
    expect(screen.getByRole('button', { name: 'Selesaikan tahap ini' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Ekspor EPUB' }))
    expect(anchorClick).toHaveBeenCalled()
    expect(screen.getByText(/Ekspor EPUB berhasil/)).toBeInTheDocument()
    expect(screen.getByText('EPUB')).toBeInTheDocument()
    expect(useAppStore.getState().data.project.exports[0]?.format).toBe('epub')
    expect(screen.getByRole('button', { name: 'Selesaikan tahap ini' })).toBeEnabled()
    anchorClick.mockRestore()
  })
})
