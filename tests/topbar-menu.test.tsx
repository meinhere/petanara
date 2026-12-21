import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import TopbarMenu from '../src/components/TopbarMenu'

describe('dropdown topbar', () => {
  it('membuka panel, menutup dengan Escape, dan fokus kembali ke tombol', () => {
    render(
      <TopbarMenu label="Menu" variant="desktop">
        {(close) => (
          <>
            <button type="button">Mode 2D</button>
            <button type="button" onClick={close}>
              Halaman baca
            </button>
          </>
        )}
      </TopbarMenu>,
    )
    const button = screen.getByRole('button', { name: /Menu/ })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Mode 2D' })).not.toBeInTheDocument()

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Mode 2D' })).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: 'Mode 2D' })).not.toBeInTheDocument()
    expect(document.activeElement).toBe(button)
  })

  it('klik luar menutup panel dan aksi di dalam bisa menutup sendiri', () => {
    render(
      <div>
        <p>Di luar menu</p>
        <TopbarMenu label="Menu utama" variant="mobile">
          {(close) => (
            <button type="button" onClick={close}>
              Editor naskah
            </button>
          )}
        </TopbarMenu>
      </div>,
    )
    const button = screen.getByRole('button', { name: 'Menu utama' })
    fireEvent.click(button)
    expect(screen.getByRole('button', { name: 'Editor naskah' })).toBeInTheDocument()

    fireEvent.pointerDown(screen.getByText('Di luar menu'))
    expect(screen.queryByRole('button', { name: 'Editor naskah' })).not.toBeInTheDocument()

    fireEvent.click(button)
    fireEvent.click(screen.getByRole('button', { name: 'Editor naskah' }))
    expect(screen.queryByRole('button', { name: 'Editor naskah' })).not.toBeInTheDocument()
  })
})
