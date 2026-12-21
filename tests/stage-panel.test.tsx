import { beforeEach, describe, expect, it } from 'vitest'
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
