import { useCallback, useRef, useState } from 'react'
import { Button } from '../../components/ui'
import { ScrollArea } from '../../components/scroll-area'
import { DetailMenu } from '../team/detail-menu'
import type { AiConversation } from '../../shared/ai'

function groupDate(value: string) {
  const date = new Date(value)
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return 'Previous 7 days'
}

export function ChatSidebar({
  chats,
  sampleMode = false,
  selected,
  busy,
  admin,
  onNew,
  onOpen,
  onDelete,
  onRename,
  onClose,
  onSettings,
}: {
  chats: AiConversation[]
  sampleMode?: boolean
  selected: string
  busy: boolean
  admin: boolean
  onNew: () => void
  onOpen: (id: string) => void
  onDelete: (chat: AiConversation) => void
  onRename: (chat: AiConversation, title: string) => Promise<boolean>
  onClose: () => void
  onSettings: () => void
}) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; chat: AiConversation } | null>(null)
  const [editing, setEditing] = useState<AiConversation | null>(null)
  const [title, setTitle] = useState('')
  const saving = useRef(false)
  const closeMenu = useCallback(() => setMenu(null), [])
  async function save() {
    if (!editing || saving.current || busy) return
    if (!title.trim() || title.trim() === editing.title) {
      setEditing(null)
      return
    }
    saving.current = true
    try {
      if (await onRename(editing, title.trim())) setEditing(null)
    } finally {
      saving.current = false
    }
  }
  return (
    <aside className="ai-chat-sidebar" aria-label="Chats">
      <header>
        <span>Chats</span>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="Hide chats"
          title="Hide chats"
        >
          <img src="/dashboard/sidebar-collapse.svg" width="16" height="16" alt="" />
        </button>
      </header>
      <Button className="secondary ai-new-chat" onClick={onNew} disabled={busy}>
        <img src="/company/plus.svg" width="16" height="16" alt="" />
        New chat
      </Button>
      <ScrollArea className="ai-chats-scroll">
        <nav aria-label="Your chats">
          {!chats.length && <p className="ai-chats-empty">Your chats will appear here.</p>}
          {chats.map((chat, index) => (
            <div key={chat.id}>
              {(index === 0 ||
                groupDate(chat.updatedAt) !== groupDate(chats[index - 1].updatedAt)) && (
                <p className="ai-chat-group">{groupDate(chat.updatedAt)}</p>
              )}
              <div className={`ai-chat-row ${chat.id === selected ? 'active' : ''}`}>
                {editing?.id === chat.id ? (
                  <input
                    aria-label="Chat name"
                    maxLength={80}
                    value={title}
                    disabled={busy}
                    autoFocus
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => setTitle(e.target.value)}
                    onBlur={() => void save()}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault()
                        setEditing(null)
                      }
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void save()
                      }
                    }}
                  />
                ) : (
                  <>
                    <button
                      className="ai-chat-title"
                      onClick={() => onOpen(chat.id)}
                      disabled={busy}
                      aria-current={chat.id === selected ? 'true' : undefined}
                      title={chat.title}
                    >
                      {chat.title}
                    </button>
                    <button
                      className="icon-button ai-chat-more"
                      aria-label={`Options for ${chat.title}`}
                      title="Chat options"
                      aria-expanded={menu?.chat.id === chat.id}
                      disabled={busy}
                      onClick={(e) => setMenu({ anchor: e.currentTarget, chat })}
                    >
                      <img src="/company/more.svg" width="16" height="16" alt="" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </nav>
      </ScrollArea>
      <footer>
        {admin && (
          <button className="ai-sidebar-settings" onClick={onSettings}>
            <img src="/dashboard/settings.svg" width="16" height="16" alt="" />
            AI settings
          </button>
        )}
        <small>{sampleMode ? 'Chats reset on refresh' : 'Private to you · Last 7 days'}</small>
      </footer>
      {menu && (
        <DetailMenu
          anchor={menu.anchor}
          onClose={closeMenu}
          width={128}
          label="Chat options"
          className="ai-chat-menu"
        >
          <button
            onClick={() => {
              setTitle(menu.chat.title)
              setEditing(menu.chat)
              closeMenu()
            }}
          >
            <img src="/ai/rename.svg" width="16" height="16" alt="" />
            Rename
          </button>
          <button
            className="danger-text"
            onClick={() => {
              onDelete(menu.chat)
              closeMenu()
            }}
          >
            <img src="/ai/delete.svg" width="16" height="16" alt="" />
            Delete
          </button>
        </DetailMenu>
      )}
    </aside>
  )
}
