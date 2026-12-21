import { describe, expect, it } from 'vitest'
import { resolveDefaultMotionMode, resolveMotionEnabled } from '../src/lib/store'

describe('resolveMotionEnabled', () => {
  it('mode Otomatis mengikuti preferensi reduced-motion perangkat', () => {
    expect(resolveMotionEnabled('auto', false)).toBe(true)
    expect(resolveMotionEnabled('auto', true)).toBe(false)
  })

  it('mode Selalu hidup mengabaikan preferensi OS (desktop Windows tidak beku)', () => {
    expect(resolveMotionEnabled('on', true)).toBe(true)
    expect(resolveMotionEnabled('on', false)).toBe(true)
  })

  it('mode Mati selalu mematikan gerakan', () => {
    expect(resolveMotionEnabled('off', false)).toBe(false)
    expect(resolveMotionEnabled('off', true)).toBe(false)
  })
})

describe('resolveDefaultMotionMode', () => {
  it('desktop tanpa preferensi tersimpan mulai dari Selalu hidup', () => {
    expect(resolveDefaultMotionMode(null, true)).toBe('on')
  })

  it('HP tanpa preferensi tersimpan mulai dari Otomatis', () => {
    expect(resolveDefaultMotionMode(null, false)).toBe('auto')
  })

  it('preferensi tersimpan selalu menang atas default desktop', () => {
    expect(resolveDefaultMotionMode('auto', true)).toBe('auto')
    expect(resolveDefaultMotionMode('off', true)).toBe('off')
    expect(resolveDefaultMotionMode('on', false)).toBe('on')
  })

  it('nilai tersimpan tidak valid diperlakukan sebagai belum ada preferensi', () => {
    expect(resolveDefaultMotionMode('aneh', true)).toBe('on')
    expect(resolveDefaultMotionMode('aneh', false)).toBe('auto')
  })
})
