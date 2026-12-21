import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useAppStore } from '../lib/store'
import { exportProject, importProject } from '../lib/repository'
import StagePanel from '../features/stage-wizard/StagePanel'
import StageList2D from '../features/journey-map/StageList2D'
import ReadingPage from '../features/publish/ReadingPage'
import PrintView from '../features/publish/PrintView'
import CelebrationCard from '../components/CelebrationCard'
import BackupBanner from '../components/BackupBanner'
import MotionControl, { CompactLabelOptions, MotionOptions } from '../components/MotionControl'
import {
  BookIcon,
  DownloadIcon,
  EyeIcon,
  ListIcon,
  MapIcon,
  MenuIcon,
  MoonIcon,
  ResetIcon,
  SunIcon,
  UploadIcon,
} from '../components/icons'

// Chunk 3D dimuat terpisah agar kerangka aplikasi tampil lebih dulu.
const JourneyMap = lazy(() => import('../features/journey-map/JourneyMap'))
// Chunk editor (TipTap) terpisah: layar editor tidak memuat three.js,
// dan layar peta tidak memuat TipTap.
const ManuscriptEditor = lazy(() => import('../features/manuscript/ManuscriptEditor'))

function MapLoading() {
  return (
    <div className="map-loading" role="status">
      <p className="map-loading-title">Menyiapkan pulau…</p>
      <p>Peta 3D sedang dimuat. Bila perangkatmu lambat, mode 2D tetap bisa dipakai.</p>
    </div>
  )
}

export default function App() {
  const loaded = useAppStore((state) => state.loaded)
  const loadError = useAppStore((state) => state.loadError)
  const load = useAppStore((state) => state.load)
  const data = useAppStore((state) => state.data)
  const started = useAppStore((state) => state.started)
  const startJourney = useAppStore((state) => state.startJourney)
  const mode = useAppStore((state) => state.mode)
  const setMode = useAppStore((state) => state.setMode)
  const editorOpen = useAppStore((state) => state.editorOpen)
  const openEditor = useAppStore((state) => state.openEditor)
  const readerOpen = useAppStore((state) => state.readerOpen)
  const openReader = useAppStore((state) => state.openReader)
  const printOpen = useAppStore((state) => state.printOpen)
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const resetDemo = useAppStore((state) => state.resetDemo)
  const importData = useAppStore((state) => state.importData)
  const recordJsonExport = useAppStore((state) => state.recordJsonExport)
  const fileInput = useRef<HTMLInputElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void load()
  }, [load])

  // Hash adalah rute layar penuh: #editor, #baca, dan #cetak saling
  // eksklusif dan tidak satu pun me-render Canvas peta.
  useEffect(() => {
    const onHashChange = () => {
      const state = useAppStore.getState()
      if (window.location.hash === '#editor') {
        if (!state.editorOpen) state.openEditor()
      } else if (window.location.hash === '#baca') {
        if (!state.readerOpen) state.openReader()
      } else if (window.location.hash === '#cetak') {
        if (!state.printOpen) state.openPrint()
      } else {
        if (state.editorOpen) state.closeEditor()
        if (state.readerOpen) state.closeReader()
        if (state.printOpen) state.closePrint()
      }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    // Isian terakhir tidak boleh hilang bila tab ditutup di tengah debounce autosave.
    const flush = () => useAppStore.getState().flushSave()
    const onVisibility = () => {
      if (document.hidden) flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'night' ? 'night' : ''
  }, [theme])

  const closeMenu = () => {
    setMenuOpen(false)
    setConfirmReset(false)
  }

  // Menu hamburger HP: fokus masuk saat dibuka, Escape/klik luar menutup
  // dan fokus kembali ke tombol hamburger.
  useEffect(() => {
    if (!menuOpen) return
    menuRef.current?.querySelector<HTMLElement>('button')?.focus()
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        menuButtonRef.current &&
        !menuButtonRef.current.contains(target)
      ) {
        closeMenu()
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMenu()
        menuButtonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const handleExport = () => {
    const blob = new Blob([exportProject(data)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'petanara-proyek.json'
    anchor.click()
    URL.revokeObjectURL(url)
    recordJsonExport()
  }

  const handleImportFile = async (file: File) => {
    setImportError(null)
    try {
      const text = await file.text()
      await importData(importProject(text))
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : 'Impor gagal. Pilih file ekspor PetaNara yang utuh.',
      )
    }
  }

  const completedCount = data.completed.length

  // Aksi topbar yang sama dipakai bar desktop dan menu hamburger HP.
  const renderHeaderActions = (inMenu: boolean) => {
    const itemClass = inMenu ? 'btn btn-ghost menu-item' : 'btn btn-ghost'
    return (
      <>
        <button
          type="button"
          className={itemClass}
          onClick={() => setMode(mode === '3d' ? '2d' : '3d')}
          aria-pressed={mode === '2d'}
        >
          {mode === '3d' ? <ListIcon /> : <MapIcon />}
          {mode === '3d' ? 'Mode 2D' : 'Mode 3D'}
        </button>
        <button
          type="button"
          className={itemClass}
          onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}
          aria-pressed={theme === 'night'}
        >
          {theme === 'night' ? <SunIcon /> : <MoonIcon />}
          {theme === 'night' ? 'Perkamen Siang' : 'Atlas Malam'}
        </button>
        <button
          type="button"
          className={itemClass}
          onClick={() => {
            openEditor()
            if (inMenu) closeMenu()
          }}
        >
          <BookIcon /> Editor naskah
        </button>
        <button
          type="button"
          className={itemClass}
          onClick={() => {
            openReader()
            if (inMenu) closeMenu()
          }}
        >
          <EyeIcon /> Halaman baca
        </button>
        <button
          type="button"
          className={itemClass}
          onClick={() => {
            handleExport()
            if (inMenu) closeMenu()
          }}
        >
          <DownloadIcon /> Ekspor JSON
        </button>
        <button
          type="button"
          className={itemClass}
          onClick={() => {
            fileInput.current?.click()
            if (inMenu) closeMenu()
          }}
        >
          <UploadIcon /> Impor JSON
        </button>
        {confirmReset ? (
          <span className="reset-confirm">
            <span>Hapus semua progress?</span>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setConfirmReset(false)
                void resetDemo()
                if (inMenu) closeMenu()
              }}
            >
              Ya, reset
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)}>
              Batal
            </button>
          </span>
        ) : (
          <button type="button" className={itemClass} onClick={() => setConfirmReset(true)}>
            <ResetIcon /> Reset demo
          </button>
        )}
        {inMenu ? (
          <>
            <MotionOptions />
            <CompactLabelOptions />
          </>
        ) : (
          <MotionControl />
        )}
      </>
    )
  }

  const showCelebration =
    loaded && completedCount >= 8 && !data.celebrationSeen

  if (readerOpen) {
    return (
      <div className="app-shell">
        <ReadingPage />
      </div>
    )
  }

  if (printOpen) {
    return (
      <div className="app-shell">
        <PrintView />
      </div>
    )
  }

  // Layar editor menggantikan peta sepenuhnya: Canvas tidak dirender
  // dan chunk three.js tidak diminta di rute ini.
  if (editorOpen) {
    return (
      <div className="app-shell">
        <BackupBanner onExport={handleExport} />
        <Suspense
          fallback={
            <p className="editor-loading" role="status">
              Memuat editor naskah…
            </p>
          }
        >
          <ManuscriptEditor />
        </Suspense>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-name">PetaNara</span>
          <span className="brand-progress" role="status">
            {completedCount} dari 8 tahap
          </span>
        </div>
        <div className="header-actions">{renderHeaderActions(false)}</div>
        <button
          ref={menuButtonRef}
          type="button"
          className="icon-btn hamburger-btn"
          aria-label="Menu utama"
          aria-haspopup="true"
          aria-expanded={menuOpen}
          aria-controls="menu-utama"
          onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
        >
          <MenuIcon />
        </button>
        {menuOpen && (
          <div
            ref={menuRef}
            id="menu-utama"
            className="mobile-menu"
            role="group"
            aria-label="Menu utama"
          >
            {renderHeaderActions(true)}
          </div>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          aria-label="Pilih file JSON proyek PetaNara"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void handleImportFile(file)
            event.target.value = ''
          }}
        />
      </header>

      <BackupBanner onExport={handleExport} />

      {(loadError || importError) && (
        <p className="app-alert" role="alert">
          {importError ?? loadError}
        </p>
      )}

      <main className="app-main">
        {mode === '3d' ? (
          <Suspense fallback={<MapLoading />}>
            <JourneyMap />
          </Suspense>
        ) : (
          <StageList2D />
        )}

        {!started && loaded && (
          <section className="opening-card" aria-label="Pembuka PetaNara">
            <h1 className="opening-title">
              Selesaikan novel pertamamu, selangkah demi selangkah di peta duniamu sendiri.
            </h1>
            <p className="opening-text">
              Delapan lokasi di pulau ini adalah delapan tahap membuat novel — dari premis
              sampai terbit. Mulai dari Dermaga Premis, dan biarkan jalurmu menyala.
            </p>
            <div className="opening-actions">
              <button type="button" className="btn btn-primary" onClick={startJourney}>
                Mulai perjalanan
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setMode('2d')}>
                Pakai mode 2D
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => useAppStore.getState().dismissOpening()}
              >
                Lihat peta dulu
              </button>
            </div>
          </section>
        )}

        <StagePanel />
        {showCelebration && <CelebrationCard />}
      </main>
    </div>
  )
}
