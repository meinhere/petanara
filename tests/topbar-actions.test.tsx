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
    for (const label of ['Mode 3D', 'Atlas Malam', 'Editor naskah', 'Halaman baca', 'Rak buku']) {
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

  it('rak buku membuka daftar buku tanpa jalur reset yang menghapus', () => {
    render(<App />)
    expect(screen.queryByRole('button', { name: /reset/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Rak buku' }))
    expect(screen.getByRole('dialog', { name: /rak bukumu/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /buku baru/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }))
    expect(screen.queryByRole('dialog', { name: /rak bukumu/i })).not.toBeInTheDocument()
  })
})
