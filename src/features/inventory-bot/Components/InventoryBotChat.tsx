'use client'

import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Bot, RotateCcw, Search, Send } from 'lucide-react'
import { handleGated } from '@/components/upgrade-gate'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { MessageText } from '@/features/messaging/Components/MessageText'
import { cn } from '@/lib/utils'
import { askInventoryBot } from '../Actions/askInventoryBot'
import {
  BOT_HISTORY_MESSAGES,
  MAX_BOT_HISTORY_MESSAGE_LENGTH,
  MAX_BOT_QUESTION_LENGTH,
} from '../constants'

type Details = NonNullable<Awaited<ReturnType<typeof askInventoryBot>>['data']>

interface ChatEntry {
  id: number
  role: 'user' | 'assistant'
  content: string
  time: string
  /** A failure shown in the chat, never sent back to the bot as something it said. */
  failed?: boolean
  details?: Details
}

const SUGGESTIONS = ['suggestion1', 'suggestion2', 'suggestion3'] as const

const clock = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/**
 * A chat app stand-in for trying the inventory bot without a phone number.
 * Under each answer it lists what the bot searched for, which is where a wrong
 * answer usually starts. The conversation lives in this tab and nowhere else.
 */
export function InventoryBotChat() {
  const t = useTranslations('aiChat.inventoryBot')
  const [entries, setEntries] = useState<ChatEntry[]>([])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)
  const nextId = useRef(0)
  /** Goes up on a reset, so an answer to the old chat is not dropped into the new one. */
  const chat = useRef(0)
  const scroller = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)

  // Neither is read here: a new entry or the typing dots is what moves the end of the chat.
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [entries, waiting])

  const add = (entry: Omit<ChatEntry, 'id' | 'time'>) =>
    setEntries((all) => [...all, { ...entry, id: nextId.current++, time: clock() }])

  const send = async (text: string) => {
    const question = text.trim()
    if (!question || waiting) return
    const asked = chat.current
    const history = entries
      .filter((entry) => !entry.failed)
      .slice(-BOT_HISTORY_MESSAGES)
      .map(({ role, content }) => ({
        role,
        content: content.slice(0, MAX_BOT_HISTORY_MESSAGE_LENGTH),
      }))

    add({ role: 'user', content: question })
    setInput('')
    setWaiting(true)
    try {
      const result = await askInventoryBot({ question, history })
      if (asked !== chat.current) return
      if (result.success && result.data) {
        const { answer, incomplete } = result.data
        add({
          role: 'assistant',
          content: answer || t('noAnswer'),
          failed: !answer,
          details: result.data,
        })
        if (answer && incomplete) add({ role: 'assistant', content: t('cutShort'), failed: true })
      } else {
        handleGated(result)
        add({ role: 'assistant', content: result.error || t('error'), failed: true })
      }
    } catch {
      if (asked === chat.current) add({ role: 'assistant', content: t('error'), failed: true })
    } finally {
      if (asked === chat.current) {
        setWaiting(false)
        field.current?.focus()
      }
    }
  }

  const reset = () => {
    chat.current++
    setEntries([])
    setInput('')
    setWaiting(false)
    field.current?.focus()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    send(input)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    // Enter also confirms a word in an input method editor; that is not a send.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send(input)
    }
  }

  return (
    <section
      aria-label={t('title')}
      className="mx-auto flex h-full w-full max-w-2xl flex-col overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <header className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Bot className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold">{t('title')}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {waiting ? t('typing') : t('subtitle')}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={reset}
          disabled={entries.length === 0}
          aria-label={t('reset')}
          title={t('reset')}
        >
          <RotateCcw className="size-4" />
        </Button>
      </header>

      <div
        ref={scroller}
        role="log"
        aria-live="polite"
        className="flex-1 space-y-3 overflow-y-auto bg-background p-4"
      >
        {entries.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <p className="max-w-sm text-sm text-muted-foreground">{t('intro')}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((key) => (
                <Button
                  key={key}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto whitespace-normal rounded-full py-1.5"
                  onClick={() => send(t(key))}
                >
                  {t(key)}
                </Button>
              ))}
            </div>
          </div>
        )}

        {entries.map((entry) => (
          <div
            key={entry.id}
            className={cn('flex flex-col', entry.role === 'user' ? 'items-end' : 'items-start')}
          >
            <div
              className={cn(
                'max-w-[85%] rounded-2xl px-3.5 py-2',
                entry.role === 'user'
                  ? 'rounded-br-sm bg-primary text-primary-foreground'
                  : 'rounded-bl-sm bg-muted',
                entry.failed && 'border border-destructive/40 bg-destructive/10'
              )}
            >
              <MessageText body={entry.content} />
              <p className="mt-0.5 text-right text-[10px] opacity-70">{entry.time}</p>
            </div>
            {entry.details && <AnswerDetails details={entry.details} />}
          </div>
        ))}

        {waiting && (
          <div
            className="flex w-fit gap-1 rounded-2xl rounded-bl-sm bg-muted px-4 py-3"
            aria-hidden
          >
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className="size-2 animate-bounce rounded-full bg-muted-foreground/60 motion-reduce:animate-none"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </div>
        )}
      </div>

      <form onSubmit={submit} className="flex items-end gap-2 border-t p-3">
        <Textarea
          ref={field}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('placeholder')}
          aria-label={t('placeholder')}
          maxLength={MAX_BOT_QUESTION_LENGTH}
          rows={1}
          autoFocus
          className="max-h-32 min-h-10 resize-none"
        />
        <Button
          type="submit"
          size="icon"
          className="size-10 shrink-0 rounded-full"
          disabled={waiting || !input.trim()}
          aria-label={t('send')}
        >
          <Send className="size-4" />
        </Button>
      </form>
    </section>
  )
}

/** What happened behind one answer: the searches, the model and the bill. */
function AnswerDetails({ details }: { details: Details }) {
  const t = useTranslations('aiChat.inventoryBot')
  return (
    <div className="mt-1 max-w-[85%] space-y-0.5 px-1 text-xs text-muted-foreground">
      {details.searches.length === 0 && <p>{t('noSearch')}</p>}
      {details.searches.map((search, index) => (
        <p key={`${index}-${search.query}`} className="flex items-center gap-1.5">
          <Search className="size-3 shrink-0" aria-hidden />
          <span>
            {search.query ? `"${search.query}"` : t('allParts')}
            {search.lowStock && ` · ${t('lowStock')}`}
            {` · ${t('found', { count: search.total })}`}
          </span>
        </p>
      ))}
      <p>
        {t('usage', {
          model: details.model,
          seconds: (details.ms / 1000).toFixed(1),
          input: details.tokens.input,
          output: details.tokens.output,
        })}
      </p>
    </div>
  )
}
