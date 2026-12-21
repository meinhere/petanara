import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BackupBanner from '../src/components/BackupBanner'
import { useAppStore } from '../src/lib/store'
import { createEmptyState } from '../src/lib/types'

function seedProject(words: number) {
  const data = createEmptyState()
  data.project.outline = [
    {
      id: 'bab1',
      judul: 'Kabut pertama',
      isi: '',
      content: { doc: null, text: Array.from({ length: words }, () => 'kata').join(' ') },
    },
  ]
  return data
}

describe('banner pengingat ekspor JSON', () => {
  beforeEach(() => {
    useAppStore.setState({
      data: seedProject(1500),
      loaded: true,
      lastJsonExportAt: null,
      exportSnoozeUntil: null,
    })
  })

  it('muncul bila naskah >1.000 kata dan belum pernah ekspor JSON', () => {
    render(<BackupBanner onExport={() => {}} />)
    expect(screen.getByRole('status', { name: 'Pengingat cadangan JSON' })).toBeInTheDocument()
    expect(screen.getByText(/belum pernah diekspor sebagai JSON/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ekspor JSON sekarang/ })).toBeInTheDocument()
  })

  it('tidak muncul bila naskah masih ≤1.000 kata dan belum pernah ekspor', () => {
    useAppStore.setState({ data: seedProject(800) })
    render(<BackupBanner onExport={() => {}} />)
    expect(screen.queryByRole('status', { name: 'Pengingat cadangan JSON' })).not.toBeInTheDocument()
  })

  it('muncul bila ekspor terakhir lebih dari 7 hari lalu dan menyebut harinya', () => {
    const nineDaysAgo = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString()
    useAppStore.setState({ lastJsonExportAt: nineDaysAgo })
    render(<BackupBanner onExport={() => {}} />)
    expect(screen.getByText(/9 hari lalu/)).toBeInTheDocument()
  })

  it('tombol ekspor menjalankan ekspor dan banner hilang setelah tercatat', async () => {
    const user = userEvent.setup()
    const onExport = vi.fn(() => useAppStore.getState().recordJsonExport())
    render(<BackupBanner onExport={onExport} />)
    await user.click(screen.getByRole('button', { name: /Ekspor JSON sekarang/ }))
    expect(onExport).toHaveBeenCalledTimes(1)
    expect(useAppStore.getState().lastJsonExportAt).not.toBeNull()
    expect(screen.queryByRole('status', { name: 'Pengingat cadangan JSON' })).not.toBeInTheDocument()
  })

  it('tunda 1 hari menyembunyikan banner dan mencatat waktu tunda', async () => {
    const user = userEvent.setup()
    render(<BackupBanner onExport={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Tunda 1 hari' }))
    const snoozeUntil = useAppStore.getState().exportSnoozeUntil
    expect(snoozeUntil).not.toBeNull()
    expect(Date.parse(snoozeUntil!)).toBeGreaterThan(Date.now())
    expect(screen.queryByRole('status', { name: 'Pengingat cadangan JSON' })).not.toBeInTheDocument()
  })

  it('tombol tutup menyembunyikan banner untuk sesi ini tanpa menunda', async () => {
    const user = userEvent.setup()
    render(<BackupBanner onExport={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Tutup pengingat cadangan' }))
    expect(screen.queryByRole('status', { name: 'Pengingat cadangan JSON' })).not.toBeInTheDocument()
    expect(useAppStore.getState().exportSnoozeUntil).toBeNull()
  })
})
