import { useEffect, useRef, useState } from 'react'
import type { StageId } from '../../lib/types'
import { useMotionEnabled } from '../../lib/store'
import { FeatherIcon } from '../../components/icons'
import NaraPanel from './NaraPanel'
import { MENTOR_NAME } from './prompts'

/**
 * Pintu masuk Nara in-app: tombol ikon melayang menempel di tepi
 * kanan tengah layar (menghindari topbar, tab bawah editor, dan
 * tombol tahap sebelum/sesudah), membuka drawer dari kanan —
 * lebar nyaman untuk percakapan di desktop, layar penuh di HP.
 * Panel tetap terpasang saat tertutup agar pertanyaan, laporan,
 * dan kredit tidak hilang; editor di belakangnya tidak disentuh.
 */

interface NaraDockProps {
  stageId?: StageId
  editor?: { label: string; judul: string; teks: string }
}

export default function NaraDock({ stageId, editor }: NaraDockProps) {
  const [open, setOpen] = useState(false)
  const [kredit, setKredit] = useState<number | null>(null)
  const motionEnabled = useMotionEnabled()
  const fabRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const wasOpen = useRef(false)

  // Esc menutup; fokus masuk ke tombol tutup saat dibuka dan
  // kembali ke tombol ikon saat ditutup.
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) fabRef.current?.focus()
      wasOpen.current = false
      return
    }
    wasOpen.current = true
    drawerRef.current
      ?.querySelector<HTMLButtonElement>('[aria-label="Tutup Nara"]')
      ?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // Drawer tertutup tidak boleh menerima fokus keyboard/sentuh.
  useEffect(() => {
    const drawer = drawerRef.current
    if (drawer) {
      if (open) drawer.removeAttribute('inert')
      else drawer.setAttribute('inert', '')
    }
  }, [open])

  // Di HP keyboard virtual menyusutkan visual viewport; drawer
  // mengikuti tingginya agar kolom tanya tidak tertutup keyboard.
  useEffect(() => {
    if (!open) return
    const viewport = window.visualViewport
    const drawer = drawerRef.current
    if (!viewport || !drawer) return
    const apply = () => {
      drawer.style.height = `${viewport.height}px`
    }
    apply()
    viewport.addEventListener('resize', apply)
    return () => {
      viewport.removeEventListener('resize', apply)
      drawer.style.height = ''
    }
  }, [open])

  return (
    <>
      <button
        ref={fabRef}
        type="button"
        className="nara-fab"
        aria-label={`Buka ${MENTOR_NAME}`}
        aria-expanded={open}
        title={`Buka ${MENTOR_NAME}, mentor menulismu`}
        onClick={() => setOpen(true)}
      >
        <FeatherIcon />
        <span className="nara-fab-label">{MENTOR_NAME}</span>
        {kredit !== null && (
          <span className="nara-fab-badge" aria-label={`kredit tersisa ${kredit}`}>
            {kredit}
          </span>
        )}
      </button>

      {open && (
        <button
          type="button"
          className="nara-backdrop"
          aria-label={`Tutup panel ${MENTOR_NAME}`}
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        ref={drawerRef}
        className={`nara-drawer${open ? ' nara-drawer-open' : ''}${
          motionEnabled ? '' : ' nara-drawer-still'
        }`}
        role="dialog"
        aria-modal="false"
        aria-label={`Panel ${MENTOR_NAME} in-app`}
        aria-hidden={!open}
      >
        <NaraPanel
          stageId={stageId}
          editor={editor}
          kredit={kredit}
          onKreditChange={setKredit}
          onClose={() => setOpen(false)}
        />
      </aside>
    </>
  )
}
