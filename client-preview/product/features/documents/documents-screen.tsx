import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Download, Eye, MoreHorizontal, Pencil, Plus, Share2, Trash2, X } from 'lucide-react'
import type { DocumentsData, CompanyFile } from '../../server/documents'
import { api, messageOf } from '../../lib/api'
import { Button, Field, Notice } from '../../components/ui'
import { ControlIcon } from '../../components/control-icon'
import { SelectField } from '../../components/select-field'
import { DetailDialog } from '../team/detail-dialog'
import { DetailMenu } from '../team/detail-menu'
import { DetailToast } from '../team/detail-toast'
import {
  fileValidation,
  formatBytes,
  mayReadDocument,
  storageLimits,
  type DocumentAccess,
} from '../../shared/documents'
import { DocumentPreview } from './preview'
import '../team/employee-detail.css'
import './documents.css'
export function DocIcon({ name, size = 16 }: { name: string; size?: number }) {
  return <img src={`/documents/${name}.svg`} width={size} height={size} alt="" />
}
export function FileIcon({ mime }: { mime: string }) {
  return <DocIcon name={mime === 'application/pdf' ? 'pdf' : 'image'} size={20} />
}
type UploadItem = {
  id: string
  file: File
  status: 'ready' | 'uploading' | 'done' | 'error'
  progress: number
  error: string
}
type Dialog =
  | { type: 'upload' | 'storage' }
  | { type: 'share' | 'rename' | 'delete' | 'preview'; file: CompanyFile }
export function DocumentsScreen({
  workspaceId,
  admin = false,
}: {
  workspaceId: string
  admin?: boolean
}) {
  const [data, setData] = useState<DocumentsData | null>(null),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [dialog, setDialog] = useState<Dialog | null>(null)
  const [menu, setMenu] = useState<{ anchor: HTMLElement; file: CompanyFile } | null>(null),
    [toast, setToast] = useState(''),
    [undo, setUndo] = useState<CompanyFile | null>(null)
  const [busy, setBusy] = useState(false)
  const generation = useRef(0),
    cleanupTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reload = useCallback(async () => {
    const current = ++generation.current
    try {
      const next = await api<DocumentsData>(
        `documents?workspaceId=${encodeURIComponent(workspaceId)}`,
      )
      if (current === generation.current) {
        setData(next)
        setError('')
      }
    } catch (e) {
      if (current === generation.current) setError(messageOf(e))
    }
  }, [workspaceId])
  useEffect(() => {
    void reload()
    return () => {
      generation.current++
      if (cleanupTimer.current) clearTimeout(cleanupTimer.current)
    }
  }, [reload])
  const dismissToast = useCallback(() => {
    setToast('')
    setUndo(null)
  }, [])
  const closeMenu = useCallback(() => setMenu(null), [])
  async function download(file: CompanyFile) {
    try {
      setError('')
      const response = await fetch(
        `/api/app/documents/file?workspaceId=${encodeURIComponent(workspaceId)}&documentId=${file.id}&download=1`,
      )
      if (!response.ok) {
        const result = (await response.json()) as { error: string }
        throw new Error(result.error)
      }
      const url = URL.createObjectURL(await response.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setToast('Download started.')
      return ''
    } catch (e) {
      setError(messageOf(e))
      return messageOf(e)
    }
  }
  async function remove(file: CompanyFile, restore = false) {
    setBusy(true)
    try {
      await api('documents/delete', { workspaceId, documentId: file.id, restore })
      setDialog(null)
      setUndo(restore ? null : file)
      setToast(restore ? 'Document restored.' : 'Document deleted.')
      await reload()
      if (!restore) {
        if (cleanupTimer.current) clearTimeout(cleanupTimer.current)
        cleanupTimer.current = setTimeout(() => {
          setUndo(null)
          void reload()
        }, storageLimits.undoMs + 500)
      }
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const files =
    data?.documents.filter((d) =>
      d.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
    ) || []
  return (
    <div className="documents-screen">
      <div className="documents-toolbar">
        <label className="documents-search">
          <ControlIcon name="search" />
          <input
            aria-label="Search documents"
            placeholder="Search..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button className="icon-button" aria-label="Clear search" onClick={() => setQuery('')}>
              <X size={14} />
            </button>
          )}
        </label>
        {data?.admin && (
          <Button
            disabled={
              !!data?.storage?.uploadsPaused ||
              (data?.storage?.used || 0) >= storageLimits.workspace
            }
            onClick={() => setDialog({ type: 'upload' })}
          >
            <DocIcon name="plus" />
            Add document
          </Button>
        )}
      </div>
      {error && (
        <div className="documents-notice">
          <Notice>{error}</Notice>
          <Button className="secondary" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      )}
      {admin && !data && !error && (
        <div className="documents-storage-wrap" aria-hidden="true">
          <div className="documents-storage documents-storage-skeleton">
            <span className="skeleton-block documents-storage-icon" />
            <div className="documents-storage-copy">
              <span className="skeleton-block" />
              <span className="skeleton-block" />
            </div>
            <span className="skeleton-block documents-meter" />
          </div>
        </div>
      )}
      {data?.storage && (
        <div className="documents-storage-wrap">
          <div className="documents-storage">
            <div className="documents-storage-copy">
              <span className="documents-storage-icon">
                <DocIcon name="storage" size={20} />
              </span>
              <div>
                <strong>Workspace storage</strong>
                <small>Shared by company documents, employee files and Time off.</small>
              </div>
            </div>
            <div className="documents-meter">
              <span>{formatBytes(data.storage.used)} of 50 MB used</span>
              <progress
                max={data.storage.limit}
                value={data.storage.used}
                aria-label="Workspace storage used"
              />
            </div>
            <Button className="secondary" onClick={() => setDialog({ type: 'storage' })}>
              Manage storage
            </Button>
          </div>
          {(data.storage.uploadsPaused ||
            data.storage.downloadsPaused ||
            data.storage.used >= 40_000_000) && (
            <div
              className={`documents-quota-message ${data.storage.used >= storageLimits.workspace && !data.storage.uploadsPaused && !data.storage.downloadsPaused ? 'documents-quota-full' : ''}`}
              role="status"
            >
              {data.storage.uploadsPaused && data.storage.downloadsPaused
                ? 'Uploads and downloads are temporarily unavailable. Please try again later.'
                : data.storage.uploadsPaused
                  ? 'Uploads are temporarily unavailable. Existing documents are still available. Please try again later.'
                  : data.storage.downloadsPaused
                    ? 'Downloads are temporarily paused. Try again later.'
                    : data.storage.used >= storageLimits.workspace
                      ? 'Workspace storage is full. Free up space to upload more files. You can still view and download documents.'
                      : `Storage is almost full. ${formatBytes(Math.max(0, storageLimits.workspace - data.storage.used))} remaining. Manage storage to free up space.`}
            </div>
          )}
        </div>
      )}
      {!data && !error ? (
        <div className="documents-loading" role="status" aria-label="Loading documents">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      ) : (
        data && (
          <div className="documents-table-scroll">
            <table className="documents-table">
              <colgroup>
                <col />
                <col style={{ width: 200 }} />
                <col style={{ width: 184 }} />
                <col style={{ width: 144 }} />
                <col style={{ width: 56 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>
                    <DocIcon name="name" />
                    Name
                  </th>
                  <th>Access</th>
                  <th>
                    <DocIcon name="uploaded" />
                    Uploaded
                  </th>
                  <th>
                    <DocIcon name="size" />
                    File size
                  </th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {files.map((file) => (
                  <tr key={file.id}>
                    <td>
                      <button
                        className="documents-file-name"
                        onClick={() => setDialog({ type: 'preview', file })}
                      >
                        <FileIcon mime={file.mime} />
                        <span>{file.name}</span>
                      </button>
                    </td>
                    <td>
                      {file.access === 'admins'
                        ? 'Admins only'
                        : file.access === 'everyone'
                          ? 'Everyone'
                          : file.departments.join(', ')}
                    </td>
                    <td>
                      {new Intl.DateTimeFormat('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        timeZone: 'UTC',
                      }).format(new Date(file.createdAt))}
                    </td>
                    <td>{formatBytes(file.size)}</td>
                    <td>
                      <button
                        className="icon-button"
                        data-file-actions={file.id}
                        aria-label={`Actions for ${file.name}`}
                        aria-expanded={menu?.file.id === file.id}
                        onClick={(e) => setMenu({ anchor: e.currentTarget, file })}
                      >
                        <DocIcon name="more" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
      {data && !files.length && (
        <div className="documents-empty">
          <DocIcon name="empty" size={48} />
          <h2>
            {query
              ? 'No documents found'
              : data.admin
                ? 'No documents yet'
                : 'No shared documents yet'}
          </h2>
          <p>
            {query
              ? 'Try another file name or clear your search.'
              : data.admin
                ? 'Upload company documents and share them with your team.'
                : 'Documents shared with you will appear here.'}
          </p>
          {query ? (
            <Button className="secondary" onClick={() => setQuery('')}>
              Clear search
            </Button>
          ) : (
            data.admin && (
              <Button
                disabled={
                  !!data?.storage?.uploadsPaused ||
                  (data?.storage?.used || 0) >= storageLimits.workspace
                }
                onClick={() => setDialog({ type: 'upload' })}
              >
                Add document
              </Button>
            )
          )}
        </div>
      )}
      {menu && (
        <DetailMenu anchor={menu.anchor} onClose={closeMenu} width={180}>
          <button
            onClick={() => {
              setDialog({ type: 'preview', file: menu.file })
              setMenu(null)
            }}
          >
            <Eye size={16} strokeWidth={1.5} />
            Preview
          </button>
          <button
            onClick={() => {
              void download(menu.file)
              setMenu(null)
            }}
          >
            <DocIcon name="download" />
            Download
          </button>
          {data?.admin && (
            <>
              <button
                onClick={() => {
                  setDialog({ type: 'share', file: menu.file })
                  setMenu(null)
                }}
              >
                <Share2 size={16} strokeWidth={1.5} />
                Share
              </button>
              <button
                onClick={() => {
                  setDialog({ type: 'rename', file: menu.file })
                  setMenu(null)
                }}
              >
                <Pencil size={16} strokeWidth={1.5} />
                Rename
              </button>
              <button
                className="danger-text"
                onClick={() => {
                  setDialog({ type: 'delete', file: menu.file })
                  setMenu(null)
                }}
              >
                <Trash2 size={16} strokeWidth={1.5} />
                Delete
              </button>
            </>
          )}
        </DetailMenu>
      )}
      {dialog?.type === 'upload' && data && (
        <UploadDialog
          workspaceId={workspaceId}
          data={data}
          onClose={() => setDialog(null)}
          onUploaded={async (count) => {
            await reload()
            if (count) setToast(`${count} document${count === 1 ? '' : 's'} uploaded.`)
          }}
        />
      )}
      {dialog?.type === 'share' && data && (
        <ShareDialog
          workspaceId={workspaceId}
          data={data}
          file={dialog.file}
          onClose={() => setDialog(null)}
          onSaved={async () => {
            setDialog(null)
            await reload()
            setToast('Document access updated.')
          }}
        />
      )}
      {dialog?.type === 'rename' && (
        <RenameDialog
          workspaceId={workspaceId}
          file={dialog.file}
          onClose={() => setDialog(null)}
          onSaved={async () => {
            setDialog(null)
            await reload()
            setToast('File renamed.')
          }}
        />
      )}
      {dialog?.type === 'storage' && data?.storage && (
        <DetailDialog
          closeIcon={<DocIcon name="close" />}
          className="documents-dialog documents-storage-dialog"
          title="Manage storage"
          description="50 MB shared across this workspace."
          onClose={() => setDialog(null)}
          footer={<Button onClick={() => setDialog(null)}>Done</Button>}
        >
          <div className="documents-dialog-body">
            <progress
              max={storageLimits.workspace}
              value={data.storage.used}
              aria-label="Workspace storage used"
            />
            <p className="documents-storage-total">
              {formatBytes(data.storage.used)} used ·{' '}
              {formatBytes(Math.max(0, storageLimits.workspace - data.storage.used))} available
            </p>
            <dl className="documents-breakdown">
              {[
                ['Company documents', data.storage.company],
                ['Employee files', data.storage.employee],
                ['Time off attachments', data.storage.timeOff],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{formatBytes(Number(value))}</dd>
                </div>
              ))}
            </dl>
            <strong>Largest files you can manage</strong>
            <div className="documents-storage-files">
              {data.manageable.map((file) => (
                <div className="documents-storage-file" key={file.id}>
                  <FileIcon mime={file.mime} />
                  <div>
                    <strong>{file.name}</strong>
                    <small>
                      {file.source} · {formatBytes(file.size)}
                    </small>
                  </div>
                  <Button
                    className="secondary"
                    onClick={() => {
                      if (file.href) {
                        window.location.assign(file.href)
                        return
                      }
                      const record = data.documents.find((d) => d.id === file.id)
                      setDialog(null)
                      setQuery('')
                      requestAnimationFrame(() => {
                        const anchor = document.querySelector<HTMLElement>(
                          `[data-file-actions="${file.id}"]`,
                        )
                        if (record && anchor) {
                          anchor.scrollIntoView({ block: 'nearest' })
                          setMenu({ anchor, file: record })
                        }
                      })
                    }}
                  >
                    Manage
                  </Button>
                </div>
              ))}
            </div>
            {!data.manageable.length && <p>No files to manage.</p>}
            <div className="documents-info">
              Only files you can manage are listed. Files reused as attachments count once.
            </div>
          </div>
        </DetailDialog>
      )}
      {dialog?.type === 'delete' && (
        <DetailDialog
          closeIcon={<DocIcon name="close" />}
          className="documents-dialog documents-delete-dialog"
          title="Delete document"
          onClose={() => setDialog(null)}
          busy={busy}
          headerIcon={<img src="/documents/delete.svg" width={64} height={64} alt="" />}
          footer={
            <>
              <Button className="secondary" disabled={busy} onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button className="danger" busy={busy} onClick={() => void remove(dialog.file)}>
                Delete document
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          <p>
            Delete {dialog.file.name}? Members will lose access. You can undo this for 30 seconds.
          </p>
        </DetailDialog>
      )}
      {dialog?.type === 'preview' && (
        <DocumentPreview
          workspaceId={workspaceId}
          file={dialog.file}
          onClose={() => setDialog(null)}
          onDownload={() => download(dialog.file)}
        />
      )}
      {toast && (
        <DetailToast
          message={toast}
          onDismiss={dismissToast}
          duration={undo ? storageLimits.undoMs : 5000}
        >
          {undo && (
            <button disabled={busy} onClick={() => void remove(undo, true)}>
              Undo
            </button>
          )}
        </DetailToast>
      )}
    </div>
  )
}
function UploadDialog({
  workspaceId,
  data,
  onClose,
  onUploaded,
}: {
  workspaceId: string
  data: DocumentsData
  onClose: () => void
  onUploaded: (count: number) => Promise<void>
}) {
  const [items, setItems] = useState<UploadItem[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function select(files: FileList | null) {
    if (!files) return
    const incoming = Array.from(files)
    if (incoming.length + items.length > storageLimits.batch) {
      setError('Choose up to 5 files at a time.')
      return
    }
    setError('')
    setItems((old) => [
      ...old,
      ...incoming.map((file) => ({
        id: crypto.randomUUID(),
        file,
        status: 'ready' as const,
        progress: 0,
        error: fileValidation(file),
      })),
    ])
  }
  const pending = items.filter((i) => i.status !== 'done'),
    bytes = pending.reduce((sum, i) => sum + i.file.size, 0),
    available = Math.max(0, storageLimits.workspace - (data.storage?.used || 0))
  function update(id: string, patch: Partial<UploadItem>) {
    setItems((old) => old.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  }
  async function upload() {
    if (busy) return
    setBusy(true)
    setError('')
    let failed = false,
      completed = 0
    for (const item of pending) {
      if (item.error && item.status === 'ready') {
        failed = true
        continue
      }
      update(item.id, { status: 'uploading', progress: 0, error: '' })
      try {
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest()
          xhr.open('POST', '/api/app/documents/upload')
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable)
              update(item.id, { progress: Math.round((e.loaded / e.total) * 100) })
          }
          xhr.onload = () => {
            let result: { error?: string } = {}
            try {
              result = JSON.parse(xhr.responseText)
            } catch {}
            if (xhr.status >= 200 && xhr.status < 300) resolve()
            else reject(new Error(result.error || 'Upload failed. Try again.'))
          }
          xhr.onerror = () =>
            reject(new Error('Upload interrupted. Check your connection and retry.'))
          xhr.timeout = 90_000
          xhr.ontimeout = () => reject(new Error('Upload timed out. Retry this file.'))
          const form = new FormData()
          form.set('file', item.file)
          form.set(
            'metadata',
            JSON.stringify({ workspaceId, documentId: item.id, name: item.file.name }),
          )
          xhr.send(form)
        })
        update(item.id, { status: 'done', progress: 100 })
        completed++
      } catch (e) {
        failed = true
        update(item.id, { status: 'error', error: messageOf(e) })
      }
    }
    setBusy(false)
    await onUploaded(completed)
    if (!failed) onClose()
    else setError('Some files could not be uploaded. Retry only the failed files.')
  }
  return (
    <DetailDialog
      closeIcon={<DocIcon name="close" />}
      className="documents-dialog"
      title="Upload documents"
      description="New files are visible to admins only."
      dirty={pending.length > 0}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <Button className="secondary" disabled={busy} onClick={onClose}>
            {items.some((i) => i.status === 'done') ? 'Done' : 'Cancel'}
          </Button>
          <Button
            busy={busy}
            disabled={
              !pending.length ||
              pending.some((i) => i.status === 'ready' && !!i.error) ||
              bytes > available ||
              !!data.storage?.uploadsPaused
            }
            onClick={() => void upload()}
          >
            {items.some((i) => i.status === 'error') ? 'Retry failed files' : 'Upload documents'}
          </Button>
        </>
      }
    >
      <div className="documents-dialog-body documents-upload-body">
        <strong>Files</strong>
        <input
          ref={input}
          hidden
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          multiple
          onChange={(e) => {
            select(e.target.files)
            e.target.value = ''
          }}
        />
        <button
          className={`documents-dropzone ${dragging ? 'is-dragging' : ''}`}
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            if (!busy) select(e.dataTransfer.files)
          }}
        >
          <span>
            Drag and drop or <b>browse files</b>
          </span>
          <small>PDF, PNG, JPG · Max 10 MB each · Up to 5 files</small>
        </button>
        {items.map((item) => (
          <div className="documents-upload-file" key={item.id}>
            <FileIcon mime={item.file.type} />
            <div>
              <strong>{item.file.name}</strong>
              <small>
                {formatBytes(item.file.size)}
                {item.status === 'done'
                  ? ' · Uploaded'
                  : item.status === 'uploading'
                    ? ` · ${item.progress}%`
                    : ''}
              </small>
              {item.error && (
                <small className="danger-text" role="alert">
                  {item.error}
                </small>
              )}
              {item.status === 'uploading' && (
                <progress
                  value={item.progress}
                  max={100}
                  aria-label={`Uploading ${item.file.name}`}
                />
              )}
            </div>
            {item.status === 'done' ? (
              <Check size={16} color="#1da578" />
            ) : (
              <button
                className="icon-button"
                aria-label={`Remove ${item.file.name}`}
                disabled={busy}
                onClick={() => setItems((old) => old.filter((i) => i.id !== item.id))}
              >
                <X size={16} />
              </button>
            )}
          </div>
        ))}
        <div className="documents-info">
          {formatBytes(data.storage?.used || 0)} of 50 MB used
          {bytes > 0 && ` · ${formatBytes(bytes)} selected`}
        </div>
        {bytes > available && (
          <Notice>
            Not enough space. {formatBytes(available)} available, {formatBytes(bytes)} selected.
            Remove files or choose smaller files.
          </Notice>
        )}
        {data.storage?.uploadsPaused && (
          <Notice>Uploads are temporarily paused. Try again later.</Notice>
        )}
        <Notice>{error}</Notice>
      </div>
    </DetailDialog>
  )
}
function ShareDialog({
  workspaceId,
  data,
  file,
  onClose,
  onSaved,
}: {
  workspaceId: string
  data: DocumentsData
  file: CompanyFile
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [access, setAccess] = useState<DocumentAccess>(file.access),
    [departments, setDepartments] = useState(file.departments),
    [roles, setRoles] = useState(file.roles),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const count = data.members.filter((m) =>
      mayReadDocument({ access, departments, roles }, m),
    ).length,
    admins = data.members.filter((m) => m.role === 'admin').length
  const selectedEmpty = access === 'selected' && count === admins
  async function save() {
    setBusy(true)
    try {
      await api('documents/change', {
        workspaceId,
        documentId: file.id,
        version: file.version,
        access,
        departments,
        roles,
      })
      await onSaved()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <DetailDialog
      closeIcon={<DocIcon name="close" />}
      className="documents-dialog"
      title="Share document"
      description={file.name}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button className="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button busy={busy} disabled={selectedEmpty} onClick={() => void save()}>
            Save access
          </Button>
        </>
      }
    >
      <div className="documents-dialog-body">
        <strong>Who can access</strong>
        <div className="documents-access-options" role="radiogroup" aria-label="Who can access">
          {(
            [
              [
                'admins',
                'Admins only',
                `Only the ${admins} workspace admin${admins === 1 ? '' : 's'} can access this file.`,
              ],
              [
                'everyone',
                'Everyone in company',
                `All ${data.members.length} members can view and download.`,
              ],
              [
                'selected',
                'Selected departments or roles',
                'Choose which members can view and download.',
              ],
            ] as const
          ).map(([value, title, description]) => (
            <div
              className={`documents-access-card ${access === value ? 'selected' : ''}`}
              key={value}
            >
              <label className="documents-access-label">
                <span className="documents-radio-line">
                  <input
                    type="radio"
                    name="document-access"
                    value={value}
                    checked={access === value}
                    onChange={() => setAccess(value)}
                  />
                </span>
                <span>
                  <span>{title}</span>
                  <small>{description}</small>
                </span>
              </label>
              {value === 'selected' && access === 'selected' && (
                <div className="documents-access-fields">
                  <SelectField
                    required={false}
                    label="Departments"
                    placeholder="Select departments"
                    value=""
                    options={data.departments}
                    multipleValues={departments}
                    onMultipleChange={setDepartments}
                    onChange={() => {}}
                    searchable
                    displayValue={departments.join(', ') || undefined}
                  />
                  <SelectField
                    required={false}
                    label="Workspace roles"
                    placeholder="Select roles"
                    value=""
                    options={['Manager / HR', 'Employee']}
                    multipleValues={roles.map((r) =>
                      r === 'manager' ? 'Manager / HR' : 'Employee',
                    )}
                    onMultipleChange={(v) =>
                      setRoles(v.map((r) => (r === 'Employee' ? 'employee' : 'manager')))
                    }
                    onChange={() => {}}
                    displayValue={
                      roles
                        .map((r) => (r === 'manager' ? 'Manager / HR' : 'Employee'))
                        .join(', ') || undefined
                    }
                  />
                  <small>Members must match both selections.</small>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className={`documents-info ${selectedEmpty ? 'documents-info-warning' : ''}`}>
          {selectedEmpty
            ? 'No members match this selection. Choose another department or role.'
            : `Accessible to ${count} members, including admins.`}
        </div>
        <Notice>{error}</Notice>
      </div>
    </DetailDialog>
  )
}
function RenameDialog({
  workspaceId,
  file,
  onClose,
  onSaved,
}: {
  workspaceId: string
  file: CompanyFile
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const dot = file.name.lastIndexOf('.'),
    extension = dot >= 0 ? file.name.slice(dot) : '',
    base = dot >= 0 ? file.name.slice(0, dot) : file.name
  const [name, setName] = useState(base),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function save() {
    setBusy(true)
    try {
      await api('documents/change', {
        workspaceId,
        documentId: file.id,
        version: file.version,
        name: name.trim() + extension,
      })
      await onSaved()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <DetailDialog
      closeIcon={<DocIcon name="close" />}
      className="documents-dialog"
      title="Rename file"
      description={`Change the name. The ${extension} extension stays the same.`}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button className="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button busy={busy} disabled={!name.trim()} onClick={() => void save()}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="documents-dialog-body">
        <Field
          label="File name"
          value={name}
          maxLength={200 - extension.length}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && name.trim() && !busy) void save()
          }}
        />
        <Notice>{error}</Notice>
      </div>
    </DetailDialog>
  )
}
