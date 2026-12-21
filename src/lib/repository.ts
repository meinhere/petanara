import { openDB, type IDBPDatabase } from 'idb'
import { createEmptyState, type ProjectState, type StageId } from './types'
import { STAGES } from '../features/stage-wizard/stages'

const DB_NAME = 'petanara'
const DB_VERSION = 1
const STORE = 'project'
const KEY = 'current'

let dbPromise: Promise<IDBPDatabase> | null = null

function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(STORE)) {
          database.createObjectStore(STORE)
        }
      },
    })
  }
  return dbPromise
}

/** Hanya untuk test: tutup koneksi agar database bisa dihapus antar-test. */
export async function closeRepositoryForTests(): Promise<void> {
  if (dbPromise) {
    const database = await dbPromise
    database.close()
    dbPromise = null
  }
}

export async function getState(): Promise<ProjectState> {
  const database = await db()
  const stored = (await database.get(STORE, KEY)) as ProjectState | undefined
  return stored ? normalizeState(stored) : createEmptyState()
}

export async function saveState(state: ProjectState): Promise<void> {
  const database = await db()
  await database.put(STORE, normalizeState(state), KEY)
}

export async function resetState(): Promise<ProjectState> {
  const fresh = createEmptyState()
  await saveState(fresh)
  return fresh
}

export function exportProject(state: ProjectState): string {
  return JSON.stringify(normalizeState(state), null, 2)
}

export function importProject(json: string): ProjectState {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('File tidak bisa dibaca sebagai JSON. Pilih file ekspor PetaNara yang utuh.')
  }
  return validateState(parsed)
}

const STAGE_IDS = new Set<string>(STAGES.map((stage) => stage.id))

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Isian "${field}" tidak valid. File ekspor mungkin rusak.`)
  }
  return value
}

function validateState(value: unknown): ProjectState {
  if (!isRecord(value)) {
    throw new Error('Struktur file tidak dikenali sebagai proyek PetaNara.')
  }
  if (value.schemaVersion !== 1) {
    throw new Error('Versi skema file tidak didukung. Ekspor ulang dari PetaNara versi ini.')
  }
  if (!isRecord(value.project)) {
    throw new Error('Bagian "project" tidak ditemukan di file.')
  }
  const project = value.project
  const lokasiRaw = project.lokasi
  if (!Array.isArray(lokasiRaw) || lokasiRaw.some((item) => typeof item !== 'string')) {
    throw new Error('Isian "lokasi" tidak valid. File ekspor mungkin rusak.')
  }
  const lokasi = [...lokasiRaw]
  while (lokasi.length < 3) lokasi.push('')

  if (!Array.isArray(value.completed)) {
    throw new Error('Daftar tahap selesai tidak ditemukan di file.')
  }
  const completed = value.completed.filter(
    (item): item is StageId => typeof item === 'string' && STAGE_IDS.has(item),
  )

  return normalizeState({
    schemaVersion: 1,
    project: {
      judul: asString(project.judul ?? '', 'judul'),
      genre: asString(project.genre ?? '', 'genre'),
      logline: asString(project.logline ?? '', 'logline'),
      tema: asString(project.tema ?? '', 'tema'),
      targetPembaca: asString(project.targetPembaca ?? '', 'targetPembaca'),
      aturanDunia: asString(project.aturanDunia ?? '', 'aturanDunia'),
      lokasi,
    },
    completed,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  })
}

function normalizeState(state: ProjectState): ProjectState {
  const lokasi = [...state.project.lokasi]
  while (lokasi.length < 3) lokasi.push('')
  return {
    schemaVersion: 1,
    project: { ...state.project, lokasi },
    completed: [...new Set(state.completed)],
    updatedAt: state.updatedAt,
  }
}
