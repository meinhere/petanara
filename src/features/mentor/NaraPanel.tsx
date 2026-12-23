import { useId, useRef, useState } from 'react'
import { useAppStore } from '../../lib/store'
import { useSyncStore } from '../../lib/sync/store'
import type { NaraActionId, NaraReport, StageId } from '../../lib/types'
import {
  buildEditorRequest,
  buildStageRequest,
  NARA_DAILY_CREDITS,
  NARA_EDITOR_ACTIONS,
  NARA_FREE_ASK,
  NARA_STAGE_ACTIONS,
  type NaraActionDef,
} from '../../lib/nara'
import { callNara, naraConfigured, NaraClientError } from '../../lib/naraClient'
import { getStage } from '../stage-wizard/stages'
import { MENTOR_NAME, MENTOR_QUOTES } from './prompts'
import MentorCard from './MentorCard'
import { CheckIcon, CloseIcon, FeatherIcon } from '../../components/icons'

/**
 * Panel Nara in-app (pendekatan C): aksi terstruktur sadar konteks +
 * tanya bebas pelengkap. Nara tidak pernah menulis naskah; usulan
 * fakta tampil sebagai kartu Terima/Tolak. Keadaan belum login /
 * belum dikonfigurasi / kuota habis selalu jujur dan salin-prompt
 * lama tetap tersedia sebagai jalan keluar.
 */

interface NaraPanelProps {
  /** Konteks tahap (panel tahap) — salah satu dari stageId/editor wajib ada. */
  stageId?: StageId
  /** Konteks editor: label + judul + teks bab/scene aktif. */
  editor?: { label: string; judul: string; teks: string }
  /** Kredit terkendali dari NaraDock agar lencana ikon ikut tampil. */
  kredit?: number | null
  onKreditChange?: (kredit: number) => void
  /** Bila ada, tombol tutup drawer tampil di kepala panel. */
  onClose?: () => void
}

const SEVERITY_LABELS: Record<string, string> = {
  tinggi: 'Prioritas tinggi',
  sedang: 'Prioritas sedang',
  rendah: 'Prioritas rendah',
}

function ReportCard({ report, disabled = false }: { report: NaraReport; disabled?: boolean }) {
  const decide = useAppStore((state) => state.decideNaraSuggestion)
  const [pesan, setPesan] = useState<string | null>(null)
  return (
    <article className="nara-report" aria-label={`Laporan Nara: ${report.konteks}`}>
      <header className="nara-report-head">
        <strong>{report.konteks}</strong>
        <span className="nara-report-meta">
          {new Date(report.waktu).toLocaleString('id-ID', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
          {report.penyedia ? ` · ${report.penyedia}` : ''}
        </span>
      </header>
      <p className="nara-report-summary">{report.ringkasan}</p>
      {report.temuan.length > 0 && (
        <ul className="nara-findings">
          {report.temuan.map((temuan, index) => (
            <li key={index} className={`nara-finding nara-finding-${temuan.keparahan}`}>
              <span className="nara-finding-head">
                {temuan.kategori} · {SEVERITY_LABELS[temuan.keparahan]}
              </span>
              {temuan.bukti && <span className="nara-finding-bukti">“{temuan.bukti}”</span>}
              <span>{temuan.saran}</span>
            </li>
          ))}
        </ul>
      )}
      {report.pertanyaan.length > 0 && (
        <div className="nara-questions">
          <strong>Pertanyaan untukmu</strong>
          <ol>
            {report.pertanyaan.map((pertanyaan, index) => (
              <li key={index}>{pertanyaan}</li>
            ))}
          </ol>
        </div>
      )}
      {report.usulan.length > 0 && (
        <div className="nara-suggestions">
          <strong>Usulan fakta — kamu yang memutuskan</strong>
          {report.usulan.map((usulan) => (
            <div key={usulan.id} className="nara-suggestion">
              <p>{usulan.isi}</p>
              {usulan.status === 'menunggu' ? (
                <div className="nara-suggestion-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    disabled={disabled}
                    onClick={() => setPesan(decide(report.id, usulan.id, 'diterima'))}
                  >
                    <CheckIcon /> Terima
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    disabled={disabled}
                    onClick={() => setPesan(decide(report.id, usulan.id, 'ditolak'))}
                  >
                    Tolak
                  </button>
                </div>
              ) : (
                <span className="nara-suggestion-status">
                  {usulan.status === 'diterima' ? 'Diterima — masuk Peta Cerita' : 'Ditolak'}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
      {pesan && (
        <p className="nara-report-pesan" role="status">
          {pesan}
        </p>
      )}
    </article>
  )
}

export default function NaraPanel({ stageId, editor, kredit: kreditProp, onKreditChange, onClose }: NaraPanelProps) {
  const data = useAppStore((state) => state.data)
  const addNaraReport = useAppStore((state) => state.addNaraReport)
  const syncStatus = useSyncStore((state) => state.status)
  const user = useSyncStore((state) => state.user)
  const [busyAction, setBusyAction] = useState<NaraActionId | null>(null)
  // Penjaga sinkron: state busyAction belum tentu ter-render saat
  // klik kedua yang sangat cepat masuk, jadi ref yang memutuskan.
  const busyRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [diagnostik, setDiagnostik] = useState<string | null>(null)
  const [kreditInternal, setKreditInternal] = useState<number | null>(null)
  const kredit = kreditProp ?? kreditInternal
  const setKredit = (value: number) => {
    setKreditInternal(value)
    onKreditChange?.(value)
  }
  const [question, setQuestion] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const askId = useId()

  const configured = naraConfigured()
  const loggedIn = Boolean(user)
  const actions = editor ? NARA_EDITOR_ACTIONS : NARA_STAGE_ACTIONS
  const reports = data.project.naraReports ?? []
  const latest = reports[reports.length - 1]

  const run = async (action: NaraActionDef, pertanyaan?: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusyAction(action.id)
    setError(null)
    setDiagnostik(null)
    try {
      const payload = editor
        ? buildEditorRequest(data, editor.label, editor.judul, editor.teks, action.id, pertanyaan)
        : buildStageRequest(
            data,
            stageId!,
            getStage(stageId!).name,
            getStage(stageId!).goal,
            action.id,
            pertanyaan,
          )
      const result = await callNara(payload)
      addNaraReport(result.report)
      if (result.kreditTersisa !== null) setKredit(result.kreditTersisa)
      if (action.id === 'tanya-bebas') setQuestion('')
    } catch (err) {
      if (err instanceof NaraClientError) {
        setError(err.message)
        setDiagnostik(err.diagnostik ?? null)
        if (err.kreditTersisa !== undefined) setKredit(err.kreditTersisa)
      } else {
        setError('Nara sedang tidak bisa menjawab. Coba lagi sebentar.')
      }
    } finally {
      busyRef.current = false
      setBusyAction(null)
    }
  }

  return (
    <section className="mentor-card nara-panel" aria-label={`${MENTOR_NAME} in-app`} aria-busy={busyAction !== null}>
      <div className="mentor-head">
        <span className="mentor-avatar" aria-hidden="true">
          <FeatherIcon />
        </span>
        <span className="mentor-name">
          {MENTOR_NAME} <span className="mentor-subtitle">mentor menulismu</span>
        </span>
        {kredit !== null && (
          <span
            className="nara-kredit"
            role="status"
            aria-label={`Kredit tersisa ${kredit} dari ${NARA_DAILY_CREDITS}`}
            title={`Kredit tersisa ${kredit}/${NARA_DAILY_CREDITS}`}
          >
            {kredit}/{NARA_DAILY_CREDITS} kredit
          </span>
        )}
        {onClose && (
          <button
            type="button"
            className="btn btn-ghost btn-small nara-close"
            aria-label="Tutup Nara"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        )}
      </div>
      {/* Isi yang menggulir terpisah dari header dan composer:
          header lengket di dalam kontainer scroll membuat topbar
          panel berkedip di HP saat isi digulir. */}
      <div className="nara-scroll">
      <p className="nara-context">
        Konteks aktif:{' '}
        {editor
          ? `${editor.label}${editor.judul ? ` — ${editor.judul}` : ''}`
          : stageId
            ? getStage(stageId).name
            : 'proyekmu'}
      </p>
      {stageId && <blockquote className="mentor-quote">“{MENTOR_QUOTES[stageId]}”</blockquote>}
      <p className="mentor-help">
        {MENTOR_NAME} membaca konteks proyek dan Peta Ceritamu hanya saat kamu menekan aksi.
        Ia memberi laporan dan usulan — tidak pernah menulis atau mengubah naskahmu.
      </p>

      {!configured ? (
        <p className="nara-state" role="status">
          Nara in-app belum dikonfigurasi di situs ini. Salin-prompt di bawah tetap bisa dipakai.
        </p>
      ) : !loggedIn ? (
        <p className="nara-state" role="status">
          {syncStatus === 'disabled'
            ? 'Nara in-app butuh akun PetaNara. Salin-prompt di bawah tetap bisa dipakai tanpa akun.'
            : 'Masuk dulu dengan akun PetaNara (tombol Masuk di atas) untuk memakai Nara in-app. Salin-prompt tetap tersedia.'}
        </p>
      ) : (
        <>
          <div className="nara-actions" role="group" aria-label="Aksi Nara">
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                className="btn btn-secondary btn-small"
                disabled={busyAction !== null}
                onClick={() => void run(action)}
              >
                {busyAction === action.id
                  ? `${MENTOR_NAME} membaca…`
                  : `${action.label} · ${action.kredit} kredit`}
              </button>
            ))}
          </div>
          {busyAction !== null && (
            <p className="nara-busy" role="status">
              {MENTOR_NAME} sedang membaca… tunggu jawabannya sebelum meminta lagi.
            </p>
          )}
        </>
      )}

      {error && (
        <div>
          <p className="field-error" role="alert">
            {error}
          </p>
          {diagnostik && <p className="nara-diagnostik">Diagnostik: {diagnostik}</p>}
        </div>
      )}

      {latest && <ReportCard report={latest} disabled={busyAction !== null} />}

      {reports.length > 1 && (
        <div className="nara-history">
          <button
            type="button"
            className="btn btn-ghost btn-small"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((value) => !value)}
          >
            {showHistory ? 'Sembunyikan riwayat' : `Riwayat laporan (${reports.length - 1} sebelumnya)`}
          </button>
          {showHistory &&
            [...reports.slice(0, -1)].reverse().map((report) => (
              <ReportCard key={report.id} report={report} disabled={busyAction !== null} />
            ))}
        </div>
      )}

      {stageId && (
        <details className="nara-fallback">
          <summary>Atau pakai salin-prompt ke AI pilihanmu</summary>
          <MentorCard stageId={stageId} />
        </details>
      )}
      </div>
      {configured && loggedIn && (
        <div className="nara-ask">
            <label className="nara-ask-label" htmlFor={askId}>
              Tanya {MENTOR_NAME} ({NARA_FREE_ASK.kredit} kredit)
            </label>
            <textarea
              id={askId}
              className="input nara-ask-input"
              rows={2}
              value={question}
              disabled={busyAction !== null}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Mis. apakah motivasi tokohku sudah cukup kuat?"
            />
            <button
              type="button"
              className="btn btn-secondary btn-small"
              disabled={busyAction !== null || !question.trim()}
              onClick={() => void run(NARA_FREE_ASK, question)}
            >
              {busyAction === 'tanya-bebas' ? `${MENTOR_NAME} membaca…` : `Kirim pertanyaan`}
            </button>
          </div>
      )}

    </section>
  )
}
