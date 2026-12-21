import {
  resolveMotionEnabled,
  useAppStore,
  type CompactLabelsMode,
  type MotionMode,
} from '../lib/store'
import { useMediaQuery } from '../lib/useMediaQuery'

const MOTION_OPTIONS: { value: MotionMode; label: string; hint: string }[] = [
  { value: 'auto', label: 'Otomatis', hint: 'Ikuti pengaturan perangkat' },
  { value: 'on', label: 'Selalu hidup', hint: 'Pulau selalu bergerak' },
  { value: 'off', label: 'Mati', hint: 'Pulau diam total' },
]

const COMPACT_OPTIONS: { value: CompactLabelsMode; label: string }[] = [
  { value: 'auto', label: 'Otomatis' },
  { value: 'on', label: 'Pin ringkas' },
  { value: 'off', label: 'Label penuh' },
]

/** Kelompok pilihan Gerakan pulau (dipakai dropdown Menu & menu HP). */
export function MotionOptions() {
  const motionMode = useAppStore((state) => state.motionMode)
  const setMotionMode = useAppStore((state) => state.setMotionMode)
  const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const effective = resolveMotionEnabled(motionMode, prefersReduced)
  return (
    <div className="settings-group" role="group" aria-label="Gerakan pulau">
      <p className="settings-title">Gerakan pulau</p>
      <div className="segmented">
        {MOTION_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`segmented-btn${motionMode === option.value ? ' segmented-active' : ''}`}
            aria-pressed={motionMode === option.value}
            title={option.hint}
            onClick={() => setMotionMode(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="settings-effective" role="status">
        Keadaan efektif: {effective ? 'pulau bergerak' : 'pulau diam'}
        {motionMode === 'auto' && prefersReduced
          ? ' (perangkat meminta kurangi gerakan)'
          : ''}
      </p>
    </div>
  )
}

/** Kelompok pilihan Label ringkas (dipakai dropdown Menu & menu HP). */
export function CompactLabelOptions() {
  const compactLabels = useAppStore((state) => state.compactLabels)
  const setCompactLabels = useAppStore((state) => state.setCompactLabels)
  return (
    <div className="settings-group" role="group" aria-label="Label peta">
      <p className="settings-title">Label peta</p>
      <div className="segmented">
        {COMPACT_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`segmented-btn${compactLabels === option.value ? ' segmented-active' : ''}`}
            aria-pressed={compactLabels === option.value}
            onClick={() => setCompactLabels(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
