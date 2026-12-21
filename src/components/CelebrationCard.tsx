import { useEffect, useRef, useState } from 'react'
import { useAppStore, useMotionEnabled } from '../lib/store'
import { CloseIcon, DownloadIcon } from './icons'

const PARTICLES = [
  { left: '6%', delay: '0s', size: 8 },
  { left: '14%', delay: '.35s', size: 6 },
  { left: '22%', delay: '.7s', size: 10 },
  { left: '31%', delay: '.15s', size: 7 },
  { left: '40%', delay: '.9s', size: 9 },
  { left: '48%', delay: '.5s', size: 6 },
  { left: '56%', delay: '.25s', size: 11 },
  { left: '64%', delay: '.8s', size: 7 },
  { left: '72%', delay: '.45s', size: 9 },
  { left: '80%', delay: '.1s', size: 6 },
  { left: '88%', delay: '.65s', size: 10 },
  { left: '94%', delay: '.3s', size: 7 },
]

export default function CelebrationCard() {
  const dismissCelebration = useAppStore((state) => state.dismissCelebration)
  const showStage = useAppStore((state) => state.showStage)
  const openReader = useAppStore((state) => state.openReader)
  const resetDemo = useAppStore((state) => state.resetDemo)
  const motionEnabled = useMotionEnabled()
  const [confirmReset, setConfirmReset] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const handleDownload = () => {
    dismissCelebration()
    showStage('gerbang-terbit')
  }

  const handleRead = () => {
    dismissCelebration()
    openReader()
  }

  const handleReset = async () => {
    setConfirmReset(false)
    await resetDemo()
  }

  return (
    <div className="celebration-overlay">
      {motionEnabled && (
        <div className="celebration-particles" aria-hidden="true">
          {PARTICLES.map((particle, index) => (
            <span
              key={index}
              style={{
                left: particle.left,
                width: particle.size,
                height: particle.size,
                animationDelay: particle.delay,
              }}
            />
          ))}
        </div>
      )}
      <section
        className="celebration-card"
        role="dialog"
        aria-modal="true"
        aria-label="Perayaan perjalanan tuntas"
      >
        <button
          type="button"
          className="icon-btn celebration-close"
          onClick={dismissCelebration}
          aria-label="Tutup perayaan"
        >
          <CloseIcon />
        </button>
        <p className="reading-kicker">8 dari 8 tahap</p>
        <h2 ref={headingRef} tabIndex={-1}>
          Perjalananmu tuntas — bab 1 siap dibagikan
        </h2>
        <p>
          Dari premis sampai gerbang terbit, jalurmu menyala penuh. Unduh naskahmu,
          baca seperti pembaca pertamamu, atau mulai perjalanan baru.
        </p>
        {confirmReset ? (
          <div className="celebration-confirm">
            <p>Hapus semua progress dan mulai proyek baru?</p>
            <div className="opening-actions">
              <button type="button" className="btn btn-danger" onClick={() => void handleReset()}>
                Ya, reset
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)}>
                Batal
              </button>
            </div>
          </div>
        ) : (
          <div className="celebration-actions">
            <button type="button" className="btn btn-primary" onClick={handleDownload}>
              <DownloadIcon /> Unduh naskah
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleRead}>
              Lihat halaman baca
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(true)}>
              Mulai proyek baru
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
