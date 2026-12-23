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

  // Kunci scroll body selama drawer terbuka: tanpa ini scroll di
  // panel merembet ke halaman belakang (scroll chaining) dan chrome
  // browser HP ikut menyusut/membesar sehingga drawer terasa
  // tersendat dan topbar naik-turun. Posisi scroll dipulihkan saat
  // drawer ditutup.
  useEffect(() => {
    if (!open) return
    const { body } = document
    const scrollY = window.scrollY
    const previous = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
    }
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    body.style.overflow = 'hidden'
    return () => {
      body.style.position = previous.position
      body.style.top = previous.top
      body.style.left = previous.left
      body.style.right = previous.right
      body.style.width = previous.width
      body.style.overflow = previous.overflow
      window.scrollTo(0, scrollY)
    }
  }, [open])

  // Keyboard virtual tidak mengubah tinggi drawer (itu yang membuat
  // panel berosilasi saat scroll); hanya kolom tanya digeser naik
  // sebesar inset keyboard lewat variabel CSS.
  useEffect(() => {
    if (!open) return
    const viewport = window.visualViewport
    const drawer = drawerRef.current
    if (!viewport || !drawer) return
    let frame = 0
    let lastInset = -1
    const apply = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const inset = Math.round(
          Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop),
        )
        // Tulis variabel hanya bila berubah: event scroll/resize
        // visualViewport yang beruntun tidak boleh memicu recalc
        // layout drawer (header ikut berkedip) tanpa alasan.
        if (inset === lastInset) return
        lastInset = inset
        drawer.style.setProperty('--nara-keyboard-inset', `${inset}px`)
      })
    }
    apply()
    viewport.addEventListener('resize', apply)
    viewport.addEventListener('scroll', apply)
    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', apply)
      viewport.removeEventListener('scroll', apply)
      drawer.style.removeProperty('--nara-keyboard-inset')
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
