import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { RhythmPanel, RhythmStrip } from '../src/features/rhythm/RhythmPanel'
import { useAppStore } from '../src/lib/store'
import { addDays, jakartaDateKey, type DailySnapshots } from '../src/lib/rhythm'

/**
 * Snapshot relatif terhadap hari ini: kemarin +1.200 (capai), dua hari lalu
 * +1.100 (capai), tiga hari lalu +200 (gagal), hari ini +650 (belum capai).
 * Streak yang diharapkan: 2 (hari ini belum capai tidak memutus kemarin).
 */
function seedSnapshots(): DailySnapshots {
  const today = jakartaDateKey(new Date())
  return {
    [addDays(today, -4)]: 0,
    [addDays(today, -3)]: 200,
    [addDays(today, -2)]: 1300,
    [addDays(today, -1)]: 2500,
    [today]: 3150,
  }
}

describe('panel ritme menulis', () => {
  beforeEach(() => {
    useAppStore.setState({ dailyTarget: 1000, snapshots: seedSnapshots() })
  })

  it('menampilkan kata hari ini, streak, dan total bulan menuju 30.000', () => {
    render(<RhythmPanel />)
    expect(screen.getByText(/Streak 2 hari/)).toBeInTheDocument()
    expect(screen.getByText(/Hari ini:/)).toHaveTextContent('650')
    expect(screen.getByText(/Kurang 350 kata lagi/)).toBeInTheDocument()
    expect(screen.getByText(/Bulan ini:/)).toBeInTheDocument()
    expect(screen.getByText(/30\.000 kata/)).toBeInTheDocument()
  })

  it('kalender 30 hari menandai hari yang mencapai target', () => {
    render(<RhythmPanel />)
    const calendar = screen.getByRole('list', { name: 'Kalender 30 hari terakhir' })
    const days = within(calendar).getAllByRole('listitem')
    expect(days).toHaveLength(30)
    const met = days.filter((day) => day.getAttribute('aria-label')?.includes('target tercapai'))
    expect(met).toHaveLength(2)
    const today = days.find((day) => day.getAttribute('aria-label')?.includes('hari ini'))
    expect(today?.getAttribute('aria-label')).toContain('650 kata')
  })

  it('target harian bisa diubah dan streak mengikuti target baru', () => {
    render(<RhythmPanel />)
    const input = screen.getByLabelText(/Target kata harian/)
    fireEvent.change(input, { target: { value: '600' } })
    expect(useAppStore.getState().dailyTarget).toBe(600)
    // Dengan target 600, hari ini (650) ikut capai: streak menjadi 3.
    expect(screen.getByText(/Streak 3 hari/)).toBeInTheDocument()
    expect(screen.getByText(/Target hari ini tercapai/)).toBeInTheDocument()
  })

  it('strip editor menampilkan ringkasan ritme yang sama', () => {
    render(<RhythmStrip />)
    expect(screen.getByText(/Streak 2 hari/)).toBeInTheDocument()
    expect(screen.getByText(/Bulan ini/)).toBeInTheDocument()
    expect(screen.getByText('Kalender 30 hari')).toBeInTheDocument()
  })
})
