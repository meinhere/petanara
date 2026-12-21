import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../src/app/App'
import { useAppStore } from '../src/lib/store'
import { createEmptyState } from '../src/lib/types'

describe('topbar desktop', () => {
  afterEach(() => cleanup())

  beforeEach(() => {
    useAppStore.setState({
      loaded: true,
      loadError: null,
      data: createEmptyState(),
      started: true,
      mode: '2d',
      editorOpen: false,
      readerOpen: false,
      printOpen: false,
    })
  })

  it('menampilkan aksi utama sejajar dan menggabung Ekspor/Impor ke satu dropdown', () => {
    render(<App />)

    // Susunan semula: semua aksi tampil langsung di bar desktop.
    for (const label of ['Mode 3D', 'Atlas Malam', 'Editor naskah', 'Halaman baca', 'Reset demo']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
    expect(
      screen.getByRole('button', { name: 'Pengaturan gerakan pulau dan label' }),
    ).toBeInTheDocument()

    // Ekspor/Impor tidak makan tempat: hanya tombol dropdown-nya.
    expect(screen.queryByRole('button', { name: 'Ekspor JSON' })).not.toBeInTheDocument()
    const dropdown = screen.getByRole('button', { name: /Ekspor\/Impor/ })
    fireEvent.click(dropdown)
    expect(dropdown).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Ekspor JSON' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Impor JSON' })).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Ekspor JSON' })).not.toBeInTheDocument()
  })

  it('reset demo meminta konfirmasi inline sebelum menghapus', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Reset demo' }))
    expect(screen.getByText('Hapus semua progress?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ya, reset' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(screen.queryByText('Hapus semua progress?')).not.toBeInTheDocument()
  })
})
