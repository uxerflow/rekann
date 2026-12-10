import { ContentSkeleton } from '../../components/content-skeleton'
import { useEffect, useRef, useState } from 'react'
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type JSONContent,
} from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { useBlocker } from '@tanstack/react-router'
import { Button, Field, Notice } from '../../components/ui'
import { api, messageOf, RequestError } from '../../lib/api'
import type { WorkspaceDetails } from '../../server/workspaces'
import type { CompanyData } from '../../server/company'
import {
  emptyPolicy,
  documentText,
  safeLink,
  type PolicyDocument,
  type PolicyChapter,
  type PolicyView,
  type RichNode,
} from '../../shared/company'
import { CompanyDialog, CompanyIcon, Tip } from './company-ui'
import { CompanyPages } from './pagination'
import { AccessPicker } from './policy-access'
import { ScrollArea } from '../../components/scroll-area'
import './company.css'
import './policy-editor.css'

const bubbleOptions = { placement: 'top' as const, offset: 8 }
export function PolicyEditor({ data, id }: { data: WorkspaceDetails; id: string }) {
  const back = `/w/${data.workspace.slug}/company?tab=policies`,
    scope = `workspaceId=${data.workspace.id}`
  const [policy, setPolicy] = useState<PolicyView | null>(null),
    [doc, setDoc] = useState<PolicyDocument | null>(null),
    [error, setError] = useState(''),
    [state, setState] = useState<'saved' | 'saving' | 'error' | 'conflict' | 'readonly'>('saved'),
    [preview, setPreview] = useState(false),
    [active, setActive] = useState(''),
    [activeArticle, setActiveArticle] = useState(0),
    [pageCounts, setPageCounts] = useState<Record<string, number>>({}),
    [expanded, setExpanded] = useState<string[]>([]),
    [dialog, setDialog] = useState<'publish' | 'leave' | 'conflict' | null>(null),
    [action, setAction] = useState<{ kind: 'rename' | 'delete' | 'move'; id: string } | null>(null),
    [name, setName] = useState(''),
    [moveTo, setMoveTo] = useState(''),
    [access, setAccess] = useState<string[]>([]),
    [departments, setDepartments] = useState<string[]>([]),
    [publishing, setPublishing] = useState(false),
    [drag, setDrag] = useState(''),
    [undo, setUndo] = useState<PolicyDocument | null>(null)
  const latest = useRef<PolicyDocument | null>(null),
    saved = useRef(''),
    version = useRef(0),
    flight = useRef<Promise<boolean> | null>(null),
    blocked = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    alive = useRef(true)
  const totalPages = doc?.chapters.reduce((sum, c) => sum + (pageCounts[c.id] ?? 1), 0) ?? 1
  const canEdit = !!policy?.canEdit && state !== 'readonly' && !preview && !publishing
  const dirty = !!doc && JSON.stringify(doc) !== saved.current
  async function load() {
    try {
      const p = await api<PolicyView>(`company/policy?${scope}&id=${id}`)
      if (!alive.current) return
      version.current = p.version
      latest.current = p.document
      saved.current = JSON.stringify(p.document)
      setPolicy(p)
      setDoc(p.document)
      setActive(p.document.chapters[0].id)
      setExpanded([p.document.chapters[0].id])
      setAccess(p.departments)
      setState(p.canEdit ? 'saved' : 'readonly')
      blocked.current = false
      setError('')
    } catch (e) {
      setError(messageOf(e))
    }
  }
  useEffect(() => {
    alive.current = true
    void load()
    if (data.permissions.admin)
      void api<CompanyData>(`company?${scope}`)
        .then((c) =>
          setDepartments([
            ...new Set([
              ...c.departments.map((d) => d.name),
              ...c.people.flatMap((p) => (p.department ? [p.department] : [])),
            ]),
          ]),
        )
        .catch(() => {})
    return () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [id])
  async function flush(): Promise<boolean> {
    if (flight.current) {
      const ok = await flight.current
      if (!ok) return false
      return flush()
    }
    if (blocked.current || !latest.current) return false
    if (JSON.stringify(latest.current) === saved.current) {
      if (alive.current) setState('saved')
      return true
    }
    const snapshot = latest.current
    setState('saving')
    const work = (async () => {
      try {
        const result = await api<{ version: number }>('company/policy-save', {
          workspaceId: data.workspace.id,
          id,
          version: version.current,
          document: snapshot,
        })
        version.current = result.version
        saved.current = JSON.stringify(snapshot)
        if (alive.current) {
          setState(JSON.stringify(latest.current) === saved.current ? 'saved' : 'saving')
          setError('')
        }
        return true
      } catch (e) {
        if (alive.current) {
          setError(messageOf(e))
          if (e instanceof RequestError && e.status === 409) {
            blocked.current = true
            setState('conflict')
            setDialog('conflict')
          } else if (e instanceof RequestError && [403, 404].includes(e.status)) {
            blocked.current = true
            setState('readonly')
          } else setState('error')
        }
        return false
      } finally {
        flight.current = null
      }
    })()
    flight.current = work
    return work
  }
  function change(next: PolicyDocument) {
    latest.current = next
    setDoc(next)
    if (timer.current) clearTimeout(timer.current)
    if (!blocked.current) {
      setState('saving')
      timer.current = setTimeout(() => void flush(), 1000)
    }
  }
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current && JSON.stringify(latest.current) !== saved.current) e.preventDefault()
    }
    const keys = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        void flush()
      }
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  useBlocker({
    shouldBlockFn: () => !!latest.current && JSON.stringify(latest.current) !== saved.current,
    enableBeforeUnload: false,
  })
  function navigate() {
    if (dirty) setDialog('leave')
    else window.location.assign(back)
  }
  function scroll(chapterId: string, article?: number) {
    setActive(chapterId)
    setActiveArticle(article ?? 0)
    setExpanded((e) => (e.includes(chapterId) ? e : [...e, chapterId]))
    const chapter = document.getElementById(`chapter-${chapterId}`)
    ;(article === undefined
      ? chapter
      : chapter?.querySelectorAll('.tiptap h2')[article]
    )?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  }
  function reorder(from: string, to: string) {
    if (!doc || from === to) return
    const chapters = [...doc.chapters],
      index = chapters.findIndex((c) => c.id === from),
      target = chapters.findIndex((c) => c.id === to)
    if (index < 0 || target < 0) return
    const [chapter] = chapters.splice(index, 1)
    chapters.splice(target, 0, chapter)
    change({ ...doc, chapters })
    setDrag('')
  }
  function addChapter() {
    if (!doc) return
    const chapter = emptyPolicy().chapters[0]
    change({ ...doc, chapters: [...doc.chapters, chapter] })
    setActive(chapter.id)
    setExpanded((e) => [...e, chapter.id])
    setTimeout(() => scroll(chapter.id), 50)
  }
  function downloadCopy() {
    if (!latest.current) return
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(latest.current, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'policy-draft.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function publish() {
    setPublishing(true)
    try {
      if (!(await flush())) return
      const r = await api<{ version: number }>('company/policy-action', {
        workspaceId: data.workspace.id,
        id,
        version: version.current,
        action: 'publish',
        departments: access,
      })
      version.current = r.version
      setPolicy((p) => (p ? { ...p, published: true, hasChanges: false, departments: access } : p))
      setDialog(null)
      setPreview(true)
      setError('')
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setPublishing(false)
    }
  }
  if (!doc || !policy)
    return (
      <div className="policy-load">
        <a href={back}>Back to policies</a>
        <Notice>{error}</Notice>
        {error ? (
          <Button onClick={() => void load()}>Try again</Button>
        ) : (
          <ContentSkeleton label="Loading policy" layout="editor" />
        )}
      </div>
    )
  const label =
    state === 'saving'
      ? 'Saving…'
      : state === 'error'
        ? 'Not saved'
        : state === 'conflict'
          ? 'Newer draft'
          : state === 'readonly'
            ? 'Read only'
            : 'Saved'
  return (
    <div className="company-policy-editor">
      <header className="policy-header">
        <button className="company-policy-back" onClick={navigate}>
          <img src="/dashboard/row-chevron.svg" width="14" height="14" alt="" />
          {preview ? 'Preview draft' : canEdit ? 'Edit policy' : 'Company policy'}
        </button>
        <div>
          {policy.canEdit && (
            <>
              <Tip
                label={
                  state === 'saved'
                    ? 'Draft saved. Publish when ready to share with members.'
                    : label
                }
              >
                <span className={`policy-save-status ${state}`} role="status">
                  <i />
                  {label}
                </span>
              </Tip>
              <Button className="secondary" onClick={() => setPreview((v) => !v)}>
                {preview ? 'Back to editor' : 'Preview'}
              </Button>
              <Button
                disabled={blocked.current || publishing}
                busy={publishing}
                onClick={() => setDialog('publish')}
              >
                {policy.published ? 'Publish changes' : 'Publish'}
              </Button>
            </>
          )}
        </div>
      </header>
      <div className="policy-workspace">
        <ScrollArea className="policy-document-scroll" gutter={false}>
          <div className="policy-document-content">
            <Notice>{error}</Notice>
            {state === 'error' && (
              <Button className="secondary" onClick={() => void flush()}>
                Retry save
              </Button>
            )}
            {state === 'readonly' && dirty && (
              <Button className="secondary" onClick={downloadCopy}>
                Download unsaved draft
              </Button>
            )}
            {undo && (
              <div className="policy-banner">
                Chapter deleted from draft.{' '}
                <button
                  className="text-button"
                  onClick={() => {
                    const chapters = [...doc.chapters]
                    undo.chapters.forEach((chapter, index) => {
                      if (!chapters.some((c) => c.id === chapter.id))
                        chapters.splice(index, 0, chapter)
                    })
                    change({ ...doc, chapters })
                    setUndo(null)
                  }}
                >
                  Undo
                </button>
              </div>
            )}
            {policy.hasChanges && (
              <div className="policy-banner">
                Unpublished changes. Members still see the published policy.
              </div>
            )}
            {new URLSearchParams(typeof window === 'undefined' ? '' : location.search).has(
              'imported',
            ) && (
              <div className="policy-banner">
                <strong>Imported draft ready to edit</strong>
                <span>Edit the text and chapter breaks, then preview before publishing.</span>
              </div>
            )}
            {doc.chapters.map((chapter, index) => (
              <Chapter
                key={chapter.id}
                chapter={chapter}
                index={index}
                title={doc.title}
                company={data.workspace.name}
                editable={canEdit}
                onTitle={(title) => change({ ...latest.current!, title })}
                onChapterTitle={(title) =>
                  change({
                    ...latest.current!,
                    chapters: latest.current!.chapters.map((c) =>
                      c.id === chapter.id ? { ...c, title } : c,
                    ),
                  })
                }
                onChange={(content) =>
                  change({
                    ...latest.current!,
                    chapters: latest.current!.chapters.map((c) =>
                      c.id === chapter.id ? { ...c, content } : c,
                    ),
                  })
                }
                onFocus={(article) => {
                  setActive(chapter.id)
                  setActiveArticle(article)
                }}
                startPage={
                  1 +
                  doc.chapters.slice(0, index).reduce((sum, c) => sum + (pageCounts[c.id] ?? 1), 0)
                }
                onPages={(pages) =>
                  setPageCounts((previous) =>
                    previous[chapter.id] === pages
                      ? previous
                      : { ...previous, [chapter.id]: pages },
                  )
                }
                onAddChapter={addChapter}
              />
            ))}
          </div>
        </ScrollArea>
        <ScrollArea className="policy-outline-scroll" gutter={false}>
          <aside className="policy-outline">
            <header>
              <strong>Contents</strong>
              {(!policy.published || policy.canEdit) && (
                <span className="policy-draft-badge">Draft</span>
              )}
            </header>
            <p className="policy-count">
              {doc.chapters.length} {doc.chapters.length === 1 ? 'chapter' : 'chapters'} ·{' '}
              {totalPages} {totalPages === 1 ? 'page' : 'pages'}
            </p>
            <nav aria-label="Policy contents">
              {doc.chapters.map((c, i) => (
                <div
                  key={c.id}
                  className={`policy-outline-group ${drag === c.id ? 'dragging' : ''}`}
                  onDragOver={(e) => {
                    if (drag) e.preventDefault()
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    reorder(drag, c.id)
                  }}
                >
                  <div className="policy-chapter-row">
                    {canEdit ? (
                      <Tip label="Drag to reorder">
                        <button
                          className="policy-drag"
                          draggable
                          aria-label={`Drag ${c.title || 'chapter'} to reorder`}
                          onDragStart={(e) => {
                            setDrag(c.id)
                            e.dataTransfer.setData('text/plain', c.id)
                          }}
                          onDragEnd={() => setDrag('')}
                        >
                          <CompanyIcon name="drag" />
                        </button>
                      </Tip>
                    ) : (
                      <span className="policy-drag-space" />
                    )}
                    <button
                      className="policy-chapter-disclosure"
                      aria-expanded={expanded.includes(c.id)}
                      aria-label={`${expanded.includes(c.id) ? 'Collapse' : 'Expand'} ${c.title || 'chapter'}`}
                      onClick={() =>
                        setExpanded((e) =>
                          e.includes(c.id) ? e.filter((id) => id !== c.id) : [...e, c.id],
                        )
                      }
                    >
                      <CompanyIcon name={expanded.includes(c.id) ? 'down' : 'right'} />
                    </button>
                    <button
                      className="policy-chapter-title"
                      onClick={() => scroll(c.id)}
                      title={c.title}
                    >
                      {i + 1}. {c.title || 'Untitled chapter'}
                    </button>
                    {canEdit && (
                      <details className="company-menu policy-chapter-actions">
                        <summary aria-label={`Actions for chapter ${i + 1}`}>
                          <CompanyIcon name="more" />
                        </summary>
                        <div>
                          <button
                            onClick={() => {
                              setAction({ kind: 'rename', id: c.id })
                              setName(c.title)
                            }}
                          >
                            Rename chapter
                          </button>
                          <button
                            disabled={i === 0}
                            onClick={() => reorder(c.id, doc.chapters[i - 1].id)}
                          >
                            Move up
                          </button>
                          <button
                            disabled={i === doc.chapters.length - 1}
                            onClick={() => reorder(c.id, doc.chapters[i + 1].id)}
                          >
                            Move down
                          </button>
                          <button
                            onClick={() => {
                              setAction({ kind: 'move', id: c.id })
                              setMoveTo(doc.chapters.find((x) => x.id !== c.id)?.id || '')
                            }}
                          >
                            Move to…
                          </button>
                          <button
                            className="danger"
                            disabled={doc.chapters.length === 1}
                            onClick={() => setAction({ kind: 'delete', id: c.id })}
                          >
                            Delete chapter
                          </button>
                        </div>
                      </details>
                    )}
                  </div>
                  {expanded.includes(c.id) &&
                    c.content.content
                      ?.filter((n) => n.type === 'heading' && n.attrs?.level === 2)
                      .map((n, j) => (
                        <button
                          key={j}
                          className={`policy-article ${active === c.id && j === activeArticle ? 'active' : ''}`}
                          onClick={() => scroll(c.id, j)}
                        >
                          {documentText(n).replace(/^Article \d+\s*[—–-]\s*/i, '')}
                        </button>
                      ))}
                </div>
              ))}
            </nav>
            {canEdit && (
              <Button
                className="secondary policy-add-chapter"
                disabled={doc.chapters.length >= 40}
                onClick={addChapter}
              >
                <CompanyIcon name="plus" />
                Add chapter
              </Button>
            )}
            {policy.canEdit && <p className="policy-draft-help">Only admins can see this draft.</p>}
          </aside>
        </ScrollArea>
      </div>
      {dialog === 'publish' && (
        <CompanyDialog
          title="Publish policy?"
          description="The saved draft will become available to the selected members."
          onClose={() => setDialog(null)}
          busy={publishing}
          footer={
            <>
              <Button className="secondary" onClick={() => setDialog(null)}>
                Keep editing
              </Button>
              <Button busy={publishing} onClick={() => void publish()}>
                Publish
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          <AccessPicker departments={departments} value={access} onChange={setAccess} />
        </CompanyDialog>
      )}
      {dialog === 'leave' && (
        <CompanyDialog
          title="Leave without saving?"
          description="Your latest changes have not been saved. You can download a copy before leaving."
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button className="secondary" onClick={() => setDialog(null)}>
                Keep editing
              </Button>
              <Button className="secondary" onClick={downloadCopy}>
                Download draft
              </Button>
              <Button
                className="destructive"
                onClick={() => {
                  latest.current = null
                  window.location.assign(back)
                }}
              >
                Discard unsaved changes
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
        </CompanyDialog>
      )}
      {dialog === 'conflict' && (
        <CompanyDialog
          title="This draft changed elsewhere"
          description="Another admin saved a newer draft. Download your changes before loading the latest version."
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button className="secondary" onClick={downloadCopy}>
                Download my changes
              </Button>
              <Button
                onClick={() => {
                  setDialog(null)
                  void load()
                }}
              >
                Load latest draft
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
        </CompanyDialog>
      )}
      {action && (
        <CompanyDialog
          title={
            action.kind === 'rename'
              ? 'Rename chapter'
              : action.kind === 'move'
                ? 'Move chapter'
                : 'Delete chapter?'
          }
          description={
            action.kind === 'delete'
              ? 'This removes the chapter and its content from your draft. The published policy is unchanged.'
              : undefined
          }
          onClose={() => setAction(null)}
          footer={
            <>
              <Button className="secondary" onClick={() => setAction(null)}>
                Cancel
              </Button>
              <Button
                className={action.kind === 'delete' ? 'destructive' : ''}
                onClick={() => {
                  if (action.kind === 'delete') {
                    setUndo(doc)
                    change({ ...doc, chapters: doc.chapters.filter((c) => c.id !== action.id) })
                  } else if (action.kind === 'rename')
                    change({
                      ...doc,
                      chapters: doc.chapters.map((c) =>
                        c.id === action.id ? { ...c, title: name } : c,
                      ),
                    })
                  else reorder(action.id, moveTo)
                  setAction(null)
                }}
              >
                {action.kind === 'delete'
                  ? 'Delete chapter'
                  : action.kind === 'move'
                    ? 'Move chapter'
                    : 'Save changes'}
              </Button>
            </>
          }
        >
          {action.kind === 'rename' && (
            <Field
              label="Chapter title"
              value={name}
              maxLength={160}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {action.kind === 'move' && (
            <label className="field">
              Move to position
              <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                {doc.chapters
                  .filter((c) => c.id !== action.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title || 'Untitled chapter'}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </CompanyDialog>
      )}
    </div>
  )
}
function Chapter({
  chapter,
  index,
  title,
  company,
  editable,
  onTitle,
  onChapterTitle,
  onChange,
  onFocus,
  onAddChapter,
  startPage,
  onPages,
}: {
  chapter: PolicyChapter
  index: number
  title: string
  company: string
  editable: boolean
  onTitle: (s: string) => void
  onChapterTitle: (s: string) => void
  onChange: (n: RichNode) => void
  onFocus: (article: number) => void
  startPage: number
  onPages: (pages: number) => void
  onAddChapter: () => void
}) {
  const [link, setLink] = useState(false),
    [url, setUrl] = useState(''),
    [linkError, setLinkError] = useState(''),
    [slash, setSlash] = useState<{
      from: number
      to: number
      query: string
      x: number
      y: number
    } | null>(null),
    [choice, setChoice] = useState(0),
    [pages, setPages] = useState(1)
  const section = useRef<HTMLElement>(null),
    slashRef = useRef(slash),
    choiceRef = useRef(choice),
    actions = useRef({ link: () => {}, run: (_label: string) => {} })
  slashRef.current = slash
  choiceRef.current = choice
  const blocks = [
    'Paragraph',
    'Article',
    'Heading',
    'Bulleted list',
    'Numbered list',
    'New chapter',
  ]
  function updateSelection(editor: Editor) {
    const { from, empty, $from } = editor.state.selection
    let article = 0
    editor.state.doc.descendants((node, pos) => {
      if (pos < from && node.type.name === 'heading' && node.attrs.level === 2) article++
    })
    callbacks.current.onFocus(Math.max(0, article - 1))
    const before = $from.parent.textBetween(0, $from.parentOffset),
      match = before.match(/(?:^|\s)\/([a-z ]{0,30})$/i)
    if (!empty || !match) {
      setSlash(null)
      return
    }
    const rect = editor.view.coordsAtPos(from),
      parent = section.current?.getBoundingClientRect()
    if (!parent) return
    setSlash({
      from: from - match[1].length - 1,
      to: from,
      query: match[1],
      x: Math.max(0, Math.min(rect.left - parent.left, parent.width - 296)),
      y: rect.bottom - parent.top + 8,
    })
    setChoice(0)
  }
  const callbacks = useRef({ onChange, onFocus })
  callbacks.current = { onChange, onFocus }
  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          codeBlock: false,
          link: { openOnClick: false },
          trailingNode: false,
        }),
        Placeholder.configure({ placeholder: 'Start writing, or type / for formatting options…' }),
        CompanyPages,
      ],
      content: chapter.content as JSONContent,
      editable,
      onUpdate: ({ editor }) => {
        callbacks.current.onChange(editor.getJSON() as RichNode)
        updateSelection(editor)
      },
      onFocus: ({ editor }) => updateSelection(editor),
      onSelectionUpdate: ({ editor }) => updateSelection(editor),
      editorProps: {
        handleKeyDown: (_view, event) => {
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault()
            actions.current.link()
            return true
          }
          const menu = slashRef.current
          if (!menu) return false
          const options = blocks.filter((label) =>
            label.toLowerCase().includes(menu.query.toLowerCase()),
          )
          if (event.key === 'Escape') {
            setSlash(null)
            return true
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            setChoice((i) =>
              options.length
                ? (i + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
                : 0,
            )
            return true
          }
          if (event.key === 'Enter' && options.length) {
            actions.current.run(options[choiceRef.current] ?? options[0])
            return true
          }
          return false
        },
        handleClick: (_view, _pos, event) => {
          const a = (event.target as HTMLElement).closest('a')
          if (a && (!editable || event.metaKey || event.ctrlKey) && safeLink(a.href)) {
            window.open(a.href, '_blank', 'noopener,noreferrer')
            return true
          }
          return false
        },
        attributes: { 'aria-label': `Chapter ${index + 1} content`, class: 'policy-rich-text' },
      },
    },
    [chapter.id],
  )
  useEditorState({
    editor,
    selector: ({ editor }) =>
      editor
        ? ['bold', 'italic', 'underline', 'link', 'bulletList', 'orderedList']
            .map((mark) => editor.isActive(mark))
            .join(',') + editor.getAttributes('heading').level
        : '',
  })
  useEffect(() => {
    editor?.setEditable(editable, false)
    editor?.setOptions({
      editorProps: {
        attributes: { 'aria-label': `Chapter ${index + 1} content`, class: 'policy-rich-text' },
      },
    })
  }, [editor, editable, index])
  useEffect(() => {
    const element = section.current
    if (!element) return
    const update = () => {
      const value = Number(element.dataset.pages) || 1
      setPages(value)
      onPages(value)
    }
    const observer = new MutationObserver(update)
    observer.observe(element, { attributes: true, attributeFilter: ['data-pages'] })
    update()
    return () => observer.disconnect()
  }, [onPages])
  useEffect(() => {
    if (
      editor &&
      JSON.stringify(editor.getJSON()) !== JSON.stringify(chapter.content) &&
      !editor.isFocused
    )
      editor.commands.setContent(chapter.content as JSONContent, { emitUpdate: false })
  }, [chapter.content, editor])
  function command(type: string) {
    if (!editor) return
    const chain = editor.chain().focus()
    if (type === 'bold') chain.toggleBold().run()
    if (type === 'italic') chain.toggleItalic().run()
    if (type === 'underline') chain.toggleUnderline().run()
    if (type === 'bullet') chain.toggleBulletList().run()
    if (type === 'numbered') chain.toggleOrderedList().run()
    if (type === 'link') {
      setLinkError('')
      setUrl(editor.getAttributes('link').href || '')
      setLink(true)
    }
  }
  function runBlock(label: string) {
    const menu = slashRef.current
    if (!editor || !menu) return
    editor.chain().focus().deleteRange({ from: menu.from, to: menu.to }).run()
    setSlash(null)
    if (label === 'New chapter') onAddChapter()
    else if (label === 'Paragraph') editor.chain().focus().setParagraph().run()
    else if (label === 'Article' || label === 'Heading')
      editor
        .chain()
        .focus()
        .setHeading({ level: label === 'Article' ? 2 : 3 })
        .run()
    else command(label === 'Bulleted list' ? 'bullet' : 'numbered')
  }
  actions.current = { link: () => command('link'), run: runBlock }
  useEffect(() => {
    if (!slash) return
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('.policy-slash-menu')) setSlash(null)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [!!slash])
  return (
    <section ref={section} className="policy-chapter" id={`chapter-${chapter.id}`}>
      <div className="policy-paper-head">
        {index === 0 && (
          <>
            <input
              aria-label="Policy title"
              className="policy-title-input"
              readOnly={!editable}
              placeholder="Untitled policy"
              value={title}
              maxLength={160}
              onChange={(e) => onTitle(e.target.value)}
            />
            <p>{company} · Company policy</p>
          </>
        )}
        <div className="policy-chapter-heading">
          <span>Chapter {index + 1} —</span>
          <input
            aria-label={`Chapter ${index + 1} title`}
            readOnly={!editable}
            placeholder="Chapter title"
            value={chapter.title}
            maxLength={160}
            onChange={(e) => onChapterTitle(e.target.value)}
          />
        </div>
      </div>
      <EditorContent editor={editor} />
      {editor && editable && (
        <BubbleMenu editor={editor} className="policy-selection-toolbar" options={bubbleOptions}>
          <select
            aria-label="Text style"
            value={
              editor.isActive('heading', { level: 2 })
                ? 'article'
                : editor.isActive('heading', { level: 3 })
                  ? 'heading'
                  : 'paragraph'
            }
            onChange={(e) =>
              e.target.value === 'paragraph'
                ? editor.chain().focus().setParagraph().run()
                : editor
                    .chain()
                    .focus()
                    .toggleHeading({ level: e.target.value === 'article' ? 2 : 3 })
                    .run()
            }
          >
            <option value="paragraph">Paragraph</option>
            <option value="article">Article</option>
            <option value="heading">Heading</option>
          </select>
          <i />
          {[
            ['bold', 'Bold · ⌘B'],
            ['italic', 'Italic · ⌘I'],
            ['underline', 'Underline · ⌘U'],
            ['link', 'Insert link · ⌘K'],
            ['bullet', 'Bulleted list'],
            ['numbered', 'Numbered list'],
          ].map(([key, label]) => (
            <Tip key={key} label={label}>
              <button
                aria-label={label.split(' · ')[0]}
                aria-pressed={editor.isActive(
                  key === 'bullet' ? 'bulletList' : key === 'numbered' ? 'orderedList' : key,
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => command(key)}
              >
                <CompanyIcon name={key} />
              </button>
            </Tip>
          ))}
        </BubbleMenu>
      )}
      {slash && editable && (
        <div
          className="policy-slash-menu"
          role="listbox"
          aria-label="Formatting options"
          style={{ left: slash.x, top: slash.y }}
        >
          <small>Basic blocks</small>
          {blocks
            .filter((label) => label.toLowerCase().includes(slash.query.toLowerCase()))
            .map((label, i) => (
              <button
                role="option"
                aria-selected={choice === i}
                key={label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runBlock(label)}
              >
                {label}
              </button>
            ))}
          {!blocks.some((label) => label.toLowerCase().includes(slash.query.toLowerCase())) && (
            <p>No matching blocks</p>
          )}
        </div>
      )}
      {Array.from({ length: Math.max(0, pages - 1) }, (_, page) => (
        <span key={page} className="policy-continuation" style={{ top: (page + 1) * 1147 + 24 }}>
          Chapter {index + 1} · Continued
        </span>
      ))}
      {Array.from({ length: pages }, (_, page) => (
        <footer
          key={page}
          className="policy-paper-footer"
          style={{ top: page * 1147 + 1063, bottom: 'auto' }}
        >
          <span>{title || 'Untitled policy'}</span>
          <span>{startPage + page}</span>
        </footer>
      ))}
      {link && (
        <CompanyDialog
          title="Edit link"
          onClose={() => setLink(false)}
          footer={
            <>
              <Button
                className="secondary"
                onClick={() => {
                  editor?.chain().focus().unsetLink().run()
                  setLink(false)
                }}
              >
                Remove link
              </Button>
              <Button
                onClick={() => {
                  if (!safeLink(url)) {
                    setLinkError('Enter a valid http, https, or mailto link.')
                    return
                  }
                  editor?.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
                  setLink(false)
                }}
              >
                Save link
              </Button>
            </>
          }
        >
          <Notice>{linkError}</Notice>
          <Field label="URL" value={url} onChange={(e) => setUrl(e.target.value)} />
        </CompanyDialog>
      )}
    </section>
  )
}
