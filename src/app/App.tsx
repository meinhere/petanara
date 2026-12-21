import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useAppStore } from '../lib/store'
import { exportProject, importProject } from '../lib/repository'
import StagePanel from '../features/stage-wizard/StagePanel'
import StageList2D from '../features/journey-map/StageList2D'
import {
  DownloadIcon,
  ListIcon,
  MapIcon,
  MoonIcon,
  ResetIcon,
  SunIcon,
  UploadIcon,
} from '../components/icons'

// Chunk 3D dimuat terpisah agar kerangka aplikasi tampil lebih dulu.
const JourneyMap = lazy(() => import('../features/journey-map/JourneyMap'))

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
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const resetDemo = useAppStore((state) => state.resetDemo)
  const importData = useAppStore((state) => state.importData)
  const fileInput = useRef<HTMLInputElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)

  useEffect(() => {
    void load()
  }, [load])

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

  const handleExport = () => {
    const blob = new Blob([exportProject(data)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'petanara-proyek.json'
    anchor.click()
    URL.revokeObjectURL(url)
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

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-name">PetaNara</span>
          <span className="brand-progress" role="status">
            {completedCount} dari 8 tahap
          </span>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setMode(mode === '3d' ? '2d' : '3d')}
            aria-pressed={mode === '2d'}
          >
            {mode === '3d' ? <ListIcon /> : <MapIcon />}
            {mode === '3d' ? 'Mode 2D' : 'Mode 3D'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}
            aria-pressed={theme === 'night'}
          >
            {theme === 'night' ? <SunIcon /> : <MoonIcon />}
            {theme === 'night' ? 'Perkamen Siang' : 'Atlas Malam'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleExport}>
            <DownloadIcon /> Ekspor JSON
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => fileInput.current?.click()}
          >
            <UploadIcon /> Impor JSON
          </button>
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
          {confirmReset ? (
            <span className="reset-confirm">
              <span>Hapus semua progress?</span>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setConfirmReset(false)
                  void resetDemo()
                }}
              >
                Ya, reset
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)}>
                Batal
              </button>
            </span>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(true)}>
              <ResetIcon /> Reset demo
            </button>
          )}
        </div>
      </header>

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
      </main>
    </div>
  )
}
