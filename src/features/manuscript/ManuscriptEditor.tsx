import { useEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useAppStore } from '../../lib/store'
import {
  buildManuscriptExport,
  countWords,
  entryWordCount,
  manuscriptEntries,
  manuscriptFilename,
  textToDoc,
  totalWordCount,
  type ManuscriptEntry,
} from '../../lib/manuscript'
import type { RichTextDocument } from '../../lib/types'
import {
  BackIcon,
  BookIcon,
  DownloadIcon,
  FeatherIcon,
  FocusIcon,
  PlusIcon,
  TrashIcon,
} from '../../components/icons'

function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function EditorPane({ entry }: { entry: ManuscriptEntry }) {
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
      const text = current.getText({ blockSeparator: '\n\n' })
      setLocalText(text)
      pendingRef.current = { doc: current.getJSON() as RichTextDocument, text }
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
  const statusText = pending
    ? 'Menyimpan…'
    : saveStatus === 'error'
      ? 'Penyimpanan gagal — ekspor naskah agar tulisanmu aman.'
      : saveStatus === 'saving'
        ? 'Menyimpan…'
        : `Tersimpan${savedAt ? ` ${savedAt}` : ''} — aman untuk dimuat ulang`

  const setTitle = (judul: string) => {
    if (entry.kind === 'scene' && entry.scene) updateScene(entry.scene.id, { judul })
    if (entry.kind === 'chapter' && entry.chapter) updateOutlineChapter(entry.chapter.id, { judul })
  }

  return (
    <section className="editor-pane" aria-label={`Editor ${entry.judul || 'tanpa judul'}`}>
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
        <p className="editor-counts" role="status">
          Scene ini: <strong>{words} kata</strong>
        </p>
        <p className="save-status" role="status">
          {statusText}
        </p>
      </div>

      <div className="editor-toolbar" role="toolbar" aria-label="Format teks">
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
          className={`btn btn-ghost btn-small${editor?.isActive('heading', { level: 2 }) ? ' toolbar-active' : ''}`}
          aria-pressed={editor?.isActive('heading', { level: 2 }) ?? false}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          Judul bagian
        </button>
        <button
          type="button"
          className={`btn btn-ghost btn-small${editor?.isActive('blockquote') ? ' toolbar-active' : ''}`}
          aria-pressed={editor?.isActive('blockquote') ?? false}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        >
          Kutipan
        </button>
      </div>

      <div className="editor-paper">
        <EditorContent editor={editor} />
      </div>
      <p className="editor-note">
        Editor tidak pernah mengubah tulisanmu sendiri. Semua kata di sini milikmu dan
        tersimpan hanya di perangkat ini.
      </p>
    </section>
  )
}

export default function ManuscriptEditor() {
  const data = useAppStore((state) => state.data)
  const loaded = useAppStore((state) => state.loaded)
  const editorEntryId = useAppStore((state) => state.editorEntryId)
  const closeEditor = useAppStore((state) => state.closeEditor)
  const addOutlineChapter = useAppStore((state) => state.addOutlineChapter)
  const removeOutlineChapter = useAppStore((state) => state.removeOutlineChapter)
  const selectStage = useAppStore((state) => state.selectStage)
  const [focusMode, setFocusMode] = useState(false)
  // Pilihan pengguna di dalam editor menang; tanpa pilihan, ikuti entri
  // yang diminta saat editor dibuka (mis. "Tulis scene ini").
  const [pickedId, setSelectedId] = useState<string | null>(null)
  const selectedId = pickedId ?? editorEntryId

  const entries = useMemo(() => manuscriptEntries(data.project), [data.project])
  const selected =
    entries.find((entry) => entry.entryId === selectedId) ?? entries[0] ?? null
  const total = totalWordCount(data.project)
  const chapters = [...new Set(entries.map((entry) => entry.bab))].sort((a, b) => a - b)

  const handleAddChapter = () => {
    // Bab bebas di editor menjadi bab outline baru (tampil juga di Menara Plot).
    const id = addOutlineChapter()
    setSelectedId(`chapter:${id}`)
  }

  const handleExport = (format: 'md' | 'txt') => {
    downloadText(
      manuscriptFilename(data.project, format),
      buildManuscriptExport(data.project, format),
      format === 'md' ? 'text/markdown' : 'text/plain',
    )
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

  return (
    <div className={`editor-shell${focusMode ? ' editor-focus' : ''}`}>
      <header className="editor-header">
        <button type="button" className="btn btn-ghost" onClick={closeEditor}>
          <BackIcon /> Kembali ke peta
        </button>
        <div className="editor-heading">
          <h1 className="editor-title">Editor naskah</h1>
          <p className="editor-total" role="status">
            Total {total} kata
          </p>
        </div>
        <div className="editor-header-actions">
          <button
            type="button"
            className="btn btn-ghost"
            aria-pressed={focusMode}
            onClick={() => setFocusMode((value) => !value)}
          >
            <FocusIcon /> {focusMode ? 'Keluar mode fokus' : 'Mode fokus'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => handleExport('md')}>
            <DownloadIcon /> Ekspor .md
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => handleExport('txt')}>
            <DownloadIcon /> Ekspor .txt
          </button>
        </div>
      </header>

      {entries.length > 0 && (
        <div className="field editor-mobile-picker">
          <label htmlFor="editor-pemilih">Pilih scene atau bab</label>
          <select
            id="editor-pemilih"
            className="input"
            value={selected?.entryId ?? ''}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {entries.map((entry) => (
              <option key={entry.entryId} value={entry.entryId}>
                Bab {entry.bab} · {entry.judul.trim() || 'Tanpa judul'} ({entryWordCount(entry)} kata)
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="editor-body">
        <aside className="editor-list" aria-label="Daftar bab dan scene">
          {chapters.map((bab) => (
            <section key={bab} aria-label={`Bab ${bab}`} className="editor-chapter">
              <h2 className="editor-chapter-title">
                Bab {bab}
                {data.project.outline[bab - 1]?.judul.trim()
                  ? ` — ${data.project.outline[bab - 1]!.judul.trim()}`
                  : ''}
              </h2>
              <ul>
                {entries
                  .filter((entry) => entry.bab === bab)
                  .map((entry) => (
                    <li key={entry.entryId}>
                      <button
                        type="button"
                        className={`editor-entry${selected?.entryId === entry.entryId ? ' editor-entry-selected' : ''}`}
                        aria-current={selected?.entryId === entry.entryId ? 'true' : undefined}
                        onClick={() => setSelectedId(entry.entryId)}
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
          ))}
          <button type="button" className="btn btn-secondary" onClick={handleAddChapter}>
            <PlusIcon /> Tambah bab bebas
          </button>
          {selected?.kind === 'chapter' && selected.chapter && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                removeOutlineChapter(selected.chapter!.id)
                setSelectedId(null)
              }}
            >
              <TrashIcon /> Hapus bab ini
            </button>
          )}

          <section className="editor-reference" aria-label="Referensi story bible">
            <h2 className="editor-chapter-title">Referensi</h2>
            {data.project.characters.length > 0 && (
              <>
                <h3>Karakter</h3>
                <ul>
                  {data.project.characters.map((character) => (
                    <li key={character.id}>
                      {character.nama.trim() || '(tanpa nama)'} — {character.peran}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {data.project.lokasi.some((item) => item.trim()) && (
              <>
                <h3>Lokasi</h3>
                <ul>
                  {data.project.lokasi
                    .map((item) => item.trim())
                    .filter(Boolean)
                    .map((location) => (
                      <li key={location}>{location}</li>
                    ))}
                </ul>
              </>
            )}
            {data.project.aturanDunia.trim() && (
              <>
                <h3>Aturan dunia</h3>
                <p>{data.project.aturanDunia}</p>
              </>
            )}
          </section>
        </aside>

        {selected ? (
          <EditorPane key={selected.entryId} entry={selected} />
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
    </div>
  )
}
