import { create } from 'zustand'
import { createEmptyState, type ProjectData, type ProjectState, type StageId } from './types'
import { useMediaQuery } from './useMediaQuery'
import * as repository from './repository'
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

interface FocusRequest {
  target: StageId | 'island'
  nonce: number
}

interface AppStore {
  data: ProjectState
  loaded: boolean
  loadError: string | null
  saveStatus: SaveStatus
  savedAt: string | null
  selectedStageId: StageId
  panelOpen: boolean
  started: boolean
  mode: ViewMode
  theme: Theme
  compactLabels: CompactLabelsMode
  motionMode: MotionMode
  focusRequest: FocusRequest
  justCompleted: StageId | null

  load: () => Promise<void>
  updateProject: (patch: Partial<ProjectData>) => void
  selectStage: (id: StageId, openPanel?: boolean) => void
  closePanel: () => void
  startJourney: () => void
  dismissOpening: () => void
  completeStage: (id: StageId) => void
  setMode: (mode: ViewMode) => void
  setTheme: (theme: Theme) => void
  setCompactLabels: (mode: CompactLabelsMode) => void
  setMotionMode: (mode: MotionMode) => void
  focusIsland: () => void
  flushSave: () => void
  resetDemo: () => Promise<void>
  importData: (state: ProjectState) => Promise<void>
  clearJustCompleted: () => void
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

function saveNow(get: () => AppStore, set: (partial: Partial<AppStore>) => void) {
  if (saveTimer) clearTimeout(saveTimer)
  set({ saveStatus: 'saving' })
  const snapshot: ProjectState = {
    ...get().data,
    updatedAt: new Date().toISOString(),
  }
  repository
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
    const value = localStorage.getItem('petanara-motion')
    return value === 'on' || value === 'off' ? value : 'auto'
  } catch {
    return 'auto'
  }
}

export const useAppStore = create<AppStore>((set, get) => ({
  data: createEmptyState(),
  loaded: false,
  loadError: null,
  saveStatus: 'idle',
  savedAt: null,
  selectedStageId: 'dermaga-premis',
  panelOpen: false,
  started: false,
  mode: '3d',
  theme: initialTheme(),
  compactLabels: initialCompactLabels(),
  motionMode: initialMotionMode(),
  focusRequest: { target: 'island', nonce: 0 },
  justCompleted: null,

  load: async () => {
    try {
      const data = await repository.getState()
      const current = currentStageIndex(data.completed)
      const currentStage = STAGES[current] ?? STAGES[STAGES.length - 1]
      set({
        data,
        loaded: true,
        selectedStageId: currentStage?.id ?? 'dermaga-premis',
        started: data.completed.length > 0,
      })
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
  },

  selectStage: (id, openPanel = true) => {
    set((state) => ({
      selectedStageId: id,
      panelOpen: openPanel,
      focusRequest: { target: id, nonce: state.focusRequest.nonce + 1 },
    }))
  },

  closePanel: () => set({ panelOpen: false }),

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

  setMode: (mode) => set({ mode }),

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

  flushSave: () => {
    if (saveTimer) saveNow(get, set)
  },

  resetDemo: async () => {
    const fresh = await repository.resetState()
    set({
      data: fresh,
      selectedStageId: 'dermaga-premis',
      panelOpen: false,
      started: false,
      justCompleted: null,
      saveStatus: 'saved',
    })
    get().focusIsland()
  },

  importData: async (state) => {
    await repository.saveState(state)
    const current = currentStageIndex(state.completed)
    const stage = STAGES[current] ?? STAGES[STAGES.length - 1]
    set({
      data: state,
      selectedStageId: stage?.id ?? 'dermaga-premis',
      panelOpen: false,
      started: state.completed.length > 0,
      saveStatus: 'saved',
    })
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
