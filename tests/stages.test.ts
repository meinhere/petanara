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

  it('tahap 3 butuh nama + keinginan protagonis dan nama antagonis', () => {
    const stage = getStage('kota-karakter')
    expect(missingRequirements(stage, project())).toEqual([
      'nama protagonis terisi',
      'keinginan protagonis terisi',
      'nama antagonis terisi',
    ])
    const onlyProtagonist = project({
      characters: [
        {
          id: 'k1', nama: 'Nara', peran: 'protagonis', keinginan: 'menjaga mercusuar',
          kebutuhan: '', luka: '', kebohongan: '', relasi: '', catatan: '',
        },
      ],
    })
    expect(missingRequirements(stage, onlyProtagonist)).toEqual([
      'nama antagonis terisi',
    ])
    const complete = project({
      characters: [
        ...onlyProtagonist.characters,
        {
          id: 'k2', nama: 'Sang Laksamana', peran: 'antagonis', keinginan: '',
          kebutuhan: '', luka: '', kebohongan: '', relasi: '', catatan: '',
        },
      ],
    })
    expect(canComplete(stage, complete)).toBe(true)
  })

  it('tahap 4 butuh 8 beat masing-masing minimal 10 karakter', () => {
    const stage = getStage('menara-plot')
    const beats = { ...project().plotBeats }
    for (const key of Object.keys(beats) as (keyof typeof beats)[]) {
      beats[key] = 'Peristiwa penting yang mengubah arah cerita.'
    }
    expect(canComplete(stage, project({ plotBeats: beats }))).toBe(true)
    beats.klimaks = 'pendek'
    expect(missingRequirements(stage, project({ plotBeats: beats }))).toEqual([
      'beat Klimaks terisi',
    ])
  })

  it('tahap 5 butuh 3 kartu scene bab pertama outline, tiap kartu bertujuan dan berkonflik', () => {
    const stage = getStage('hutan-scene')
    const outline = [
      { id: 'bab1', judul: 'Kabut pertama', isi: 'Nara menyalakan api.', content: { doc: null, text: '' } },
      { id: 'bab2', judul: 'Armada tiba', isi: 'Layar hitam muncul.', content: { doc: null, text: '' } },
    ]
    const scene = (
      id: string, babId: string, urutan: number, tujuan: string, halangan: string,
    ) => ({
      id, babId, urutan, judul: id, lokasi: '', tujuan, halangan, hasil: '',
      content: { doc: null, text: '' },
    })
    expect(missingRequirements(stage, project({ outline }))).toEqual([
      'bab pertama outline punya minimal 3 kartu scene',
      'kartu scene bab 1 ke-1 punya tujuan dan konflik',
      'kartu scene bab 1 ke-2 punya tujuan dan konflik',
      'kartu scene bab 1 ke-3 punya tujuan dan konflik',
    ])
    const two = project({
      outline,
      scenes: [
        scene('s1', 'bab1', 1, 'menyalakan api', 'sumbu basah'),
        scene('s2', 'bab1', 2, 'mencari sumbu', 'penjaga melarang'),
      ],
    })
    expect(missingRequirements(stage, two)).toEqual([
      'bab pertama outline punya minimal 3 kartu scene',
      'kartu scene bab 1 ke-3 punya tujuan dan konflik',
    ])
    // Kartu ketiga tanpa konflik belum memenuhi syarat.
    const noConflict = project({
      outline,
      scenes: [...two.scenes, scene('s3', 'bab1', 3, 'memilih ingatan', '')],
    })
    expect(missingRequirements(stage, noConflict)).toEqual([
      'kartu scene bab 1 ke-3 punya tujuan dan konflik',
    ])
    const three = project({
      outline,
      scenes: [...two.scenes, scene('s3', 'bab1', 3, 'memilih ingatan', 'api menuntut harga')],
    })
    expect(canComplete(stage, three)).toBe(true)
    // Scene bab 2 tidak ikut menghitung syarat bab 1.
    const wrongChapter = project({
      outline,
      scenes: [...two.scenes, scene('s3', 'bab2', 1, 'tujuan', 'konflik')],
    })
    expect(canComplete(stage, wrongChapter)).toBe(false)
  })

  it('tahap 6 selesai bila kata bab 1 mencapai target pengguna', () => {
    const stage = getStage('perpustakaan-draft')
    const base = project({
      outline: [
        { id: 'bab1', judul: 'Kabut', isi: '', content: { doc: null, text: '' } },
      ],
      scenes: [
        {
          id: 's1', babId: 'bab1', urutan: 1, judul: 'Kabut', lokasi: '', tujuan: 'x',
          halangan: '', hasil: '', content: { doc: null, text: 'satu dua tiga empat' },
        },
      ],
    })
    base.manuscript.targetBab1Kata = 5
    expect(missingRequirements(stage, base)).toEqual(['kata bab 1 mencapai target'])
    base.scenes[0]!.content.text = 'satu dua tiga empat lima'
    expect(canComplete(stage, base)).toBe(true)
  })

  it('tahap 7 terhalang gerbang teks kosong walau semua butir tercentang', () => {
    const stage = getStage('cermin-revisi')
    const checked = project()
    for (const id of Object.keys(checked.revision.checks) as (keyof typeof checked.revision.checks)[]) {
      checked.revision.checks[id] = true
    }
    expect(missingRequirements(stage, checked)).toEqual([
      'bab 1 sudah berisi teks',
      '10 dari 10 butir checklist revisi tercentang',
    ])
    expect(canComplete(stage, checked)).toBe(false)
  })

  it('tahap 7 selesai bila bab 1 berisi dan 10 dari 10 butir tercentang', () => {
    const stage = getStage('cermin-revisi')
    const data = project({
      outline: [
        {
          id: 'bab1', judul: 'Kabut pertama', isi: '',
          content: { doc: null, text: 'Kabut turun ke dermaga sebelum fajar.' },
        },
      ],
    })
    expect(missingRequirements(stage, data)).toEqual([
      '10 dari 10 butir checklist revisi tercentang',
    ])
    for (const id of Object.keys(data.revision.checks) as (keyof typeof data.revision.checks)[]) {
      data.revision.checks[id] = true
    }
    data.revision.checks['revisi-10'] = false
    expect(canComplete(stage, data)).toBe(false)
    data.revision.checks['revisi-10'] = true
    expect(canComplete(stage, data)).toBe(true)
  })

  it('tahap 8 selesai bila minimal satu ekspor tercatat', () => {
    const stage = getStage('gerbang-terbit')
    expect(missingRequirements(stage, project())).toEqual([
      'minimal 1 ekspor naskah berhasil',
    ])
    const exported = project({
      exports: [{ format: 'epub', waktu: '2026-12-21T09:00:00.000Z' }],
    })
    expect(missingRequirements(stage, exported)).toEqual([])
    expect(canComplete(stage, exported)).toBe(true)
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
