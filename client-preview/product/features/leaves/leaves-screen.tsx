import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react'
import { Avatar, Button, mediaUrl, Notice } from '../../components/ui'
import { ControlIcon } from '../../components/control-icon'
import { SelectField } from '../../components/select-field'
import { ScrollArea } from '../../components/scroll-area'
import { DetailDialog } from '../team/detail-dialog'
import { DetailMenu } from '../team/detail-menu'
import { DetailToast } from '../team/detail-toast'
import { api, messageOf } from '../../lib/api'
import type { AdminLeaves, LeavePolicy, LeaveRequest } from '../../server/leaves'
import { LeaveCalendar } from './leave-calendar'
import { daysText, LeaveStatus, prettyDate, RecordLeave, ReviewLeave } from './leave-dialogs'
import { requestAmountText, amountText } from '../../shared/time-off'
import { PolicyForm } from './policy-form'
import '../team/employee-detail.css'
import './leaves.css'

export function LeavesScreen({
  workspaceId,
  admin,
  readOnly = false,
}: {
  workspaceId: string
  admin: boolean
  readOnly?: boolean
}) {
  const [state, setState] = useState<AdminLeaves | null>(null),
    [load, setLoad] = useState<'loading' | 'error' | 'ready'>('loading'),
    [reload, setReload] = useState(0)
  const [tab, setTab] = useState(() =>
      new URLSearchParams(location.search).get('tab') === 'requests' ? 'Requests' : 'Time off',
    ),
    [search, setSearch] = useState(''),
    [department, setDepartment] = useState('All departments'),
    [type, setType] = useState('All types'),
    [sort] = useState('Newest first')
  const [record, setRecord] = useState<'leave' | 'permission' | null>(null),
    [request, setRequest] = useState<LeaveRequest | null>(null),
    [policy, setPolicy] = useState<{ kind: LeavePolicy['kind']; value?: LeavePolicy } | null>(null),
    [addPolicy, setAddPolicy] = useState(false)
  const [page, setPage] = useState(1),
    [size, setSize] = useState(15),
    [message, setMessage] = useState(''),
    [error, setError] = useState('')
  const [policyMenu, setPolicyMenu] = useState<{ policy: LeavePolicy; anchor: HTMLElement } | null>(
    null,
  )
  const [deletePolicy, setDeletePolicy] = useState<LeavePolicy | null>(null)
  const [deleting, setDeleting] = useState(false)
  const closePolicyActions = useCallback(() => setPolicyMenu(null), [])
  const [recordMenu, setRecordMenu] = useState(false)
  const [statusFilter, setStatusFilter] = useState(() =>
    new URLSearchParams(location.search).get('tab') === 'requests' ? 'Pending' : 'All requests',
  )
  const recordAnchor = useRef<HTMLButtonElement>(null)
  const closeRecordMenu = useCallback(() => setRecordMenu(false), [])
  const policyAnchor = useRef<HTMLButtonElement>(null)
  const closePolicyMenu = useCallback(() => setAddPolicy(false), [])
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (!admin) return
    const c = new AbortController(),
      timer = setTimeout(() => c.abort('timeout'), 15000)
    setLoad('loading')
    setError('')
    fetch(`/api/app/leaves?${new URLSearchParams({ workspaceId })}`, { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error('Could not load time off.')
        return r.json() as Promise<AdminLeaves>
      })
      .then((s) => {
        if (!c.signal.aborted) {
          setState(s)
          const selected = new URLSearchParams(location.search).get('request')
          if (selected) setRequest(s.requests.find((r) => r.id === selected) ?? null)
          setLoad('ready')
        }
      })
      .catch(() => {
        if (c.signal.reason !== 'unmount') setLoad('error')
      })
      .finally(() => clearTimeout(timer))
    return () => {
      clearTimeout(timer)
      c.abort('unmount')
    }
  }, [workspaceId, reload, admin])
  async function saved(text: string) {
    setMessage(text)
    try {
      const next = await api<AdminLeaves>(`leaves?${new URLSearchParams({ workspaceId })}`)
      if (mounted.current) {
        setState(next)
        setLoad('ready')
      }
    } catch {
      setError('Saved, but the list could not refresh. Reload to see the latest changes.')
    }
  }
  const dismiss = useCallback(() => setMessage(''), [])
  useEffect(() => setPage(1), [search, department, type, sort, tab, size, statusFilter])
  if (!admin)
    return (
      <div className="leave-empty">
        <h1>Admin access required</h1>
        <p>Manage your own leave from your employee profile.</p>
      </div>
    )
  if (policy && state && !readOnly)
    return (
      <>
        <PolicyForm
          key={policy.value?.id ?? policy.kind}
          policy={policy.value}
          kind={policy.kind}
          state={state}
          workspaceId={workspaceId}
          onClose={() => setPolicy(null)}
          onSaved={saved}
        />
        <DetailToast message={message} onDismiss={dismiss} />
      </>
    )
  const requests = (state?.requests ?? [])
    .filter((r) => {
      const p = state?.people.find((p) => p.id === r.memberId)
      return (
        `${p?.name} ${r.type} ${r.status}`.toLowerCase().includes(search.toLowerCase()) &&
        (department === 'All departments' || p?.department === department) &&
        (type === 'All types' ||
          (type === 'Leave'
            ? r.unit !== 'hour'
            : type === 'Permission'
              ? r.unit === 'hour'
              : r.type === type)) &&
        (statusFilter === 'All requests' || r.status === statusFilter.toLowerCase())
      )
    })
    .sort((a, b) =>
      sort === 'Oldest first'
        ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        : sort === 'Start date'
          ? a.startDate.localeCompare(b.startDate)
          : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  const policies = (state?.policies ?? [])
    .filter(
      (p) =>
        !p.deletedAt &&
        `${p.name} ${p.category}`.toLowerCase().includes(search.toLowerCase()) &&
        (type === 'All types' ||
          (type === 'Leave'
            ? ['annual', 'custom'].includes(p.kind)
            : type === 'Permission'
              ? p.kind === 'permission'
              : type === 'Mass leave'
                ? p.kind === 'closure'
                : type === p.kind)) &&
        (department === 'All departments' ||
          !p.rules.departments.length ||
          p.rules.departments.includes(department)),
    )
    .sort(
      (a, b) =>
        ({ annual: 0, custom: 0, permission: 1, closure: 2 })[a.kind] -
          { annual: 0, custom: 0, permission: 1, closure: 2 }[b.kind] ||
        (sort === 'Oldest first'
          ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    )
  const total = tab === 'Requests' ? requests.length : policies.length,
    pages = Math.max(1, Math.ceil(total / size)),
    current = Math.min(page, pages)
  const filtered =
    !!search ||
    department !== 'All departments' ||
    type !== 'All types' ||
    (tab === 'Requests' && statusFilter !== 'All requests')
  return (
    <div className="leaves-screen" data-tab={tab}>
      <div className="leave-tabs-bar">
        <nav aria-label="Time off sections">
          {['Time off', 'Requests', 'Policy'].map((t, i) => (
            <button
              aria-current={tab === t ? 'page' : undefined}
              key={t}
              onClick={() => {
                setTab(t)
                setSearch('')
                setDepartment('All departments')
                setType('All types')
                setStatusFilter('All requests')
              }}
            >
              <img
                src={
                  ['/dashboard/calendar-off.svg', '/leaves/request.svg', '/leaves/policy.svg'][i]
                }
                width={16}
                height={16}
                alt=""
              />
              {t}
            </button>
          ))}
        </nav>
        <Button
          className="leave-kind-trigger"
          aria-expanded={tab === 'Policy' ? addPolicy : recordMenu}
          disabled={readOnly || load !== 'ready'}
          onClick={(event) => {
            policyAnchor.current = event.currentTarget
            if (tab === 'Policy') setAddPolicy(!addPolicy)
            else {
              recordAnchor.current = event.currentTarget
              setRecordMenu(!recordMenu)
            }
          }}
        >
          {tab === 'Policy' ? 'Add policy' : 'Record time off'}
          <ControlIcon name="chevron-down" />
        </Button>
      </div>
      <Notice>{error}</Notice>
      {tab !== 'Time off' && (
        <div className="leave-list-toolbar">
          {tab === 'Requests' && (
            <SelectField
              compact
              label="Request status"
              placeholder="All requests"
              value={statusFilter}
              options={['All requests', 'Pending', 'Approved', 'Rejected', 'Cancelled']}
              onChange={setStatusFilter}
            />
          )}
          <label className="leave-search">
            <ControlIcon name="search" />
            <input
              type="search"
              aria-label={tab === 'Requests' ? 'Search requests' : 'Search policies'}
              placeholder={tab === 'Requests' ? 'Search requests' : 'Search policies'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={160}
            />
          </label>
          <div className="leave-list-filters">
            {tab === 'Requests' && (
              <SelectField
                compact
                searchable
                label="Department"
                prefix={<span className="leave-filter-prefix">Dept.</span>}
                displayValue={department === 'All departments' ? 'All' : department}
                placeholder="All departments"
                value={department}
                options={[
                  'All departments',
                  ...new Set(state?.people.map((p) => p.department).filter(Boolean)),
                ]}
                onChange={setDepartment}
              />
            )}
            <SelectField
              compact
              label="Type"
              prefix={
                <>
                  <img src="/leaves/type-filter.svg" width={16} height={16} alt="" />
                  <span className="leave-filter-prefix">Type</span>
                </>
              }
              placeholder="All leave types"
              value={type}
              options={
                tab === 'Requests'
                  ? [
                      'All types',
                      'Leave',
                      'Permission',
                      ...new Set(state?.requests.map((r) => r.type)),
                    ]
                  : ['All types', 'Leave', 'Permission', 'Mass leave']
              }
              onChange={setType}
            />
          </div>
        </div>
      )}
      {load === 'loading' ? (
        <div className="leave-loading" role="status" aria-label="Loading time off">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i}>
              <span />
              <span />
              <span />
            </div>
          ))}
        </div>
      ) : load === 'error' ? (
        <div className="leave-empty">
          <img src="/team/error.svg" alt="" />
          <h2>Could not load time off</h2>
          <p>Something went wrong. Please try again.</p>
          <Button className="secondary" onClick={() => setReload((v) => v + 1)}>
            Try again
          </Button>
        </div>
      ) : state && tab === 'Time off' ? (
        <LeaveCalendar
          state={state}
          onRequest={setRequest}
          onRequests={() => setTab('Requests')}
          onPolicy={(value) => setPolicy({ kind: value.kind, value })}
        />
      ) : (
        <>
          {tab === 'Policy' && !state?.policies.some((p) => p.kind === 'annual') && !filtered && (
            <button
              disabled={readOnly}
              className="leave-annual-setup"
              onClick={() => setPolicy({ kind: 'annual' })}
            >
              <span>
                <strong>Annual leave</strong>
                <small>Set the yearly entitlement and request rules.</small>
              </span>
              <span>Configure</span>
            </button>
          )}
          {!total ? (
            <div className="leave-empty">
              <img src={filtered ? '/team/empty.svg' : '/leaves/empty.svg'} alt="" />
              <h2>
                {filtered
                  ? 'No results found'
                  : tab === 'Requests'
                    ? 'No time off requests yet'
                    : 'No policies yet'}
              </h2>
              <p>
                {filtered
                  ? 'Try another search or clear your filters.'
                  : tab === 'Requests'
                    ? 'Review employee requests here, or record time off for your team.'
                    : 'Create a leave policy to get started.'}
              </p>
              {filtered ? (
                <Button
                  className="secondary"
                  onClick={() => {
                    setSearch('')
                    setDepartment('All departments')
                    setType('All types')
                    setStatusFilter('All requests')
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button
                  disabled={readOnly}
                  className="leave-kind-trigger"
                  aria-expanded={tab === 'Requests' ? recordMenu : addPolicy}
                  onClick={(event) => {
                    policyAnchor.current = event.currentTarget
                    if (tab === 'Requests') {
                      recordAnchor.current = event.currentTarget
                      setRecordMenu(true)
                    } else setAddPolicy(true)
                  }}
                >
                  {tab === 'Requests' ? 'Record time off' : 'Add policy'}
                  <ControlIcon name="chevron-down" />
                </Button>
              )}
            </div>
          ) : (
            <>
              <ScrollArea className="leave-table-area" type="auto">
                <div className="leave-table-horizontal">
                  <table className="leave-table">
                    <colgroup>
                      {(tab === 'Requests'
                        ? ['auto', '144px', '144px', '240px', '184px', '160px']
                        : ['auto', '200px', '200px', '184px', '160px', '120px']
                      ).map((width, i) => (
                        <col key={i} style={{ width }} />
                      ))}
                    </colgroup>
                    <thead>
                      <tr>
                        {(tab === 'Requests'
                          ? ['Employee', 'Requested', 'Status', 'Absence date & time', 'Policy', '']
                          : [
                              'Policy name',
                              'Allowance',
                              'Eligibility',
                              'Pay treatment',
                              'Status',
                              '',
                            ]
                        ).map((h, i) => (
                          <th key={i}>
                            {h ? (
                              <span>
                                {i < 5 && (
                                  <img
                                    width={16}
                                    height={16}
                                    alt=""
                                    src={
                                      (tab === 'Requests'
                                        ? [
                                            '/dashboard/user-group-02.svg',
                                            '/leaves/date.svg',
                                            '/leaves/status.svg',
                                            '/leaves/date.svg',
                                            '/leaves/type.svg',
                                          ]
                                        : [
                                            '/leaves/policy-name.svg',
                                            '/leaves/allowance.svg',
                                            '/leaves/eligibility.svg',
                                            '/leaves/pay-treatment.svg',
                                            '/leaves/policy-status.svg',
                                          ])[i]
                                    }
                                  />
                                )}{' '}
                                {h}
                              </span>
                            ) : (
                              <span className="sr-only">Actions</span>
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {tab === 'Requests'
                        ? requests.slice((current - 1) * size, current * size).map((r) => {
                            const p = state!.people.find((p) => p.id === r.memberId)!
                            return (
                              <tr key={r.id}>
                                <td>
                                  <button
                                    className="leave-person leave-person-button"
                                    onClick={() => setRequest(r)}
                                  >
                                    <Avatar name={p.name} image={mediaUrl(p.avatarKey)} />
                                    <span>
                                      <strong>{p.name}</strong>
                                      <small>{p.jobTitle || 'Employee'}</small>
                                    </span>
                                  </button>
                                </td>
                                <td>{prettyDate(r.createdAt)}</td>
                                <td>
                                  <LeaveStatus status={r.status} />
                                </td>
                                <td>
                                  <strong>
                                    {prettyDate(r.startDate)}
                                    {r.endDate !== r.startDate ? ` → ${prettyDate(r.endDate)}` : ''}
                                  </strong>
                                  <small>
                                    {r.unit === 'hour'
                                      ? `${r.startTime}–${r.endTime} · ${requestAmountText(r)}`
                                      : requestAmountText(r)}
                                  </small>
                                </td>
                                <td>
                                  <span
                                    className={`leave-type-tag ${r.unit === 'hour' ? 'is-permission' : /sick|patern|matern/i.test(r.type) ? 'orange' : /unpaid/i.test(r.type) ? 'red' : ''}`}
                                  >
                                    {r.type}
                                  </span>
                                </td>
                                <td>
                                  <div className="leave-row-actions">
                                    {r.status === 'pending' &&
                                      r.memberId !== state!.viewerMemberId && (
                                        <Button onClick={() => setRequest(r)}>Review</Button>
                                      )}
                                    <button
                                      className="icon-button"
                                      aria-label={`View request by ${p.name}`}
                                      onClick={() => setRequest(r)}
                                    >
                                      <MoreHorizontal size={16} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })
                        : policies
                            .slice((current - 1) * size, current * size)
                            .map((p, index, list) => (
                              <Fragment key={p.id}>
                                {(index === 0 ||
                                  (['annual', 'custom'].includes(p.kind) ? 'leave' : p.kind) !==
                                    (['annual', 'custom'].includes(list[index - 1].kind)
                                      ? 'leave'
                                      : list[index - 1].kind)) && (
                                  <tr className="leave-policy-group">
                                    <td colSpan={6}>
                                      {p.kind === 'permission'
                                        ? 'Permission'
                                        : p.kind === 'closure'
                                          ? 'Mass leave'
                                          : 'Leave'}
                                      <span>
                                        {['annual', 'custom'].includes(p.kind)
                                          ? 'Applies to everyone who qualifies'
                                          : `${policies.filter((x) => x.kind === p.kind).length} ${policies.filter((x) => x.kind === p.kind).length === 1 ? 'type' : 'types'}`}
                                      </span>
                                    </td>
                                  </tr>
                                )}
                                <tr>
                                  <td>
                                    <button
                                      className={`leave-policy-name kind-${p.kind}`}
                                      onClick={() => setPolicy({ kind: p.kind, value: p })}
                                    >
                                      <strong>{p.name}</strong>
                                      <small>
                                        {p.kind === 'annual'
                                          ? 'Statutory · yearly balance'
                                          : p.category}
                                      </small>
                                    </button>
                                  </td>
                                  <td>
                                    <strong>
                                      {p.kind === 'closure'
                                        ? `${prettyDate(p.rules.startDate)} → ${prettyDate(p.rules.endDate)}`
                                        : p.rules.unlimited
                                          ? 'Unlimited'
                                          : p.kind === 'permission'
                                            ? amountText(p.rules.hours, 'hour')
                                            : `${p.rules.days} ${p.rules.countAs.toLowerCase()}`}
                                    </strong>
                                    <small>
                                      {p.kind === 'closure'
                                        ? 'per event'
                                        : p.rules.period.toLowerCase()}
                                    </small>
                                  </td>
                                  <td>
                                    {p.rules.eligibleMonths
                                      ? `${p.rules.eligibleMonths} months of service`
                                      : p.rules.coverage === 'All employees'
                                        ? 'All members'
                                        : p.rules.departments.join(', ') ||
                                          p.rules.employmentTypes.join(', ') ||
                                          p.rules.gender}
                                  </td>
                                  <td>
                                    <span className="leave-payment-tag">{p.rules.payment}</span>
                                  </td>
                                  <td>
                                    <LeaveStatus status={p.active ? 'active' : 'inactive'} />
                                  </td>
                                  <td>
                                    <button
                                      className="icon-button"
                                      disabled={readOnly}
                                      aria-label={`Actions for ${p.name}`}
                                      onClick={(e) =>
                                        setPolicyMenu({ policy: p, anchor: e.currentTarget })
                                      }
                                    >
                                      <img src="/leaves/more.svg" width={16} height={16} alt="" />
                                    </button>
                                  </td>
                                </tr>
                              </Fragment>
                            ))}
                    </tbody>
                  </table>
                </div>
              </ScrollArea>
              <footer className="leave-pagination">
                <span>
                  Viewing{' '}
                  <strong>
                    {(current - 1) * size + 1} to {Math.min(current * size, total)}
                  </strong>{' '}
                  of {total} {total === 1 ? 'item' : 'items'}
                </span>
                <div>
                  <button
                    className="icon-button"
                    aria-label="Previous page"
                    disabled={current === 1}
                    onClick={() => setPage(current - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="leave-page-number">{current}</span>
                  <button
                    className="icon-button"
                    aria-label="Next page"
                    disabled={current === pages}
                    onClick={() => setPage(current + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                  <span>Items per page</span>
                  <SelectField
                    compact
                    label="Items per page"
                    placeholder="15"
                    value={String(size)}
                    options={['15', '30', '50']}
                    onChange={(v) => setSize(Number(v))}
                  />
                </div>
              </footer>
            </>
          )}
        </>
      )}
      {readOnly && policy?.value && (
        <DetailDialog
          title={policy.value.name}
          onClose={() => setPolicy(null)}
          footer={
            <Button className="secondary" data-dialog-close>
              Close
            </Button>
          }
        >
          <div className="leave-form-stack">
            <p>{policy.value.description}</p>
            <section className="leave-detail-section">
              <h3>Allowance</h3>
              <p>
                {policy.value.kind === 'permission'
                  ? amountText(policy.value.rules.hours, 'hour')
                  : amountText(policy.value.rules.days)}{' '}
                per year
              </p>
            </section>
            <section className="leave-detail-section">
              <h3>Approval</h3>
              <p>{policy.value.rules.approver}</p>
            </section>
          </div>
        </DetailDialog>
      )}
      {record && state && (
        <RecordLeave
          state={state}
          kind={record}
          workspaceId={workspaceId}
          onClose={() => setRecord(null)}
          onSaved={saved}
        />
      )}
      {request && state && (
        <ReviewLeave
          readOnly={readOnly}
          key={request.id}
          state={state}
          request={request}
          workspaceId={workspaceId}
          onClose={() => setRequest(null)}
          onSaved={saved}
        />
      )}
      {policyMenu && (
        <DetailMenu
          anchor={policyMenu.anchor}
          onClose={closePolicyActions}
          width={200}
          label="Policy actions"
        >
          <button
            onClick={() => {
              setPolicy({ kind: policyMenu.policy.kind, value: policyMenu.policy })
              setPolicyMenu(null)
            }}
          >
            Edit policy
          </button>
          {policyMenu.policy.kind !== 'annual' && (
            <button
              className="danger"
              onClick={() => {
                setDeletePolicy(policyMenu.policy)
                setPolicyMenu(null)
                setError('')
              }}
            >
              Delete policy
            </button>
          )}
        </DetailMenu>
      )}
      {deletePolicy && (
        <DetailDialog
          title={`Delete ${deletePolicy.name}`}
          description="This policy will be removed from your policy list and will no longer be available for new requests. Existing requests and balance history will be preserved."
          busy={deleting}
          onClose={() => setDeletePolicy(null)}
          footer={
            <>
              <Button className="secondary" data-dialog-close disabled={deleting}>
                Cancel
              </Button>
              <Button
                className="danger"
                busy={deleting}
                onClick={async () => {
                  setDeleting(true)
                  setError('')
                  try {
                    await api('leaves/policy-delete', {
                      workspaceId,
                      id: deletePolicy.id,
                      version: deletePolicy.version,
                    })
                    await saved('Policy deleted.')
                    setDeletePolicy(null)
                  } catch (e) {
                    setError(messageOf(e))
                  } finally {
                    setDeleting(false)
                  }
                }}
              >
                Delete policy
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
        </DetailDialog>
      )}
      {recordMenu && (
        <DetailMenu
          anchor={recordAnchor.current!}
          onClose={closeRecordMenu}
          width={320}
          label="Record time off"
          className="leave-kind-menu"
        >
          {(['permission', 'leave'] as const).map((kind) => (
            <button
              key={kind}
              onClick={() => {
                setRecordMenu(false)
                setRecord(kind)
              }}
            >
              <span className="leave-kind-icon">
                <img
                  src={`/leaves/menu-${kind === 'permission' ? 'permission' : 'custom'}.svg`}
                  width={14}
                  height={14}
                  alt=""
                />
              </span>
              <span className="leave-kind-copy">
                <strong>{kind === 'permission' ? 'Permission' : 'Leave'}</strong>
                <small>
                  {kind === 'permission'
                    ? 'Time off tracked in hours.'
                    : 'Leave for a specific period of time.'}
                </small>
              </span>
            </button>
          ))}
        </DetailMenu>
      )}
      {addPolicy && (
        <DetailMenu
          anchor={policyAnchor.current!}
          onClose={closePolicyMenu}
          label="Add policy"
          width={320}
          className="leave-kind-menu"
        >
          <>
            {(!state?.policies.some((p) => p.kind === 'annual')
              ? [
                  ['annual', 'Annual leave', 'Yearly leave entitlement.'],
                  ['permission', 'Permission', 'Time off tracked in hours.'],
                  ['custom', 'Custom leave', 'Leave requested by employees.'],
                  ['closure', 'Mass leave', 'Time off scheduled for the company.'],
                ]
              : [
                  ['permission', 'Permission', 'Time off tracked in hours.'],
                  ['custom', 'Custom leave', 'Leave requested by employees.'],
                  ['closure', 'Mass leave', 'Time off scheduled for the company.'],
                ]
            ).map(([kind, title, description]) => (
              <button
                key={kind}
                onClick={() => {
                  setAddPolicy(false)
                  setPolicy({ kind: kind as LeavePolicy['kind'] })
                }}
              >
                <span className="leave-kind-icon">
                  <img
                    src={`/leaves/menu-${kind === 'annual' ? 'closure' : kind}.svg`}
                    width={14}
                    height={14}
                    alt=""
                  />
                </span>
                <span className="leave-kind-copy">
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
              </button>
            ))}
          </>
        </DetailMenu>
      )}
      <DetailToast message={message} onDismiss={dismiss} />
    </div>
  )
}
