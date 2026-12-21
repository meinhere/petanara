import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../lib/store'
import type { StageId } from '../../lib/types'
import { MENTOR_NAME, MENTOR_QUOTES, mentorVariants } from './prompts'
import { CheckIcon, CopyIcon, FeatherIcon } from '../../components/icons'

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      textarea.remove()
    }
  }
}

export default function MentorCard({ stageId }: { stageId: StageId }) {
  const data = useAppStore((state) => state.data)
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const [pickedVariantId, setPickedVariantId] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const variants = mentorVariants(stageId, data)
  const selected =
    variants.find((variant) => variant.id === pickedVariantId) ?? variants[0]!

  const handleCopy = async () => {
    const ok = await copyText(selected.prompt)
    setCopied(ok)
    setFailed(!ok)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setCopied(false)
      setFailed(false)
    }, 2600)
  }

  return (
    <section className="mentor-card" aria-label={`${MENTOR_NAME}, mentor menulismu`}>
      <div className="mentor-head">
        <span className="mentor-avatar" aria-hidden="true">
          <FeatherIcon />
        </span>
        <span className="mentor-name">
          {MENTOR_NAME} <span className="mentor-subtitle">mentor menulismu</span>
        </span>
      </div>
      <blockquote className="mentor-quote">“{MENTOR_QUOTES[stageId]}”</blockquote>
      <p className="mentor-help">
        Salin prompt ini lalu tempel ke AI pilihanmu; ia akan berperan sebagai{' '}
        {MENTOR_NAME}. Prompt sudah terisi data proyekmu; {MENTOR_NAME} memberi
        saran, kamu yang memutuskan.
      </p>
      {variants.length > 1 && (
        <div className="mentor-variants" role="group" aria-label="Pilihan prompt mentor">
          {variants.map((variant) => (
            <button
              key={variant.id}
              type="button"
              className={`btn btn-ghost btn-small${selected.id === variant.id ? ' toolbar-active' : ''}`}
              aria-pressed={selected.id === variant.id}
              onClick={() => setPickedVariantId(variant.id)}
            >
              {variant.label}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="btn btn-secondary" onClick={handleCopy}>
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? 'Prompt tersalin' : `Salin prompt untuk ${MENTOR_NAME}: ${selected.label}`}
      </button>
      {failed && (
        <p className="field-error" role="alert">
          Penyalinan otomatis gagal. Blok teks prompt di bawah ini lalu salin manual.
        </p>
      )}
      {failed && (
        <textarea
          className="input mentor-prompt-fallback"
          readOnly
          rows={6}
          value={selected.prompt}
          aria-label={`Prompt untuk ${MENTOR_NAME} untuk disalin manual`}
        />
      )}
    </section>
  )
}
