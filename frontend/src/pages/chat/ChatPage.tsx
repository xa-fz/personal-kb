import { useEffect, useRef, useState } from 'react'

import { askLibrary, createChat, deleteChat, listChats, type ChatSession, type ChatTurn } from '@/components/http/api'
import { useI18n } from '@/components/i18n'
import { Modal } from '@/components/modal'

export function ChatWidget() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [activeId, setActiveId] = useState(0)
  const end = useRef<HTMLDivElement>(null)
  const active = sessions.find((item) => item.id === activeId) ?? null
  const turns = active?.turns ?? []
  const history = sessions.filter((session) => session.turns.length > 0 || session.id === activeId)

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [turns, pending, open, activeId])

  async function load() {
    const rows = await listChats()
    if (rows.length === 0) {
      const created = await createChat()
      setSessions([created])
      setActiveId(created.id)
      return
    }
    setSessions(rows)
    setActiveId((current) => (rows.some((item) => item.id === current) ? current : rows[0].id))
  }

  function startNew() {
    if (pending) return
    const blank = sessions.find((session) => session.turns.length === 0)
    if (blank) {
      setActiveId(blank.id)
      setText('')
      return
    }
    createChat().then((created) => {
      setSessions((current) => [created, ...current])
      setActiveId(created.id)
      setText('')
    })
  }

  return (
    <>
      <button
        type="button"
        title={t('chat')}
        aria-label={t('chat')}
        onClick={() => {
          setOpen(true)
          load()
        }}
        className="pointer fixed right-6 bottom-6 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-[#241f1b] text-[#f3efe6] shadow-[0_8px_24px_rgba(36,31,27,0.18)]"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M5 6 h14 a1 1 0 0 1 1 1 v8 a1 1 0 0 1 -1 1 H9 l-4 3 v-3 H5 a1 1 0 0 1 -1 -1 V7 a1 1 0 0 1 1 -1 z" />
        </svg>
      </button>
      {open && (
        <Modal wide title={t('chat')} hint={t('chat_hint')} onClose={() => setOpen(false)}>
          <div className="flex min-h-0 flex-1 overflow-hidden">
            <aside className="flex w-56 shrink-0 flex-col bg-[#ebe6dc] px-3 py-3">
              <button
                type="button"
                disabled={pending}
                onClick={startNew}
                className="pointer shrink-0 rounded-full bg-[#241f1b] px-4 py-2 text-sm text-[#f3efe6] disabled:opacity-40"
              >
                {t('chat_new')}
              </button>
              <p className="mt-4 px-1 text-xs text-[#8a8178]">{t('chat_history')}</p>
              <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
                {history.map((session) => (
                  <li key={session.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        if (pending) return
                        setActiveId(session.id)
                        setText('')
                      }}
                      className={`pointer min-w-0 flex-1 truncate rounded-xl px-3 py-2 text-left text-sm disabled:opacity-40 ${
                        session.id === activeId ? 'bg-[#241f1b] text-[#f3efe6]' : 'hover:bg-white/70'
                      }`}
                      title={session.title || t('chat_new')}
                    >
                      {session.title || t('chat_new')}
                    </button>
                    {session.turns.length > 0 && (
                      <button
                        type="button"
                        title={t('delete')}
                        aria-label={t('delete')}
                        disabled={pending}
                        className="pointer shrink-0 rounded-lg px-2 py-1 text-xs text-[#8a8178] opacity-0 group-hover:opacity-100 hover:bg-white/70 disabled:opacity-40"
                        onClick={() => {
                          if (pending) return
                          deleteChat(session.id).then(() => {
                            setSessions((current) => {
                              const next = current.filter((item) => item.id !== session.id)
                              if (next.length === 0) {
                                createChat().then((created) => {
                                  setSessions([created])
                                  setActiveId(created.id)
                                })
                                return []
                              }
                              if (session.id === activeId) {
                                const fallback = next.find((item) => item.turns.length > 0) ?? next[0]
                                setActiveId(fallback.id)
                              }
                              return next
                            })
                          })
                        }}
                      >
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </aside>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col px-4 py-3">
              <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
                <div className="max-w-[85%] w-fit self-start rounded-2xl bg-white px-4 py-3 text-sm leading-6">{t('chat_welcome')}</div>
                {turns.map((turn: ChatTurn, index) => {
                  const files = [...new Set(turn.sources.map((source) => source.filename))]
                  return (
                    <div key={index} className="flex flex-col gap-3">
                      <p className="max-w-[85%] w-fit self-end rounded-2xl bg-[#241f1b] px-4 py-3 text-sm leading-6 text-[#f3efe6]">{turn.q}</p>
                      <div className="max-w-[85%] w-fit self-start rounded-2xl bg-white px-4 py-3 text-sm leading-6">
                        <p className="whitespace-pre-wrap">
                          {pending && index === turns.length - 1 && !turn.answer
                            ? t('chat_thinking')
                            : turn.answer || t('chat_empty')}
                        </p>
                        {files.length > 0 && (
                          <div className="mt-3 border-t border-[#e7e1d6] pt-3">
                            <p className="text-xs text-[#8a8178]">{t('sources')}</p>
                            {files.map((filename) => (
                              <p key={filename} className="mt-2 text-xs leading-5 text-[#241f1b]">
                                {filename}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
                <div ref={end} />
              </div>
              <form
                className="mt-4 flex shrink-0 gap-2"
                onSubmit={async (event) => {
                  event.preventDefault()
                  const q = text.trim()
                  if (!q || pending || !activeId) return
                  setText('')
                  setPending(true)
                  setSessions((current) =>
                    current.map((session) =>
                      session.id === activeId
                        ? { ...session, title: session.title || q.slice(0, 24), turns: [...session.turns, { q, answer: '', sources: [] }] }
                        : session,
                    ),
                  )
                  try {
                    await askLibrary(q, activeId, (event) => {
                      if (event.type === 'sources' && event.sources) {
                        setSessions((current) =>
                          current.map((session) => {
                            if (session.id !== activeId) return session
                            const nextTurns = [...session.turns]
                            nextTurns[nextTurns.length - 1] = { ...nextTurns[nextTurns.length - 1], sources: event.sources ?? [] }
                            return { ...session, turns: nextTurns }
                          }),
                        )
                        return
                      }
                      if (event.type === 'token' && event.text) {
                        setSessions((current) =>
                          current.map((session) => {
                            if (session.id !== activeId) return session
                            const nextTurns = [...session.turns]
                            const last = nextTurns[nextTurns.length - 1]
                            nextTurns[nextTurns.length - 1] = { ...last, answer: last.answer + event.text }
                            return { ...session, turns: nextTurns }
                          }),
                        )
                        return
                      }
                      if (event.type === 'done' && event.chat) {
                        setSessions((current) => {
                          const rest = current.filter((session) => session.id !== event.chat!.id)
                          return [event.chat!, ...rest].sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
                        })
                        return
                      }
                      if (event.type === 'error') throw new Error(event.detail || 'CHAT_UNAVAILABLE')
                    })
                  } catch {
                    setSessions((current) =>
                      current.map((session) => {
                        if (session.id !== activeId) return session
                        const nextTurns = [...session.turns]
                        nextTurns[nextTurns.length - 1] = {
                          q,
                          answer: nextTurns[nextTurns.length - 1]?.answer || t('chat_unavailable'),
                          sources: nextTurns[nextTurns.length - 1]?.sources ?? [],
                        }
                        return { ...session, turns: nextTurns }
                      }),
                    )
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
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
