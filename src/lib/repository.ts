import { openDB, type IDBPDatabase } from 'idb'
import {
  createEmptyPlotBeats,
  createEmptyRevision,
  createEmptyState,
  EMPTY_CONTENT,
  REVISION_ITEM_IDS,
  type Character,
  type CharacterRole,
  type ExportEvent,
  type ExportFormat,
  type ManuscriptContent,
  type OutlineChapter,
  type ProjectData,
  type PlotBeatId,
  type PlotBeats,
  type ProjectState,
  type RevisionData,
  type RichTextDocument,
  type SceneCard,
  type StageId,
} from './types'
import { PLOT_BEATS, STAGES } from '../features/stage-wizard/stages'
import {
  chapterTargetKata,
  deriveChapterStatus,
  isChapterStatus,
  SERIAL_REVISION_ITEMS,
} from './serial'
import { displayTitle, totalWordCount } from './manuscript'
import { normalizeCovers } from './cover'
import { normalizeStoryGraph } from './storyGraph'
import { normalizeNaraReports } from './nara'
import { documentHash } from './sync/document'
import { newId } from './types'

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

/**
 * Rak buku lokal (multi-proyek). Seluruh buku tersimpan di satu kunci
 * 'library' pada object store yang sama; kunci lama 'current' tetap
 * ditulis sebagai cermin buku aktif agar data tidak terkunci format
 * baru dan jalur baca lama tetap menemukan proyek terakhir.
 */
const LIBRARY_KEY = 'library'

export interface LocalBookEntry {
  id: string
  /** Baris projects cloud yang menempel ke buku ini; null bila belum tersinkron. */
  cloudProjectId: string | null
  /**
   * Hash dokumen saat buku ini terakhir tersinkron ke baris cloud-nya.
   * Inilah titik temu per buku: tanpanya, berpindah ke buku yang versi
   * cloud-nya sudah bergerak di perangkat lain selalu terlihat seperti
   * konflik dua sisi, padahal lokalnya bersih. Null untuk data lama
   * yang belum pernah mencatatnya — jalur itu tetap meminta pilihan.
   */
  lastSyncedHash?: string | null
  state: ProjectState
}

export interface LocalLibrary {
  activeId: string
  entries: LocalBookEntry[]
}

export interface LocalBookSummary {
  id: string
  title: string
  wordCount: number
  completedStages: number
  updatedAt: string
  cloudProjectId: string | null
  lastSyncedHash: string | null
  active: boolean
  /** Data URL punggung buku untuk rak 3D; null bila belum diunggah. */
  coverSpine: string | null
}

/**
 * Semua operasi rak diserialkan lewat satu antrean: autosave debounce
 * yang mendarat bersamaan dengan buat/pindah buku tidak boleh menulis
 * ke buku yang salah atau menimpa perpindahan.
 */
let libraryQueue: Promise<unknown> = Promise.resolve()
function enqueueLibrary<T>(task: () => Promise<T>): Promise<T> {
  const run = libraryQueue.then(task, task)
  libraryQueue = run.catch(() => undefined)
  return run
}

function summarizeEntry(entry: LocalBookEntry, activeId: string): LocalBookSummary {
  return {
    id: entry.id,
    title: displayTitle(entry.state.project),
    wordCount: totalWordCount(entry.state.project),
    completedStages: entry.state.completed.length,
    updatedAt: entry.state.updatedAt,
    cloudProjectId: entry.cloudProjectId,
    lastSyncedHash: entry.lastSyncedHash ?? null,
    active: entry.id === activeId,
    coverSpine: entry.state.project.covers?.spine ?? null,
  }
}

export function summarizeLibrary(library: LocalLibrary): LocalBookSummary[] {
  return library.entries.map((entry) => summarizeEntry(entry, library.activeId))
}

async function writeLibrary(library: LocalLibrary): Promise<void> {
  const database = await db()
  const active =
    library.entries.find((entry) => entry.id === library.activeId) ??
    library.entries[0]
  const tx = database.transaction(STORE, 'readwrite')
  await tx.store.put(
    {
      version: 1,
      activeId: library.activeId,
      entries: library.entries.map((entry) => ({
        id: entry.id,
        cloudProjectId: entry.cloudProjectId,
        lastSyncedHash: entry.lastSyncedHash ?? null,
        state: normalizeState(entry.state),
      })),
    },
    LIBRARY_KEY,
  )
  // Cermin buku aktif di kunci lama: downgrade/rollback aplikasi tetap
  // membaca buku terakhir, bukan rak kosong.
  if (active) await tx.store.put(normalizeState(active.state), KEY)
  await tx.done
}

/**
 * Baca rak buku. Pengguna lama yang hanya punya kunci 'current'
 * (proyek tunggal skema 1–3) dimigrasikan menjadi buku pertama di rak
 * apa adanya — tidak ada isian yang dibuang atau diubah selain field
 * serial baru yang dilengkapi deterministik.
 */
async function getLibraryInternal(): Promise<LocalLibrary> {
  const database = await db()
  const stored = (await database.get(STORE, LIBRARY_KEY)) as unknown
  if (isRecord(stored) && Array.isArray(stored.entries) && stored.entries.length > 0) {
    const entries: LocalBookEntry[] = []
    for (const item of stored.entries) {
      if (!isRecord(item)) continue
      try {
        entries.push({
          id: asOptionalString(item.id) || newId(),
          cloudProjectId:
            typeof item.cloudProjectId === 'string' ? item.cloudProjectId : null,
          lastSyncedHash:
            typeof item.lastSyncedHash === 'string' ? item.lastSyncedHash : null,
          state: migrateState(item.state),
        })
      } catch {
        // Satu entri rusak tidak boleh menenggelamkan seluruh rak;
        // entri lain tetap terbaca.
      }
    }
    if (entries.length > 0) {
      const activeId =
        typeof stored.activeId === 'string' &&
        entries.some((entry) => entry.id === stored.activeId)
          ? stored.activeId
          : entries[0]!.id
      return { activeId, entries }
    }
  }
  const legacy = (await database.get(STORE, KEY)) as unknown
  const state = legacy ? migrateState(legacy) : createEmptyState()
  const entry: LocalBookEntry = { id: newId(), cloudProjectId: null, state }
  const library: LocalLibrary = { activeId: entry.id, entries: [entry] }
  await writeLibrary(library)
  return library
}

export async function getState(): Promise<ProjectState> {
  const library = await enqueueLibrary(getLibraryInternal)
  const active =
    library.entries.find((entry) => entry.id === library.activeId) ??
    library.entries[0]!
  return active.state
}

/** Simpan ke buku aktif di rak (jalur autosave biasa). */
async function saveStateInternal(state: ProjectState): Promise<void> {
  const library = await getLibraryInternal()
  const entries = library.entries.map((entry) =>
    entry.id === library.activeId
      ? { ...entry, state: normalizeState(state) }
      : entry,
  )
  await writeLibrary({ activeId: library.activeId, entries })
}

/**
 * Buat buku baru kosong dan jadikan aktif. Buku-buku lain di rak tidak
 * disentuh sama sekali — inilah pengganti aman "reset" lama.
 */
async function createLocalBookInternal(): Promise<{
  library: LocalLibrary
  entry: LocalBookEntry
}> {
  const library = await getLibraryInternal()
  const entry: LocalBookEntry = {
    id: newId(),
    cloudProjectId: null,
    state: createEmptyState(),
  }
  const next: LocalLibrary = {
    activeId: entry.id,
    entries: [...library.entries, entry],
  }
  await writeLibrary(next)
  return { library: next, entry }
}

/** Impor JSON menjadi buku baru di rak, tidak menimpa buku aktif. */
async function importLocalBookInternal(
  state: ProjectState,
): Promise<{ library: LocalLibrary; entry: LocalBookEntry }> {
  const library = await getLibraryInternal()
  const entry: LocalBookEntry = {
    id: newId(),
    cloudProjectId: null,
    state: normalizeState(state),
  }
  const next: LocalLibrary = {
    activeId: entry.id,
    entries: [...library.entries, entry],
  }
  await writeLibrary(next)
  return { library: next, entry }
}

async function switchLocalBookInternal(
  id: string,
): Promise<{ library: LocalLibrary; entry: LocalBookEntry } | null> {
  const library = await getLibraryInternal()
  const entry = library.entries.find((item) => item.id === id)
  if (!entry) return null
  const next: LocalLibrary = { activeId: id, entries: library.entries }
  await writeLibrary(next)
  return { library: next, entry }
}

/**
 * Hapus buku non-aktif dari rak. Buku aktif tidak pernah bisa dihapus
 * dari sini — berpindah dulu bila memang itu maunya.
 */
async function deleteLocalBookInternal(id: string): Promise<LocalLibrary | null> {
  const library = await getLibraryInternal()
  if (id === library.activeId) return null
  if (!library.entries.some((entry) => entry.id === id)) return null
  const next: LocalLibrary = {
    activeId: library.activeId,
    entries: library.entries.filter((entry) => entry.id !== id),
  }
  await writeLibrary(next)
  return next
}

/**
 * Tempelkan/lepas kaitan buku aktif ke baris cloud-nya. Satu baris
 * cloud hanya boleh menempel ke satu buku: buku lain yang kebetulan
 * memegang kaitan yang sama dilepas, agar daftar rak dan daftar
 * cloud tidak pernah menghitung baris yang sama dua kali.
 */
async function setActiveCloudProjectIdInternal(
  cloudProjectId: string | null,
): Promise<void> {
  const library = await getLibraryInternal()
  const entries = library.entries.map((entry) => {
    if (entry.id === library.activeId) {
      // Kaitan berubah/dilepas: titik temu lama tidak berlaku lagi.
      return entry.cloudProjectId === cloudProjectId
        ? entry
        : { ...entry, cloudProjectId, lastSyncedHash: null }
    }
    if (cloudProjectId && entry.cloudProjectId === cloudProjectId) {
      return { ...entry, cloudProjectId: null, lastSyncedHash: null }
    }
    return entry
  })
  await writeLibrary({ activeId: library.activeId, entries })
}

/**
 * Tempelkan baris cloud ke buku yang isinya cocok dengan hash
 * dokumen tersinkron. Penempelan ini async: pengguna bisa sudah
 * berpindah buku saat ia mendarat, dan menempel ke "buku aktif"
 * membabi buta akan mengaitkan baris ke buku yang salah — buku
 * aslinya lalu dianggap belum tersinkron dan membuat baris baru
 * pada perpindahan berikutnya. Bila tidak ada yang cocok, buku
 * aktif yang ditempel (perilaku lama).
 */
async function linkCloudProjectToBookInternal(
  cloudProjectId: string,
  hash?: string,
): Promise<void> {
  const library = await getLibraryInternal()
  const matching = hash
    ? library.entries.filter(
        (entry) => documentHash(normalizeState(entry.state)) === hash,
      )
    : []
  const target =
    matching.find((entry) => entry.cloudProjectId === cloudProjectId) ??
    matching.find((entry) => entry.cloudProjectId === null) ??
    matching[0] ??
    library.entries.find((entry) => entry.id === library.activeId)
  if (!target) return
  const entries = library.entries.map((entry) => {
    if (entry.id === target.id) {
      return {
        ...entry,
        cloudProjectId,
        lastSyncedHash: hash ?? entry.lastSyncedHash ?? null,
      }
    }
    if (entry.cloudProjectId === cloudProjectId) {
      return { ...entry, cloudProjectId: null, lastSyncedHash: null }
    }
    return entry
  })
  await writeLibrary({ activeId: library.activeId, entries })
}

/**
 * Terapkan dokumen cloud ke rak: buku yang sudah terkait baris cloud
 * itu diperbarui dan diaktifkan; bila belum ada dan buku aktif belum
 * terkait cloud mana pun, buku aktif mengadopsi kaitan itu (jalur
 * masuk pertama/pilihan konflik); bila buku aktif terkait baris lain,
 * dokumen cloud menjadi buku tersendiri — buku aktif lama tidak
 * ditimpa.
 */
async function saveSyncedStateInternal(
  state: ProjectState,
  cloudProjectId: string,
): Promise<LocalLibrary> {
  const library = await getLibraryInternal()
  const normalized = normalizeState(state)
  const syncedHash = documentHash(normalized)
  const linked = library.entries.find(
    (entry) => entry.cloudProjectId === cloudProjectId,
  )
  if (linked) {
    const next: LocalLibrary = {
      activeId: linked.id,
      entries: library.entries.map((entry) => {
        if (entry.id === linked.id) {
          return { ...entry, state: normalized, lastSyncedHash: syncedHash }
        }
        // Satu baris cloud, satu buku: kaitan ganda dari bug lama
        // dilepas agar rak dan daftar cloud tetap konsisten.
        if (entry.cloudProjectId === cloudProjectId) {
          return { ...entry, cloudProjectId: null, lastSyncedHash: null }
        }
        return entry
      }),
    }
    await writeLibrary(next)
    return next
  }
  const active = library.entries.find((entry) => entry.id === library.activeId)
  if (active && active.cloudProjectId === null) {
    const next: LocalLibrary = {
      activeId: active.id,
      entries: library.entries.map((entry) =>
        entry.id === active.id
          ? {
              ...entry,
              cloudProjectId,
              state: normalized,
              lastSyncedHash: syncedHash,
            }
          : entry,
      ),
    }
    await writeLibrary(next)
    return next
  }
  const entry: LocalBookEntry = {
    id: newId(),
    cloudProjectId,
    lastSyncedHash: syncedHash,
    state: normalized,
  }
  const next: LocalLibrary = {
    activeId: entry.id,
    entries: [...library.entries, entry],
  }
  await writeLibrary(next)
  return next
}


export function getLibrary(): Promise<LocalLibrary> {
  return enqueueLibrary(getLibraryInternal)
}

export function saveState(state: ProjectState): Promise<void> {
  return enqueueLibrary(() => saveStateInternal(state))
}

export function createLocalBook(): Promise<{
  library: LocalLibrary
  entry: LocalBookEntry
}> {
  return enqueueLibrary(createLocalBookInternal)
}

export function importLocalBook(
  state: ProjectState,
): Promise<{ library: LocalLibrary; entry: LocalBookEntry }> {
  return enqueueLibrary(() => importLocalBookInternal(state))
}

export function switchLocalBook(
  id: string,
): Promise<{ library: LocalLibrary; entry: LocalBookEntry } | null> {
  return enqueueLibrary(() => switchLocalBookInternal(id))
}

export function deleteLocalBook(id: string): Promise<LocalLibrary | null> {
  return enqueueLibrary(() => deleteLocalBookInternal(id))
}

export function setActiveCloudProjectId(
  cloudProjectId: string | null,
): Promise<void> {
  return enqueueLibrary(() => setActiveCloudProjectIdInternal(cloudProjectId))
}

export function linkCloudProjectToBook(
  cloudProjectId: string,
  hash?: string,
): Promise<void> {
  return enqueueLibrary(() =>
    linkCloudProjectToBookInternal(cloudProjectId, hash),
  )
}

export function saveSyncedState(
  state: ProjectState,
  cloudProjectId: string,
): Promise<LocalLibrary> {
  return enqueueLibrary(() => saveSyncedStateInternal(state, cloudProjectId))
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
const EXPORT_FORMATS = new Set<string>(['pdf', 'epub', 'docx', 'md', 'txt', 'html'])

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

function validateSerialRevisionChecks(
  value: unknown,
): Record<string, boolean> | undefined {
  if (!isRecord(value)) return undefined
  const checks: Record<string, boolean> = {}
  for (const item of SERIAL_REVISION_ITEMS) {
    if (value[item.id] === true) checks[item.id] = true
  }
  return checks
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
      status: isChapterStatus(item.status) ? item.status : undefined,
      targetKata:
        typeof item.targetKata === 'number' &&
        Number.isFinite(item.targetKata) &&
        item.targetKata > 0
          ? Math.floor(item.targetKata)
          : undefined,
      revisionChecks: validateSerialRevisionChecks(item.revisionChecks),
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

function validateRevision(value: unknown): RevisionData {
  const revision = createEmptyRevision()
  if (value === undefined) return revision
  if (!isRecord(value)) {
    throw new Error('Isian "revision" tidak valid. File ekspor mungkin rusak.')
  }
  const checks = isRecord(value.checks) ? value.checks : {}
  const notes = isRecord(value.notes) ? value.notes : {}
  for (const id of REVISION_ITEM_IDS) {
    revision.checks[id] = checks[id] === true
    revision.notes[id] = asOptionalString(notes[id])
  }
  return revision
}

function validateExports(value: unknown): ExportEvent[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    throw new Error('Isian "exports" tidak valid. File ekspor mungkin rusak.')
  }
  return value.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Riwayat ekspor ke-${index + 1} tidak valid. File ekspor mungkin rusak.`)
    }
    const format = typeof item.format === 'string' ? item.format : ''
    if (!EXPORT_FORMATS.has(format)) {
      throw new Error(`Format riwayat ekspor ke-${index + 1} tidak valid. File ekspor mungkin rusak.`)
    }
    const waktu = asOptionalString(item.waktu)
    if (!waktu || Number.isNaN(Date.parse(waktu))) {
      throw new Error(`Waktu riwayat ekspor ke-${index + 1} tidak valid. File ekspor mungkin rusak.`)
    }
    return { format: format as ExportFormat, waktu }
  })
}

/**
 * Migrasi state tersimpan/import dari skema lama ke skema 3.
 * Skema 1 (tahap 1–2) dan skema 2 (tahap 1–6) diterima dan dilengkapi
 * field baru kosong; progress dan isian lama dipertahankan apa adanya.
 */
export function migrateState(value: unknown): ProjectState {
  return validateState(value)
}

function validateState(value: unknown): ProjectState {
  if (!isRecord(value)) {
    throw new Error('Struktur file tidak dikenali sebagai proyek PetaNara.')
  }
  if (
    value.schemaVersion !== 1 &&
    value.schemaVersion !== 2 &&
    value.schemaVersion !== 3 &&
    value.schemaVersion !== 4 &&
    value.schemaVersion !== 5 &&
    value.schemaVersion !== 6 &&
    value.schemaVersion !== 7
  ) {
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
  const judulLama = asString(project.judul ?? '', 'judul')
  const projectTitle =
    typeof project.projectTitle === 'string' ? project.projectTitle : judulLama

  return normalizeState({
    schemaVersion: 7,
    project: {
      judul: judulLama,
      projectTitle,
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
      revision: validateRevision(project.revision),
      exports: validateExports(project.exports),
      covers: normalizeCovers(project.covers),
      storyGraph: { nodes: [], edges: [], dismissedSources: [], dismissedEdges: [] },
      naraReports: normalizeNaraReports(project.naraReports),
      // Graph mentah diteruskan lewat normalizeState di bawah.
      ...(isRecord(project.storyGraph) || Array.isArray(project.storyGraph)
        ? { storyGraph: project.storyGraph as never }
        : {}),
    },
    completed,
    celebrationSeen: value.celebrationSeen === true,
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

/** Isi field serial bab yang belum ada (migrasi skema ≤3) secara deterministik. */
function normalizeOutline(project: ProjectData): OutlineChapter[] {
  return project.outline.map((chapter) => ({
    ...chapter,
    status: deriveChapterStatus(project, chapter),
    targetKata: chapterTargetKata(chapter),
    revisionChecks: { ...(chapter.revisionChecks ?? {}) },
  }))
}

function normalizeState(state: ProjectState): ProjectState {
  const lokasi = [...state.project.lokasi]
  while (lokasi.length < 3) lokasi.push('')
  const plotBeats = createEmptyPlotBeats()
  for (const id of BEAT_IDS) {
    plotBeats[id as PlotBeatId] = state.project.plotBeats[id as PlotBeatId] ?? ''
  }
  const revision = createEmptyRevision()
  for (const id of REVISION_ITEM_IDS) {
    revision.checks[id] = state.project.revision?.checks[id] === true
    revision.notes[id] = state.project.revision?.notes[id] ?? ''
  }
  const exports = (state.project.exports ?? []).filter(
    (event) => EXPORT_FORMATS.has(event.format) && !Number.isNaN(Date.parse(event.waktu)),
  )
  const title = state.project.projectTitle?.trim()
    ? state.project.projectTitle
    : (state.project.judul ?? '')
  const completed = [...new Set(state.completed)]
  const normalizedProject: ProjectData = {
      ...state.project,
      judul: title,
      projectTitle: title,
      lokasi,
      plotBeats,
      outline: normalizeOutline(state.project),
      scenes: normalizeScenes(state.project.scenes, state.project.outline),
      manuscript: {
        targetBab1Kata:
          state.project.manuscript.targetBab1Kata > 0
            ? Math.floor(state.project.manuscript.targetBab1Kata)
            : 500,
      },
      revision,
      exports: exports.map((event) => ({ ...event })),
  }
  return {
    schemaVersion: 7,
    project: {
      ...normalizedProject,
      // Graph dinormalisasi terhadap karakter/lokasi hasil akhir:
      // node awal tumbuh deterministik, nama tertaut mengikuti sumber.
      storyGraph: normalizeStoryGraph(state.project.storyGraph, normalizedProject),
      naraReports: normalizeNaraReports(state.project.naraReports),
    },
    completed,
    // Perayaan hanya bermakna pada perjalanan tuntas; flag lama pada
    // progress belum 8/8 tidak boleh menelan perayaan berikutnya.
    celebrationSeen: completed.length >= STAGES.length ? state.celebrationSeen === true : false,
    updatedAt: state.updatedAt,
  }
}
