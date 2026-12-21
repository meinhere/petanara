import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import IslandScene, { type LabelRefs } from './IslandScene'
import { ISLAND_CAMERA } from './terrain'
import { STAGES, stageState } from '../stage-wizard/stages'
import { useAppStore } from '../../lib/store'
import { LockIcon, CheckIcon, SparkIcon } from '../../components/icons'

/** Menulis statistik render terakhir ke window untuk pemeriksaan performa. */
function PerfProbe() {
  const frame = useRef(0)
  useFrame(({ gl }) => {
    frame.current += 1
    if (frame.current % 90 === 0) {
      const target = window as unknown as { __petanaraInfo?: object }
      target.__petanaraInfo = {
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
      }
    }
  })
  return null
}

function stateText(state: 'done' | 'current' | 'locked', index: number): string {
  if (state === 'done') return 'Selesai'
  if (state === 'current') return index === 0 ? 'Mulai di sini' : 'Tahap aktif'
  return 'Terkunci'
}

export default function JourneyMap() {
  const completed = useAppStore((state) => state.data.completed)
  const selectedStageId = useAppStore((state) => state.selectedStageId)
  const selectStage = useAppStore((state) => state.selectStage)
  const closePanel = useAppStore((state) => state.closePanel)
  const focusIsland = useAppStore((state) => state.focusIsland)
  const labelRefs: LabelRefs = useRef(new Map())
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
        <IslandScene labelRefs={labelRefs} />
        <PerfProbe />
      </Canvas>

      <div className="label-layer" aria-label="Peta tahap penulisan">
        {STAGES.map((stage, index) => {
          const state = stageState(completed, stage.id)
          const label = stateText(state, index)
          return (
            <button
              key={stage.id}
              type="button"
              ref={(el) => {
                if (el) labelRefs.current.set(stage.id, el)
                else labelRefs.current.delete(stage.id)
              }}
              className={`map-label map-label-${state}${
                selectedStageId === stage.id ? ' map-label-selected' : ''
              }`}
              aria-label={`Tahap ${index + 1} dari 8: ${stage.name}, ${label}`}
              onClick={() => selectStage(stage.id)}
            >
              <span className="map-label-name">{stage.name}</span>
              <span className="map-label-state">
                {state === 'done' ? (
                  <CheckIcon />
                ) : state === 'current' ? (
                  <SparkIcon />
                ) : (
                  <LockIcon />
                )}
                {label}
              </span>
            </button>
          )
        })}
      </div>

      <button type="button" className="btn btn-secondary map-home" onClick={focusIsland}>
        Lihat seluruh pulau
      </button>
    </div>
  )
}
