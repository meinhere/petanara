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

  it('menampilkan kartu mentor dengan tombol salin prompt', () => {
    render(<StagePanel />)
    expect(
      screen.getByRole('region', { name: 'Nara, mentor menulismu' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Salin prompt/ })).toBeInTheDocument()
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
