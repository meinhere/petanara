import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { useAppStore } from '../../lib/store'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { displayTitle, exportFilename } from '../../lib/manuscript'
import { buildReadingHtml } from './exports'
import { downloadText } from './download'
import { BibleSummary, ChapterSections } from './ManuscriptView'
import {
  buildReaderPages,
  clampZoom,
  fitZoom,
  loadReaderZoom,
  nextRotation,
  rotationScale,
  saveReaderZoom,
  stepZoom,
  READER_ZOOM_MAX,
  READER_ZOOM_MIN,
  type ReaderRotation,
} from './readerPages'
import {
  BackIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
  FocusIcon,
  MenuIcon,
  MinusIcon,
  MoreVerticalIcon,
  PlusIcon,
  RotateIcon,
} from '../../components/icons'

/**
 * Halaman baca (#baca) sebagai pembaca dokumen berhalaman: halaman judul,
 * ringkasan cerita, lalu satu halaman per bab. Bilah atas meniru penampil
 * dokumen (daftar isi, indikator halaman, zoom, fit, rotate) dengan token
 * desain PetaNara. Lembar berukuran tetap setinggi area baca dan menggulir
 * di dalamnya, sehingga putaran 90°/270° bekerja seperti penampil dokumen.
 */
export default function ReadingPage() {
  const data = useAppStore((state) => state.data)
  const loaded = useAppStore((state) => state.loaded)
  const closeReader = useAppStore((state) => state.closeReader)
  const openPrint = useAppStore((state) => state.openPrint)
  const openEditor = useAppStore((state) => state.openEditor)
  const recordExport = useAppStore((state) => state.recordExport)
  const project = data.project
  const title = displayTitle(project)
  const pages = useMemo(() => buildReaderPages(project), [project])

  // Mobile (≤767px): judul novel disembunyikan dan kedua tombol unduh
  // menjadi dropdown titik tiga di kanan topbar.
  const isMobile = useMediaQuery('(max-width: 767px)')

  const [pageIndex, setPageIndex] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false)
  const [zoom, setZoom] = useState<number>(() => loadReaderZoom())
  const [rotation, setRotation] = useState<ReaderRotation>(0)
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const [sheetSize, setSheetSize] = useState({ width: 0, height: 0 })

  const stageRef = useRef<HTMLDivElement>(null)
  const sheetWrapRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const hamburgerRef = useRef<HTMLButtonElement>(null)
  const tocFirstItemRef = useRef<HTMLButtonElement>(null)
  const downloadMenuRef = useRef<HTMLDivElement>(null)
  const downloadTriggerRef = useRef<HTMLButtonElement>(null)
  const downloadFirstItemRef = useRef<HTMLButtonElement>(null)

  const safePageIndex = Math.min(pageIndex, pages.length - 1)
  const page = pages[safePageIndex]!

  const goToPage = useCallback(
    (index: number) => {
      setPageIndex(Math.min(pages.length - 1, Math.max(0, index)))
    },
    [pages.length],
  )

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false)
    hamburgerRef.current?.focus()
  }, [])

  const closeDownloadMenu = useCallback((refocus = false) => {
    setDownloadMenuOpen(false)
    if (refocus) downloadTriggerRef.current?.focus()
  }, [])

  // Menu unduh hanya ada di mobile; di desktop dianggap tertutup.
  const downloadMenuVisible = downloadMenuOpen && isMobile

  // Fokus masuk ke item pertama menu unduh saat dibuka.
  useEffect(() => {
    if (downloadMenuVisible) downloadFirstItemRef.current?.focus()
  }, [downloadMenuVisible])

  // Klik di luar menu unduh menutupnya.
  useEffect(() => {
    if (!downloadMenuVisible) return
    const onPointerDown = (event: PointerEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(event.target as Node)
      ) {
        setDownloadMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [downloadMenuVisible])

  // Perpindahan halaman selalu mulai dari atas halaman tujuan.
  useEffect(() => {
    if (sheetRef.current) sheetRef.current.scrollTop = 0
  }, [safePageIndex])

  useEffect(() => {
    saveReaderZoom(zoom)
  }, [zoom])

  // Ukur area baca dan lembar untuk skala penyesuaian saat diputar.
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const stage = stageRef.current
    const wrap = sheetWrapRef.current
    if (!stage || !wrap) return
    const observer = new ResizeObserver(() => {
      setStageSize({ width: stage.clientWidth, height: stage.clientHeight })
      setSheetSize({ width: wrap.offsetWidth, height: wrap.offsetHeight })
    })
    observer.observe(stage)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [loaded])

  // Fokus masuk ke daftar isi saat dibuka.
  useEffect(() => {
    if (drawerOpen) tocFirstItemRef.current?.focus()
  }, [drawerOpen])

  // Panah keyboard berpindah halaman; Escape menutup daftar isi/menu unduh.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && downloadMenuVisible) {
        closeDownloadMenu(true)
        return
      }
      if (event.key === 'Escape' && drawerOpen) {
        closeDrawer()
        return
      }
      if (drawerOpen || downloadMenuVisible) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goToPage(safePageIndex - 1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goToPage(safePageIndex + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen, downloadMenuVisible, closeDrawer, closeDownloadMenu, goToPage, safePageIndex])

  const handleDownloadHtml = () => {
    downloadText(exportFilename(project, 'html'), buildReadingHtml(project), 'text/html')
    recordExport('html')
  }

  const handleFit = () => {
    const stage = stageRef.current
    if (!stage) return
    // Kurangi padding area baca agar lembar pas tanpa menyentuh tepi.
    setZoom(fitZoom(stage.clientWidth - 32))
  }

  if (!loaded) {
    return (
      <div className="reading-shell">
        <p className="editor-loading" role="status">
          Memuat halaman baca…
        </p>
      </div>
    )
  }

  const scale = rotationScale(
    rotation,
    sheetSize.width,
    sheetSize.height,
    stageSize.width - 32,
    stageSize.height - 32,
  )
  const sheetStyle = {
    '--reader-zoom': zoom / 100,
  } as CSSProperties

  return (
    <div className="reading-shell">
      <h1 className="visually-hidden">Halaman baca</h1>
      <header className="reader-topbar">
        <div className="reader-topbar-left">
          <button
            ref={hamburgerRef}
            type="button"
            className="reader-tool-btn"
            aria-label="Daftar isi"
            aria-expanded={drawerOpen}
            aria-controls="reader-toc"
            onClick={() => (drawerOpen ? closeDrawer() : setDrawerOpen(true))}
          >
            <MenuIcon />
          </button>
          <button
            type="button"
            className="reader-tool-btn reader-back-btn"
            aria-label="Kembali ke peta"
            onClick={closeReader}
          >
            <BackIcon />
            <span className="reader-back-label">Kembali ke peta</span>
          </button>
          {!isMobile && (
            <span className="reader-topbar-title" title={title}>
              {title}
            </span>
          )}
        </div>

        <div className="reader-topbar-center" role="group" aria-label="Kontrol halaman baca">
          <span
            className="reader-page-indicator"
            aria-live="polite"
            aria-label={`Halaman ${safePageIndex + 1} dari ${pages.length}`}
          >
            {safePageIndex + 1} / {pages.length}
          </span>
          <span className="reader-tool-divider" aria-hidden="true" />
          <button
            type="button"
            className="reader-tool-btn"
            aria-label="Zoom keluar"
            disabled={zoom <= READER_ZOOM_MIN}
            onClick={() => setZoom((value) => stepZoom(value, -1))}
          >
            <MinusIcon />
          </button>
          <button
            type="button"
            className="reader-zoom-value"
            aria-label={`Zoom ${zoom} persen. Klik untuk kembali ke 100 persen`}
            onClick={() => setZoom(clampZoom(100))}
          >
            {zoom}%
          </button>
          <button
            type="button"
            className="reader-tool-btn"
            aria-label="Zoom masuk"
            disabled={zoom >= READER_ZOOM_MAX}
            onClick={() => setZoom((value) => stepZoom(value, 1))}
          >
            <PlusIcon />
          </button>
          <button
            type="button"
            className="reader-tool-btn"
            aria-label="Pas ke lebar layar"
            onClick={handleFit}
          >
            <FocusIcon />
          </button>
          <button
            type="button"
            className="reader-tool-btn"
            aria-label={`Putar halaman. Sekarang ${rotation} derajat`}
            onClick={() => setRotation((value) => nextRotation(value))}
          >
            <RotateIcon />
          </button>
        </div>

        <div className="reader-topbar-right">
          {isMobile ? (
            <div className="reader-download-menu-wrap" ref={downloadMenuRef}>
              <button
                ref={downloadTriggerRef}
                type="button"
                className="reader-tool-btn reader-download-trigger"
                aria-label="Menu unduh"
                aria-haspopup="menu"
                aria-expanded={downloadMenuVisible}
                aria-controls="reader-download-menu"
                onClick={() => setDownloadMenuOpen((open) => !open)}
              >
                <MoreVerticalIcon />
              </button>
              {downloadMenuVisible && (
                <div
                  id="reader-download-menu"
                  className="reader-download-menu"
                  role="menu"
                  aria-label="Unduh naskah"
                >
                  <button
                    ref={downloadFirstItemRef}
                    type="button"
                    className="reader-download-menu-item"
                    role="menuitem"
                    onClick={() => {
                      closeDownloadMenu()
                      handleDownloadHtml()
                    }}
                  >
                    <DownloadIcon /> Unduh HTML
                  </button>
                  <button
                    type="button"
                    className="reader-download-menu-item"
                    role="menuitem"
                    onClick={() => {
                      closeDownloadMenu()
                      openPrint()
                    }}
                  >
                    <DownloadIcon /> Ekspor PDF
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-secondary reader-download-btn"
                aria-label="Unduh HTML"
                onClick={handleDownloadHtml}
              >
                <DownloadIcon />
                <span className="reader-download-label">Unduh HTML</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary reader-download-btn"
                aria-label="Ekspor PDF"
                onClick={openPrint}
              >
                <DownloadIcon />
                <span className="reader-download-label">Ekspor PDF</span>
              </button>
            </>
          )}
        </div>
      </header>

      <div className="reader-stage" ref={stageRef}>
        <div
          className="reader-sheet-wrap"
          ref={sheetWrapRef}
          style={{
            ...sheetStyle,
            transform: `rotate(${rotation}deg) scale(${scale})`,
          }}
        >
          <article
            className="reader-sheet"
            ref={sheetRef}
            aria-label={`${page.label}, halaman ${safePageIndex + 1} dari ${pages.length}`}
          >
            {page.kind === 'judul' && (
              <div className="reader-title-page">
                <p className="reading-kicker">Halaman baca PetaNara</p>
                <h2>{title}</h2>
                {project.logline.trim() && (
                  <p className="reading-logline">{project.logline.trim()}</p>
                )}
                <p className="reading-note" role="note">
                  Tautan #baca ini hanya bekerja di perangkat ini karena naskahmu
                  tersimpan lokal. Untuk membagikan ke pembaca, unduh berkas
                  HTML-nya lewat tombol Unduh HTML di kanan atas (di HP, di
                  dalam menu titik tiga) — berkas itu bisa dibuka di mana saja.
                </p>
              </div>
            )}
            {page.kind === 'ringkasan' && <BibleSummary project={project} />}
            {page.kind === 'bab' && page.chapter && (
              <section className="reading-chapter">
                <h2>{page.chapter.heading}</h2>
                <ChapterSections chapter={page.chapter} />
              </section>
            )}
            {page.kind === 'kosong' && (
              <section className="reading-chapter">
                <h2>Naskah masih kosong</h2>
                <p>Buat outline dan tulis bab pertamamu, lalu halaman ini akan terisi.</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openEditor()}
                >
                  Buka editor naskah
                </button>
              </section>
            )}
          </article>
        </div>

        <button
          type="button"
          className="reader-page-btn reader-page-btn-prev"
          aria-label="Halaman sebelumnya"
          disabled={safePageIndex === 0}
          onClick={() => goToPage(safePageIndex - 1)}
        >
          <ChevronLeftIcon />
        </button>
        <button
          type="button"
          className="reader-page-btn reader-page-btn-next"
          aria-label="Halaman berikutnya"
          disabled={safePageIndex === pages.length - 1}
          onClick={() => goToPage(safePageIndex + 1)}
        >
          <ChevronRightIcon />
        </button>
      </div>

      {drawerOpen && (
        <>
          <button
            type="button"
            className="reader-toc-backdrop"
            aria-label="Tutup daftar isi"
            onClick={closeDrawer}
          />
          <aside id="reader-toc" className="reader-toc" aria-label="Daftar isi">
            <div className="reader-toc-head">
              <h2>Daftar isi</h2>
              <button
                type="button"
                className="reader-tool-btn"
                aria-label="Tutup daftar isi"
                onClick={closeDrawer}
              >
                <CloseIcon />
              </button>
            </div>
            <nav aria-label="Halaman naskah">
              <ol className="reader-toc-list">
                {pages.map((item, index) => (
                  <li key={item.id}>
                    <button
                      ref={index === 0 ? tocFirstItemRef : undefined}
                      type="button"
                      className={
                        index === safePageIndex
                          ? 'reader-toc-item active'
                          : 'reader-toc-item'
                      }
                      aria-current={index === safePageIndex ? 'page' : undefined}
                      onClick={() => {
                        goToPage(index)
                        closeDrawer()
                      }}
                    >
                      <span className="reader-toc-label">{item.label}</span>
                      {item.wordCount !== undefined && (
                        <span className="reader-toc-words">
                          {item.wordCount.toLocaleString('id-ID')} kata
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>
        </>
      )}
    </div>
  )
}
