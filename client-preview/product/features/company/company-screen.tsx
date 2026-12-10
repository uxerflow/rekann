import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { preload } from 'react-dom'
import { ContentSkeleton } from '../../components/content-skeleton'
import type { PolicyView } from '../../shared/company'
import type { WorkspaceDetails } from '../../server/workspaces'
import type { CompanyData } from '../../server/company'
import { api, messageOf } from '../../lib/api'
import { Button, Notice, mediaUrl } from '../../components/ui'
import { CompanyIcon } from './company-ui'
import './company.css'
const CompanyContent = lazy(() => import('./company-content'))
const tabs = [
  ['details', 'Company Details', 'building'],
  ['working-days', 'Working days', 'clock'],
  ['policies', 'Company policy', 'policy'],
  ['guide', 'Quick guide', 'guide'],
  ['org-chart', 'Org Chart', 'org'],
] as const
export type CompanyMutation = (
  section: string,
  value: unknown,
  remove?: boolean,
  replacement?: string,
) => Promise<void>
export function CompanyScreen({ data }: { data: WorkspaceDetails }) {
  const [company, setCompany] = useState<CompanyData | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('details')
  const generation = useRef(0)
  const [policyRequest, setPolicyRequest] = useState<Promise<PolicyView[]> | null>(null)
  const logo = mediaUrl(data.workspace.logoKey)
  if (logo) preload(logo, { as: 'image' })
  useEffect(() => {
    const current = new URLSearchParams(window.location.search).get('tab')
    if (tabs.some((t) => t[0] === current)) setTab(current!)
    void reload()
    return () => {
      generation.current++
    }
  }, [data.workspace.id])
  useEffect(() => {
    if (tab !== 'policies') return
    const request = api<PolicyView[]>(`company/policies?workspaceId=${data.workspace.id}`)
    void request.catch(() => {}) // The list handles the error after the Company data is ready.
    setPolicyRequest(request)
  }, [tab, data.workspace.id])
  const reload = useCallback(async () => {
    const request = ++generation.current
    try {
      setError('')
      const next = await api<CompanyData>(`company?workspaceId=${data.workspace.id}`)
      if (request === generation.current) setCompany(next)
    } catch (e) {
      if (request === generation.current) setError(messageOf(e))
    }
  }, [data.workspace.id])
  const mutate: CompanyMutation = async (section, value, remove = false, replacement = '') => {
    if (!company) return
    setBusy(true)
    try {
      await api('company/save', {
        workspaceId: data.workspace.id,
        version: company.version,
        section,
        value,
        remove,
        replacement,
      })
      await reload()
    } finally {
      setBusy(false)
    }
  }
  function choose(t: string) {
    if (t !== tab) setPolicyRequest(null)
    setTab(t)
    history.replaceState(null, '', `${location.pathname}?tab=${t}`)
  }
  return (
    <div className="company-screen">
      <nav className="company-tabs" aria-label="Company sections">
        {tabs.map(([id, label, icon]) => (
          <button
            className="button secondary"
            aria-current={tab === id ? 'page' : undefined}
            key={id}
            onClick={() => choose(id)}
          >
            {icon === 'building' ? (
              <img src="/dashboard/building-06.svg" width="16" height="16" alt="" />
            ) : (
              <CompanyIcon name={icon} />
            )}{' '}
            {label}
          </button>
        ))}
      </nav>
      <Notice>{error}</Notice>
      {!company && error ? (
        <Button className="secondary" onClick={() => void reload()}>
          Try again
        </Button>
      ) : (
        <Suspense
          fallback={
            <ContentSkeleton
              label="Loading company"
              layout={tab === 'details' ? 'company' : 'table'}
            />
          }
        >
          <CompanyContent
            company={company}
            data={data}
            mutate={mutate}
            busy={busy}
            tab={tab}
            policyRequest={policyRequest}
          />
        </Suspense>
      )}
    </div>
  )
}
