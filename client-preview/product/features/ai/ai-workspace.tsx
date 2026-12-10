import { Link } from '@tanstack/react-router'
import { ContentSkeleton } from '../../components/content-skeleton'
import { AiReport } from './ai-report'
import { ChatSidebar } from './chat-sidebar'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus, Sparkles, ArrowRight, Square } from 'lucide-react'
import { Button, Field, Notice } from '../../components/ui'
import { ScrollArea } from '../../components/scroll-area'
import { SelectField } from '../../components/select-field'
import { DetailDialog } from '../team/detail-dialog'
import { AiConnection } from './ai-settings'
import { api, messageOf } from '../../lib/api'
import {
  aiFieldLabels,
  type AiField,
  type AiTurn,
  type AiSettings,
  type AiConversation,
  type AiSession,
} from '../../shared/ai'
import './ai.css'

export function AiWorkspace({
  workspaceId,
  slug,
  name,
  compact = false,
  sampleMode = false,
  onClose,
}: {
  workspaceId: string
  slug: string
  name: string
  compact?: boolean
  sampleMode?: boolean
  onClose?: () => void
}) {
  const [settings, setSettings] = useState<AiSettings | null>(null)
  const [turns, setTurns] = useState<AiTurn[]>([])
  const [input, setInput] = useState('')
  const [chats, setChats] = useState<AiConversation[]>([])
  const [conversationId, setConversationId] = useState('')
  const [historyOpen, setHistoryOpen] = useState(!compact)
  const [deleteChat, setDeleteChat] = useState<AiConversation | null>(null)
  const generation = useRef(0)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [connection, setConnection] = useState<AiSettings['funding'] | null>(null)
  const [editing, setEditing] = useState<AiTurn | null>(null)
  const pending = useRef<{ id: string; text: string } | null>(null)
  const controller = useRef<AbortController | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  const base = `/w/${slug}`
  async function refreshAllowance() {
    const current = generation.current
    try {
      const value = await api<AiSettings>(`ai/settings?workspaceId=${workspaceId}`)
      if (alive.current && current === generation.current) setSettings(value)
    } catch {
      /* Preserve the last known settings during a transient connection failure. */
    }
  }
  async function load(selected?: string) {
    const current = ++generation.current
    setLoading(true)
    setError('')
    try {
      const session = await api<AiSession>(
        `ai/session?workspaceId=${workspaceId}${selected ? `&conversationId=${selected}` : ''}`,
      )
      if (!alive.current || current !== generation.current) return
      setSettings(session.settings)
      setChats(session.conversations)
      setConversationId(session.conversationId)
      setTurns(session.turns)
    } catch (e) {
      if (alive.current && current === generation.current) setError(messageOf(e))
    } finally {
      if (alive.current && current === generation.current) setLoading(false)
    }
  }
  function newChat() {
    if (busy || loading) return
    generation.current++
    setConversationId(crypto.randomUUID())
    setTurns([])
    setInput('')
    setError('')
    pending.current = null
    if (compact || window.matchMedia('(max-width: 760px)').matches) setHistoryOpen(false)
    requestAnimationFrame(() => composerRef.current?.focus())
  }
  async function openChat(id: string) {
    if (busy || loading) return
    pending.current = null
    setInput('')
    if (compact || window.matchMedia('(max-width: 760px)').matches) setHistoryOpen(false)
    await load(id)
  }
  async function removeChat() {
    setBusy(true)
    try {
      if (!deleteChat) return
      await api('ai/conversation-delete', { workspaceId, conversationId: deleteChat.id })
      setDeleteChat(null)
      pending.current = null
      setInput('')
      await load(deleteChat.id === conversationId ? undefined : conversationId)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  async function renameChat(chat: AiConversation, title: string) {
    setBusy(true)
    setError('')
    try {
      await api('ai/conversation-rename', { workspaceId, conversationId: chat.id, title })
      setChats((current) => current.map((c) => (c.id === chat.id ? { ...c, title } : c)))
      return true
    } catch (e) {
      setError(messageOf(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 760px)')
    const collapse = () => {
      if (narrow.matches) setHistoryOpen(false)
    }
    collapse()
    narrow.addEventListener('change', collapse)
    return () => narrow.removeEventListener('change', collapse)
  }, [])
  useEffect(() => {
    alive.current = true
    setInput('')
    setTurns([])
    setChats([])
    setDeleteChat(null)
    setEditing(null)
    setConnection(null)
    pending.current = null
    void load()
    return () => {
      generation.current++
      alive.current = false
      controller.current?.abort()
    }
  }, [workspaceId])
  const pendingTurns = turns
    .filter((turn) => turn.status === 'pending')
    .map((turn) => turn.id)
    .join(',')
  useEffect(() => {
    if (busy || loading || !pendingTurns) return
    let active = true,
      inFlight = false,
      failures = 0,
      attempts = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let request: AbortController | undefined
    const current = generation.current
    const stopMessage = () => setError('We couldn’t refresh this chat. Reopen it to try again.')
    function schedule() {
      if (!active || document.visibilityState !== 'visible' || attempts >= 30 || failures >= 3)
        return
      timer = setTimeout(() => void poll(), 3000 * 2 ** failures)
    }
    async function poll() {
      if (
        !active ||
        inFlight ||
        document.visibilityState !== 'visible' ||
        attempts >= 30 ||
        failures >= 3
      )
        return
      inFlight = true
      attempts++
      request = new AbortController()
      try {
        const history = await api<AiTurn[]>(
          `ai/history?workspaceId=${workspaceId}&conversationId=${conversationId}`,
          undefined,
          AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
        )
        if (active && alive.current && current === generation.current) {
          failures = 0
          setTurns(history)
          if (!history.some((turn) => turn.status === 'pending')) return
          if (attempts >= 30) stopMessage()
        }
      } catch {
        if (active && alive.current && current === generation.current && !request.signal.aborted) {
          failures++
          if (failures >= 3 || attempts >= 30) stopMessage()
        }
      } finally {
        inFlight = false
        schedule()
      }
    }
    const visibility = () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') {
        if (!inFlight) void poll()
      } else request?.abort()
    }
    schedule()
    document.addEventListener('visibilitychange', visibility)
    return () => {
      active = false
      clearTimeout(timer)
      request?.abort()
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [busy, loading, pendingTurns, workspaceId, conversationId])
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'instant', block: 'nearest' })
  }, [turns.length, busy])
  function replace(turn: AiTurn) {
    setTurns((current) =>
      current.some((t) => t.id === turn.id)
        ? current.map((t) => (t.id === turn.id ? turn : t))
        : [...current, turn],
    )
  }
  async function send(e: FormEvent) {
    e.preventDefault()
    if (busy || !input.trim() || !settings?.available) return
    const current = generation.current
    const request =
      pending.current?.text === input.trim()
        ? pending.current
        : { id: crypto.randomUUID(), text: input.trim() }
    pending.current = request
    setBusy(true)
    setError('')
    const abort = new AbortController()
    controller.current = abort
    replace({
      id: request.id,
      prompt: request.text,
      status: 'pending',
      result: null,
      version: 0,
      createdAt: new Date().toISOString(),
      conversationId,
    })
    try {
      const response = await fetch('/api/app/ai/message', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        signal: abort.signal,
        body: JSON.stringify({
          workspaceId,
          conversationId,
          requestId: request.id,
          message: request.text,
        }),
      })
      const turn = (await response.json()) as AiTurn & { error?: string }
      if (!response.ok) throw new Error(turn.error || 'Something went wrong. Please try again.')
      if (alive.current && current === generation.current) {
        replace(turn)
        setInput('')
        pending.current = null
        const summaries = await api<AiConversation[]>(
          `ai/conversations?workspaceId=${workspaceId}`,
        ).catch(() => null)
        if (alive.current && current === generation.current && summaries) setChats(summaries)
      }
    } catch (e) {
      if (alive.current && current === generation.current && !abort.signal.aborted) {
        setError(messageOf(e))
        setTurns((t) => t.filter((t) => t.id !== request.id || t.status !== 'pending'))
      }
    } finally {
      if (alive.current && current === generation.current && !abort.signal.aborted) setBusy(false)
      if (alive.current && current === generation.current) void refreshAllowance()
    }
  }
  async function mutate(
    turn: AiTurn,
    action: 'confirm' | 'cancel' | 'revise' | 'confirm-edits',
    changes?: { field: AiField; value: string }[],
  ) {
    setError('')
    setBusy(true)
    try {
      const saved = await api<AiTurn>('ai/action', {
        workspaceId,
        id: turn.id,
        version: turn.version,
        action,
        ...(changes ? { changes } : {}),
      })
      replace(saved)
      return true
    } catch (e) {
      setError(messageOf(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  async function stop() {
    const request = pending.current
    if (!request) return
    controller.current?.abort()
    const turn = turns.find((t) => t.id === request.id)
    if (turn && (await mutate(turn, 'cancel'))) {
      pending.current = null
      setInput('')
    }
  }
  const suggestions = [
    {
      title: 'Find a teammate',
      text: 'Find people by name.',
      prompt: 'Find employees in Design',
      icon: 'search',
    },
    {
      title: 'Team overview',
      text: 'Count your employees.',
      prompt: 'How many employees are in our directory?',
      icon: 'team',
    },
    {
      title: 'Add an employee',
      text: 'Review a new teammate.',
      prompt: 'Help me add a new employee',
      icon: 'add-person',
    },
    {
      title: 'Update work details',
      text: 'Update work information.',
      prompt: 'Help me update an employee’s job title',
      icon: 'edit-person',
    },
  ]
  const composer = (
    <form className="ai-composer" onSubmit={send}>
      <label className="sr-only" htmlFor={compact ? 'ai-message-drawer' : 'ai-message'}>
        Message Rekann AI
      </label>
      <textarea
        ref={composerRef}
        id={compact ? 'ai-message-drawer' : 'ai-message'}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={sampleMode ? 'Ask about the studio team, attendance or time off...' : compact ? 'Ask about your team...' : 'Ask anything about your workforce...'}
        maxLength={2000}
        disabled={loading || !settings?.available}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            e.currentTarget.form?.requestSubmit()
          }
        }}
      />
      <div className="ai-composer-footer">
        <div className="ai-context-controls">
          <button
            type="button"
            className="ai-attach"
            aria-label="Attachments unavailable"
            title="Attachments are not supported yet"
            disabled
          >
            <img src="/ai/plus.svg" width="16" height="16" alt="" />
          </button>
          <span
            className="ai-context-label"
            title="Team directory, Attendance, Time off, Company and Documents, within your access."
          >
            <img src="/ai/context.svg" width="16" height="16" alt="" /> All data
          </span>
        </div>
        <div>
          {sampleMode ? <span className="ai-context-label" title="Explore the sample workspace without sending data to a model.">Demo assistant</span> : <SelectField
            label="AI model"
            placeholder="Choose model"
            value={settings?.funding === 'workspace' ? 'GPT-4.1 mini' : 'Rekann AI'}
            options={[settings?.funding === 'workspace' ? 'GPT-4.1 mini' : 'Rekann AI']}
            onChange={() => {}}
            prefix={<img className="ai-model-logo" src="/dashboard/assistant-logo.svg" alt="" />}
            compact
            required={false}
            menuWidth={264}
            onOpen={() => void refreshAllowance()}
            menuDescription={
              settings && (
                <>
                  <p>
                    <strong>
                      {settings.requestAllowance.remaining} of {settings.requestAllowance.limit}{' '}
                      requests left today
                    </strong>
                  </p>
                  <p>Your allowance · resets at 00:00 UTC</p>
                  <p>
                    {settings.funding === 'rekann'
                      ? 'Shared usage limits also apply.'
                      : 'Workspace token limits also apply.'}
                  </p>
                </>
              )
            }
            menuAction={{
              section: 'OWN AI PROVIDER',
              label: settings?.admin
                ? settings.workspaceKeyConnected
                  ? 'Manage AI provider'
                  : 'Connect AI provider'
                : 'Ask your admin to connect',
              icon: <Plus size={16} />,
              disabled: !settings?.admin || busy,
              onSelect: () => setConnection('workspace'),
            }}
          />}
          {busy && pending.current ? (
            <button
              type="button"
              className="ai-send"
              aria-label="Stop request"
              onClick={() => void stop()}
            >
              <Square size={16} />
            </button>
          ) : (
            <button
              className="ai-send"
              aria-label="Send message"
              disabled={busy || !settings?.available || !input.trim()}
            >
              <img src="/ai/send.svg" width="16" height="16" alt="" />
            </button>
          )}
        </div>
      </div>
    </form>
  )
  return (
    <section className={`ai-workspace ${compact ? 'ai-compact' : ''}`} aria-label="Rekann AI">
      {historyOpen && (
        <ChatSidebar
          chats={chats}
          sampleMode={sampleMode}
          selected={conversationId}
          busy={busy || loading}
          admin={!!settings?.admin}
          onNew={newChat}
          onOpen={(id) => void openChat(id)}
          onDelete={setDeleteChat}
          onRename={renameChat}
          onClose={() => setHistoryOpen(false)}
          onSettings={() => setConnection(settings?.funding || 'rekann')}
        />
      )}
      <div className="ai-conversation">
        <div className="ai-toolbar">
          <div className="ai-chat-controls">
            {!historyOpen && (
              <button
                className="icon-button"
                aria-label="Show chats"
                title="Show chats"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen(true)}
              >
                <img src="/dashboard/sidebar-collapse.svg" width="16" height="16" alt="" />
              </button>
            )}
            {compact ? (
              <strong id="assistant-title">Assistant</strong>
            ) : (
              <span className="ai-conversation-title">
                {chats.find((c) => c.id === conversationId)?.title || 'New chat'}
              </span>
            )}
          </div>
          {compact && (
            <div>
              <button
                className="icon-button"
                aria-label="New chat"
                title="New chat"
                disabled={busy || loading}
                onClick={newChat}
              >
                <img src="/dashboard/assistant-add.svg" width="16" height="16" alt="" />
              </button>
              {settings?.admin && (
                <button
                  className="icon-button"
                  aria-label="AI settings"
                  title="AI settings"
                  onClick={() => setConnection(settings.funding)}
                >
                  <img src="/dashboard/settings.svg" width="16" height="16" alt="" />
                </button>
              )}
              <Link
                className="icon-button"
                aria-label="Open AI page"
                title="Open AI page"
                to="/w/$slug/$"
                params={{ slug, _splat: 'ai' }}
              >
                <ArrowRight size={16} />
              </Link>
              <button className="icon-button" aria-label="Close Assistant" onClick={onClose}>
                <img src="/dashboard/close.svg" width="16" height="16" alt="" />
              </button>
            </div>
          )}
        </div>
        {loading ? (
          <ContentSkeleton label="Loading your conversation" />
        ) : (
          <>
            {error && (
              <div className="ai-notice">
                <Notice>{error}</Notice>
                <button
                  className="ai-text-button"
                  onClick={() => void load(conversationId || undefined)}
                  disabled={busy}
                >
                  Reload
                </button>
              </div>
            )}
            {!settings?.available && settings && (
              <div className="ai-availability" role="status">
                <span className="ai-availability-icon">
                  <Sparkles size={18} />
                </span>
                <div>
                  <strong>
                    {settings.unavailableReason === 'service'
                      ? 'Your assistant is getting ready'
                      : settings.unavailableReason === 'paused'
                        ? 'AI is paused for this workspace'
                        : settings.unavailableReason === 'connection'
                          ? 'Connect your OpenRouter account'
                          : 'AI access is managed by your admin'}
                  </strong>
                  <p>
                    {settings.unavailableReason === 'service'
                      ? 'Rekann AI is included. You can use your own key in the meantime.'
                      : settings.unavailableReason === 'connection'
                        ? 'Add a key to use your account, or switch to Rekann AI.'
                        : 'Your workspace admin can update access in AI settings.'}
                  </p>
                </div>
                {settings.admin && (
                  <Button
                    className="secondary"
                    onClick={() =>
                      setConnection(
                        settings.unavailableReason === 'service' ? 'workspace' : settings.funding,
                      )
                    }
                  >
                    {settings.unavailableReason === 'service' ? 'Use your own key' : 'AI settings'}
                  </Button>
                )}
              </div>
            )}
            {!turns.length ? (
              <>
                <ScrollArea className="ai-welcome-scroll">
                  <div className="ai-welcome">
                    <img
                      className="ai-welcome-logo"
                      src="/dashboard/assistant-logo.svg"
                      width="32"
                      height="32"
                      alt=""
                    />
                    <h1>{compact ? 'Rekann Assistant' : `Hello, ${name || 'there'}`}</h1>
                    <p>
                      {compact
                        ? 'Ask questions about your team and manage everyday HR tasks.'
                        : sampleMode ? 'Explore the sample team, attendance and time off in English or Indonesian.' : 'Find your people. Take care of the details.'}
                    </p>
                    {!compact && composer}
                    <div className="ai-suggestions">
                      {suggestions
                        .filter(
                          (s) => settings?.allowWrites || s.icon === 'search' || s.icon === 'team',
                        )
                        .map((s) => (
                          <button
                            key={s.title}
                            onClick={() => setInput(s.prompt)}
                            disabled={!settings?.available}
                          >
                            <img src={`/ai/${s.icon}.svg`} width="16" height="16" alt="" />
                            <strong>{s.title}</strong>
                            <span>{s.text}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                </ScrollArea>
                {compact && (
                  <div className="ai-bottom">
                    {composer}
                    <small className="ai-drawer-disclaimer">
                      AI can make mistakes. Always verify important information.
                    </small>
                  </div>
                )}
              </>
            ) : (
              <>
                <ScrollArea className="ai-thread-scroll">
                  <div className="ai-thread">
                    {turns.map((t) => (
                      <article key={t.id} className="ai-turn">
                        <div className="ai-user-message">{t.prompt}</div>
                        {t.status === 'pending' ? (
                          <p role="status" className="ai-working">
                            Checking your request...
                          </p>
                        ) : (
                          <div className="ai-response">
                            <p lang={t.result?.language}>{t.result?.message}</p>
                            {t.result?.memoryUpdated && (
                              <small className="ai-memory-status">Memory updated</small>
                            )}
                            {t.result?.report && <AiReport report={t.result.report} />}
                            {t.result?.sources?.map((source) => (
                              <Link
                                className="button secondary ai-source"
                                key={source.path}
                                to="/w/$slug/$"
                                params={{ slug, _splat: source.path }}
                              >
                                {source.label} <ArrowRight size={16} />
                              </Link>
                            ))}
                            {t.result?.people?.map((p) => (
                              <Link
                                className="ai-person"
                                key={p.id}
                                to="/w/$slug/$"
                                params={{ slug, _splat: `team/records/${p.id}` }}
                              >
                                <span>
                                  <strong>{p.name}</strong>
                                  <small>
                                    {[p.jobTitle, p.department].filter(Boolean).join(' · ') ||
                                      p.email}
                                  </small>
                                </span>
                                <ArrowRight size={16} />
                              </Link>
                            ))}
                            {t.result?.draft && t.status === 'draft' && (
                              <div className="ai-draft">
                                <header>
                                  <h2>
                                    {t.result.draft.kind === 'create'
                                      ? 'New employee'
                                      : 'Review changes'}
                                  </h2>
                                  <p>
                                    {t.result.draft.kind === 'create'
                                      ? 'Check the details before adding them to your team.'
                                      : t.result.draft.before.fullName}
                                  </p>
                                </header>
                                <dl>
                                  {Object.entries(t.result.draft.fields)
                                    .sort(
                                      ([a], [b]) =>
                                        Object.keys(aiFieldLabels).indexOf(a) -
                                        Object.keys(aiFieldLabels).indexOf(b),
                                    )
                                    .map(([key, value]) => (
                                      <div key={key}>
                                        <dt>{aiFieldLabels[key as AiField]}</dt>
                                        <dd>
                                          {t.result!.draft!.kind === 'update' && (
                                            <span className="ai-before">
                                              {t.result!.draft!.before[key as AiField] || 'Not set'}{' '}
                                              <ArrowRight size={12} />
                                            </span>
                                          )}
                                          {value || (
                                            <span
                                              className={
                                                t.result!.draft!.missing.includes(key)
                                                  ? 'ai-missing'
                                                  : 'ai-optional'
                                              }
                                            >
                                              {t.result!.draft!.missing.includes(key)
                                                ? 'Needs your input'
                                                : 'Not set'}
                                            </span>
                                          )}
                                        </dd>
                                      </div>
                                    ))}
                                </dl>
                                {!!t.result.draft.missing.length && (
                                  <p className="ai-required">
                                    {t.result.draft.missing
                                      .map((k) => aiFieldLabels[k as AiField])
                                      .join(', ')}{' '}
                                    still needed.
                                  </p>
                                )}
                                <footer>
                                  <Button
                                    className={t.result.draft.missing.length ? '' : 'secondary'}
                                    onClick={() => setEditing(t)}
                                    disabled={busy}
                                  >
                                    {t.result.draft.missing.length
                                      ? 'Complete details'
                                      : 'Review details'}
                                  </Button>
                                  <Button
                                    disabled={busy || !!t.result.draft.missing.length}
                                    onClick={() => void mutate(t, 'confirm')}
                                  >
                                    {t.result.draft.kind === 'create'
                                      ? 'Add employee'
                                      : 'Confirm changes'}
                                  </Button>
                                  <button
                                    className="ai-text-button"
                                    disabled={busy}
                                    onClick={() => void mutate(t, 'cancel')}
                                  >
                                    Cancel
                                  </button>
                                </footer>
                              </div>
                            )}
                            {t.result?.savedId && (
                              <Link
                                className="ai-view"
                                to="/w/$slug/$"
                                params={{ slug, _splat: `team/records/${t.result.savedId}` }}
                              >
                                View employee <ArrowRight size={16} />
                              </Link>
                            )}
                            {t.status === 'failed' && (
                              <button
                                className="ai-text-button"
                                onClick={() => {
                                  pending.current = null
                                  setInput(t.prompt)
                                }}
                                disabled={busy}
                              >
                                Try again
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    ))}
                    <div ref={bottom} />
                  </div>
                </ScrollArea>
                <div className="ai-bottom">{composer}</div>
              </>
            )}
          </>
        )}
      </div>
      {deleteChat && (
        <DetailDialog
          className="ai-dialog ai-delete-dialog"
          title="Delete this chat?"
          description={sampleMode ? "This removes the conversation from this visit." : "This removes the chat and its messages. Your saved memory and employee records stay unchanged."}
          busy={busy}
          onClose={() => setDeleteChat(null)}
          footer={
            <>
              <Button className="secondary" disabled={busy} onClick={() => void removeChat()}>
                Delete chat
              </Button>
              <Button disabled={busy} data-dialog-close>
                Keep chat
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
        </DetailDialog>
      )}
      {connection && settings?.admin && (
        <AiConnection
          initialFunding={connection}
          workspaceId={workspaceId}
          settings={settings}
          onSaved={(s) => {
            setSettings(s)
            void load()
          }}
          onClose={() => setConnection(null)}
        />
      )}
      {editing && (
        <DraftEditor
          turn={editing}
          onClose={() => setEditing(null)}
          onSave={async (changes) => {
            if (await mutate(editing, 'confirm-edits', changes)) setEditing(null)
          }}
          busy={busy}
          error={error}
        />
      )}
    </section>
  )
}
function DraftEditor({
  turn,
  onClose,
  onSave,
  busy,
  error,
}: {
  turn: AiTurn
  onClose: () => void
  onSave: (changes: { field: AiField; value: string }[]) => Promise<void>
  busy: boolean
  error: string
}) {
  const draft = turn.result!.draft!
  const [values, setValues] = useState(draft.fields)
  const keys: AiField[] =
    draft.kind === 'create'
      ? [
          'fullName',
          'email',
          'employeeNumber',
          'department',
          'jobTitle',
          'employmentType',
          'startDate',
        ]
      : (Object.keys(draft.fields) as AiField[])
  return (
    <DetailDialog
      className="ai-dialog"
      title={draft.kind === 'create' ? 'Review employee details' : 'Review work details'}
      description="Check the details below. Nothing changes until you confirm with the button below."
      onClose={onClose}
      busy={busy}
      dirty={JSON.stringify(values) !== JSON.stringify(draft.fields)}
      footer={
        <>
          <Button className="secondary" disabled={busy} data-dialog-close>
            Cancel
          </Button>
          <Button
            busy={busy}
            onClick={() =>
              void onSave(keys.map((field) => ({ field, value: values[field] || '' })))
            }
          >
            {draft.kind === 'create' ? 'Add employee' : 'Save changes'}
          </Button>
        </>
      }
    >
      <div className="ai-settings-fields">
        <Notice>{error}</Notice>
        {keys.map((field) =>
          field === 'employmentType' ? (
            <SelectField
              key={field}
              label="Employment type"
              value={values[field] || ''}
              onChange={(value) => setValues((v) => ({ ...v, [field]: value }))}
              options={['Full-time', 'Part-time', 'Contract', 'Internship', 'Freelance']}
              placeholder="Choose employment type"
            />
          ) : (
            <Field
              key={field}
              label={aiFieldLabels[field]}
              value={values[field] || ''}
              required={
                draft.kind === 'create' &&
                ['fullName', 'email', 'employeeNumber', 'startDate'].includes(field)
              }
              type={field === 'startDate' ? 'date' : field === 'email' ? 'email' : 'text'}
              onChange={(e) => setValues((v) => ({ ...v, [field]: e.target.value }))}
            />
          ),
        )}
      </div>
    </DetailDialog>
  )
}
