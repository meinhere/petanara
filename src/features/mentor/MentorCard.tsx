import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../lib/store'
import type { StageId } from '../../lib/types'
import { buildMentorPrompt, MENTOR_NAME, MENTOR_QUOTES } from './prompts'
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
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const handleCopy = async () => {
    const ok = await copyText(buildMentorPrompt(stageId, data))
    setCopied(ok)
    setFailed(!ok)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setCopied(false)
      setFailed(false)
    }, 2600)
  }

  return (
    <section className="mentor-card" aria-label={MENTOR_NAME}>
      <div className="mentor-head">
        <span className="mentor-avatar" aria-hidden="true">
          <FeatherIcon />
        </span>
        <span className="mentor-name">{MENTOR_NAME}</span>
      </div>
      <blockquote className="mentor-quote">“{MENTOR_QUOTES[stageId]}”</blockquote>
      <p className="mentor-help">
        Salin prompt ini lalu tempel ke AI pilihanmu. Prompt sudah terisi data proyekmu;
        mentor memberi saran, kamu yang memutuskan.
      </p>
      <button type="button" className="btn btn-secondary" onClick={handleCopy}>
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? 'Prompt tersalin' : 'Salin prompt'}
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
          value={buildMentorPrompt(stageId, data)}
          aria-label="Prompt mentor untuk disalin manual"
        />
      )}
    </section>
  )
}
