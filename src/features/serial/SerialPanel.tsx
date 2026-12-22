import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../lib/store'
import {
  SERIAL_REVISION_ITEMS,
  serialModeActive,
  serialSummary,
  type SerialChapterSummary,
} from '../../lib/serial'
import {
  CHAPTER_STATUSES,
  CHAPTER_STATUS_LABELS,
  type ChapterStatus,
} from '../../lib/types'
import {
  currentStreak,
  dailyWords,
  jakartaDateKey,
} from '../../lib/rhythm'
import { CheckIcon, FlameIcon, PlusIcon } from '../../components/icons'

/**
 * Mode serial pascaterbit: sesudah 8/8 tahap, perjalanan tidak berhenti
 * di Gerbang Terbit. Tiap bab berikutnya berjalan dalam siklus
 * Scene → Draft → Revisi → Terbit dengan target kata dan checklist
 * revisi ringkasnya sendiri, menyatu dengan ritme menulis harian.
 */
export default function SerialPanel() {
  const data = useAppStore((state) => state.data)
  const snapshots = useAppStore((state) => state.snapshots)
  const dailyTarget = useAppStore((state) => state.dailyTarget)
  const addOutlineChapter = useAppStore((state) => state.addOutlineChapter)
  const openEditor = useAppStore((state) => state.openEditor)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const phaseFocus = useAppStore((state) => state.serialPhaseFocus)
  const clearSerialPhaseFocus = useAppStore(
    (state) => state.clearSerialPhaseFocus,
  )
  const listRef = useRef<HTMLOListElement>(null)

  // Klik penanda fase di pulau: bab pertama fase itu terbuka dan
  // digulir ke pandangan. Terbuka diturunkan saat render, bukan effect.
  const focusFirstId = phaseFocus
    ? (serialSummary(data.project).chapters.find(
        (item) => item.status === phaseFocus,
      )?.chapter.id ?? null)
    : null
  useEffect(() => {
    if (!focusFirstId) return
    listRef.current
      ?.querySelector(`[data-bab-id="${focusFirstId}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [focusFirstId])

  if (!serialModeActive(data.completed.length)) return null

  const summary = serialSummary(data.project)
  const todayKey = jakartaDateKey(new Date())
  const todayWords = dailyWords(snapshots, todayKey)
  const streak = currentStreak(snapshots, dailyTarget, todayKey)
  const next = summary.next

  return (
    <section className="serial-panel" aria-label="Mode serial pascaterbit">
      <h3 className="section-title">Mode serial — bab demi bab</h3>
      <p className="serial-intro">
        Perjalanan 8 tahapmu tuntas. Sekarang tiap bab berjalan dalam siklus
        Scene → Draft → Revisi → Terbit. Tandai bab yang sudah tayang di
        platform sebagai <strong>Terbit</strong>.
      </p>

      <div className="serial-summary">
        <p className="serial-summary-line" role="status">
          {summary.publishedChapters} dari {summary.totalChapters} bab terbit
          {next
            ? ` · berikutnya Bab ${next.bab}${next.chapter.judul.trim() ? ` — ${next.chapter.judul.trim()}` : ''} (${CHAPTER_STATUS_LABELS[next.status]})`
            : ' · semua bab sudah terbit'}
        </p>
        {next && (
          <div
            className="serial-progress"
            role="progressbar"
            aria-label={`Kata Bab ${next.bab}: ${next.wordCount} dari target ${next.targetKata}`}
            aria-valuenow={Math.min(next.wordCount, next.targetKata)}
            aria-valuemin={0}
            aria-valuemax={next.targetKata}
          >
            <span
              style={{
                width: `${Math.min(100, Math.round((next.wordCount / next.targetKata) * 100))}%`,
              }}
            />
          </div>
        )}
        {next && (
          <p className="serial-summary-meta">
            Bab {next.bab}: {next.wordCount.toLocaleString('id-ID')} dari{' '}
            {next.targetKata.toLocaleString('id-ID')} kata target
          </p>
        )}
        <p className="serial-summary-meta">
          <FlameIcon /> Hari ini {todayWords.toLocaleString('id-ID')} dari{' '}
          {dailyTarget.toLocaleString('id-ID')} kata target harian
          {streak > 0 ? ` · streak ${streak} hari` : ''}
        </p>
      </div>

      {phaseFocus && (
        <p className="serial-phase-focus" role="status">
          Menyorot fase {CHAPTER_STATUS_LABELS[phaseFocus]} —{' '}
          {summary.chapters.filter((item) => item.status === phaseFocus).length}{' '}
          bab.{' '}
          <button
            type="button"
            className="btn btn-ghost serial-phase-clear"
            onClick={clearSerialPhaseFocus}
          >
            Tampilkan semua
          </button>
        </p>
      )}
      <ol className="serial-list" ref={listRef}>
        {summary.chapters.map((item) => (
          <SerialChapterRow
            key={item.chapter.id}
            highlighted={phaseFocus !== null && item.status === phaseFocus}
            dimmed={phaseFocus !== null && item.status !== phaseFocus}
            item={item}
            expanded={expandedId === item.chapter.id || (expandedId === null && focusFirstId === item.chapter.id)}
            onToggle={() =>
              setExpandedId((current) =>
                current === item.chapter.id ? null : item.chapter.id,
              )
            }
            onOpenEditor={() => openEditor()}
          />
        ))}
      </ol>

      <button
        type="button"
        className="btn btn-secondary btn-block"
        onClick={() => {
          const id = addOutlineChapter()
          setExpandedId(id)
        }}
      >
        <PlusIcon /> Tambah bab berikutnya
      </button>
    </section>
  )
}

function SerialChapterRow({
  item,
  expanded,
  highlighted,
  dimmed,
  onToggle,
  onOpenEditor,
}: {
  item: SerialChapterSummary
  expanded: boolean
  highlighted: boolean
  dimmed: boolean
  onToggle: () => void
  onOpenEditor: () => void
}) {
  const setChapterStatus = useAppStore((state) => state.setChapterStatus)
  const setChapterTargetKata = useAppStore((state) => state.setChapterTargetKata)
  const setChapterRevisionCheck = useAppStore(
    (state) => state.setChapterRevisionCheck,
  )
  const { chapter, bab, status } = item
  const title = chapter.judul.trim() || 'Tanpa judul'

  return (
    <li
      data-bab-id={chapter.id}
      className={`serial-chapter serial-chapter-${status}${highlighted ? ' serial-chapter-highlight' : ''}${dimmed ? ' serial-chapter-dimmed' : ''}`}
    >
      <div className="serial-chapter-head">
        <button
          type="button"
          className="serial-chapter-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <span className="serial-chapter-title">
            Bab {bab} — {title}
            {status === 'terbit' && <CheckIcon />}
          </span>
          <span className="serial-chapter-meta">
            {item.wordCount.toLocaleString('id-ID')}/
            {item.targetKata.toLocaleString('id-ID')} kata · {item.sceneCount}{' '}
            scene · revisi {item.revisionChecked}/{item.revisionTotal}
          </span>
        </button>
        <span className={`serial-status-badge serial-status-${status}`}>
          {CHAPTER_STATUS_LABELS[status]}
        </span>
      </div>

      {expanded && (
        <div className="serial-chapter-body">
          <div
            className="serial-status-steps"
            role="group"
            aria-label={`Status Bab ${bab}`}
          >
            {CHAPTER_STATUSES.map((step) => (
              <button
                key={step}
                type="button"
                className={`btn serial-status-btn${step === status ? ' serial-status-btn-active' : ''}`}
                aria-pressed={step === status}
                onClick={() => setChapterStatus(chapter.id, step as ChapterStatus)}
              >
                {CHAPTER_STATUS_LABELS[step]}
              </button>
            ))}
          </div>
          <div className="field">
            <label htmlFor={`target-bab-${chapter.id}`}>
              Target kata Bab {bab}
            </label>
            <input
              id={`target-bab-${chapter.id}`}
              className="input"
              type="number"
              min={1}
              step={50}
              value={item.targetKata}
              onChange={(event) =>
                setChapterTargetKata(chapter.id, Number(event.target.value))
              }
            />
          </div>
          <fieldset className="serial-revision">
            <legend>Checklist revisi Bab {bab}</legend>
            {SERIAL_REVISION_ITEMS.map((revisionItem) => (
              <label key={revisionItem.id} className="serial-revision-item">
                <input
                  type="checkbox"
                  checked={chapter.revisionChecks?.[revisionItem.id] === true}
                  onChange={(event) =>
                    setChapterRevisionCheck(
                      chapter.id,
                      revisionItem.id,
                      event.target.checked,
                    )
                  }
                />
                <span>{revisionItem.label}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="btn btn-ghost" onClick={onOpenEditor}>
            Buka di editor naskah
          </button>
        </div>
      )}
    </li>
  )
}
