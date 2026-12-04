import { useEffect, useRef, useState } from 'react'

import { askLibrary } from '@/components/http/api'
import { useI18n } from '@/components/i18n'
import { Modal } from '@/components/modal'

type Source = { filename: string; text: string }
type Turn = { q: string; answer: string; sources: Source[] }

export function ChatWidget() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [turns, pending, open])

  return (
    <>
      <button
        type="button"
        title={t('chat')}
        aria-label={t('chat')}
        onClick={() => setOpen(true)}
        className="pointer fixed right-6 bottom-6 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-[#241f1b] text-[#f3efe6] shadow-[0_8px_24px_rgba(36,31,27,0.18)]"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M5 6 h14 a1 1 0 0 1 1 1 v8 a1 1 0 0 1 -1 1 H9 l-4 3 v-3 H5 a1 1 0 0 1 -1 -1 V7 a1 1 0 0 1 1 -1 z" />
        </svg>
      </button>
      {open && (
        <Modal large title={t('chat')} hint={t('chat_hint')} onClose={() => setOpen(false)}>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            {turns.length === 0 && <p className="text-sm leading-6 text-[#6f675f]">{t('chat_hint')}</p>}
            {turns.map((turn, index) => (
              <div key={index} className="flex flex-col gap-3">
                <p className="max-w-[85%] self-end rounded-2xl bg-[#241f1b] px-4 py-3 text-sm leading-6 text-[#f3efe6]">{turn.q}</p>
                <div className="rounded-2xl bg-white px-4 py-3 text-sm leading-6">
                  <p className="whitespace-pre-wrap">{turn.answer || t('chat_empty')}</p>
                  {turn.sources.length > 0 && (
                    <div className="mt-3 border-t border-[#e7e1d6] pt-3">
                      <p className="text-xs text-[#8a8178]">{t('sources')}</p>
                      {turn.sources.map((source, sourceIndex) => (
                        <p key={sourceIndex} className="mt-2 text-xs leading-5 text-[#6f675f]">
                          <span className="text-[#241f1b]">{source.filename}</span>
                          <span className="mt-1 line-clamp-3 block">{source.text}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {pending && <p className="text-sm text-[#8a8178]">…</p>}
            <div ref={end} />
          </div>
          <form
            className="mt-4 flex shrink-0 gap-2"
            onSubmit={async (event) => {
              event.preventDefault()
              const q = text.trim()
              if (!q || pending) return
              setPending(true)
              setText('')
              try {
                const res = await askLibrary(q)
                setTurns((current) => [...current, { q, answer: res.answer, sources: res.sources }])
              } catch {
                setText(q)
                return
              } finally {
                setPending(false)
              }
            }}
          >
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={t('chat_placeholder')}
              className="min-w-0 flex-1 border-b border-[#cfc6ba] bg-transparent py-2 text-sm outline-none focus:border-[#241f1b]"
            />
            <button type="submit" disabled={pending || !text.trim()} className="pointer shrink-0 rounded-full bg-[#241f1b] px-4 py-2 text-sm text-[#f3efe6] disabled:opacity-40">
              {t('send')}
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}
