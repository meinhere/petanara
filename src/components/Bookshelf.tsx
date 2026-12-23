import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useAppStore } from '../lib/store'
import { createNewBook, switchLocalBook } from '../lib/sync'
import { formatDateTime } from '../lib/sync/status'
import { BookIcon, CheckIcon, CloudIcon, PlusIcon } from './icons'
import {
  COVER_SIDES,
  COVER_SIDE_LABELS,
  type CoverSide,
} from '../lib/types'
import { coverBytesEstimate, processCoverFile } from '../lib/cover'
import { displayTitle } from '../lib/manuscript'

// Chunk 3D rak/buku dimuat hanya saat diminta; rak 2D tetap bawaan.
const Shelf3D = lazy(() => import('../features/bookshelf3d/Shelf3D'))
const BookViewer3D = lazy(
  () => import('../features/bookshelf3d/BookViewer3D'),
)

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    )
  } catch {
    return false
  }
}

/**
 * Rak buku: semua buku lokal di perangkat ini. Membuat buku baru tidak
 * menghapus buku lama; menghapus hanya bisa untuk buku non-aktif dan
 * selalu dengan konfirmasi yang menyebut judulnya.
 */
export default function Bookshelf({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const books = useAppStore((state) => state.books)
  const deleteBook = useAppStore((state) => state.deleteBook)
  const project = useAppStore((state) => state.data.project)
  const setCover = useAppStore((state) => state.setCover)
  const [view3d, setView3d] = useState(false)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [coverError, setCoverError] = useState<string | null>(null)
  const [coverBusy, setCoverBusy] = useState<CoverSide | null>(null)
  const coverInputs = useRef<Partial<Record<CoverSide, HTMLInputElement | null>>>({})
  const activeTitle = displayTitle(project)
  const [busy, setBusy] = useState(false)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (open) headingRef.current?.focus()
  }, [open ])

  if (!open) return null

  const run = async (action: () => Promise<boolean>) => {
    setBusy(true)
    try {
      const done = await action()
      if (done) {
        setConfirmingId(null)
        onClose()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bookshelf-backdrop">
      <section
        className="bookshelf-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bookshelf-title"
      >
        <div className="bookshelf-head">
          <h2 id="bookshelf-title" ref={headingRef} tabIndex={-1}>
            <BookIcon /> Rak bukumu
          </h2>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Tutup
          </button>
        </div>
        <div className="bookshelf-view-toggle" role="group" aria-label="Tampilan rak">
          <button
            type="button"
            className={`btn ${view3d ? 'btn-ghost' : 'btn-secondary'}`}
            aria-pressed={!view3d}
            onClick={() => setView3d(false)}
          >
            Rak 2D
          </button>
          <button
            type="button"
            className={`btn ${view3d ? 'btn-secondary' : 'btn-ghost'}`}
            aria-pressed={view3d}
            onClick={() => {
              if (!webglAvailable()) {
                setCoverError(
                  'Perangkat ini tidak mendukung WebGL, jadi rak 3D tidak bisa ditampilkan. Rak 2D tetap bisa dipakai.',
                )
                return
              }
              setCoverError(null)
              setView3d(true)
            }}
          >
            Lihat rak 3D
          </button>
        </div>
        {coverError && (
          <p className="app-alert" role="alert">
            {coverError}
          </p>
        )}
        {view3d && (
          <Suspense fallback={<p role="status">Memuat rak 3D…</p>}>
            <Shelf3D
              books={books}
              busy={busy}
              onOpen={(id) => {
                setConfirmingId(null)
                void run(() => switchLocalBook(id))
              }}
            />
          </Suspense>
        )}
        <p className="bookshelf-intro">
          Setiap buku punya perjalanan 8 tahapnya sendiri. Membuat buku baru
          tidak menghapus buku yang sudah ada — kamu bisa berpindah kapan pun.
        </p>
        <div className="bookshelf-list">
          {books.map((book) => {
            const confirming = confirmingId === book.id
            return (
              <div key={book.id} className="account-project-card">
                <button
                  type="button"
                  className={`account-project${book.active ? ' account-project-active' : ''}`}
                  aria-current={book.active ? 'true' : undefined}
                  disabled={busy}
                  onClick={() => {
                    if (book.active) return
                    setConfirmingId(null)
                    void run(() => switchLocalBook(book.id))
                  }}
                >
                  <span className="account-project-title">
                    {book.title}
                    {book.active && <CheckIcon />}
                    {book.cloudProjectId && (
                      <span className="bookshelf-cloud" title="Tersinkron ke cloud">
                        <CloudIcon />
                      </span>
                    )}
                  </span>
                  <span className="account-project-meta">
                    {book.wordCount.toLocaleString('id-ID')} kata ·{' '}
                    {book.completedStages} dari 8 tahap · diubah{' '}
                    {formatDateTime(book.updatedAt)}
                  </span>
                  {book.active && (
                    <span className="account-project-active-label">
                      Sedang dibuka
                    </span>
                  )}
                </button>
                {!book.active && !confirming && (
                  <button
                    type="button"
                    className="btn btn-ghost account-project-delete"
                    aria-label={`Hapus buku ${book.title}`}
                    disabled={busy}
                    onClick={() => setConfirmingId(book.id)}
                  >
                    Hapus
                  </button>
                )}
                {!book.active && confirming && (
                  <div
                    className="account-project-confirm"
                    role="group"
                    aria-label={`Konfirmasi hapus buku ${book.title}`}
                  >
                    <p>
                      Hapus &ldquo;{book.title}&rdquo; (
                      {book.wordCount.toLocaleString('id-ID')} kata) dari
                      perangkat ini? Penghapusan ini tidak bisa dibatalkan.
                      {book.cloudProjectId
                        ? ' Salinan cloud-nya tetap ada dan bisa dibuka lagi dari menu Akun, bagian Salinan cloud di luar rak.'
                        : ' Ekspor JSON dulu bila kamu ingin menyimpannya.'}
                    </p>
                    <div className="account-project-confirm-actions">
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true)
                          void deleteBook(book.id).finally(() => {
                            setBusy(false)
                            setConfirmingId(null)
                          })
                        }}
                      >
                        Ya, hapus &ldquo;{book.title}&rdquo;
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() => setConfirmingId(null)}
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <section className="cover-manager" aria-label="Sampul buku aktif">
          <h3>Sampul &ldquo;{activeTitle}&rdquo;</h3>
          <p>
            Unggah sampul depan, belakang, dan punggung untuk dilihat
            sebagai buku 3D. Gambar dikompres otomatis (sisi terpanjang
            maks 1024px) sebelum disimpan dan tersinkron bersama buku
            ini — saat ini sekitar{' '}
            {Math.round(coverBytesEstimate(project.covers) / 1024)} KB.
          </p>
          <div className="cover-sides">
            {COVER_SIDES.map((side) => {
              const cover = project.covers[side]
              return (
                <div key={side} className="cover-side">
                  <span className="cover-side-label">
                    {COVER_SIDE_LABELS[side]}
                  </span>
                  {cover ? (
                    <img
                      className="cover-side-preview"
                      src={cover}
                      alt={`Pratinjau ${COVER_SIDE_LABELS[side].toLowerCase()} ${activeTitle}`}
                    />
                  ) : (
                    <span className="cover-side-empty">Belum diunggah</span>
                  )}
                  <input
                    ref={(el) => {
                      coverInputs.current[side] = el
                    }}
                    type="file"
                    accept="image/*"
                    className="visually-hidden"
                    aria-label={`Pilih gambar ${COVER_SIDE_LABELS[side].toLowerCase()}`}
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (!file) return
                      setCoverError(null)
                      setCoverBusy(side)
                      void processCoverFile(file)
                        .then((dataUrl) => setCover(side, dataUrl))
                        .catch((error: unknown) =>
                          setCoverError(
                            error instanceof Error
                              ? error.message
                              : 'Unggah sampul gagal. Coba gambar lain.',
                          ),
                        )
                        .finally(() => setCoverBusy(null))
                    }}
                  />
                  <div className="cover-side-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={coverBusy !== null}
                      onClick={() => coverInputs.current[side]?.click()}
                    >
                      {coverBusy === side
                        ? 'Mengolah…'
                        : cover
                          ? 'Ganti'
                          : 'Unggah'}
                    </button>
                    {cover && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={coverBusy !== null}
                        aria-label={`Hapus ${COVER_SIDE_LABELS[side].toLowerCase()}`}
                        onClick={() => setCover(side, null)}
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            aria-expanded={viewerOpen}
            onClick={() => {
              if (!webglAvailable()) {
                setCoverError(
                  'Perangkat ini tidak mendukung WebGL, jadi buku 3D tidak bisa ditampilkan.',
                )
                return
              }
              setCoverError(null)
              setViewerOpen((value) => !value)
            }}
          >
            {viewerOpen ? 'Tutup buku 3D' : 'Lihat buku 3D'}
          </button>
          {viewerOpen && (
            <Suspense fallback={<p role="status">Memuat buku 3D…</p>}>
              <BookViewer3D title={activeTitle} covers={project.covers} />
            </Suspense>
          )}
        </section>
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={busy}
          onClick={() => void run(createNewBook)}
        >
          <PlusIcon /> Buku baru
        </button>
      </section>
    </div>
  )
}
