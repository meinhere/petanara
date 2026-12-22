import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import IslandScene, { type LabelRefs, type SerialLabelRefs } from './IslandScene'
import { ISLAND_CAMERA } from './terrain'
import { STAGES, stageState, type Stage } from '../stage-wizard/stages'
import { useAppStore } from '../../lib/store'
import { useMediaQuery } from '../../lib/useMediaQuery'
import {
  CHAPTER_STATUSES,
  CHAPTER_STATUS_LABELS,
  type StageState,
} from '../../lib/types'
import {
  nextChapterLabel,
  serialModeActive,
  serialPhaseCounts,
  serialSummary,
} from '../../lib/serial'
import { LockIcon, CheckIcon, SparkIcon } from '../../components/icons'

/** Menulis statistik render terakhir ke window untuk pemeriksaan performa. */
function PerfProbe() {
  const frame = useRef(0)
  useFrame(({ gl }) => {
    frame.current += 1
    if (frame.current === 5 || frame.current % 60 === 0) {
      const target = window as unknown as { __petanaraInfo?: object }
      target.__petanaraInfo = {
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
      }
    }
  })
  return null
}

function stateText(state: StageState, index: number): string {
  if (state === 'done') return 'Selesai'
  if (state === 'current') return index === 0 ? 'Mulai di sini' : 'Tahap aktif'
  return 'Terkunci'
}

function StateIcon({ state }: { state: StageState }) {
  if (state === 'done') return <CheckIcon />
  if (state === 'current') return <SparkIcon />
  return <LockIcon />
}

/** Nama pendek chip: kata terakhir nama tahap (Premis, Dunia, Plot, …). */
function shortName(stage: Stage): string {
  const words = stage.name.split(' ')
  return words[words.length - 1] ?? stage.name
}

/**
 * Strip chip tahap khusus HP: navigasi jempol yang selalu terbaca walau
 * label 3D sedang declutter. Ketuk chip = pilih tahap + kamera terbang.
 * Disembunyikan saat panel tahap terbuka agar tidak bertumpuk bottom sheet.
 */
function StageChips() {
  const completed = useAppStore((state) => state.data.completed)
  const selectedStageId = useAppStore((state) => state.selectedStageId)
  const panelOpen = useAppStore((state) => state.panelOpen)
  const selectStage = useAppStore((state) => state.selectStage)
  if (panelOpen) return null
  return (
    <nav className="stage-chips" aria-label="Daftar tahap penulisan">
      {STAGES.map((stage, index) => {
        const state = stageState(completed, stage.id)
        const label = stateText(state, index)
        return (
          <button
            key={stage.id}
            type="button"
            className={`stage-chip stage-chip-${state}${
              selectedStageId === stage.id ? ' stage-chip-selected' : ''
            }`}
            aria-label={`Tahap ${index + 1} dari 8: ${stage.name}, ${label}`}
            aria-current={state === 'current' ? 'step' : undefined}
            onClick={() => selectStage(stage.id)}
          >
            <span className="stage-chip-badge" aria-hidden="true">
              {index + 1}
            </span>
            <span className="stage-chip-name">{shortName(stage)}</span>
            <StateIcon state={state} />
          </button>
        )
      })}
    </nav>
  )
}

export default function JourneyMap() {
  const completed = useAppStore((state) => state.data.completed)
  const selectedStageId = useAppStore((state) => state.selectedStageId)
  const selectStage = useAppStore((state) => state.selectStage)
  const closePanel = useAppStore((state) => state.closePanel)
  const focusIsland = useAppStore((state) => state.focusIsland)
  const compactLabels = useAppStore((state) => state.compactLabels)
  const narrow = useMediaQuery('(max-width: 639px)')
  // Pin ringkas: otomatis di layar sempit, atau dipaksa lewat pengaturan.
  const compact = compactLabels === 'on' || (compactLabels === 'auto' && narrow)
  const labelRefs: LabelRefs = useRef(new Map())
  const serialLabelRefs: SerialLabelRefs = useRef(new Map())
  const project = useAppStore((state) => state.data.project)
  const openSerialPhase = useAppStore((state) => state.openSerialPhase)
  const serialActive = serialModeActive(completed.length)
  const phaseCounts = serialPhaseCounts(project)
  const nextLabel = nextChapterLabel(project)
  const nextStatus = serialSummary(project).next?.status ?? null
  const [frameloop, setFrameloop] = useState<'always' | 'never'>('always')

  useEffect(() => {
    const onVisibility = () => {
      setFrameloop(document.hidden ? 'never' : 'always')
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  return (
    <div className="map-shell">
      <Canvas
        dpr={[1, 2]}
        frameloop={frameloop}
        camera={{ fov: 42, near: 0.1, far: 320, position: ISLAND_CAMERA }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={() => {
          closePanel()
          focusIsland()
        }}
      >
        <IslandScene labelRefs={labelRefs} serialLabelRefs={serialLabelRefs} />
        <PerfProbe />
      </Canvas>

      <div className="label-layer" aria-label="Peta tahap penulisan">
        {STAGES.map((stage, index) => {
          const state = stageState(completed, stage.id)
          const label = stateText(state, index)
          const selected = selectedStageId === stage.id
          // Di mode pin hanya tahap aktif/terpilih yang berlabel teks penuh;
          // tahap lain cukup medali nomor agar peta HP tidak sesak.
          const pin = compact && state !== 'current' && !selected
          return (
            <button
              key={stage.id}
              type="button"
              ref={(el) => {
                if (el) labelRefs.current.set(stage.id, el)
                else labelRefs.current.delete(stage.id)
              }}
              className={`map-label map-label-${state}${selected ? ' map-label-selected' : ''}${
                pin ? ' map-label-pin' : ''
              }`}
              aria-label={`Tahap ${index + 1} dari 8: ${stage.name}, ${label}`}
              onClick={() => selectStage(stage.id)}
            >
              {pin ? (
                <span className="map-pin-badge" aria-hidden="true">
                  <span className="map-pin-number">{index + 1}</span>
                  <StateIcon state={state} />
                </span>
              ) : (
                <>
                  <span className="map-label-name">{stage.name}</span>
                  <span className="map-label-state">
                    <StateIcon state={state} />
                    {label}
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>

      {serialActive && (
        <div className="label-layer serial-label-layer" aria-label="Fase serial pascaterbit">
          {CHAPTER_STATUSES.map((phase) => (
            <button
              key={phase}
              type="button"
              ref={(el) => {
                if (el) serialLabelRefs.current.set(phase, el)
                else serialLabelRefs.current.delete(phase)
              }}
              className={`serial-map-label serial-map-label-${phase}${phase === nextStatus ? ' serial-map-label-next' : ''}`}
              aria-label={`Fase ${CHAPTER_STATUS_LABELS[phase]}, ${phaseCounts[phase]} bab${phase === nextStatus && nextLabel ? `, berikutnya ${nextLabel}` : ''}`}
              onClick={() => openSerialPhase(phase)}
            >
              <span className="map-label-name">{CHAPTER_STATUS_LABELS[phase]}</span>
              <span className="map-label-state">
                {phaseCounts[phase]} bab
                {phase === nextStatus && nextLabel ? ` · ${nextLabel}` : ''}
              </span>
            </button>
          ))}
        </div>
      )}

      <button type="button" className="btn btn-secondary map-home" onClick={focusIsland}>
        Lihat seluruh pulau
      </button>

      <StageChips />
    </div>
  )
}
