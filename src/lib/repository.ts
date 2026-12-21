import { openDB, type IDBPDatabase } from 'idb'
import {
  createEmptyPlotBeats,
  createEmptyState,
  EMPTY_CONTENT,
  type Character,
  type CharacterRole,
  type ManuscriptContent,
  type OutlineChapter,
  type PlotBeatId,
  type PlotBeats,
  type ProjectState,
  type RichTextDocument,
  type SceneCard,
  type StageId,
} from './types'
import { PLOT_BEATS, STAGES } from '../features/stage-wizard/stages'

const DB_NAME = 'petanara'
const DB_VERSION = 2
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
  const stored = (await database.get(STORE, KEY)) as unknown
  // Data lama (skema 1) dimigrasikan saat dibaca agar progress pengguna
  // yang sudah live tidak hilang saat aplikasi diperbarui.
  return stored ? migrateState(stored) : createEmptyState()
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
const CHARACTER_ROLES = new Set<string>(['protagonis', 'antagonis', 'pendukung'])
const BEAT_IDS = PLOT_BEATS.map((beat) => beat.id)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new Error(`Isian "${field}" tidak valid. File ekspor mungkin rusak.`)
  }
  return value
}

function asOptionalString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asPositiveInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback
}

function validateContent(value: unknown): ManuscriptContent {
  if (!isRecord(value)) return { ...EMPTY_CONTENT }
  const docRaw = value.doc
  const doc: RichTextDocument | null =
    isRecord(docRaw) && docRaw.type === 'doc'
      ? (docRaw as unknown as RichTextDocument)
      : null
  return { doc, text: asOptionalString(value.text) }
}

function validateCharacters(value: unknown): Character[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    throw new Error('Isian "characters" tidak valid. File ekspor mungkin rusak.')
  }
  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Karakter ke-${index + 1} tidak valid. File ekspor mungkin rusak.`)
    }
    const peran = typeof item.peran === 'string' && CHARACTER_ROLES.has(item.peran)
      ? (item.peran as CharacterRole)
      : 'pendukung'
    return {
      id: asOptionalString(item.id) || `karakter-${index + 1}`,
      nama: asOptionalString(item.nama),
      peran,
      keinginan: asOptionalString(item.keinginan),
      kebutuhan: asOptionalString(item.kebutuhan),
      luka: asOptionalString(item.luka),
      kebohongan: asOptionalString(item.kebohongan),
      relasi: asOptionalString(item.relasi),
      catatan: asOptionalString(item.catatan),
    }
  })
}

/** Id beat label lama (sebelum paket tahap 3–5), dipetakan menurut urutan. */
const LEGACY_BEAT_IDS = [
  'pembuka',
  'pemicu',
  'dunia-baru',
  'ujian-pertama',
  'titik-tengah',
  'titik-terendah',
  'klimaks',
  'penutup',
]

function validatePlotBeats(value: unknown): PlotBeats {
  const beats = createEmptyPlotBeats()
  if (value === undefined) return beats
  if (!isRecord(value)) {
    throw new Error('Isian "plotBeats" tidak valid. File ekspor mungkin rusak.')
  }
  BEAT_IDS.forEach((id, index) => {
    beats[id] = asOptionalString(value[id] ?? value[LEGACY_BEAT_IDS[index] ?? ''])
  })
  return beats
}

function validateOutline(value: unknown): OutlineChapter[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    throw new Error('Isian "outline" tidak valid. File ekspor mungkin rusak.')
  }
  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Bab outline ke-${index + 1} tidak valid. File ekspor mungkin rusak.`)
    }
    return {
      id: asOptionalString(item.id) || `bab-outline-${index + 1}`,
      judul: asOptionalString(item.judul),
      isi: asOptionalString(item.isi),
      content: validateContent(item.content),
    }
  })
}

/**
 * Scene menaut ke bab outline lewat babId. Data bentuk lama yang hanya
 * punya nomor bab dipetakan ke bab outline seurutan (bab outline dibuat
 * bila belum ada) agar tidak ada scene yang hilang saat migrasi.
 */
function validateScenes(value: unknown, outline: OutlineChapter[]): SceneCard[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    throw new Error('Isian "scenes" tidak valid. File ekspor mungkin rusak.')
  }
  const ensureChapter = (bab: number): OutlineChapter => {
    while (outline.length < bab) {
      outline.push({
        id: `bab-outline-${outline.length + 1}`,
        judul: `Bab ${outline.length + 1}`,
        isi: '',
        content: { ...EMPTY_CONTENT },
      })
    }
    return outline[bab - 1]!
  }
  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Scene ke-${index + 1} tidak valid. File ekspor mungkin rusak.`)
    }
    const babIdRaw = asOptionalString(item.babId)
    const babId = outline.some((chapter) => chapter.id === babIdRaw)
      ? babIdRaw
      : ensureChapter(asPositiveInt(item.bab, 1)).id
    return {
      id: asOptionalString(item.id) || `scene-${index + 1}`,
      babId,
      urutan: asPositiveInt(item.urutan, index + 1),
      judul: asOptionalString(item.judul),
      povCharacterId: asOptionalString(item.povCharacterId) || undefined,
      lokasi: asOptionalString(item.lokasi),
      tujuan: asOptionalString(item.tujuan),
      halangan: asOptionalString(item.halangan ?? item.konflik),
      hasil: asOptionalString(item.hasil),
      content: validateContent(item.content),
    }
  })
}

/** Bab bebas bentuk lama menjadi bab outline tambahan. */
function legacyFreeChaptersToOutline(value: unknown, outline: OutlineChapter[]): void {
  if (!Array.isArray(value)) return
  const sorted = [...value].sort((a, b) => {
    const babA = isRecord(a) ? asPositiveInt(a.bab, 1) : 1
    const babB = isRecord(b) ? asPositiveInt(b.bab, 1) : 1
    return babA - babB
  })
  for (const item of sorted) {
    if (!isRecord(item)) continue
    outline.push({
      id: asOptionalString(item.id) || `bab-outline-${outline.length + 1}`,
      judul: asOptionalString(item.judul),
      isi: '',
      content: validateContent(item.content),
    })
  }
}

/**
 * Migrasi state tersimpan/import dari skema lama ke skema 2.
 * Skema 1 (tahap 1–2) diterima dan dilengkapi entitas baru kosong;
 * progress dan isian lama dipertahankan apa adanya.
 */
export function migrateState(value: unknown): ProjectState {
  return validateState(value)
}

function validateState(value: unknown): ProjectState {
  if (!isRecord(value)) {
    throw new Error('Struktur file tidak dikenali sebagai proyek PetaNara.')
  }
  if (value.schemaVersion !== 1 && value.schemaVersion !== 2) {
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

  const manuscriptRaw = isRecord(project.manuscript) ? project.manuscript : {}
  const targetRaw = manuscriptRaw.targetBab1Kata
  const targetBab1Kata =
    typeof targetRaw === 'number' && Number.isFinite(targetRaw) && targetRaw > 0
      ? Math.floor(targetRaw)
      : 500

  const outline = validateOutline(project.outline)
  legacyFreeChaptersToOutline(manuscriptRaw.freeChapters, outline)

  return normalizeState({
    schemaVersion: 2,
    project: {
      judul: asString(project.judul ?? '', 'judul'),
      genre: asString(project.genre ?? '', 'genre'),
      logline: asString(project.logline ?? '', 'logline'),
      tema: asString(project.tema ?? '', 'tema'),
      targetPembaca: asString(project.targetPembaca ?? '', 'targetPembaca'),
      aturanDunia: asString(project.aturanDunia ?? '', 'aturanDunia'),
      lokasi,
      characters: validateCharacters(project.characters),
      plotBeats: validatePlotBeats(project.plotBeats),
      outline,
      scenes: validateScenes(project.scenes, outline),
      manuscript: {
        targetBab1Kata,
      },
    },
    completed,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
  })
}

function normalizeScenes(scenes: SceneCard[], outline: OutlineChapter[]): SceneCard[] {
  const chapterIndex = (babId: string) =>
    outline.findIndex((chapter) => chapter.id === babId)
  const valid = scenes.filter((scene) => chapterIndex(scene.babId) >= 0)
  const sorted = [...valid].sort(
    (a, b) => chapterIndex(a.babId) - chapterIndex(b.babId) || a.urutan - b.urutan,
  )
  // Urutan dirapikan ulang per bab agar tidak ada nomor ganda setelah impor.
  const counters = new Map<string, number>()
  return sorted.map((scene) => {
    const next = (counters.get(scene.babId) ?? 0) + 1
    counters.set(scene.babId, next)
    return { ...scene, urutan: next }
  })
}

function normalizeState(state: ProjectState): ProjectState {
  const lokasi = [...state.project.lokasi]
  while (lokasi.length < 3) lokasi.push('')
  const plotBeats = createEmptyPlotBeats()
  for (const id of BEAT_IDS) {
    plotBeats[id as PlotBeatId] = state.project.plotBeats[id as PlotBeatId] ?? ''
  }
  return {
    schemaVersion: 2,
    project: {
      ...state.project,
      lokasi,
      plotBeats,
      outline: state.project.outline,
      scenes: normalizeScenes(state.project.scenes, state.project.outline),
      manuscript: {
        targetBab1Kata:
          state.project.manuscript.targetBab1Kata > 0
            ? Math.floor(state.project.manuscript.targetBab1Kata)
            : 500,
      },
    },
    completed: [...new Set(state.completed)],
    updatedAt: state.updatedAt,
  }
}
