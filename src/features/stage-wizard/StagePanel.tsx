import { useEffect, useRef } from 'react'
import {
  canComplete,
  getStage,
  missingRequirements,
  stageIndex,
  stageState,
  STAGES,
  unlockRequirement,
} from './stages'
import { useAppStore } from '../../lib/store'
import MentorCard from '../mentor/MentorCard'
import SerialPanel from '../serial/SerialPanel'
import {
  StageEightFields,
  StageFiveFields,
  StageFourFields,
  StageSevenFields,
  StageSixFields,
  StageThreeFields,
} from './StageFields'
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  LockIcon,
} from '../../components/icons'

const GENRES = [
  'Fantasi',
  'Fiksi ilmiah',
  'Misteri & thriller',
  'Romansa',
  'Horor',
  'Petualangan',
  'Drama & slice of life',
  'Lainnya',
]

function StageOneFields() {
  const project = useAppStore((state) => state.data.project)
  const updateProject = useAppStore((state) => state.updateProject)
  return (
    <div className="field-stack">
      <div className="field">
        <label htmlFor="genre">Genre</label>
        <select
          id="genre"
          className="input"
          value={project.genre}
          onChange={(event) => updateProject({ genre: event.target.value })}
        >
          <option value="">Pilih genre…</option>
          {GENRES.map((genre) => (
            <option key={genre} value={genre}>
              {genre}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="logline">
          Logline <span className="field-hint">satu kalimat: siapa, ingin apa, dihalangi apa, taruhannya apa</span>
        </label>
        <textarea
          id="logline"
          className="input"
          rows={3}
          value={project.logline}
          onChange={(event) => updateProject({ logline: event.target.value })}
          placeholder="Contoh: Seorang penjaga mercusuar muda harus menyalakan api terakhir sebelum armada bayangan tiba, tetapi api itu hanya menyala bila ia mengorbankan ingatan tentang ibunya."
        />
      </div>
      <div className="field">
        <label htmlFor="tema">Tema</label>
        <input
          id="tema"
          className="input"
          type="text"
          value={project.tema}
          onChange={(event) => updateProject({ tema: event.target.value })}
          placeholder="Contoh: keberanian melepaskan masa lalu"
        />
      </div>
      <div className="field">
        <label htmlFor="target-pembaca">Target pembaca</label>
        <input
          id="target-pembaca"
          className="input"
          type="text"
          value={project.targetPembaca}
          onChange={(event) => updateProject({ targetPembaca: event.target.value })}
          placeholder="Contoh: pembaca fantasi remaja 15–25 tahun"
        />
      </div>
    </div>
  )
}

function StageTwoFields() {
  const project = useAppStore((state) => state.data.project)
  const updateProject = useAppStore((state) => state.updateProject)

  const setLocation = (index: number, value: string) => {
    const lokasi = [...project.lokasi]
    lokasi[index] = value
    updateProject({ lokasi })
  }

  return (
    <div className="field-stack">
      <div className="field">
        <label htmlFor="aturan-dunia">
          Aturan dunia <span className="field-hint">apa yang boleh, apa yang dilarang, dan apa harganya</span>
        </label>
        <textarea
          id="aturan-dunia"
          className="input"
          rows={3}
          value={project.aturanDunia}
          onChange={(event) => updateProject({ aturanDunia: event.target.value })}
          placeholder="Contoh: Setiap mantra menghapus satu ingatan pemakainya; api mercusuar hanya menyala dengan ingatan yang paling berharga."
        />
      </div>
      {[0, 1, 2].map((index) => (
        <div className="field" key={index}>
          <label htmlFor={`lokasi-${index}`}>
            Lokasi penting {index + 1}
            {index === 2 ? <span className="field-hint">bonus</span> : null}
          </label>
          <input
            id={`lokasi-${index}`}
            className="input"
            type="text"
            value={project.lokasi[index] ?? ''}
            onChange={(event) => setLocation(index, event.target.value)}
            placeholder={
              index === 0
                ? 'Contoh: Mercusuar Terakhir di Dermaga Selatan'
                : index === 1
                  ? 'Contoh: Kota Garam yang tenggelam separuh'
                  : 'Contoh: Hutan Kabut di utara pulau'
            }
          />
        </div>
      ))}
    </div>
  )
}

export default function StagePanel() {
  const selectedStageId = useAppStore((state) => state.selectedStageId)
  const panelOpen = useAppStore((state) => state.panelOpen)
  const closePanel = useAppStore((state) => state.closePanel)
  const selectStage = useAppStore((state) => state.selectStage)
  const data = useAppStore((state) => state.data)
  const completeStage = useAppStore((state) => state.completeStage)
  const justCompleted = useAppStore((state) => state.justCompleted)
  const clearJustCompleted = useAppStore((state) => state.clearJustCompleted)
  const saveStatus = useAppStore((state) => state.saveStatus)
  const savedAt = useAppStore((state) => state.savedAt)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const stage = getStage(selectedStageId)
  const index = stageIndex(selectedStageId)
  const state = stageState(data.completed, selectedStageId)
  const missing = missingRequirements(stage, data.project)
  const ready = canComplete(stage, data.project)
  const prevStage = STAGES[index - 1]
  const nextStage = STAGES[index + 1]
  const prevLocked = prevStage
    ? stageState(data.completed, prevStage.id) === 'locked'
    : false
  const nextLocked = nextStage
    ? stageState(data.completed, nextStage.id) === 'locked'
    : false

  useEffect(() => {
    if (panelOpen) headingRef.current?.focus()
  }, [panelOpen, selectedStageId])

  useEffect(() => {
    if (!justCompleted) return
    const timer = setTimeout(clearJustCompleted, 1400)
    return () => clearTimeout(timer)
  }, [justCompleted, clearJustCompleted])

  if (!panelOpen) return null

  return (
    <aside className="stage-panel" aria-label={`Panel tahap ${stage.name}`}>
      <div className="stage-panel-head">
        <div>
          <p className="stage-kicker">
            Tahap {index + 1} dari 8 ·{' '}
            {state === 'done' ? 'Selesai' : state === 'current' ? 'Tahap aktif' : 'Terkunci'}
          </p>
          <h2 ref={headingRef} tabIndex={-1} className="stage-title">
            {stage.name}
          </h2>
        </div>
        <button type="button" className="icon-btn" onClick={closePanel} aria-label="Tutup panel tahap">
          <CloseIcon />
        </button>
      </div>

      <div className="stage-panel-body">
        <p className="stage-goal">{stage.goal}</p>

        {state === 'locked' && (
          <div className="locked-note" role="note">
            <LockIcon />
            <p>{unlockRequirement(data.completed, stage.id)}</p>
          </div>
        )}

        {stage.playable && state !== 'locked' ? (
          <>
            <ol className="question-list">
              {stage.questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ol>

            {stage.id === 'dermaga-premis' ? (
              <StageOneFields />
            ) : stage.id === 'gunung-dunia' ? (
              <StageTwoFields />
            ) : stage.id === 'kota-karakter' ? (
              <StageThreeFields />
            ) : stage.id === 'menara-plot' ? (
              <StageFourFields />
            ) : stage.id === 'hutan-scene' ? (
              <StageFiveFields />
            ) : stage.id === 'cermin-revisi' ? (
              <StageSevenFields />
            ) : stage.id === 'gerbang-terbit' ? (
              <>
                <StageEightFields />
                <SerialPanel />
              </>
            ) : (
              <StageSixFields />
            )}

            <details className="example-box">
              <summary>Lihat contoh isian</summary>
              <p>{stage.example}</p>
            </details>

            <section aria-label="Checklist penyelesaian">
              <h3 className="section-title">Checklist penyelesaian</h3>
              <ul className="checklist">
                {stage.checklist.map((item) => {
                  const done = item.test(data.project)
                  return (
                    <li key={item.id} className={done ? 'check-done' : ''}>
                      <span className="check-box" aria-hidden="true">
                        {done ? <CheckIcon /> : null}
                      </span>
                      <span>{item.label}</span>
                    </li>
                  )
                })}
              </ul>
            </section>

            <MentorCard stageId={stage.id} />
          </>
        ) : (
          <>
            <ol className="question-list">
              {stage.questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ol>
            <details className="example-box">
              <summary>Lihat contoh isian</summary>
              <p>{stage.example}</p>
            </details>
            <p className="preview-note">
              {stage.completionRule}{' '}
              {state === 'current'
                ? 'Tahap ini terbuka — formulirnya menyusul pada irisan berikutnya. Mentor di bawah sudah bisa kamu pakai.'
                : 'Formulir tahap ini menyusul pada irisan berikutnya.'}
            </p>
            <MentorCard stageId={stage.id} />
          </>
        )}
      </div>

      <div className="stage-panel-foot">
        <p className="save-status" role="status">
          {saveStatus === 'saving'
            ? 'Menyimpan…'
            : saveStatus === 'error'
              ? 'Penyimpanan gagal — ekspor JSON agar pekerjaanmu aman.'
              : saveStatus === 'saved'
                ? `Tersimpan${savedAt ? ` ${savedAt}` : ''} — aman untuk dimuat ulang`
                : 'Isian tersimpan otomatis di perangkat ini'}
        </p>
        {stage.playable && state === 'current' && (
          <>
            {!ready && (
              <p className="field-error">
                Belum bisa diselesaikan: lengkapi dulu {missing.join('; ')}.
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={!ready}
              onClick={() => completeStage(stage.id)}
            >
              {nextStage
                ? `Selesaikan & lanjut ke ${nextStage.name}`
                : 'Selesaikan tahap ini'}
            </button>
          </>
        )}
        {state === 'done' && (
          <p className="done-note">
            <CheckIcon /> Tahap ini selesai. Kamu boleh tetap mengubah isiannya kapan pun.
          </p>
        )}
        <nav className="stage-nav" aria-label="Navigasi antar-tahap">
          <button
            type="button"
            className="btn btn-secondary stage-nav-btn"
            disabled={!prevStage}
            aria-label={
              prevStage
                ? `Ke tahap sebelumnya: ${prevStage.name}${prevLocked ? ' (terkunci)' : ''}`
                : undefined
            }
            onClick={() => prevStage && selectStage(prevStage.id)}
          >
            <ChevronLeftIcon />
            <span className="stage-nav-text">
              <span className="stage-nav-label">Tahap sebelumnya</span>
              <span className="stage-nav-name">
                {prevStage ? prevStage.name : 'Awal perjalanan'}
                {prevLocked ? <LockIcon className="icon stage-nav-lock" /> : null}
              </span>
            </span>
          </button>
          <button
            type="button"
            className="btn btn-secondary stage-nav-btn stage-nav-next"
            disabled={!nextStage}
            aria-label={
              nextStage
                ? `Ke tahap sesudahnya: ${nextStage.name}${nextLocked ? ' (terkunci)' : ''}`
                : undefined
            }
            onClick={() => nextStage && selectStage(nextStage.id)}
          >
            <span className="stage-nav-text">
              <span className="stage-nav-label">Tahap sesudahnya</span>
              <span className="stage-nav-name">
                {nextLocked ? <LockIcon className="icon stage-nav-lock" /> : null}
                {nextStage ? nextStage.name : 'Akhir perjalanan'}
              </span>
            </span>
            <ChevronRightIcon />
          </button>
        </nav>
      </div>

      {justCompleted === stage.id && (
        <div className="stamp" aria-hidden="true">
          SELESAI
        </div>
      )}
    </aside>
  )
}
