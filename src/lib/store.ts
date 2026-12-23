import { create } from 'zustand'
import {
  createEmptyState,
  EMPTY_CONTENT,
  newId,
  type Character,
  type CharacterRole,
  type ChapterStatus,
  type CoverSide,
  type ExportFormat,
  type ManuscriptContent,
  type NaraReport,
  type NaraSuggestionStatus,
  type OutlineChapter,
  type PlotBeatId,
  type ProjectData,
  type ProjectState,
  type RevisionItemId,
  type SceneCard,
  type StageId,
  type StoryEdge,
  type StoryEdgeKind,
  type StoryNode,
  type StoryNodeKind,
} from './types'
import {
  addStoryEdge,
  addStoryNode,
  removeStoryEdge,
  removeStoryNode,
  tidyStoryGraph,
  updateStoryEdge,
  updateStoryNode,
} from './storyGraph'
import { appendNaraReport, applyNaraSuggestion } from './nara'
import { useMediaQuery } from './useMediaQuery'
import * as repository from './repository'
import type { LocalBookSummary } from './repository'
import { totalWordCount } from './manuscript'
import {
  jakartaDateKey,
  loadRhythm,
  recordSnapshot,
  saveRhythm,
  type DailySnapshots,
} from './rhythm'
import {
  BACKUP_SNOOZE_MS,
  backupJakartaDateKey,
  loadBackupState,
  saveBackupState,
} from './backupReminder'
import { canComplete, currentStageIndex, getStage, STAGES } from '../features/stage-wizard/stages'

export type ViewMode = '3d' | '2d'
export type Theme = 'day' | 'night'
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
/** Label pin ringkas: otomatis mengikuti lebar layar, atau dipaksa. */
export type CompactLabelsMode = 'auto' | 'on' | 'off'
/**
 * Gerakan pulau: 'auto' mengikuti prefers-reduced-motion perangkat,
 * 'on' selalu hidup (mengabaikan preferensi OS — menyelesaikan desktop
 * yang tampak beku karena pengaturan animasi Windows), 'off' mati total.
 */
export type MotionMode = 'auto' | 'on' | 'off'

/** Logika murni penentu gerakan aktif dari mode + preferensi perangkat. */
export function resolveMotionEnabled(mode: MotionMode, prefersReduced: boolean): boolean {
  if (mode === 'on') return true
  if (mode === 'off') return false
  return !prefersReduced
}

/**
 * Mode awal bila pengguna belum pernah memilih: desktop (lebar ≥900px
 * atau pointer halus) mulai dari "Selalu hidup" agar latar animasi
 * langsung bergerak; HP mulai dari "Otomatis". Preferensi tersimpan
 * yang valid selalu menang atas default ini.
 */
export function resolveDefaultMotionMode(
  stored: string | null,
  desktopLike: boolean,
): MotionMode {
  if (stored === 'auto' || stored === 'on' || stored === 'off') return stored
  return desktopLike ? 'on' : 'auto'
}

function detectDesktopLike(): boolean {
  if (typeof window === 'undefined') return false
  const wide = window.innerWidth >= 900
  const finePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: fine)').matches
  return wide || finePointer
}

interface FocusRequest {
  target: StageId | 'island'
  nonce: number
}

interface AppStore {
  data: ProjectState
  /** Rak buku lokal: ringkasan semua buku di perangkat ini. */
  books: LocalBookSummary[]
  activeBookId: string | null
  loaded: boolean
  loadError: string | null
  saveStatus: SaveStatus
  savedAt: string | null
  selectedStageId: StageId
  panelOpen: boolean
  editorOpen: boolean
  /** Entri yang diminta eksplisit saat editor dibuka ("Tulis scene ini"). */
  editorEntryId: string | null
  /**
   * Entri yang sedang dikerjakan penulis dalam sesi halaman ini.
   * Reload dan beralih buku mengosongkannya, sehingga editor pertama
   * dimuat membuka bab terakhir; keluar-masuk editor dalam sesi yang
   * sama kembali ke entri ini dan tidak melompat dari bab yang
   * sedang dikerjakan.
   */
  editorWorkingEntry: { bookId: string | null; entryId: string } | null
  readerOpen: boolean
  printOpen: boolean
  storyGraphOpen: boolean
  started: boolean
  mode: ViewMode
  theme: Theme
  compactLabels: CompactLabelsMode
  motionMode: MotionMode
  focusRequest: FocusRequest
  justCompleted: StageId | null
  /** Fase serial yang disorot di panel (dari penanda lingkaran pulau). */
  serialPhaseFocus: ChapterStatus | null
  /** Target kata harian ritme menulis (tersimpan di localStorage, di luar skema proyek). */
  dailyTarget: number
  /** Snapshot total kata per tanggal Asia/Jakarta untuk delta & streak. */
  snapshots: DailySnapshots
  /** Waktu ekspor JSON proyek terakhir (ISO 8601); null bila belum pernah. */
  lastJsonExportAt: string | null
  /** Pengingat ekspor JSON ditunda sampai waktu ini; null bila tidak ditunda. */
  exportSnoozeUntil: string | null
  /** Tanggal Jakarta pengingat disembunyikan hari itu; null bila tidak. */
  exportHiddenOnDate: string | null

  load: () => Promise<void>
  updateProject: (patch: Partial<ProjectData>) => void
  addCharacter: (peran: CharacterRole) => void
  updateCharacter: (id: string, patch: Partial<Character>) => void
  removeCharacter: (id: string) => void
  updatePlotBeat: (id: PlotBeatId, text: string) => void
  addOutlineChapter: () => string
  updateOutlineChapter: (id: string, patch: Partial<OutlineChapter>) => void
  removeOutlineChapter: (id: string) => void
  moveOutlineChapter: (id: string, direction: -1 | 1) => void
  addScene: (babId: string) => string
  updateScene: (id: string, patch: Partial<SceneCard>) => void
  removeScene: (id: string) => void
  moveScene: (id: string, direction: -1 | 1) => void
  setChapterOneTarget: (target: number) => void
  setDailyTarget: (target: number) => void
  recordJsonExport: () => void
  snoozeExportReminder: () => void
  hideExportReminderToday: () => void
  setProjectTitle: (title: string) => void
  setRevisionCheck: (id: RevisionItemId, checked: boolean) => void
  setRevisionNote: (id: RevisionItemId, note: string) => void
  recordExport: (format: ExportFormat) => void
  dismissCelebration: () => void
  updateEntryContent: (entryId: string, content: ManuscriptContent) => void
  openEditor: (entryId?: string) => void
  closeEditor: () => void
  /** Catat entri yang sedang dikerjakan untuk sesi halaman ini. */
  setEditorWorkingEntry: (entryId: string | null) => void
  openReader: () => void
  closeReader: () => void
  openPrint: () => void
  closePrint: () => void
  selectStage: (id: StageId, openPanel?: boolean) => void
  showStage: (id: StageId) => void
  closePanel: () => void
  startJourney: () => void
  dismissOpening: () => void
  completeStage: (id: StageId) => void
  setMode: (mode: ViewMode) => void
  setTheme: (theme: Theme) => void
  setCompactLabels: (mode: CompactLabelsMode) => void
  setMotionMode: (mode: MotionMode) => void
  focusIsland: () => void
  flushSave: () => Promise<void>
  /**
   * Buat buku baru kosong di rak dan jadikan aktif. Buku lama tidak
   * dihapus. Orkestrasi sinkronisasi (dorong dulu, lepas kaitan cloud)
   * ada di sync/store agar buku baru tidak menimpa baris cloud lama.
   */
  createBook: () => Promise<void>
  switchBook: (id: string) => Promise<boolean>
  /** Hapus buku non-aktif dari rak; buku aktif tidak bisa dihapus. */
  deleteBook: (id: string) => Promise<boolean>
  refreshBooks: () => Promise<void>
  setChapterStatus: (babId: string, status: ChapterStatus) => void
  setChapterTargetKata: (babId: string, target: number) => void
  setChapterRevisionCheck: (babId: string, itemId: string, checked: boolean) => void
  /** Buka panel Gerbang Terbit terfokus pada satu fase serial. */
  openSerialPhase: (phase: ChapterStatus) => void
  clearSerialPhaseFocus: () => void
  /** Pasang/hapus sampul satu sisi buku aktif (data URL terkompresi). */
  setCover: (side: CoverSide, dataUrl: string | null) => void
  openStoryGraph: () => void
  closeStoryGraph: () => void
  addGraphNode: (kind: StoryNodeKind, name: string, position?: { x: number; y: number }) => string | null
  updateGraphNode: (id: string, patch: Partial<StoryNode>) => void
  removeGraphNode: (id: string) => void
  addGraphEdge: (from: string, to: string, kind: StoryEdgeKind, label: string) => string | null
  updateGraphEdge: (id: string, patch: Partial<StoryEdge>) => void
  removeGraphEdge: (id: string) => void
  /** Rapikan posisi semua simpul Peta Cerita dalam satu update batch. */
  tidyGraph: () => void
  /** Simpan laporan Nara ke riwayat proyek (maks 20 terakhir). */
  addNaraReport: (report: NaraReport) => void
  /**
   * Terima/tolak usulan fakta Nara. Diterima = masuk Peta Cerita;
   * naskah tidak pernah disentuh. Mengembalikan pesan hasil.
   */
  decideNaraSuggestion: (
    reportId: string,
    suggestionId: string,
    status: Exclude<NaraSuggestionStatus, 'menunggu'>,
  ) => string
  importData: (state: ProjectState) => Promise<void>
  /** Terapkan dokumen dari cloud (sinkronisasi V2.0) ke perangkat ini. */
  applySyncedData: (state: ProjectState, cloudProjectId?: string) => Promise<void>
  clearJustCompleted: () => void
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

function saveNow(
  get: () => AppStore,
  set: (partial: Partial<AppStore>) => void,
): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer)
  set({ saveStatus: 'saving' })
  const snapshot: ProjectState = {
    ...get().data,
    updatedAt: new Date().toISOString(),
  }
  return repository
    .saveState(snapshot)
    .then(() => {
      set({
        saveStatus: 'saved',
        savedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      })
    })
    .catch(() => set({ saveStatus: 'error' }))
}

function scheduleSave(get: () => AppStore, set: (partial: Partial<AppStore>) => void) {
  if (saveTimer) clearTimeout(saveTimer)
  set({ saveStatus: 'saving' })
  saveTimer = setTimeout(() => saveNow(get, set), 600)
}

// Total kata dihitung ulang hanya bila outline/scene benar-benar berganti
// referensi (pembaruan imutabel selalu mengganti array), agar mengetik di
// formulir tahap tidak ikut menghitung ulang seluruh naskah.
let cachedOutline: ProjectData['outline'] | null = null
let cachedScenes: ProjectData['scenes'] | null = null
let cachedTotalWords = 0

function manuscriptTotalWords(project: ProjectData): number {
  if (project.outline === cachedOutline && project.scenes === cachedScenes) {
    return cachedTotalWords
  }
  cachedOutline = project.outline
  cachedScenes = project.scenes
  cachedTotalWords = totalWordCount(project)
  return cachedTotalWords
}

/** Catat snapshot ritme hari ini (Asia/Jakarta) dari total kata naskah saat ini. */
function recordRhythmSnapshot(
  get: () => AppStore,
  set: (partial: Partial<AppStore>) => void,
) {
  const state = get()
  const next = recordSnapshot(
    state.snapshots,
    jakartaDateKey(new Date()),
    manuscriptTotalWords(state.data.project),
  )
  if (next === state.snapshots) return
  set({ snapshots: next })
  saveRhythm({ targetHarian: state.dailyTarget, snapshots: next })
}

function initialMode(): ViewMode {
  try {
    return localStorage.getItem('petanara-mode') === '2d' ? '2d' : '3d'
  } catch {
    return '3d'
  }
}

function initialTheme(): Theme {
  try {
    return localStorage.getItem('petanara-theme') === 'night' ? 'night' : 'day'
  } catch {
    return 'day'
  }
}

function initialCompactLabels(): CompactLabelsMode {
  try {
    const value = localStorage.getItem('petanara-compact-labels')
    return value === 'on' || value === 'off' ? value : 'auto'
  } catch {
    return 'auto'
  }
}

function initialMotionMode(): MotionMode {
  try {
    return resolveDefaultMotionMode(localStorage.getItem('petanara-motion'), detectDesktopLike())
  } catch {
    return resolveDefaultMotionMode(null, detectDesktopLike())
  }
}

function replaceHash(hash: string) {
  try {
    window.history.replaceState(
      null,
      '',
      hash || window.location.pathname + window.location.search,
    )
  } catch {
    // Hash hanya penanda rute; layar tetap berpindah tanpanya.
  }
}

const initialRhythm = loadRhythm()
const initialBackup = loadBackupState()

export const useAppStore = create<AppStore>((set, get) => ({
  data: createEmptyState(),
  books: [],
  activeBookId: null,
  loaded: false,
  loadError: null,
  saveStatus: 'idle',
  savedAt: null,
  selectedStageId: 'dermaga-premis',
  panelOpen: false,
  // Hash #editor membuka layar editor langsung tanpa memuat peta 3D.
  editorOpen:
    typeof window !== 'undefined' && window.location.hash === '#editor',
  editorEntryId: null,
  editorWorkingEntry: null,
  readerOpen:
    typeof window !== 'undefined' && window.location.hash === '#baca',
  printOpen:
    typeof window !== 'undefined' && window.location.hash === '#cetak',
  storyGraphOpen:
    typeof window !== 'undefined' && window.location.hash === '#peta-cerita',
  started: false,
  mode: initialMode(),
  theme: initialTheme(),
  compactLabels: initialCompactLabels(),
  motionMode: initialMotionMode(),
  focusRequest: { target: 'island', nonce: 0 },
  justCompleted: null,
  serialPhaseFocus: null,
  dailyTarget: initialRhythm.targetHarian,
  snapshots: initialRhythm.snapshots,
  lastJsonExportAt: initialBackup.lastExportAt,
  exportSnoozeUntil: initialBackup.snoozeUntil,
  exportHiddenOnDate: initialBackup.hiddenOnDate,

  load: async () => {
    try {
      const library = await repository.getLibrary()
      const activeEntry =
        library.entries.find((entry) => entry.id === library.activeId) ??
        library.entries[0]!
      const data = activeEntry.state
      const current = currentStageIndex(data.completed)
      const currentStage = STAGES[current] ?? STAGES[STAGES.length - 1]
      set({
        data,
        books: repository.summarizeLibrary(library),
        activeBookId: library.activeId,
        loaded: true,
        selectedStageId: currentStage?.id ?? 'dermaga-premis',
        started: data.completed.length > 0,
      })
      // Snapshot hari ini dicatat saat muat agar baseline pengguna lama
      // tertanam dan delta hari ini mulai terhitung dari tulisan barunya.
      recordRhythmSnapshot(get, set)
    } catch {
      set({
        loaded: true,
        loadError:
          'Penyimpanan lokal tidak bisa dibaca. Kamu tetap bisa menulis, tetapi ekspor JSON secara berkala agar pekerjaanmu aman.',
      })
    }
  },

  updateProject: (patch) => {
    set((state) => ({
      data: { ...state.data, project: { ...state.data.project, ...patch } },
    }))
    scheduleSave(get, set)
    recordRhythmSnapshot(get, set)
  },

  addCharacter: (peran) => {
    const character: Character = {
      id: newId(),
      nama: '',
      peran,
      keinginan: '',
      kebutuhan: '',
      luka: '',
      kebohongan: '',
      relasi: '',
      catatan: '',
    }
    get().updateProject({
      characters: [...get().data.project.characters, character],
    })
  },

  updateCharacter: (id, patch) => {
    const project = get().data.project
    // Nama tokoh satu sumber kebenaran: node tertaut ikut berganti nama.
    const graph =
      patch.nama !== undefined
        ? {
            ...project.storyGraph,
            nodes: project.storyGraph.nodes.map((node) =>
              node.sourceKey === `karakter:${id}`
                ? { ...node, name: patch.nama!.trim() || node.name }
                : node,
            ),
          }
        : project.storyGraph
    get().updateProject({
      characters: project.characters.map((character) =>
        character.id === id ? { ...character, ...patch, id } : character,
      ),
      storyGraph: graph,
    })
  },

  removeCharacter: (id) => {
    const project = get().data.project
    get().updateProject({
      characters: project.characters.filter((character) => character.id !== id),
      // POV scene yang menunjuk karakter terhapus dikosongkan, bukan dibiarkan menggantung.
      scenes: project.scenes.map((scene) =>
        scene.povCharacterId === id ? { ...scene, povCharacterId: undefined } : scene,
      ),
      // Node peta tokoh ini dilepas tautannya, bukan dihapus: profil
      // yang sudah diisi di Peta Cerita tidak boleh hilang diam-diam.
      storyGraph: {
        ...project.storyGraph,
        nodes: project.storyGraph.nodes.map((node) =>
          node.sourceKey === `karakter:${id}` ? { ...node, sourceKey: undefined } : node,
        ),
        dismissedSources: project.storyGraph.dismissedSources.includes(`karakter:${id}`)
          ? project.storyGraph.dismissedSources
          : [...project.storyGraph.dismissedSources, `karakter:${id}`],
      },
    })
  },

  updatePlotBeat: (id, text) => {
    get().updateProject({
      plotBeats: { ...get().data.project.plotBeats, [id]: text },
    })
  },

  addOutlineChapter: () => {
    const chapter: OutlineChapter = {
      id: newId(),
      judul: '',
      isi: '',
      content: { ...EMPTY_CONTENT },
      status: 'scene',
      targetKata: 1000,
      revisionChecks: {},
    }
    get().updateProject({
      outline: [...get().data.project.outline, chapter],
    })
    return chapter.id
  },

  updateOutlineChapter: (id, patch) => {
    get().updateProject({
      outline: get().data.project.outline.map((chapter) =>
        chapter.id === id ? { ...chapter, ...patch, id } : chapter,
      ),
    })
  },

  removeOutlineChapter: (id) => {
    const project = get().data.project
    const index = project.outline.findIndex((chapter) => chapter.id === id)
    if (index < 0) return
    const removed = project.outline[index]!
    const remaining = project.outline.filter((chapter) => chapter.id !== id)
    // Scene bab yang dihapus pindah ke bab terdekat yang tersisa (sebelumnya
    // bila ada, jika tidak bab berikutnya) agar tulisan tidak hilang.
    const target = remaining[Math.max(0, index - 1)] ?? remaining[0]
    let scenes = project.scenes
    let outline = remaining
    if (target) {
      const lastUrutan = Math.max(
        0,
        ...scenes.filter((scene) => scene.babId === target.id).map((scene) => scene.urutan),
      )
      let next = lastUrutan
      scenes = scenes.map((scene) =>
        scene.babId === id ? { ...scene, babId: target.id, urutan: ++next } : scene,
      )
      if (removed.content.text.trim()) {
        outline = remaining.map((chapter) =>
          chapter.id === target.id
            ? {
                ...chapter,
                content: {
                  doc: null,
                  text: [chapter.content.text.trim(), removed.content.text.trim()]
                    .filter(Boolean)
                    .join('\n\n'),
                },
              }
            : chapter,
        )
      }
    } else {
      scenes = scenes.filter((scene) => scene.babId !== id)
    }
    get().updateProject({ outline, scenes })
    if (get().editorEntryId === `chapter:${id}`) set({ editorEntryId: null })
  },

  moveOutlineChapter: (id, direction) => {
    const outline = [...get().data.project.outline]
    const index = outline.findIndex((chapter) => chapter.id === id)
    const neighbor = outline[index + direction]
    if (index < 0 || !neighbor) return
    outline[index + direction] = outline[index]!
    outline[index] = neighbor
    get().updateProject({ outline })
  },

  addScene: (babId) => {
    const project = get().data.project
    const target = project.outline.some((chapter) => chapter.id === babId)
      ? babId
      : project.outline[0]?.id
    if (!target) return ''
    const count = project.scenes.filter((scene) => scene.babId === target).length
    const scene: SceneCard = {
      id: newId(),
      babId: target,
      urutan: count + 1,
      judul: '',
      lokasi: '',
      tujuan: '',
      halangan: '',
      hasil: '',
      content: { ...EMPTY_CONTENT },
    }
    get().updateProject({ scenes: [...project.scenes, scene] })
    return scene.id
  },

  updateScene: (id, patch) => {
    const project = get().data.project
    const current = project.scenes.find((scene) => scene.id === id)
    if (!current) return
    let next: SceneCard = { ...current, ...patch, id }
    if (patch.babId !== undefined && patch.babId !== current.babId) {
      if (!project.outline.some((chapter) => chapter.id === patch.babId)) return
      // Pindah bab: scene masuk di urutan terakhir bab tujuannya.
      const last = Math.max(
        0,
        ...project.scenes
          .filter((scene) => scene.babId === patch.babId && scene.id !== id)
          .map((scene) => scene.urutan),
      )
      next = { ...next, urutan: last + 1 }
    }
    get().updateProject({
      scenes: project.scenes.map((scene) => (scene.id === id ? next : scene)),
    })
  },

  removeScene: (id) => {
    get().updateProject({
      scenes: get().data.project.scenes.filter((scene) => scene.id !== id),
    })
    if (get().editorEntryId === `scene:${id}`) set({ editorEntryId: null })
  },

  moveScene: (id, direction) => {
    const project = get().data.project
    const current = project.scenes.find((scene) => scene.id === id)
    if (!current) return
    const siblings = project.scenes
      .filter((scene) => scene.babId === current.babId)
      .sort((a, b) => a.urutan - b.urutan)
    const index = siblings.findIndex((scene) => scene.id === id)
    const neighbor = siblings[index + direction]
    if (!neighbor) return
    get().updateProject({
      scenes: project.scenes.map((scene) => {
        if (scene.id === current.id) return { ...scene, urutan: neighbor.urutan }
        if (scene.id === neighbor.id) return { ...scene, urutan: current.urutan }
        return scene
      }),
    })
  },

  setChapterOneTarget: (target) => {
    const manuscript = get().data.project.manuscript
    get().updateProject({
      manuscript: {
        ...manuscript,
        targetBab1Kata: Number.isFinite(target) && target > 0 ? Math.floor(target) : 500,
      },
    })
  },

  setDailyTarget: (target) => {
    if (!Number.isFinite(target) || target < 1) return
    const dailyTarget = Math.floor(target)
    set({ dailyTarget })
    saveRhythm({ targetHarian: dailyTarget, snapshots: get().snapshots })
  },

  recordJsonExport: () => {
    const lastJsonExportAt = new Date().toISOString()
    set({ lastJsonExportAt, exportSnoozeUntil: null, exportHiddenOnDate: null })
    saveBackupState({ lastExportAt: lastJsonExportAt, snoozeUntil: null, hiddenOnDate: null })
  },

  snoozeExportReminder: () => {
    const exportSnoozeUntil = new Date(Date.now() + BACKUP_SNOOZE_MS).toISOString()
    set({ exportSnoozeUntil })
    saveBackupState({
      lastExportAt: get().lastJsonExportAt,
      snoozeUntil: exportSnoozeUntil,
      hiddenOnDate: get().exportHiddenOnDate,
    })
  },

  hideExportReminderToday: () => {
    const exportHiddenOnDate = backupJakartaDateKey(new Date())
    set({ exportHiddenOnDate })
    saveBackupState({
      lastExportAt: get().lastJsonExportAt,
      snoozeUntil: get().exportSnoozeUntil,
      hiddenOnDate: exportHiddenOnDate,
    })
  },

  setProjectTitle: (title) => {
    // Judul lama diselaraskan agar ekspor lama dan baru membaca judul yang sama.
    get().updateProject({ projectTitle: title, judul: title })
  },

  setRevisionCheck: (id, checked) => {
    const revision = get().data.project.revision
    get().updateProject({
      revision: {
        ...revision,
        checks: { ...revision.checks, [id]: checked },
      },
    })
  },

  setRevisionNote: (id, note) => {
    const revision = get().data.project.revision
    get().updateProject({
      revision: {
        ...revision,
        notes: { ...revision.notes, [id]: note },
      },
    })
  },

  recordExport: (format) => {
    const { data } = get()
    set({
      data: {
        ...data,
        project: {
          ...data.project,
          exports: [
            ...data.project.exports,
            { format, waktu: new Date().toISOString() },
          ],
        },
      },
    })
    // Peristiwa ekspor adalah milestone tahap 8: simpan seketika.
    saveNow(get, set)
  },

  dismissCelebration: () => {
    const { data } = get()
    if (data.celebrationSeen) return
    set({ data: { ...data, celebrationSeen: true } })
    saveNow(get, set)
  },

  updateEntryContent: (entryId, content) => {
    if (entryId.startsWith('scene:')) {
      get().updateScene(entryId.slice('scene:'.length), { content })
    } else if (entryId.startsWith('chapter:')) {
      get().updateOutlineChapter(entryId.slice('chapter:'.length), { content })
    }
  },

  openEditor: (entryId) => {
    set({
      editorOpen: true,
      // Hanya permintaan eksplisit yang mengisi editorEntryId.
      // Membuka editor tanpa argumen tidak menghidupkan lagi
      // permintaan lama: editor memakai entri sesi ini, atau bab
      // terakhir pada muat pertama per buku.
      editorEntryId: entryId ?? null,
      readerOpen: false,
      printOpen: false,
      storyGraphOpen: false,
      panelOpen: false,
    })
    replaceHash('#editor')
  },

  setEditorWorkingEntry: (entryId) => {
    set({
      editorWorkingEntry: entryId
        ? { bookId: get().activeBookId, entryId }
        : null,
    })
  },

  closeEditor: () => {
    get().flushSave()
    set({ editorOpen: false })
    replaceHash('')
  },

  openReader: () => {
    get().flushSave()
    set({ readerOpen: true, editorOpen: false, printOpen: false, panelOpen: false })
    replaceHash('#baca')
  },

  closeReader: () => {
    set({ readerOpen: false })
    replaceHash('')
  },

  openPrint: () => {
    get().flushSave()
    set({ printOpen: true, editorOpen: false, readerOpen: false, panelOpen: false })
    replaceHash('#cetak')
  },

  closePrint: () => {
    set({ printOpen: false })
    replaceHash('')
  },

  selectStage: (id, openPanel = true) => {
    const state = get()
    // Klik tempat yang sama saat panelnya terbuka = zoom out: panel
    // tertutup dan kamera pulang ke pandangan seluruh pulau.
    if (openPanel && state.panelOpen && state.selectedStageId === id) {
      set({
        panelOpen: false,
        focusRequest: { target: 'island', nonce: state.focusRequest.nonce + 1 },
      })
      return
    }
    set({
      selectedStageId: id,
      panelOpen: openPanel,
      // Memilih tahap berarti perjalanan sudah dimulai: kartu pembuka pergi.
      started: true,
      focusRequest: { target: id, nonce: state.focusRequest.nonce + 1 },
    })
  },

  showStage: (id) => {
    // Membuka panel tanpa toggle: dipakai tombol perayaan "Unduh naskah"
    // yang harus mendarat di panel tahap 8 walau panel itu sudah terbuka.
    set((state) => ({
      selectedStageId: id,
      panelOpen: true,
      started: true,
      readerOpen: false,
      printOpen: false,
      editorOpen: false,
      focusRequest: { target: id, nonce: state.focusRequest.nonce + 1 },
    }))
    replaceHash('')
  },

  closePanel: () => {
    // Menutup panel (termasuk tombol tutup) selalu memulangkan kamera.
    set((state) => ({
      panelOpen: false,
      focusRequest: { target: 'island', nonce: state.focusRequest.nonce + 1 },
    }))
  },

  startJourney: () => {
    const { data } = get()
    const current = currentStageIndex(data.completed)
    const stage = STAGES[current] ?? STAGES[0]
    set({ started: true })
    if (stage) get().selectStage(stage.id)
  },

  dismissOpening: () => set({ started: true }),

  completeStage: (id) => {
    const { data } = get()
    const stage = getStage(id)
    if (!canComplete(stage, data.project) || data.completed.includes(id)) return
    const completed = [...data.completed, id]
    set({
      data: { ...data, completed },
      justCompleted: id,
    })
    // Penyelesaian tahap disimpan seketika: progress tidak boleh hilang
    // hanya karena pengguna memuat ulang halaman sesaat setelahnya.
    saveNow(get, set)
    const nextIndex = currentStageIndex(completed)
    const next = STAGES[nextIndex]
    if (next) {
      window.setTimeout(() => get().selectStage(next.id), 900)
    }
  },

  setMode: (mode) => {
    set({ mode })
    try {
      localStorage.setItem('petanara-mode', mode)
    } catch {
      // Preferensi tampilan saja; mode tetap berlaku sesi ini.
    }
  },

  setTheme: (theme) => {
    try {
      localStorage.setItem('petanara-theme', theme)
    } catch {
      // Tema tetap berlaku untuk sesi ini walau penyimpanan preferensi gagal.
    }
    set({ theme })
  },

  setCompactLabels: (compactLabels) => {
    try {
      localStorage.setItem('petanara-compact-labels', compactLabels)
    } catch {
      // Preferensi tetap berlaku untuk sesi ini walau penyimpanan gagal.
    }
    set({ compactLabels })
  },

  setMotionMode: (motionMode) => {
    try {
      localStorage.setItem('petanara-motion', motionMode)
    } catch {
      // Preferensi tetap berlaku untuk sesi ini walau penyimpanan gagal.
    }
    set({ motionMode })
  },

  focusIsland: () => {
    set((state) => ({
      focusRequest: { target: 'island', nonce: state.focusRequest.nonce + 1 },
    }))
  },

  flushSave: async () => {
    // Ditunggu pemanggil buat/pindah buku agar isian terakhir buku
    // lama mendarat sebelum rak berganti buku aktif.
    if (saveTimer) await saveNow(get, set)
  },

  refreshBooks: async () => {
    const library = await repository.getLibrary()
    set({
      books: repository.summarizeLibrary(library),
      activeBookId: library.activeId,
    })
  },

  createBook: async () => {
    // Isian buku lama yang masih di debounce harus mendarat dulu.
    await get().flushSave()
    const { library, entry } = await repository.createLocalBook()
    set({
      data: entry.state,
      books: repository.summarizeLibrary(library),
      activeBookId: library.activeId,
      selectedStageId: 'dermaga-premis',
      panelOpen: false,
      editorOpen: false,
      editorEntryId: null,
      // Buku berganti: muat pertama editor membuka bab terakhir buku ini.
      editorWorkingEntry: null,
      readerOpen: false,
      printOpen: false,
      started: false,
      justCompleted: null,
      serialPhaseFocus: null,
      saveStatus: 'saved',
    })
    replaceHash('')
    get().focusIsland()
  },

  switchBook: async (id) => {
    if (id === get().activeBookId) return true
    await get().flushSave()
    const result = await repository.switchLocalBook(id)
    if (!result) return false
    const { library, entry } = result
    const current = currentStageIndex(entry.state.completed)
    const stage = STAGES[current] ?? STAGES[STAGES.length - 1]
    set({
      data: entry.state,
      books: repository.summarizeLibrary(library),
      activeBookId: library.activeId,
      selectedStageId: stage?.id ?? 'dermaga-premis',
      panelOpen: false,
      editorOpen: false,
      editorEntryId: null,
      // Buku berganti: muat pertama editor membuka bab terakhir buku ini.
      editorWorkingEntry: null,
      readerOpen: false,
      printOpen: false,
      started: entry.state.completed.length > 0,
      justCompleted: null,
      serialPhaseFocus: null,
      saveStatus: 'saved',
    })
    replaceHash('')
    recordRhythmSnapshot(get, set)
    get().focusIsland()
    return true
  },

  deleteBook: async (id) => {
    const library = await repository.deleteLocalBook(id)
    if (!library) return false
    set({
      books: repository.summarizeLibrary(library),
      activeBookId: library.activeId,
    })
    return true
  },

  setChapterStatus: (babId, status) => {
    get().updateOutlineChapter(babId, { status })
  },

  setChapterTargetKata: (babId, target) => {
    if (!Number.isFinite(target) || target < 1) return
    get().updateOutlineChapter(babId, { targetKata: Math.floor(target) })
  },

  setChapterRevisionCheck: (babId, itemId, checked) => {
    const chapter = get().data.project.outline.find((item) => item.id === babId)
    if (!chapter) return
    get().updateOutlineChapter(babId, {
      revisionChecks: { ...(chapter.revisionChecks ?? {}), [itemId]: checked },
    })
  },

  importData: async (state) => {
    // Impor menjadi buku baru di rak; buku yang sedang aktif tidak
    // ditimpa oleh berkas impor.
    await get().flushSave()
    const { library, entry } = await repository.importLocalBook(state)
    const current = currentStageIndex(entry.state.completed)
    const stage = STAGES[current] ?? STAGES[STAGES.length - 1]
    set({
      data: entry.state,
      books: repository.summarizeLibrary(library),
      activeBookId: library.activeId,
      selectedStageId: stage?.id ?? 'dermaga-premis',
      panelOpen: false,
      editorOpen: false,
      editorEntryId: null,
      // Buku berganti: muat pertama editor membuka bab terakhir buku ini.
      editorWorkingEntry: null,
      readerOpen: false,
      printOpen: false,
      started: entry.state.completed.length > 0,
      saveStatus: 'saved',
    })
    recordRhythmSnapshot(get, set)
    // Data yang baru diimpor persis sama dengan berkas sumbernya, jadi
    // berkas itu adalah cadangan yang berlaku saat ini.
    get().recordJsonExport()
  },

  applySyncedData: async (state, cloudProjectId) => {
    // Dokumen cloud menjadi buku lokal apa adanya dan tersimpan ke
    // IndexedDB, agar perangkat ini tetap bisa menulis offline.
    // Berbeda dari impor JSON: tidak mencatat ekspor dan tidak menutup
    // editor/panel yang sedang terbuka — sinkronisasi latar tidak boleh
    // merebut layar dari penulis yang sedang bekerja.
    const library = cloudProjectId
      ? await repository.saveSyncedState(state, cloudProjectId)
      : null
    if (!cloudProjectId) await repository.saveState(state)
    const current = currentStageIndex(state.completed)
    const stage = STAGES[current] ?? STAGES[STAGES.length - 1]
    set({
      data: state,
      ...(library
        ? {
            books: repository.summarizeLibrary(library),
            activeBookId: library.activeId,
          }
        : {}),
      selectedStageId: get().panelOpen
        ? get().selectedStageId
        : (stage?.id ?? 'dermaga-premis'),
      started: state.completed.length > 0 || get().started,
      saveStatus: 'saved',
    })
    recordRhythmSnapshot(get, set)
  },

  openSerialPhase: (phase) => {
    set({ serialPhaseFocus: phase })
    get().showStage('gerbang-terbit')
  },

  clearSerialPhaseFocus: () => set({ serialPhaseFocus: null }),

  setCover: (side, dataUrl) => {
    const covers = get().data.project.covers
    get().updateProject({ covers: { ...covers, [side]: dataUrl } })
  },

  openStoryGraph: () => {
    get().flushSave()
    set({
      storyGraphOpen: true,
      editorOpen: false,
      readerOpen: false,
      printOpen: false,
      panelOpen: false,
    })
    replaceHash('#peta-cerita')
  },

  closeStoryGraph: () => {
    get().flushSave()
    set({ storyGraphOpen: false })
    replaceHash('')
  },

  addGraphNode: (kind, name, position) => {
    const { graph, node } = addStoryNode(get().data.project.storyGraph, kind, name, position)
    if (!node) return null
    get().updateProject({ storyGraph: graph })
    return node.id
  },

  updateGraphNode: (id, patch) => {
    const project = get().data.project
    const node = project.storyGraph.nodes.find((n) => n.id === id)
    if (!node) return
    const graph = updateStoryNode(project.storyGraph, id, patch)
    // Ganti nama node tertaut ikut menyunting sumber tahap 2–3.
    let characters = project.characters
    let lokasi = project.lokasi
    if (patch.name !== undefined && node.sourceKey?.startsWith('karakter:')) {
      const charId = node.sourceKey.slice('karakter:'.length)
      characters = characters.map((c) => (c.id === charId ? { ...c, nama: patch.name! } : c))
    } else if (patch.name !== undefined && node.sourceKey?.startsWith('lokasi:')) {
      const index = Number(node.sourceKey.slice('lokasi:'.length))
      if (Number.isInteger(index) && index >= 0) {
        lokasi = [...lokasi]
        while (lokasi.length <= index) lokasi.push('')
        lokasi[index] = patch.name
      }
    }
    get().updateProject({ storyGraph: graph, characters, lokasi })
  },

  removeGraphNode: (id) => {
    get().updateProject({
      storyGraph: removeStoryNode(get().data.project.storyGraph, id),
    })
  },

  addGraphEdge: (from, to, kind, label) => {
    const { graph, edge } = addStoryEdge(get().data.project.storyGraph, from, to, kind, label)
    if (!edge) return null
    get().updateProject({ storyGraph: graph })
    return edge.id
  },

  updateGraphEdge: (id, patch) => {
    get().updateProject({
      storyGraph: updateStoryEdge(get().data.project.storyGraph, id, patch),
    })
  },

  removeGraphEdge: (id) => {
    get().updateProject({
      storyGraph: removeStoryEdge(get().data.project.storyGraph, id),
    })
  },

  tidyGraph: () => {
    // Satu updateProject untuk semua posisi: jalur simpan/sinkron yang
    // sama dengan seret manual, tanpa update per simpul.
    get().updateProject({
      storyGraph: tidyStoryGraph(get().data.project.storyGraph),
    })
  },

  addNaraReport: (report) => {
    get().updateProject({
      naraReports: appendNaraReport(get().data.project, report),
    })
  },

  decideNaraSuggestion: (reportId, suggestionId, status) => {
    const project = get().data.project
    const report = (project.naraReports ?? []).find((item) => item.id === reportId)
    const suggestion = report?.usulan.find((item) => item.id === suggestionId)
    if (!report || !suggestion || suggestion.status !== 'menunggu') {
      return 'Usulan ini sudah diputuskan.'
    }
    let graph = project.storyGraph
    let pesan = 'Usulan ditolak; tidak ada yang berubah.'
    if (status === 'diterima') {
      const applied = applyNaraSuggestion(graph, suggestion)
      graph = applied.graph
      pesan = applied.pesan
    }
    get().updateProject({
      storyGraph: graph,
      naraReports: (project.naraReports ?? []).map((item) =>
        item.id === reportId
          ? {
              ...item,
              usulan: item.usulan.map((entry) =>
                entry.id === suggestionId ? { ...entry, status } : entry,
              ),
            }
          : item,
      ),
    })
    return pesan
  },

  clearJustCompleted: () => set({ justCompleted: null }),
}))

/**
 * Apakah gerakan pulau aktif saat ini: gabungan pengaturan pengguna
 * (Otomatis/Selalu hidup/Mati) dan preferensi reduced-motion perangkat.
 */
export function useMotionEnabled(): boolean {
  const motionMode = useAppStore((state) => state.motionMode)
  const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  return resolveMotionEnabled(motionMode, prefersReduced)
}
