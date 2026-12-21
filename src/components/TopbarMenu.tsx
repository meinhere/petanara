import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDownIcon, MenuIcon } from './icons'

interface TopbarMenuProps {
  /** Label tombol yang terlihat (desktop) / aria-label (HP). */
  label: string
  /** 'desktop': popover rata kanan; 'mobile': panel selebar header. */
  variant: 'desktop' | 'mobile'
  /** Panel desktop lebih sempit untuk menu dua item (Ekspor/Impor). */
  compact?: boolean
  /** Dipanggil tiap menu dibuka/ditutup (mis. mereset konfirmasi reset). */
  onToggle?: (open: boolean) => void
  children: (close: () => void) => ReactNode
}

/**
 * Dropdown topbar aksesibel: aria-haspopup/expanded, fokus masuk ke
 * item pertama saat dibuka, Escape dan klik luar menutup, fokus
 * kembali ke tombol pemicu setelah Escape.
 */
export default function TopbarMenu({ label, variant, compact = false, onToggle, children }: TopbarMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  const close = () => setOpen(false)

  // onToggle disimpan di ref: callback inline dari pemanggil berubah
  // identitas tiap render, dan efek ini tidak boleh berjalan ulang
  // hanya karena itu (mis. membatalkan konfirmasi reset di topbar).
  const onToggleRef = useRef(onToggle)
  useEffect(() => {
    onToggleRef.current = onToggle
  }, [onToggle])

  useEffect(() => {
    onToggleRef.current?.(open)
    if (!open) return
    rootRef.current
      ?.querySelector<HTMLElement>('.topbar-menu-panel button')
      ?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        close()
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close()
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div
      className={`topbar-menu topbar-menu-${variant}${compact ? ' topbar-menu-compact' : ''}`}
      ref={rootRef}
    >
      <button
        ref={buttonRef}
        type="button"
        className={
          variant === 'desktop' ? 'btn btn-ghost topbar-menu-btn' : 'icon-btn hamburger-btn'
        }
        aria-label={variant === 'mobile' ? label : undefined}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        {variant === 'desktop' ? (
          <>
            {label} <ChevronDownIcon />
          </>
        ) : (
          <MenuIcon />
        )}
      </button>
      {open && (
        <div
          id={menuId}
          className="topbar-menu-panel"
          role="group"
          aria-label={label}
        >
          {children(close)}
        </div>
      )}
    </div>
  )
}
