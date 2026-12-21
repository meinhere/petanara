export type StageId =
  | 'dermaga-premis'
  | 'gunung-dunia'
  | 'kota-karakter'
  | 'menara-plot'
  | 'hutan-scene'
  | 'perpustakaan-draft'
  | 'cermin-revisi'
  | 'gerbang-terbit'

export type StageState = 'done' | 'current' | 'locked'

export interface ProjectData {
  judul: string
  genre: string
  logline: string
  tema: string
  targetPembaca: string
  aturanDunia: string
  lokasi: string[]
}

export interface ProjectState {
  schemaVersion: 1
  project: ProjectData
  completed: StageId[]
  updatedAt: string
}

export const EMPTY_PROJECT: ProjectData = {
  judul: '',
  genre: '',
  logline: '',
  tema: '',
  targetPembaca: '',
  aturanDunia: '',
  lokasi: ['', '', ''],
}

export function createEmptyState(): ProjectState {
  return {
    schemaVersion: 1,
    project: { ...EMPTY_PROJECT, lokasi: [...EMPTY_PROJECT.lokasi] },
    completed: [],
    updatedAt: new Date().toISOString(),
  }
}
