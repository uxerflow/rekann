import { ContentSkeleton } from '../../components/content-skeleton'
import { useEffect, useRef, useState } from 'react'
import type { CompanyData } from '../../server/company'
import type { WorkspaceDetails } from '../../server/workspaces'
import { emptyPolicy, type PolicyView } from '../../shared/company'
import { api, messageOf } from '../../lib/api'
import { Button, Notice } from '../../components/ui'
import { CompanyDialog, CompanyIcon, EmptyCompany } from './company-ui'
import { AccessPicker } from './policy-access'
import './policy-editor.css'
export function PolicyList({
  company,
  data,
  initialRequest,
}: {
  company: CompanyData
  data: WorkspaceDetails
  initialRequest: Promise<PolicyView[]>
}) {
  const [policies, setPolicies] = useState<PolicyView[]>([]),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [action, setAction] = useState<{ kind: 'access' | 'delete'; policy: PolicyView } | null>(null),
    [access, setAccess] = useState<string[]>([]),
    [importing, setImporting] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [progress, setProgress] = useState(0)
  const controller = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null)
  const departments = [
    ...new Set([
      ...company.departments.map((d) => d.name),
      ...company.people.flatMap((p) => (p.department ? [p.department] : [])),
    ]),
  ]
  const generation = useRef(0)
  async function reload(
    request = api<PolicyView[]>(`company/policies?workspaceId=${data.workspace.id}`),
  ) {
    const current = ++generation.current
    try {
      setError('')
      const next = await request
      if (current === generation.current) {
        setPolicies(next)
        setLoaded(true)
      }
    } catch (e) {
      if (current === generation.current) setError(messageOf(e))
    }
  }
  useEffect(() => {
    setLoaded(false)
    void reload(initialRequest)
    return () => {
      generation.current++
      controller.current?.abort()
    }
  }, [data.workspace.id, initialRequest])
  function open(id: string, imported = false) {
    window.location.assign(
      `/w/${data.workspace.slug}/company/policies/${id}${imported ? '?imported=1' : ''}`,
    )
  }
  async function create() {
    setBusy(true)
    try {
      const id = crypto.randomUUID()
      await api('company/policy-save', {
        workspaceId: data.workspace.id,
        id,
        version: 0,
        document: emptyPolicy(),
      })
      open(id)
    } catch (e) {
      setError(messageOf(e))
      setBusy(false)
    }
  }
  async function importFile(f: File) {
    setFile(f)
    setError('')
    setBusy(true)
    setProgress(0)
    const abort = new AbortController()
    controller.current = abort
    try {
      const { convertPolicyPdf } = await import('./policy-import')
      const document = await convertPolicyPdf(f, setProgress, abort.signal)
      if (abort.signal.aborted) return
      const id = crypto.randomUUID()
      await api('company/policy-save', { workspaceId: data.workspace.id, id, version: 0, document })
      if (!abort.signal.aborted) open(id, true)
    } catch (e) {
      if (!abort.signal.aborted) setError(messageOf(e))
    } finally {
      if (!abort.signal.aborted) setBusy(false)
    }
  }
  function closeImport() {
    controller.current?.abort()
    controller.current = null
    setImporting(false)
    setBusy(false)
    setFile(null)
    setError('')
  }
  async function perform() {
    if (!action) return
    setBusy(true)
    try {
      await api('company/policy-action', {
        workspaceId: data.workspace.id,
        id: action.policy.id,
        version: action.policy.version,
        action: action.kind === 'delete' ? 'delete' : 'access',
        departments: access,
      })
      setAction(null)
      await reload()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="company-tab-actions">
        {company.admin && (
          <details className="company-menu">
            <summary className="button" style={{ width: 'auto', height: 32, padding: '0 12px' }}>
              <CompanyIcon name="plus" /> Add Policy
            </summary>
            <div>
              <button disabled={busy} onClick={() => void create()}>
                Create from scratch
              </button>
              <button onClick={() => setImporting(true)}>Import PDF</button>
            </div>
          </details>
        )}
      </div>
      <div className="company-page">
        <header className="company-page-heading">
          <h1>Company policy</h1>
          <p>Company-wide policies and department guidance, kept in one place.</p>
        </header>
        {!importing && !action && <Notice>{error}</Notice>}
        {!loaded ? (
          error ? (
            <Button className="secondary" onClick={() => void reload()}>
              Try again
            </Button>
          ) : (
            <ContentSkeleton label="Loading policies" />
          )
        ) : !policies.length ? (
          <EmptyCompany
            title="No company policies yet"
            description={
              company.admin
                ? 'Write a policy or import a PDF into an editable draft. You decide when it becomes available to members.'
                : 'Published policies will appear here when they are shared with you.'
            }
          >
            {company.admin && (
              <div className="policy-create-options">
                <button disabled={busy} onClick={() => void create()}>
                  <CompanyIcon name="policy" />
                  <strong>Create from scratch</strong>
                  <span>Organize your policy directly in the editor.</span>
                </button>
                <button onClick={() => setImporting(true)}>
                  <CompanyIcon name="policy" />
                  <strong>Import PDF</strong>
                  <span>Upload an existing policy document.</span>
                </button>
              </div>
            )}
          </EmptyCompany>
        ) : (
          <div className="company-table-scroll">
            <table className="policy-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Status</th>
                  <th>Access</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {policies.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <button className="policy-table-title" onClick={() => open(p.id)}>
                        <CompanyIcon name="policy" />
                        <span>
                          {p.document.title || 'Untitled policy'}
                          <small>
                            Updated{' '}
                            {new Date(p.updatedAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </small>
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className={p.published ? 'company-badge' : 'policy-draft-badge'}>
                        {p.published ? 'Published' : 'Draft'}
                      </span>
                      {p.hasChanges && (
                        <small className="policy-unpublished">Unpublished changes</small>
                      )}
                    </td>
                    <td>
                      {p.departments.length
                        ? p.departments.map((d) => (
                            <span className="policy-department-tag" key={d}>
                              {d}
                            </span>
                          ))
                        : 'All members'}
                    </td>
                    <td>
                      {company.admin && (
                        <details className="company-menu">
                          <summary
                            aria-label={`Actions for ${p.document.title || 'Untitled policy'}`}
                          >
                            <CompanyIcon name="more" />
                          </summary>
                          <div>
                            <button onClick={() => open(p.id)}>Edit</button>
                            {p.published && (
                              <button
                                onClick={() => {
                                  setAccess(p.departments)
                                  setAction({ kind: 'access', policy: p })
                                }}
                              >
                                Manage access
                              </button>
                            )}
                            <button
                              className="danger"
                              onClick={() => setAction({ kind: 'delete', policy: p })}
                            >
                              Delete document
                            </button>
                          </div>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {action && (
        <CompanyDialog
          title={action.kind === 'delete' ? 'Delete document' : 'Manage access'}
          description={
            action.kind === 'delete'
              ? 'This removes the draft and published policy for everyone with access.'
              : undefined
          }
          onClose={() => {
            setAction(null)
            setError('')
          }}
          busy={busy}
          footer={
            <>
              <Button className="secondary" onClick={() => setAction(null)}>
                Cancel
              </Button>
              <Button
                className={action.kind === 'delete' ? 'destructive' : ''}
                busy={busy}
                onClick={() => void perform()}
              >
                {action.kind === 'delete' ? 'Delete document' : 'Save access'}
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          {action.kind === 'access' && (
            <AccessPicker departments={departments} value={access} onChange={setAccess} />
          )}
        </CompanyDialog>
      )}
      {importing && (
        <CompanyDialog
          title="Import PDF"
          description="Turn a PDF into an editable draft. Review the result before publishing."
          onClose={closeImport}
          footer={
            <Button className="secondary" onClick={closeImport}>
              Cancel
            </Button>
          }
        >
          <Notice>{error}</Notice>
          <input
            ref={input}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void importFile(f)
            }}
          />
          {busy ? (
            <div className="policy-import-progress">
              <strong>{file?.name}</strong>
              <progress max={100} value={progress} />
              <span>Preparing editable draft · {progress}%</span>
              <small>Converting text and organizing chapters and articles.</small>
            </div>
          ) : (
            <button
              className="policy-dropzone"
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const f = e.dataTransfer.files[0]
                if (f) void importFile(f)
              }}
            >
              <CompanyIcon name="policy" />
              <strong>
                {error ? 'Choose another PDF' : 'Drag and drop a PDF file or browse files'}
              </strong>
              <small>PDF up to 20 MB. Selectable text is required.</small>
            </button>
          )}
        </CompanyDialog>
      )}
    </>
  )
}
