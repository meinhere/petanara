import { describe, expect, it } from 'vitest'
import { buildMentorPrompt } from '../src/features/mentor/prompts'
import { createEmptyState } from '../src/lib/types'

describe('prompt mentor', () => {
  it('memuat logline dan aturan dunia pengguna', () => {
    const state = createEmptyState()
    state.project.logline = 'Seorang penjaga mercusuar harus menyalakan api terakhir.'
    state.project.aturanDunia = 'Setiap mantra menghapus satu ingatan.'
    state.project.lokasi = ['Mercusuar Terakhir', 'Kota Garam', '']

    const prompt = buildMentorPrompt('gunung-dunia', state)
    expect(prompt).toContain('Seorang penjaga mercusuar harus menyalakan api terakhir.')
    expect(prompt).toContain('Setiap mantra menghapus satu ingatan.')
    expect(prompt).toContain('Mercusuar Terakhir; Kota Garam')
    expect(prompt).toContain('Gunung Dunia')
  })

  it('menandai isian kosong dan melarang penulisan bab oleh AI', () => {
    const prompt = buildMentorPrompt('dermaga-premis', createEmptyState())
    expect(prompt).toContain('(belum diisi)')
    expect(prompt).toContain('tanpa menuliskan bab untuk saya')
  })
})
