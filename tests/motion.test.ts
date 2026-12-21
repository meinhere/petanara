import { describe, expect, it } from 'vitest'
import { resolveMotionEnabled } from '../src/lib/store'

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
