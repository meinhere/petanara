import { STAGES, stageState } from '../stage-wizard/stages'
import { useAppStore } from '../../lib/store'
import { CheckIcon, LockIcon, SparkIcon } from '../../components/icons'

export default function StageList2D() {
  const completed = useAppStore((state) => state.data.completed)
  const selectedStageId = useAppStore((state) => state.selectedStageId)
  const selectStage = useAppStore((state) => state.selectStage)

  return (
    <nav className="stage-list" aria-label="Daftar tahap penulisan (mode 2D)">
      <ol>
        {STAGES.map((stage, index) => {
          const state = stageState(completed, stage.id)
          const statusText =
            state === 'done' ? 'Selesai' : state === 'current' ? 'Tahap aktif' : 'Terkunci'
          return (
            <li key={stage.id}>
              <button
                type="button"
                className={`stage-list-item stage-list-${state}${
                  selectedStageId === stage.id ? ' stage-list-selected' : ''
                }`}
                aria-label={`Tahap ${index + 1} dari 8: ${stage.name}, ${statusText}`}
                aria-current={selectedStageId === stage.id ? 'true' : undefined}
                onClick={() => selectStage(stage.id)}
              >
                <span className="stage-list-icon" aria-hidden="true">
                  {state === 'done' ? (
                    <CheckIcon />
                  ) : state === 'current' ? (
                    <SparkIcon />
                  ) : (
                    <LockIcon />
                  )}
                </span>
                <span className="stage-list-text">
                  <span className="stage-list-name">{stage.name}</span>
                  <span className="stage-list-goal">{stage.goal}</span>
                </span>
                <span className="stage-list-status">{statusText}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
