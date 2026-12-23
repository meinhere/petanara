import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
      exportHiddenOnDate: null,
    })
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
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

describe('tombol ikon di sudut banner', () => {
  it('mata dicoret + tutup sejajar di sudut, bukan tombol teks di baris aksi', () => {
    render(<BackupBanner onExport={() => {}} />)
    const hide = screen.getByRole('button', { name: 'Jangan tampilkan lagi hari ini' })
    const close = screen.getByRole('button', { name: 'Tutup pengingat cadangan' })
    // Ikon saja: tanpa teks panjang, tooltip menjelaskan maksudnya.
    expect(hide.textContent).toBe('')
    expect(hide).toHaveAttribute('title', 'Jangan tampilkan lagi hari ini')
    expect(hide.querySelector('svg')).not.toBeNull()
    // Keduanya berdampingan di wadah sudut, di luar baris aksi.
    expect(hide.parentElement).toBe(close.parentElement)
    expect(hide.parentElement).toHaveClass('backup-banner-corner')
    expect(hide.closest('.backup-banner-actions')).toBeNull()
    expect(close.closest('.backup-banner-actions')).toBeNull()
  })
})

describe('jangan tampilkan lagi hari ini', () => {
  it('menyembunyikan sampai akhir hari Jakarta, reload tetap sembunyi, besok muncul lagi', async () => {
    // 23 Des 2026 10.00 WIB.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-12-23T03:00:00Z'))
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const first = render(<BackupBanner onExport={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Jangan tampilkan lagi hari ini' }))
    expect(screen.queryByRole('status', { name: 'Pengingat cadangan JSON' })).not.toBeInTheDocument()
    expect(useAppStore.getState().exportHiddenOnDate).toBe('2026-12-23')
    expect(JSON.parse(localStorage.getItem('petanara-json-backup')!).hiddenOnDate).toBe(
      '2026-12-23',
    )
    first.unmount()

    // Reload pada hari yang sama (malamnya): tetap tidak muncul.
    vi.setSystemTime(new Date('2026-12-23T15:00:00Z')) // 22.00 WIB
    const second = render(<BackupBanner onExport={() => {}} />)
    expect(screen.queryByRole('status', { name: 'Pengingat cadangan JSON' })).not.toBeInTheDocument()
    second.unmount()

    // Besok pagi Jakarta: muncul lagi karena syarat kata terpenuhi.
    vi.setSystemTime(new Date('2026-12-24T01:00:00Z')) // 08.00 WIB 24 Des
    render(<BackupBanner onExport={() => {}} />)
    expect(screen.getByRole('status', { name: 'Pengingat cadangan JSON' })).toBeInTheDocument()
  })
})
