import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useAppStore, useMotionEnabled } from '../../lib/store'
import {
  buildManuscriptExport,
  chapterOneWordCount,
  chapterWordCount,
  countWords,
  docToPlainText,
  entryWordCount,
  manuscriptEntries,
  manuscriptFilename,
  textToDoc,
  totalWordCount,
  type ManuscriptEntry,
} from '../../lib/manuscript'
import type { ProjectData, RichTextDocument, SceneCard } from '../../lib/types'
import { relevantNodesForScene, STORY_NODE_LABELS } from '../../lib/storyGraph'
import { downloadText } from '../publish/download'
import NaraDock from '../mentor/NaraDock'
import { AccountMenu } from '../../components/AccountPanel'
import {
  BackIcon,
  BookIcon,
  CheckIcon,
  ChevronDownIcon,
  DownloadIcon,
  FeatherIcon,
  FocusIcon,
  LayersIcon,
  PlusIcon,
  TargetIcon,
  TrashIcon,
} from '../../components/icons'

type ManuscriptSize = 'kecil' | 'sedang' | 'besar'

const SIZE_SCALE: Record<ManuscriptSize, number> = {
  kecil: 1,
  sedang: 1.2,
  besar: 1.45,
}

const SIZE_OPTIONS: { value: ManuscriptSize; label: string }[] = [
  { value: 'kecil', label: 'Kecil' },
  { value: 'sedang', label: 'Sedang' },
  { value: 'besar', label: 'Besar' },
]

const SIZE_STORAGE_KEY = 'petanara-manuscript-size'

function formatWords(value: number): string {
  return value.toLocaleString('id-ID')
}

function loadManuscriptSize(): ManuscriptSize {
  try {
    const saved = window.localStorage.getItem(SIZE_STORAGE_KEY)
    if (saved === 'kecil' || saved === 'sedang' || saved === 'besar') return saved
  } catch {
    // localStorage tidak tersedia: pakai bawaan sedang.
  }
  return 'sedang'
}

interface EditorHeaderProps {
  focusMode: boolean
  onToggleFocus: () => void
  onBack: () => void
  onExport: (format: 'md' | 'txt') => void
  textSize: ManuscriptSize
  onTextSize: (size: ManuscriptSize) => void
}

function EditorPane({
  entry,
  project,
  header,
}: {
  entry: ManuscriptEntry
  project: ProjectData
  header: EditorHeaderProps
}) {
  const updateEntryContent = useAppStore((state) => state.updateEntryContent)
  const updateScene = useAppStore((state) => state.updateScene)
  const updateOutlineChapter = useAppStore((state) => state.updateOutlineChapter)
  const outline = useAppStore((state) => state.data.project.outline)
  const saveStatus = useAppStore((state) => state.saveStatus)
  const savedAt = useAppStore((state) => state.savedAt)
  const [localText, setLocalText] = useState(entry.content.text)
  const [pending, setPending] = useState(false)
  const [, setTick] = useState(0)
  const pendingRef = useRef<{ doc: RichTextDocument; text: string } | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Panel editor di-key per entri, jadi id ini tetap selama panel hidup.
  const entryIdRef = useRef(entry.entryId)

  const flush = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (pendingRef.current) {
      updateEntryContent(entryIdRef.current, pendingRef.current)
      pendingRef.current = null
      setPending(false)
    }
  }

  const editor = useEditor({
    extensions: [StarterKit],
    content: entry.content.doc ?? textToDoc(entry.content.text),
    editorProps: {
      attributes: {
        class: 'manuscript-prose',
        'aria-label': `Isi naskah ${entry.judul || 'tanpa judul'}`,
      },
    },
    onUpdate: ({ editor: current }) => {
      const doc = current.getJSON() as RichTextDocument
      const text = docToPlainText(doc)
      setLocalText(text)
      pendingRef.current = { doc, text }
      setPending(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      // Autosave cepat setelah berhenti mengetik; store melanjutkan ke IndexedDB.
      timerRef.current = setTimeout(flush, 450)
    },
    onTransaction: () => setTick((tick) => tick + 1),
  })

  // Entri berganti atau editor ditutup: tulisan terakhir tidak boleh tertinggal.
  useEffect(() => {
    const entryId = entryIdRef.current
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      if (pendingRef.current) {
        useAppStore.getState().updateEntryContent(entryId, pendingRef.current)
        pendingRef.current = null
      }
    }
  }, [])

  const words = countWords(localText)
  const storedEntryWords = entryWordCount(entry)
  const chapterWords =
    chapterWordCount(project, entry.babId) - storedEntryWords + words
  const totalWords = totalWordCount(project) - storedEntryWords + words
  const target = project.manuscript.targetBab1Kata
  const babOneWords =
    entry.bab === 1 ? chapterWords : chapterOneWordCount(project)
  const targetPercent =
    target > 0 ? Math.min(100, Math.round((babOneWords / target) * 100)) : 0
  const statusText = pending
    ? 'Menyimpan…'
    : saveStatus === 'error'
      ? 'Penyimpanan gagal — ekspor naskah agar tulisanmu aman.'
      : saveStatus === 'saving'
        ? 'Menyimpan…'
        : `Tersimpan${savedAt ? ` ${savedAt}` : ''} — aman untuk dimuat ulang`
  const shortStatus = pending || saveStatus === 'saving'
    ? 'Menyimpan…'
    : saveStatus === 'error'
      ? 'Gagal simpan'
      : `Tersimpan${savedAt ? ` ${savedAt}` : ''}`

  const setTitle = (judul: string) => {
    if (entry.kind === 'scene' && entry.scene) updateScene(entry.scene.id, { judul })
    if (entry.kind === 'chapter' && entry.chapter) updateOutlineChapter(entry.chapter.id, { judul })
  }

  const entryLabel = `Bab ${entry.bab} · ${entry.judul.trim() || 'Tanpa judul'}`

  return (
    <section className="editor-pane" aria-label={`Editor ${entry.judul || 'tanpa judul'}`}>
      <header className="editor-header editor-header-sticky">
        <div className="editor-header-row">
          <button type="button" className="btn btn-ghost" onClick={header.onBack}>
            <BackIcon /> Kembali ke peta
          </button>
          <div className="editor-heading">
            <h1 className="editor-title">{entryLabel}</h1>
            <p className="editor-total">
              {entry.kind === 'scene' ? 'Scene' : 'Bab'} · Editor naskah
            </p>
          </div>
          <div className="editor-header-actions">
            {/* Di mobile header diringkas: mode fokus dan ekspor pindah
                (ekspor ada di tab Bab), akun/sinkronisasi tetap terjangkau. */}
            <span className="editor-account-mobile">
              <AccountMenu />
            </span>
            <button
              type="button"
              className="btn btn-ghost editor-action-desktop"
              aria-pressed={header.focusMode}
              onClick={header.onToggleFocus}
            >
              <FocusIcon /> {header.focusMode ? 'Keluar mode fokus' : 'Mode fokus'}
            </button>
            <button
              type="button"
              className="btn btn-secondary editor-action-desktop"
              onClick={() => header.onExport('md')}
            >
              <DownloadIcon /> Ekspor .md
            </button>
            <button
              type="button"
              className="btn btn-secondary editor-action-desktop"
              onClick={() => header.onExport('txt')}
            >
              <DownloadIcon /> Ekspor .txt
            </button>
          </div>
        </div>

        <div className="editor-header-row editor-header-meta">
          <div
            className="editor-stats"
            role="status"
            aria-label={`Scene ini ${words} kata, bab ini ${chapterWords} kata, total ${totalWords} kata${entry.bab === 1 ? `, Bab 1 ${targetPercent}% dari target ${target} kata` : ''}. ${statusText}`}
          >
            <span className="stat-chip">
              <FeatherIcon /> Scene <strong>{formatWords(words)}</strong>
            </span>
            <span className="stat-chip">
              <BookIcon /> Bab <strong>{formatWords(chapterWords)}</strong>
            </span>
            <span className="stat-chip">
              <LayersIcon /> Total <strong>{formatWords(totalWords)}</strong>
            </span>
            {entry.bab === 1 && (
              <span className="stat-chip">
                <TargetIcon /> Target <strong>{targetPercent}%</strong>
              </span>
            )}
            <span
              className={`stat-chip stat-chip-save${saveStatus === 'error' ? ' stat-chip-error' : ''}`}
            >
              <CheckIcon /> {shortStatus}
            </span>
          </div>
          <div className="editor-size-control" role="group" aria-label="Ukuran teks naskah">
            <span className="editor-size-label">Ukuran teks</span>
            <span className="segmented editor-size-segmented">
              {SIZE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`segmented-btn${header.textSize === option.value ? ' segmented-active' : ''}`}
                  aria-pressed={header.textSize === option.value}
                  onClick={() => header.onTextSize(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </span>
          </div>
        </div>

        <div className="editor-toolbar" role="toolbar" aria-label="Format teks">
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={!editor?.can().undo()}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            Urungkan
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={!editor?.can().redo()}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            Ulangi
          </button>
          <span className="toolbar-separator" aria-hidden="true" />
          <button
            type="button"
            className={`btn btn-ghost btn-small${editor?.isActive('bold') ? ' toolbar-active' : ''}`}
            aria-pressed={editor?.isActive('bold') ?? false}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            Tebal
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-small${editor?.isActive('italic') ? ' toolbar-active' : ''}`}
            aria-pressed={editor?.isActive('italic') ?? false}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            Miring
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-small${editor?.isActive('underline') ? ' toolbar-active' : ''}`}
            aria-pressed={editor?.isActive('underline') ?? false}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            Garis bawah
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-small${editor?.isActive('heading', { level: 2 }) ? ' toolbar-active' : ''}`}
            aria-pressed={editor?.isActive('heading', { level: 2 }) ?? false}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            Judul bab
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-small${editor?.isActive('blockquote') ? ' toolbar-active' : ''}`}
            aria-pressed={editor?.isActive('blockquote') ?? false}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          >
            Kutipan
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => editor?.chain().focus().setHorizontalRule().run()}
          >
            Pemisah scene ***
          </button>
        </div>
      </header>

      <div className="editor-scroll">
        <div className="editor-meta">
          <div className="field editor-title-field">
            <label htmlFor="editor-judul">Judul {entry.kind === 'scene' ? 'scene' : 'bab'}</label>
            <input
              id="editor-judul"
              className="input editor-title-input"
              type="text"
              value={entry.judul}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={entry.kind === 'scene' ? 'Judul scene…' : 'Judul bab…'}
            />
          </div>
          <div className="field editor-bab-field">
            <label htmlFor="editor-bab">Bab outline</label>
            {entry.kind === 'scene' && entry.scene ? (
              <select
                id="editor-bab"
                className="input"
                value={entry.babId}
                onChange={(event) =>
                  updateScene(entry.scene!.id, { babId: event.target.value })
                }
              >
                {outline.map((chapter, index) => (
                  <option key={chapter.id} value={chapter.id}>
                    Bab {index + 1}
                    {chapter.judul.trim() ? ` — ${chapter.judul.trim()}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <p className="editor-bab-static" id="editor-bab">
                Bab {entry.bab} (urutan diatur di Menara Plot)
              </p>
            )}
          </div>
        </div>

        <div className="editor-paper">
          <EditorContent editor={editor} />
        </div>
        <p className="editor-note">
          Editor tidak pernah mengubah tulisanmu sendiri. Semua kata di sini milikmu dan
          tersimpan hanya di perangkat ini.
        </p>
      </div>

    </section>
  )
}

function RefSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="ref-section">
      <button
        type="button"
        className="ref-section-head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{title}</span>
        <ChevronDownIcon className={`icon ref-chevron${open ? ' ref-chevron-open' : ''}`} />
      </button>
      {open && <div className="ref-section-body">{children}</div>}
    </div>
  )
}

function BabCard({
  project,
  entries,
  selectedId,
  onSelect,
  onAddChapter,
  onRemoveChapter,
  canRemoveChapter,
  panelVisible,
}: {
  project: ProjectData
  entries: ManuscriptEntry[]
  selectedId: string | null
  onSelect: (entryId: string) => void
  onAddChapter: () => void
  onRemoveChapter: () => void
  canRemoveChapter: boolean
  /** Panel sedang tampil (tab Bab mobile / sidebar desktop bukan mode fokus). */
  panelVisible: boolean
}) {
  const motionEnabled = useMotionEnabled()
  const motionRef = useRef(motionEnabled)
  useEffect(() => {
    motionRef.current = motionEnabled
  }, [motionEnabled])
  const activeEntryRef = useRef<HTMLButtonElement | null>(null)
  const wasVisibleRef = useRef(false)

  // Panel bab yang baru dibuka langsung menuju bab aktif (di tengah),
  // bukan kembali ke atas daftar. Berpindah bab selagi panel tampil
  // hanya menggulir seperlunya agar daftar tidak melompat di bawah kursor.
  // Hanya wadah gulir panel yang digerakkan; naskah tidak disentuh.
  useLayoutEffect(() => {
    const justOpened = panelVisible && !wasVisibleRef.current
    wasVisibleRef.current = panelVisible
    if (!panelVisible) return
    const item = activeEntryRef.current
    const container = item?.closest<HTMLElement>(
      '.editor-mobile-panel, .editor-list',
    )
    if (!item || !container) return
    const containerRect = container.getBoundingClientRect()
    const itemRect = item.getBoundingClientRect()
    if (containerRect.height === 0 || itemRect.height === 0) return
    let top: number
    if (justOpened) {
      top =
        container.scrollTop +
        (itemRect.top - containerRect.top) -
        (container.clientHeight - itemRect.height) / 2
    } else if (itemRect.top < containerRect.top) {
      top = container.scrollTop + (itemRect.top - containerRect.top) - 12
    } else if (itemRect.bottom > containerRect.bottom) {
      top =
        container.scrollTop +
        (itemRect.bottom - containerRect.bottom) +
        12
    } else {
      return
    }
    container.scrollTo({
      top: Math.max(0, top),
      // Membuka panel langsung mendarat di bab aktif tanpa perjalanan
      // animasi dari atas; perpindahan di dalam panel boleh halus
      // hanya bila Gerakan aktif (sudah termasuk reduced-motion).
      behavior: justOpened || !motionRef.current ? 'auto' : 'smooth',
    })
  }, [panelVisible, selectedId])
  const chapters = [...new Set(entries.map((entry) => entry.bab))].sort((a, b) => a - b)
  const total = totalWordCount(project)
  const target = project.manuscript.targetBab1Kata
  const chapterWords = chapters.map((bab) => {
    const chapter = project.outline[bab - 1]
    return chapter ? chapterWordCount(project, chapter.id) : 0
  })
  const maxChapterWords = Math.max(1, ...chapterWords)

  return (
    <section className="sidebar-card sidebar-card-bab" aria-label="Daftar bab dan scene">
      <header className="sidebar-card-head">
        <BookIcon />
        <h2>Bab</h2>
        <span className="sidebar-card-count">
          {chapters.length} bab · {total} kata
        </span>
      </header>
      {chapters.map((bab, index) => {
        const words = chapterWords[index] ?? 0
        const percent =
          bab === 1 && target > 0
            ? Math.min(100, Math.round((words / target) * 100))
            : Math.round((words / maxChapterWords) * 100)
        const title = project.outline[bab - 1]?.judul.trim()
        return (
          <section key={bab} aria-label={`Bab ${bab}`} className="editor-chapter">
            <div className="editor-chapter-head">
              <h3 className="editor-chapter-title">
                Bab {bab}
                {title ? ` — ${title}` : ''}
              </h3>
              <span className="editor-chapter-words">{words} kata</span>
            </div>
            <div
              className="chapter-progress"
              role="progressbar"
              aria-label={
                bab === 1
                  ? `Kemajuan Bab 1: ${percent}% dari target ${target} kata`
                  : `Kata Bab ${bab} dibanding bab terpanjang: ${percent}%`
              }
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span className="chapter-progress-fill" style={{ width: `${percent}%` }} />
            </div>
            <ul>
              {entries
                .filter((entry) => entry.bab === bab)
                .map((entry) => (
                  <li key={entry.entryId}>
                    <button
                      type="button"
                      ref={
                        selectedId === entry.entryId ? activeEntryRef : undefined
                      }
                      className={`editor-entry${selectedId === entry.entryId ? ' editor-entry-selected' : ''}`}
                      aria-current={selectedId === entry.entryId ? 'true' : undefined}
                      onClick={() => onSelect(entry.entryId)}
                    >
                      <span className="editor-entry-title">
                        {entry.kind === 'scene' ? <FeatherIcon /> : <BookIcon />}
                        {entry.judul.trim() || 'Tanpa judul'}
                      </span>
                      <span className="editor-entry-words">{entryWordCount(entry)} kata</span>
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        )
      })}
      <div className="sidebar-card-foot">
        <button type="button" className="btn btn-secondary" onClick={onAddChapter}>
          <PlusIcon /> Tambah bab bebas
        </button>
        {canRemoveChapter && (
          <button type="button" className="btn btn-ghost" onClick={onRemoveChapter}>
            <TrashIcon /> Hapus bab ini
          </button>
        )}
      </div>
    </section>
  )
}

function ReferenceCard({
  project,
  scene,
}: {
  project: ProjectData
  scene?: SceneCard | null
}) {
  const openStoryGraph = useAppStore((state) => state.openStoryGraph)
  const graphNodes = relevantNodesForScene(project.storyGraph, scene ?? null)
  const locations = project.lokasi.map((item) => item.trim()).filter(Boolean)
  const itemCount =
    project.characters.length + locations.length + (project.aturanDunia.trim() ? 1 : 0)
  return (
    <section className="sidebar-card sidebar-card-ref" aria-label="Referensi story bible">
      <header className="sidebar-card-head">
        <FeatherIcon />
        <h2>Referensi</h2>
        <span className="sidebar-card-count">{itemCount} entri</span>
      </header>

      <RefSection title="Premis & tema" defaultOpen>
        {project.logline.trim() ? (
          <>
            <p className="ref-logline">{project.logline}</p>
            {project.tema.trim() && (
              <p>
                <strong>Tema:</strong> {project.tema}
              </p>
            )}
            {project.genre.trim() && (
              <p>
                <strong>Genre:</strong> {project.genre}
              </p>
            )}
            {project.targetPembaca.trim() && (
              <p>
                <strong>Target pembaca:</strong> {project.targetPembaca}
              </p>
            )}
          </>
        ) : (
          <p className="ref-empty">Belum diisi di Dermaga Premis.</p>
        )}
      </RefSection>

      <RefSection title="Aturan dunia">
        {project.aturanDunia.trim() ? (
          <p className="ref-rules">{project.aturanDunia}</p>
        ) : (
          <p className="ref-empty">Belum diisi di Gunung Dunia.</p>
        )}
      </RefSection>

      <RefSection title="Lokasi">
        {locations.length > 0 ? (
          <ul>
            {locations.map((location) => (
              <li key={location}>{location}</li>
            ))}
          </ul>
        ) : (
          <p className="ref-empty">Belum diisi di Gunung Dunia.</p>
        )}
      </RefSection>

      <RefSection title="Peta Cerita" defaultOpen>
        {graphNodes.length > 0 ? (
          <ul className="ref-characters">
            {graphNodes.map((node) => (
              <li key={node.id}>
                <strong>{node.name}</strong> — {STORY_NODE_LABELS[node.kind]}
                {(node.profile.sifatKuat || node.profile.suasana || node.profile.deskripsi) && (
                  <span className="ref-character-want">
                    {node.profile.sifatKuat || node.profile.suasana || node.profile.deskripsi}
                  </span>
                )}
                {node.profile.caraBicara && (
                  <span className="ref-character-want">Bicara: {node.profile.caraBicara}</span>
                )}
                {node.profile.keahlian && (
                  <span className="ref-character-want">Keahlian: {node.profile.keahlian}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="ref-empty">Belum ada node di Peta Cerita.</p>
        )}
        <button type="button" className="btn btn-ghost btn-small" onClick={openStoryGraph}>
          Buka Peta Cerita
        </button>
      </RefSection>

      <RefSection title="Karakter">
        {project.characters.length > 0 ? (
          <ul className="ref-characters">
            {project.characters.map((character) => (
              <li key={character.id}>
                <strong>{character.nama.trim() || '(tanpa nama)'}</strong> — {character.peran}
                {character.keinginan.trim() && (
                  <span className="ref-character-want">Ingin: {character.keinginan}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="ref-empty">Belum diisi di Kota Karakter.</p>
        )}
      </RefSection>
    </section>
  )
}

function EditorNaraDock({ entry }: { entry: ManuscriptEntry | null }) {
  const label = entry
    ? entry.kind === 'scene'
      ? `Bab ${entry.bab} scene ${entry.urutan}`
      : `Bab ${entry.bab}`
    : 'Editor naskah'
  return (
    <NaraDock
      editor={{
        label,
        judul: entry?.judul ?? '',
        teks: entry?.content.text ?? '',
      }}
    />
  )
}

export default function ManuscriptEditor() {
  const data = useAppStore((state) => state.data)
  const loaded = useAppStore((state) => state.loaded)
  const activeBookId = useAppStore((state) => state.activeBookId)
  const editorEntryId = useAppStore((state) => state.editorEntryId)
  const editorWorkingEntry = useAppStore((state) => state.editorWorkingEntry)
  const setEditorWorkingEntry = useAppStore(
    (state) => state.setEditorWorkingEntry,
  )
  const closeEditor = useAppStore((state) => state.closeEditor)
  const recordExport = useAppStore((state) => state.recordExport)
  const addOutlineChapter = useAppStore((state) => state.addOutlineChapter)
  const removeOutlineChapter = useAppStore((state) => state.removeOutlineChapter)
  const selectStage = useAppStore((state) => state.selectStage)
  const [focusMode, setFocusMode] = useState(false)
  const [textSize, setTextSize] = useState<ManuscriptSize>(loadManuscriptSize)
  // Mobile: satu tampilan penuh pada satu waktu (Editor | Bab | Referensi)
  // lewat navigasi bawah; desktop mengabaikan tab ini (sidebar berdampingan).
  const [mobileTab, setMobileTab] = useState<'editor' | 'bab' | 'referensi'>('editor')
  // Pilihan pengguna di dalam editor menang atas entri pembuka.
  const [pickedId, setSelectedId] = useState<string | null>(null)
  // Entri pembuka dibekukan sekali saat editor pertama dimuat untuk
  // buku ini. Sesudah beku, dokumen sinkron yang tiba belakangan
  // (mis. menambah bab dari perangkat lain) tidak memindahkan
  // penulis di tengah menulis.
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [seenRequestId, setSeenRequestId] = useState<string | null>(null)

  const entries = useMemo(() => manuscriptEntries(data.project), [data.project])

  // Urutan entri pembuka: permintaan eksplisit saat editor dibuka
  // (mis. "Tulis scene ini") menang, lalu entri yang sedang
  // dikerjakan dalam sesi yang sama (keluar-masuk editor tidak
  // melompat), terakhir entri bab terakhir agar muat pertama per
  // buku — termasuk sesudah reload dan beralih buku — langsung
  // menuju bab terakhir tanpa scroll ke bawah lagi.
  const openingCandidate = useMemo(() => {
    if (!loaded || entries.length === 0) return null
    if (
      editorEntryId &&
      entries.some((entry) => entry.entryId === editorEntryId)
    ) {
      return editorEntryId
    }
    if (
      editorWorkingEntry &&
      editorWorkingEntry.bookId === activeBookId &&
      entries.some((entry) => entry.entryId === editorWorkingEntry.entryId)
    ) {
      return editorWorkingEntry.entryId
    }
    return entries[entries.length - 1]!.entryId
  }, [loaded, entries, editorEntryId, editorWorkingEntry, activeBookId])

  // Bekukan entri pembuka pada render pertama yang bisa
  // menentukannya, sebelum cat pertama agar tidak ada lompatan.
  if (openingId === null && openingCandidate !== null) {
    setOpeningId(openingCandidate)
  }

  // Permintaan eksplisit baru selagi editor terbuka tetap dipenuhi;
  // permintaan yang sama tidak merebut pilihan pengguna sesudahnya.
  if (
    editorEntryId &&
    editorEntryId !== seenRequestId &&
    entries.some((entry) => entry.entryId === editorEntryId)
  ) {
    setSeenRequestId(editorEntryId)
    if (openingId !== null) {
      setSelectedId(editorEntryId)
      setMobileTab('editor')
    }
  }

  const selectedId = pickedId ?? openingId ?? openingCandidate
  const selected =
    entries.find((entry) => entry.entryId === selectedId) ??
    // Entri terpilih hilang (bab dihapus/dokumen sinkron menggantinya):
    // mendarat di bab terakhir yang tersisa, bukan kembali ke Bab 1.
    entries[entries.length - 1] ??
    null
  const selectedEntryId = selected?.entryId ?? null

  // Catat entri yang sedang ditampilkan sebagai entri kerja sesi
  // ini. Sinkronisasi yang mengadopsi salinan cloud buku yang sama
  // dengan id buku lokal baru ikut mengunci ulang catatannya ke
  // buku aktif, tanpa memindahkan penulis dari babnya.
  useEffect(() => {
    if (selectedEntryId) setEditorWorkingEntry(selectedEntryId)
  }, [selectedEntryId, activeBookId, setEditorWorkingEntry])

  const handleSelect = (entryId: string) => {
    setSelectedId(entryId)
    setEditorWorkingEntry(entryId)
    // Memilih bab/scene (terutama dari tab Bab mobile) langsung
    // mengembalikan penulis ke area ketik.
    setMobileTab('editor')
  }

  const handleAddChapter = () => {
    // Bab bebas di editor menjadi bab outline baru (tampil juga di Menara Plot).
    const id = addOutlineChapter()
    setSelectedId(`chapter:${id}`)
    setEditorWorkingEntry(`chapter:${id}`)
    setMobileTab('editor')
  }

  const handleRemoveChapter = () => {
    if (selected?.kind === 'chapter' && selected.chapter) {
      const remaining = entries.filter(
        (entry) => entry.babId !== selected.chapter!.id,
      )
      const next = remaining[remaining.length - 1] ?? null
      removeOutlineChapter(selected.chapter.id)
      setSelectedId(next?.entryId ?? null)
      setEditorWorkingEntry(next?.entryId ?? null)
    }
  }

  const handleExport = (format: 'md' | 'txt') => {
    downloadText(
      manuscriptFilename(data.project, format),
      buildManuscriptExport(data.project, format),
      format === 'md' ? 'text/markdown' : 'text/plain',
    )
    // Ekspor dari editor juga peristiwa ekspor tahap 8.
    recordExport(format)
  }

  const handleTextSize = (size: ManuscriptSize) => {
    setTextSize(size)
    try {
      window.localStorage.setItem(SIZE_STORAGE_KEY, size)
    } catch {
      // Pilihan ukuran hanya kenyamanan baca; gagal simpan tidak fatal.
    }
  }

  if (!loaded) {
    return (
      <div className="editor-shell">
        <p className="editor-loading" role="status">
          Memuat naskahmu…
        </p>
      </div>
    )
  }

  const babCardProps = {
    project: data.project,
    entries,
    selectedId: selected?.entryId ?? null,
    onSelect: handleSelect,
    onAddChapter: handleAddChapter,
    onRemoveChapter: handleRemoveChapter,
    canRemoveChapter: selected?.kind === 'chapter',
  }
  // Dua instans terpisah (panel mobile dan sidebar desktop) agar tiap
  // panel tahu kapan ia dibuka dan bisa menuju bab aktif.
  const babCardMobile = <BabCard {...babCardProps} panelVisible={mobileTab === 'bab'} />
  const babCardDesktop = <BabCard {...babCardProps} panelVisible={!focusMode} />

  return (
    <div
      className={`editor-shell${focusMode ? ' editor-focus' : ''}`}
      style={{ '--manuscript-scale': SIZE_SCALE[textSize] } as React.CSSProperties}
    >
      {!selected && (
        <header className="editor-header">
          <button type="button" className="btn btn-ghost" onClick={closeEditor}>
            <BackIcon /> Kembali ke peta
          </button>
          <div className="editor-heading">
            <h1 className="editor-title">Editor naskah</h1>
            <p className="editor-total" role="status">
              Total 0 kata
            </p>
          </div>
        </header>
      )}

      {/* Mobile: panel Bab/Referensi tampil penuh menggantikan editor,
          bukan bertumpuk di atasnya. Editor tetap terpasang (disembunyikan
          CSS) agar autosave dan posisi kursor tidak hilang. */}
      {entries.length > 0 && mobileTab !== 'editor' && (
        <div className="editor-mobile-panel">
          {mobileTab === 'bab' ? (
            <>
              {babCardMobile}
              <div className="editor-mobile-export">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleExport('md')}
                >
                  <DownloadIcon /> Ekspor .md
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleExport('txt')}
                >
                  <DownloadIcon /> Ekspor .txt
                </button>
              </div>
            </>
          ) : (
            <>
              <ReferenceCard project={data.project} scene={selected?.scene ?? null} />
            </>
          )}
        </div>
      )}

      <div className={`editor-body${mobileTab !== 'editor' ? ' editor-body-mobile-hidden' : ''}`}>
        <aside className="editor-list" aria-label="Panel bab dan referensi">
          {babCardDesktop}
          <ReferenceCard project={data.project} scene={selected?.scene ?? null} />
        </aside>

        {selected ? (
          <EditorPane
            key={selected.entryId}
            entry={selected}
            project={data.project}
            header={{
              focusMode,
              onToggleFocus: () => setFocusMode((value) => !value),
              onBack: closeEditor,
              onExport: handleExport,
              textSize,
              onTextSize: handleTextSize,
            }}
          />
        ) : (
          <section className="editor-empty" aria-label="Naskah kosong">
            <h2>Naskahmu masih kosong</h2>
            <p>
              Bab editor adalah bab outline dari Menara Plot. Buat outline dulu,
              tanam kartu scene di Hutan Scene, atau mulai langsung dengan bab bebas.
            </p>
            <div className="opening-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  closeEditor()
                  selectStage('menara-plot')
                }}
              >
                Buat outline di Menara Plot
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleAddChapter}>
                <PlusIcon /> Tambah bab bebas
              </button>
            </div>
          </section>
        )}
      </div>
      {entries.length > 0 && (
        <nav className="editor-bottom-nav" role="tablist" aria-label="Panel editor">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'editor'}
            className={`editor-bottom-tab${mobileTab === 'editor' ? ' editor-bottom-tab-active' : ''}`}
            onClick={() => setMobileTab('editor')}
          >
            <FeatherIcon /> Editor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'bab'}
            className={`editor-bottom-tab${mobileTab === 'bab' ? ' editor-bottom-tab-active' : ''}`}
            onClick={() => setMobileTab('bab')}
          >
            <BookIcon /> Bab
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'referensi'}
            className={`editor-bottom-tab${mobileTab === 'referensi' ? ' editor-bottom-tab-active' : ''}`}
            onClick={() => setMobileTab('referensi')}
          >
            <LayersIcon /> Referensi
          </button>
        </nav>
      )}
      {/* Nara melayang di tepi kanan; mode fokus menyembunyikannya. */}
      {!focusMode && <EditorNaraDock entry={selected} />}
    </div>
  )
}
