import { describe, expect, it } from 'vitest'
import {
  canComplete,
  currentStageIndex,
  getStage,
  missingRequirements,
  stageState,
  unlockRequirement,
} from '../src/features/stage-wizard/stages'
import { createEmptyState, type ProjectData } from '../src/lib/types'

function project(patch: Partial<ProjectData> = {}): ProjectData {
  return { ...createEmptyState().project, ...patch }
}

describe('aturan penyelesaian tahap', () => {
  it('tahap 1 belum bisa selesai saat logline dan tema kosong', () => {
    const stage = getStage('dermaga-premis')
    expect(canComplete(stage, project())).toBe(false)
    expect(missingRequirements(stage, project())).toEqual([
      'logline cerita terisi',
      'tema cerita terisi',
    ])
  })

  it('tahap 1 bisa selesai bila logline dan tema terisi', () => {
    const stage = getStage('dermaga-premis')
    const data = project({
      logline: 'Seorang penjaga mercusuar harus menyalakan api terakhir sebelum fajar.',
      tema: 'keberanian melepaskan masa lalu',
    })
    expect(missingRequirements(stage, data)).toEqual([])
    expect(canComplete(stage, data)).toBe(true)
  })

  it('logline yang terlalu pendek belum dihitung terisi', () => {
    const stage = getStage('dermaga-premis')
    const data = project({ logline: 'pendek', tema: 'keberanian' })
    expect(missingRequirements(stage, data)).toEqual(['logline cerita terisi'])
  })

  it('tahap 2 butuh aturan dunia dan dua lokasi', () => {
    const stage = getStage('gunung-dunia')
    expect(missingRequirements(stage, project())).toEqual([
      'aturan dunia terisi',
      'lokasi penting pertama terisi',
      'lokasi penting kedua terisi',
    ])
    const oneLocation = project({
      aturanDunia: 'Setiap mantra menghapus satu ingatan pemakainya.',
      lokasi: ['Mercusuar Terakhir', '', ''],
    })
    expect(missingRequirements(stage, oneLocation)).toEqual([
      'lokasi penting kedua terisi',
    ])
    const complete = project({
      aturanDunia: 'Setiap mantra menghapus satu ingatan pemakainya.',
      lokasi: ['Mercusuar Terakhir', 'Kota Garam', ''],
    })
    expect(canComplete(stage, complete)).toBe(true)
  })

  it('tahap pratinjau tidak bisa diselesaikan dari wizard', () => {
    expect(canComplete(getStage('kota-karakter'), project())).toBe(false)
  })
})

describe('state tahap', () => {
  it('tahap pertama aktif dan sisanya terkunci pada proyek baru', () => {
    expect(stageState([], 'dermaga-premis')).toBe('current')
    expect(stageState([], 'gunung-dunia')).toBe('locked')
    expect(currentStageIndex([])).toBe(0)
  })

  it('menyelesaikan tahap 1 membuka tahap 2', () => {
    const completed = ['dermaga-premis'] as const
    expect(stageState([...completed], 'dermaga-premis')).toBe('done')
    expect(stageState([...completed], 'gunung-dunia')).toBe('current')
    expect(stageState([...completed], 'kota-karakter')).toBe('locked')
  })

  it('syarat membuka menyebut tahap sebelumnya', () => {
    expect(unlockRequirement([], 'gunung-dunia')).toContain('Dermaga Premis')
    expect(unlockRequirement(['dermaga-premis'], 'kota-karakter')).toContain('Gunung Dunia')
  })
})
