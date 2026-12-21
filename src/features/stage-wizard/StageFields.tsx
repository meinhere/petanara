import { useState } from 'react'
import { useAppStore } from '../../lib/store'
import {
  buildManuscriptExport,
  chapterOneHasText,
  chapterOneWordCount,
  chapterNumber,
  exportFilename,
  scenesOfChapter,
} from '../../lib/manuscript'
import { REVISION_GROUPS, revisionCheckedCount } from '../../lib/revision'
import {
  buildDocx,
  buildEpub,
  buildReadingHtml,
  EXPORT_FORMAT_LABELS,
} from '../publish/exports'
import { downloadBytes, downloadText } from '../publish/download'
import type { ExportFormat } from '../../lib/types'
import type { Character, CharacterRole, OutlineChapter, SceneCard } from '../../lib/types'
import { PLOT_BEATS } from './stages'
import { RhythmPanel } from '../rhythm/RhythmPanel'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookIcon,
  FeatherIcon,
  PlusIcon,
  TrashIcon,
} from '../../components/icons'

const ROLE_LABELS: Record<CharacterRole, string> = {
  protagonis: 'Protagonis',
  antagonis: 'Antagonis',
  pendukung: 'Pendukung',
}

function CharacterCard({
  character,
  fixed = false,
}: {
  character: Character
  fixed?: boolean
}) {
  const updateCharacter = useAppStore((state) => state.updateCharacter)
  const removeCharacter = useAppStore((state) => state.removeCharacter)
  const roleLabel = ROLE_LABELS[character.peran]
  const label = character.nama.trim() || roleLabel
  const field = (name: keyof Character, text: string, placeholder: string, rows = 2) => (
    <div className="field">
      <label htmlFor={`karakter-${character.id}-${name}`}>
        {text} {label}
      </label>
      <textarea
        id={`karakter-${character.id}-${name}`}
        className="input"
        rows={rows}
        value={String(character[name] ?? '')}
        onChange={(event) => updateCharacter(character.id, { [name]: event.target.value })}
        placeholder={placeholder}
      />
    </div>
  )
  return (
    <article className="entity-card" aria-label={`Kartu ${label}`}>
      <div className="entity-card-head">
        <h4 className="entity-card-title">
          {label} <span className="entity-role">{roleLabel}</span>
        </h4>
        {!fixed && (
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => removeCharacter(character.id)}
            aria-label={`Hapus ${label}`}
          >
            <TrashIcon /> Hapus
          </button>
        )}
      </div>
      <div className="field">
        <label htmlFor={`karakter-${character.id}-nama`}>Nama {roleLabel.toLowerCase()}</label>
        <input
          id={`karakter-${character.id}-nama`}
          className="input"
          type="text"
          value={character.nama}
          onChange={(event) => updateCharacter(character.id, { nama: event.target.value })}
          placeholder="Contoh: Nara"
        />
      </div>
      {field('keinginan', 'Keinginan', 'Apa yang paling ia inginkan di permukaan?')}
      {field('kebutuhan', 'Kebutuhan', 'Apa yang sebenarnya ia butuhkan untuk berubah?')}
      {field('luka', 'Luka', 'Pengalaman apa yang membentuk ketakutannya?')}
      {field('kebohongan', 'Kebohongan yang dipercayai', 'Keyakinan salah apa yang ia pegang?')}
      {field(
        'relasi',
        'Relasi',
        'Contoh: Nara → Penjaga Lama: guru yang menyembunyikan masa lalu',
      )}
      {field('catatan', 'Catatan', 'Hal lain tentang tokoh ini (opsional).')}
    </article>
  )
}

export function StageThreeFields() {
  const project = useAppStore((state) => state.data.project)
  const addCharacter = useAppStore((state) => state.addCharacter)
  const protagonis = project.characters.find((c) => c.peran === 'protagonis')
  const antagonis = project.characters.find((c) => c.peran === 'antagonis')
  const pendukung = project.characters.filter((c) => c.peran === 'pendukung')
  const locations = project.lokasi.map((item) => item.trim()).filter(Boolean)
  return (
    <div className="field-stack">
      {protagonis ? (
        <CharacterCard character={protagonis} fixed />
      ) : (
        <button type="button" className="btn btn-secondary" onClick={() => addCharacter('protagonis')}>
          <PlusIcon /> Tambah protagonis
        </button>
      )}
      {antagonis ? (
        <CharacterCard character={antagonis} fixed />
      ) : (
        <button type="button" className="btn btn-secondary" onClick={() => addCharacter('antagonis')}>
          <PlusIcon /> Tambah antagonis
        </button>
      )}
      {pendukung.map((character) => (
        <CharacterCard key={character.id} character={character} />
      ))}
      <button type="button" className="btn btn-ghost" onClick={() => addCharacter('pendukung')}>
        <PlusIcon /> Tambah tokoh pendukung
      </button>

      <section className="bible-preview" aria-label="Story bible ringkas">
        <h4 className="entity-card-title">Story bible ringkas</h4>
        <p>Tokoh dan lokasi ini akan menemanimu di editor.</p>
        <ul>
          {project.characters.map((character) => (
            <li key={character.id}>
              {character.nama.trim() || '(tanpa nama)'} — {ROLE_LABELS[character.peran]}
            </li>
          ))}
          {locations.map((location) => (
            <li key={location}>{location} — lokasi</li>
          ))}
          {project.aturanDunia.trim() && <li>Aturan dunia: {project.aturanDunia}</li>}
        </ul>
      </section>
    </div>
  )
}

function OutlineChapterCard({
  chapter,
  bab,
}: {
  chapter: OutlineChapter
  bab: number
}) {
  const updateOutlineChapter = useAppStore((state) => state.updateOutlineChapter)
  const removeOutlineChapter = useAppStore((state) => state.removeOutlineChapter)
  const moveOutlineChapter = useAppStore((state) => state.moveOutlineChapter)
  return (
    <article className="entity-card" aria-label={`Bab outline ${bab}`}>
      <div className="entity-card-head">
        <h4 className="entity-card-title">Bab {bab}</h4>
        <div className="entity-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => moveOutlineChapter(chapter.id, -1)}
            aria-label={`Naikkan urutan bab ${bab}`}
          >
            <ArrowUpIcon />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => moveOutlineChapter(chapter.id, 1)}
            aria-label={`Turunkan urutan bab ${bab}`}
          >
            <ArrowDownIcon />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => removeOutlineChapter(chapter.id)}
            aria-label={`Hapus bab outline ${bab}`}
          >
            <TrashIcon /> Hapus
          </button>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`outline-${chapter.id}-judul`}>Judul kerja bab {bab}</label>
        <input
          id={`outline-${chapter.id}-judul`}
          className="input"
          type="text"
          value={chapter.judul}
          onChange={(event) => updateOutlineChapter(chapter.id, { judul: event.target.value })}
          placeholder="Contoh: Kabut pertama"
        />
      </div>
      <div className="field">
        <label htmlFor={`outline-${chapter.id}-isi`}>Isi bab {bab} (satu kalimat)</label>
        <textarea
          id={`outline-${chapter.id}-isi`}
          className="input"
          rows={2}
          value={chapter.isi}
          onChange={(event) => updateOutlineChapter(chapter.id, { isi: event.target.value })}
          placeholder="Satu kalimat: apa yang terjadi di bab ini?"
        />
      </div>
    </article>
  )
}

export function StageFourFields() {
  const project = useAppStore((state) => state.data.project)
  const updatePlotBeat = useAppStore((state) => state.updatePlotBeat)
  const addOutlineChapter = useAppStore((state) => state.addOutlineChapter)
  const filledCount = PLOT_BEATS.filter(
    (beat) => project.plotBeats[beat.id].trim().length >= 10,
  ).length
  return (
    <div className="field-stack">
      <p className="progress-note" role="status">
        {filledCount} dari 8 beat terisi (masing-masing minimal 10 karakter).
      </p>
      {PLOT_BEATS.map((beat, index) => (
        <div className="field" key={beat.id}>
          <label htmlFor={`beat-${beat.id}`}>
            Beat {index + 1}: {beat.label}{' '}
            <span className="field-hint">{beat.hint}</span>
          </label>
          <textarea
            id={`beat-${beat.id}`}
            className="input"
            rows={2}
            value={project.plotBeats[beat.id]}
            onChange={(event) => updatePlotBeat(beat.id, event.target.value)}
            placeholder={`Tulis peristiwa ${beat.label.toLowerCase()} ceritamu…`}
          />
          <p className="char-count" aria-hidden="true">
            {project.plotBeats[beat.id].trim().length} karakter
          </p>
        </div>
      ))}

      <h4 className="scene-chapter-title">Outline bab</h4>
      <p className="progress-note">
        Bab-bab ini menjadi bab editor naskahmu, dan kartu scene di Hutan Scene
        menaut ke bab-bab ini.
      </p>
      {project.outline.length === 0 && (
        <p className="empty-note">Belum ada bab outline. Tambahkan bab pertamamu.</p>
      )}
      {project.outline.map((chapter, index) => (
        <OutlineChapterCard key={chapter.id} chapter={chapter} bab={index + 1} />
      ))}
      <button type="button" className="btn btn-secondary" onClick={() => addOutlineChapter()}>
        <PlusIcon /> Tambah bab outline
      </button>
    </div>
  )
}

function SceneCardView({ scene, positionLabel }: { scene: SceneCard; positionLabel: string }) {
  const project = useAppStore((state) => state.data.project)
  const updateScene = useAppStore((state) => state.updateScene)
  const removeScene = useAppStore((state) => state.removeScene)
  const moveScene = useAppStore((state) => state.moveScene)
  const openEditor = useAppStore((state) => state.openEditor)
  const title = scene.judul.trim() || positionLabel
  const knownLocations = project.lokasi.map((item) => item.trim()).filter(Boolean)

  const textField = (
    name: 'tujuan' | 'halangan' | 'hasil',
    text: string,
    placeholder: string,
  ) => (
    <div className="field">
      <label htmlFor={`scene-${scene.id}-${name}`}>
        {text} {title}
      </label>
      <textarea
        id={`scene-${scene.id}-${name}`}
        className="input"
        rows={2}
        value={scene[name]}
        onChange={(event) => updateScene(scene.id, { [name]: event.target.value })}
        placeholder={placeholder}
      />
    </div>
  )

  return (
    <article className="entity-card" aria-label={`Kartu ${title}`}>
      <div className="entity-card-head">
        <h4 className="entity-card-title">{positionLabel}</h4>
        <div className="entity-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => moveScene(scene.id, -1)}
            aria-label={`Naikkan urutan ${title}`}
          >
            <ArrowUpIcon />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => moveScene(scene.id, 1)}
            aria-label={`Turunkan urutan ${title}`}
          >
            <ArrowDownIcon />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => removeScene(scene.id)}
            aria-label={`Hapus ${title}`}
          >
            <TrashIcon /> Hapus
          </button>
        </div>
      </div>
      <div className="field-grid">
        <div className="field">
          <label htmlFor={`scene-${scene.id}-judul`}>Judul {positionLabel}</label>
          <input
            id={`scene-${scene.id}-judul`}
            className="input"
            type="text"
            value={scene.judul}
            onChange={(event) => updateScene(scene.id, { judul: event.target.value })}
            placeholder="Contoh: Kabut turun ke dermaga"
          />
        </div>
        <div className="field">
          <label htmlFor={`scene-${scene.id}-bab`}>Bab outline {title}</label>
          <select
            id={`scene-${scene.id}-bab`}
            className="input"
            value={scene.babId}
            onChange={(event) => updateScene(scene.id, { babId: event.target.value })}
          >
            {project.outline.map((chapter, index) => (
              <option key={chapter.id} value={chapter.id}>
                Bab {index + 1}
                {chapter.judul.trim() ? ` — ${chapter.judul.trim()}` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`scene-${scene.id}-pov`}>POV {title}</label>
          <select
            id={`scene-${scene.id}-pov`}
            className="input"
            value={scene.povCharacterId ?? ''}
            onChange={(event) =>
              updateScene(scene.id, { povCharacterId: event.target.value || undefined })
            }
          >
            <option value="">Pilih tokoh POV…</option>
            {project.characters.map((character) => (
              <option key={character.id} value={character.id}>
                {character.nama.trim() || `Karakter ${ROLE_LABELS[character.peran]}`}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`scene-${scene.id}-lokasi`}>Lokasi {title}</label>
          <input
            id={`scene-${scene.id}-lokasi`}
            className="input"
            type="text"
            list="lokasi-tahap2"
            value={scene.lokasi}
            onChange={(event) => updateScene(scene.id, { lokasi: event.target.value })}
            placeholder="Pilih lokasi tahap 2 atau tulis bebas"
          />
          <datalist id="lokasi-tahap2">
            {knownLocations.map((location) => (
              <option key={location} value={location} />
            ))}
          </datalist>
        </div>
      </div>
      {textField('tujuan', 'Tujuan scene', 'Apa yang ingin dicapai tokoh di scene ini?')}
      {textField('halangan', 'Konflik (halangan)', 'Apa yang menghalanginya?')}
      {textField('hasil', 'Hasil', 'Apa yang berubah di akhir scene?')}
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => openEditor(`scene:${scene.id}`)}
      >
        <FeatherIcon /> Tulis scene ini
      </button>
    </article>
  )
}

export function StageFiveFields() {
  const project = useAppStore((state) => state.data.project)
  const addScene = useAppStore((state) => state.addScene)
  const selectStage = useAppStore((state) => state.selectStage)
  const [pickedBabId, setPickedBabId] = useState<string | null>(null)
  const activeChapter =
    project.outline.find((chapter) => chapter.id === pickedBabId) ?? project.outline[0]

  if (project.outline.length === 0) {
    return (
      <div className="field-stack">
        <p className="empty-note">
          Hutan Scene menanam kartu scene di bab-bab outline. Outline-mu masih
          kosong — buat dulu bab-babnya di Menara Plot, lalu kembali ke sini.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => selectStage('menara-plot')}
        >
          Kembali ke Menara Plot
        </button>
      </div>
    )
  }

  const scenes = activeChapter ? scenesOfChapter(project, activeChapter.id) : []
  const bab = activeChapter ? chapterNumber(project, activeChapter.id) : 1
  return (
    <div className="field-stack">
      <div className="field">
        <label htmlFor="pemilih-bab-outline">Bab outline</label>
        <select
          id="pemilih-bab-outline"
          className="input"
          value={activeChapter?.id ?? ''}
          onChange={(event) => setPickedBabId(event.target.value)}
        >
          {project.outline.map((chapter, index) => (
            <option key={chapter.id} value={chapter.id}>
              Bab {index + 1}
              {chapter.judul.trim() ? ` — ${chapter.judul.trim()}` : ''} (
              {scenesOfChapter(project, chapter.id).length} scene)
            </option>
          ))}
        </select>
      </div>
      {activeChapter?.isi.trim() && (
        <p className="progress-note">Isi bab ini: {activeChapter.isi}</p>
      )}
      {scenes.length === 0 && (
        <p className="empty-note">
          Bab {bab} belum punya kartu scene.
          {bab === 1 ? ' Bab 1 butuh minimal 3 kartu yang bertujuan dan berkonflik.' : ''}
        </p>
      )}
      {scenes.map((scene, index) => (
        <SceneCardView
          key={scene.id}
          scene={scene}
          positionLabel={`Scene ${index + 1} bab ${bab}`}
        />
      ))}
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => activeChapter && addScene(activeChapter.id)}
      >
        <PlusIcon /> Tambah scene di bab {bab}
      </button>
    </div>
  )
}

export function StageSixFields() {
  const project = useAppStore((state) => state.data.project)
  const setChapterOneTarget = useAppStore((state) => state.setChapterOneTarget)
  const openEditor = useAppStore((state) => state.openEditor)
  const words = chapterOneWordCount(project)
  const target = project.manuscript.targetBab1Kata
  const percent = target > 0 ? Math.min(100, Math.round((words / target) * 100)) : 0
  return (
    <div className="field-stack">
      <div className="field">
        <label htmlFor="target-bab1">
          Target kata bab 1 <span className="field-hint">tetapkan sendiri, yang realistis untukmu</span>
        </label>
        <input
          id="target-bab1"
          className="input"
          type="number"
          min={1}
          step={50}
          value={target}
          onChange={(event) => setChapterOneTarget(Number(event.target.value))}
        />
      </div>
      <div className="word-progress" role="status" aria-label="Kemajuan kata bab 1">
        <p>
          Bab 1: <strong>{words}</strong> dari {target} kata ({percent}%)
        </p>
        <div
          className="word-progress-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={Math.min(words, target)}
          aria-label="Kemajuan kata bab 1"
        >
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="field-hint">
          {words >= target
            ? 'Target tercapai — bab 1 siap kamu selesaikan tahap ini.'
            : `Kurang ${target - words} kata lagi. Tulis di editor; kemajuan terhitung otomatis.`}
        </p>
      </div>
      <RhythmPanel />
      <button type="button" className="btn btn-primary" onClick={() => openEditor()}>
        <BookIcon /> Buka editor naskah
      </button>
    </div>
  )
}

export function StageSevenFields() {
  const project = useAppStore((state) => state.data.project)
  const setRevisionCheck = useAppStore((state) => state.setRevisionCheck)
  const setRevisionNote = useAppStore((state) => state.setRevisionNote)
  const openEditor = useAppStore((state) => state.openEditor)
  const hasText = chapterOneHasText(project)
  const checked = revisionCheckedCount(project)
  const percent = Math.round((checked / 10) * 100)
  return (
    <div className="field-stack">
      <div className="word-progress" role="status" aria-label="Kemajuan revisi bab 1">
        <p>
          <strong>{checked} dari 10</strong> butir revisi tercentang
        </p>
        <div
          className="word-progress-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={10}
          aria-valuenow={checked}
          aria-label="Kemajuan revisi bab 1"
        >
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="field-hint">
          Centang hanya setelah kamu benar-benar memeriksa dan mengubah yang perlu.
        </p>
      </div>

      {!hasText && (
        <div className="locked-note" role="note">
          <p>
            Tulis dulu bab 1-mu di Perpustakaan Draft, lalu kembali ke sini untuk
            merevisinya.
          </p>
        </div>
      )}

      <button type="button" className="btn btn-primary" onClick={() => openEditor()}>
        <BookIcon /> Buka editor naskah
      </button>

      {REVISION_GROUPS.map((group) => (
        <section key={group.id} className="revision-group" aria-label={`Revisi ${group.label}`}>
          <h4 className="scene-chapter-title">{group.label}</h4>
          <div className="revision-items">
            {group.items.map((item) => {
              const isChecked = project.revision.checks[item.id]
              return (
                <article
                  key={item.id}
                  className={`revision-item${isChecked ? ' revision-item-done' : ''}`}
                >
                  <label className="revision-check" htmlFor={`revisi-${item.id}`}>
                    <input
                      id={`revisi-${item.id}`}
                      type="checkbox"
                      checked={isChecked}
                      disabled={!hasText}
                      onChange={(event) => setRevisionCheck(item.id, event.target.checked)}
                    />
                    <span>{item.label}</span>
                  </label>
                  <div className="field revision-note-field">
                    <label htmlFor={`revisi-${item.id}-catatan`}>
                      Catatan revisi: {item.label}
                    </label>
                    <input
                      id={`revisi-${item.id}-catatan`}
                      className="input"
                      type="text"
                      value={project.revision.notes[item.id]}
                      disabled={!hasText}
                      onChange={(event) => setRevisionNote(item.id, event.target.value)}
                      placeholder="Apa yang kamu ubah? (opsional)"
                    />
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

function formatExportTime(waktu: string): string {
  const date = new Date(waktu)
  if (Number.isNaN(date.getTime())) return waktu
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function StageEightFields() {
  const project = useAppStore((state) => state.data.project)
  const setProjectTitle = useAppStore((state) => state.setProjectTitle)
  const recordExport = useAppStore((state) => state.recordExport)
  const openReader = useAppStore((state) => state.openReader)
  const openPrint = useAppStore((state) => state.openPrint)
  const [lastExport, setLastExport] = useState<ExportFormat | null>(null)

  const finishExport = (format: ExportFormat) => {
    recordExport(format)
    setLastExport(format)
  }

  const handleEpub = () => {
    downloadBytes(
      exportFilename(project, 'epub'),
      buildEpub(project),
      'application/epub+zip',
    )
    finishExport('epub')
  }

  const handleDocx = () => {
    downloadBytes(
      exportFilename(project, 'docx'),
      buildDocx(project),
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    finishExport('docx')
  }

  const handleTextExport = (format: 'md' | 'txt') => {
    downloadText(
      exportFilename(project, format),
      buildManuscriptExport(project, format),
      format === 'md' ? 'text/markdown' : 'text/plain',
    )
    finishExport(format)
  }

  const handleHtml = () => {
    downloadText(exportFilename(project, 'html'), buildReadingHtml(project), 'text/html')
    finishExport('html')
  }

  const history = [...project.exports].reverse()
  return (
    <div className="field-stack">
      <div className="field">
        <label htmlFor="judul-novel-sementara">
          Judul novel (sementara){' '}
          <span className="field-hint">dipakai di halaman judul dan nama berkas ekspor</span>
        </label>
        <input
          id="judul-novel-sementara"
          className="input"
          type="text"
          value={project.projectTitle}
          onChange={(event) => setProjectTitle(event.target.value)}
          placeholder="Contoh: Api Terakhir di Mercusuar"
        />
      </div>

      <section aria-label="Pusat ekspor naskah">
        <h4 className="scene-chapter-title">Ekspor naskahmu</h4>
        <p className="progress-note">
          Semua berkas dibuat di perangkat ini dari data lokalmu. Satu ekspor
          berhasil menuntaskan tahap ini.
        </p>
        <div className="export-grid">
          <button type="button" className="btn btn-primary" onClick={openPrint}>
            Ekspor PDF
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleEpub}>
            Ekspor EPUB
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleDocx}>
            Ekspor DOCX
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => handleTextExport('md')}>
            Ekspor Markdown
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => handleTextExport('txt')}>
            Ekspor Teks
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleHtml}>
            Unduh halaman baca HTML
          </button>
        </div>
        {lastExport && (
          <p className="export-feedback" role="status">
            Ekspor {EXPORT_FORMAT_LABELS[lastExport]} berhasil dan tercatat di riwayat.
          </p>
        )}
      </section>

      <section aria-label="Halaman baca">
        <h4 className="scene-chapter-title">Halaman baca</h4>
        <p className="progress-note">
          Lihat naskahmu seperti pembaca: judul, dunia cerita, lalu bab-babnya.
          Tautan #baca hanya bekerja di perangkat ini; berkas HTML di atas yang
          bisa dibagikan.
        </p>
        <button type="button" className="btn btn-secondary" onClick={openReader}>
          <BookIcon /> Lihat halaman baca
        </button>
      </section>

      <section aria-label="Riwayat ekspor">
        <h4 className="scene-chapter-title">Riwayat ekspor</h4>
        {history.length === 0 ? (
          <p className="empty-note">Belum ada ekspor. Pilih satu format di atas untuk mulai.</p>
        ) : (
          <ul className="export-history">
            {history.map((event, index) => (
              <li key={`${event.waktu}-${event.format}-${index}`}>
                <span>{EXPORT_FORMAT_LABELS[event.format]}</span>
                <time dateTime={event.waktu}>{formatExportTime(event.waktu)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
