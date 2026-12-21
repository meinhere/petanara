import { describe, expect, it } from 'vitest'
import { buildMentorPrompt, MENTOR_NAME, mentorVariants } from '../src/features/mentor/prompts'
import { createEmptyState } from '../src/lib/types'

describe('prompt mentor', () => {
  it('persona mentor bernama Nara dan prompt memintanya berperan sebagai Nara', () => {
    expect(MENTOR_NAME).toBe('Nara')
    const prompt = buildMentorPrompt('dermaga-premis', createEmptyState())
    expect(prompt).toContain('Berperanlah sebagai Nara, mentor menulisku di PetaNara.')
  })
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

describe('prompt mentor tahap 3–5', () => {
  it('memuat karakter, beat, dan scene pengguna', () => {
    const state = createEmptyState()
    state.project.characters = [
      {
        id: 'k1', nama: 'Nara', peran: 'protagonis', keinginan: 'menjaga mercusuar',
        kebutuhan: 'melepaskan ingatan', luka: 'kehilangan ibu', kebohongan: 'aku tidak berharga',
        relasi: 'Nara → Penjaga Lama: guru yang menyembunyikan masa lalu', catatan: '',
      },
    ]
    state.project.plotBeats.klimaks = 'Nara menyalakan api dengan ingatan tentang ibunya.'
    state.project.outline = [
      { id: 'bab1', judul: 'Kabut pertama', isi: 'Nara menyalakan api.', content: { doc: null, text: '' } },
    ]
    state.project.scenes = [
      {
        id: 's1', babId: 'bab1', urutan: 1, judul: 'Kabut turun', povCharacterId: 'k1',
        lokasi: 'Mercusuar Terakhir', tujuan: 'menyalakan api', halangan: 'sumbu basah',
        hasil: 'api menyala', content: { doc: null, text: '' },
      },
    ]

    const promptKarakter = buildMentorPrompt('kota-karakter', state)
    expect(promptKarakter).toContain('Nara (protagonis)')
    expect(promptKarakter).toContain('melepaskan ingatan')

    const promptPlot = buildMentorPrompt('menara-plot', state)
    expect(promptPlot).toContain('Klimaks: Nara menyalakan api')

    const promptScene = buildMentorPrompt('hutan-scene', state)
    expect(promptScene).toContain('"Kabut turun" (POV Nara, di Mercusuar Terakhir)')
    expect(promptScene).toContain('konflik sumbu basah')
    expect(promptKarakter).toContain('relasi: Nara → Penjaga Lama')
  })

  it('tahap 3–5 punya 3 varian prompt berpagar mentor', () => {
    const state = createEmptyState()
    const labels = (stageId: 'kota-karakter' | 'menara-plot' | 'hutan-scene') =>
      mentorVariants(stageId, state).map((variant) => variant.label)
    expect(labels('kota-karakter')).toEqual([
      'Uji keinginan vs kebutuhan',
      'Buat antagonis terasa benar',
      'Pertanyaan luka & kebohongan',
    ])
    expect(labels('menara-plot')).toEqual([
      'Uji sebab-akibat antar-beat',
      'Cari beat tanpa perubahan',
      'Uji pilihan klimaks dari kebutuhan',
    ])
    expect(labels('hutan-scene')).toEqual([
      'Uji konflik tiap scene',
      'Cari scene tanpa perubahan',
      'Saran urutan scene bab 1',
    ])
    for (const variant of mentorVariants('menara-plot', state)) {
      expect(variant.prompt).toContain('Jangan menuliskan bab atau scene untuk saya')
    }
    expect(mentorVariants('dermaga-premis', state)).toHaveLength(1)
  })
})
