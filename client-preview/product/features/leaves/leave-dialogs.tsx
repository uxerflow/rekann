import { useEffect, useRef, useState } from 'react'
import { Button, Field, Notice, Avatar, mediaUrl } from '../../components/ui'
import { Paperclip, X } from 'lucide-react'
import { DatePicker } from '../../components/date-picker'
import { SelectField } from '../../components/select-field'
import { DetailDialog } from '../team/detail-dialog'
import type { AdminLeaves, LeaveOption, LeaveRequest } from '../../server/leaves'
import {
  amountText,
  requestAmountText,
  requestAmount,
  permissionDuration,
  permissionWindow,
  scheduleFor,
  timeOffOverlaps,
} from '../../shared/time-off'
import { dateDays } from '../../shared/leaves'
import { api, messageOf } from '../../lib/api'

export const prettyDate = (s: string | Date) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(s))
export const daysText = (n: number | null) =>
  n === null ? 'Unlimited' : `${n} ${n === 1 ? 'day' : 'days'}`
export function LeaveStatus({ status }: { status: string }) {
  return (
    <span className={`leave-status status-${status}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}
function chargedAmount(
  state: AdminLeaves,
  memberId: string,
  type: string,
  start: string,
  end: string,
  duration: string,
  countAs?: string,
) {
  return (
    dateDays(start, end, countAs).filter(
      (day) =>
        !state.policies.some(
          (p) =>
            p.kind === 'closure' &&
            p.active &&
            p.coveredMemberIds.includes(memberId) &&
            (p.rules.approvedRequests === 'Refund their balances' ||
              (type === 'Annual leave' && p.rules.deductAnnual)) &&
            dateDays(p.rules.startDate, p.rules.endDate, p.rules.countAs).includes(day),
        ),
    ).length * (duration === 'Half day' ? 0.5 : 1)
  )
}
function chargedHours(state: AdminLeaves, memberId: string, minutesByDate: Record<string, number>) {
  return Object.entries(minutesByDate).reduce(
    (sum, [day, minutes]) =>
      sum +
      (state.policies.some(
        (p) =>
          p.active &&
          !p.deletedAt &&
          p.kind === 'closure' &&
          p.coveredMemberIds.includes(memberId) &&
          p.rules.approvedRequests === 'Refund their balances' &&
          dateDays(p.rules.startDate, p.rules.endDate, p.rules.countAs).includes(day),
      )
        ? 0
        : minutes / 60),
    0,
  )
}
export function RecordLeave({
  state,
  kind = 'leave',
  memberId,
  self = false,
  documents = [],
  workspaceId,
  onClose,
  onSaved,
}: {
  state: AdminLeaves
  kind?: 'leave' | 'permission'
  memberId?: string
  self?: boolean
  documents?: { id: string; title: string }[]
  workspaceId: string
  onClose: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const hourly = kind === 'permission'
  const [startTime, setStartTime] = useState(''),
    [endTime, setEndTime] = useState('')
  const people = state.people.filter(
    (p) => p.active && (memberId ? p.id === memberId : p.id !== state.viewerMemberId),
  )
  const labels = people.map(
    (p) =>
      `${p.name}${people.filter((x) => x.name === p.name).length > 1 ? ` · ${p.jobTitle ? `${p.jobTitle} · ` : ''}${p.id.slice(-6)}` : ''}`,
  )
  const [employee, setEmployee] = useState(memberId ? (labels[0] ?? '') : ''),
    [type, setType] = useState(''),
    [startDate, setStart] = useState(''),
    [endDate, setEnd] = useState(''),
    [duration, setDuration] = useState('Full day'),
    [reason, setReason] = useState('')
  const [options, setOptions] = useState<LeaveOption[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [file, setFile] = useState<File | null>(null),
    [attachmentId, setAttachmentId] = useState<string>()
  const [requestId] = useState(() => crypto.randomUUID())
  const person = people[labels.indexOf(employee)],
    selected = options.find((o) => o.name === type)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    setOptions([])
    setError('')
    if (!person) return
    const c = new AbortController()
    setLoading(true)
    fetch(
      `/api/app/leaves/options?${new URLSearchParams({ workspaceId, id: person.id, date: startDate || state.today })}`,
      { signal: c.signal },
    )
      .then(async (r) => {
        if (!r.ok)
          throw new Error('Could not load leave balances. Select the employee again to retry.')
        return r.json() as Promise<LeaveOption[]>
      })
      .then((o) => {
        const matching = o.filter((x) => (x.unit === 'hour') === hourly)
        setOptions(matching)
        setType((t) => (matching.some((x) => x.name === t) ? t : ''))
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(messageOf(e))
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false)
      })
    return () => c.abort()
  }, [person?.id, startDate, workspaceId, state.today, hourly])
  const schedule = person ? scheduleFor(person, state.schedules) : undefined
  const scheduledDay = startDate
    ? schedule?.days.find(
        (d) => d.enabled && d.day === new Date(`${startDate}T00:00:00Z`).getUTCDay(),
      )
    : undefined
  const calculation = permissionDuration(schedule, startDate, startTime, endTime)
  const actualEnd =
    hourly && startDate && startTime && endTime
      ? permissionWindow(startDate, startTime, endTime).endDate
      : endDate
  const unit = hourly ? 'hour' : 'day'
  const valueText = (n: number | null) => amountText(n, unit)
  const amount = hourly
    ? calculation.minutes / 60
    : startDate && endDate && endDate >= startDate
      ? dateDays(startDate, endDate, selected?.rules?.countAs).length *
        (duration === 'Half day' ? 0.5 : 1)
      : 0
  const charge = hourly
    ? person
      ? chargedHours(state, person.id, calculation.minutesByDate ?? {})
      : amount
    : person
      ? chargedAmount(
          state,
          person.id,
          type,
          startDate,
          endDate,
          duration,
          selected?.rules?.countAs,
        )
      : amount
  const remaining = selected?.remaining === null ? null : (selected?.remaining ?? 0) - charge
  const overlap =
    person && startDate && actualEnd && amount && !calculation.error && hourly
      ? state.requests.find(
          (r) =>
            r.memberId === person.id &&
            ['pending', 'approved'].includes(r.status) &&
            timeOffOverlaps(r, {
              startDate,
              endDate: actualEnd,
              duration: 'Hours',
              startTime,
              endTime,
            }),
        )
      : undefined
  const insufficient = !!selected && amount > 0 && remaining !== null && remaining < 0
  const timeError = hourly && startTime && endTime ? calculation.error : ''
  async function save() {
    if (!person || !selected) return
    setBusy(true)
    setError('')
    try {
      let documentId = attachmentId
      if (file && !documentId) {
        documentId = crypto.randomUUID()
        const form = new FormData()
        form.set('file', file)
        form.set(
          'metadata',
          JSON.stringify({
            workspaceId,
            id: person.id,
            documentId,
            version: 0,
            title: file.name,
            category: 'Personal documents',
            visibleToEmployee: true,
          }),
        )
        const r = await fetch('/api/app/employee/document-upload', { method: 'POST', body: form })
        const result = (await r.json()) as { error?: string }
        if (!r.ok) throw new Error(result.error || 'Could not attach this file.')
        setAttachmentId(documentId)
      }
      await api('employee/leave', {
        workspaceId,
        id: person.id,
        requestId,
        type,
        startDate,
        endDate: actualEnd,
        duration: hourly ? 'Hours' : duration,
        ...(hourly ? { startTime, endTime } : {}),
        reason,
        attachmentId: documentId,
      })
      await onSaved(self ? 'Time off request submitted.' : 'Time off recorded.')
      onClose()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <DetailDialog
      className={`leave-record-dialog ${hourly ? 'permission-record-dialog' : ''}`}
      title={self ? 'Request time off' : 'Record time off'}
      description={
        self
          ? 'Submit time off for review by your policy approver.'
          : 'Add approved time off for an employee.'
      }
      onClose={onClose}
      dirty={!!employee || !!reason || !!startDate || !!file}
      busy={busy}
      footer={
        <>
          <Button className="secondary" data-dialog-close disabled={busy}>
            Cancel
          </Button>
          <Button
            busy={busy}
            disabled={
              !person ||
              !selected ||
              !amount ||
              (hourly && !!calculation.error) ||
              !!overlap ||
              loading ||
              insufficient ||
              (duration === 'Half day' && startDate !== endDate) ||
              (selected?.rules?.document === 'Required' && !file && !attachmentId)
            }
            onClick={() => void save()}
          >
            {self ? 'Submit request' : 'Record time off'}
          </Button>
        </>
      }
    >
      <div className="leave-form-stack">
        <Notice>{error}</Notice>
        <SelectField
          label="Employee"
          placeholder="Select employee"
          value={employee}
          options={labels}
          searchable
          disabled={busy}
          onChange={(v) => {
            setEmployee(v)
            setType('')
            setFile(null)
            setAttachmentId(undefined)
          }}
        />
        {!people.length && (
          <p className="hint">
            Add an active employee to record time off. Your own leave is requested from your
            employee profile.
          </p>
        )}
        <SelectField
          label={hourly ? 'Permission type' : 'Leave type'}
          placeholder={
            loading ? 'Loading policies…' : hourly ? 'Select permission type' : 'Select leave type'
          }
          value={type}
          options={options.map((o) => o.name)}
          onChange={(v) => {
            setType(v)
            setDuration('Full day')
          }}
          disabled={!person || loading || busy}
        />
        <DatePicker
          label={hourly ? 'Date' : 'Leave dates'}
          required
          mode={hourly ? 'day' : 'range'}
          value={startDate}
          endValue={endDate}
          today={state.today}
          disabled={!person || busy}
          onChange={(start, end) => {
            setStart(start)
            setEnd(end)
          }}
        />
        {hourly ? (
          <>
            <div className="leave-two-fields">
              <SelectField
                label="Start time"
                placeholder="Select start time"
                value={startTime}
                options={Array.from(
                  { length: 96 },
                  (_, i) =>
                    `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`,
                )}
                onChange={setStartTime}
                disabled={!person || busy}
                searchable
              />
              <SelectField
                label="End time"
                placeholder="Select end time"
                value={endTime}
                options={Array.from(
                  { length: 96 },
                  (_, i) =>
                    `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`,
                )}
                onChange={setEndTime}
                disabled={!person || busy}
                searchable
              />
            </div>
            {person && (!schedule || (startTime && endTime)) && calculation.error && (
              <p className="leave-field-error" role="alert">
                {calculation.error}
              </p>
            )}
            {overlap && (
              <p className="leave-field-error" role="alert">
                {`This overlaps ${overlap.status} time off${overlap.unit === 'hour' ? `, ${overlap.startTime}–${overlap.endTime}` : ''}. Choose another time.`}
              </p>
            )}
            {insufficient && (
              <p className="leave-field-error" role="alert">
                {`Only ${valueText(selected!.remaining)} is available. Shorten the request or choose another policy.`}
              </p>
            )}
            <p className="hint permission-schedule-hint">
              {schedule
                ? `${schedule.timeZone} · ${scheduledDay ? `Working hours ${scheduledDay.start}–${scheduledDay.end}${scheduledDay.breakType === 'Fixed' ? `\nBreak ${scheduledDay.breakStart}–${scheduledDay.breakEnd} is excluded from duration.` : ''}` : schedule.name}`
                : 'Select an employee with an assigned working schedule.'}
              {!calculation.error && actualEnd && actualEnd !== startDate
                ? ` Ends ${prettyDate(actualEnd)}.`
                : ''}
            </p>
          </>
        ) : (
          <SelectField
            label="Leave duration"
            placeholder="Full day"
            value={duration}
            options={
              selected?.rules && !selected.rules.halfDay ? ['Full day'] : ['Full day', 'Half day']
            }
            onChange={setDuration}
            disabled={!person || busy}
          />
        )}
        <label className="field">
          Reason
          <textarea
            maxLength={2000}
            rows={3}
            placeholder="Add a note"
            value={reason}
            disabled={!person || busy}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <div className="field">
          <label htmlFor="leave-attachment">
            Attachment{' '}
            <span
              className={
                selected?.rules?.document === 'Required' ? 'date-required' : 'leave-optional'
              }
            >
              {selected?.rules?.document === 'Required' ? '*' : '(optional)'}
            </span>
          </label>
          <input
            ref={input}
            id="leave-attachment"
            className="sr-only"
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            disabled={!person || busy}
            onChange={(e) => {
              const next = e.target.files?.[0]
              e.target.value = ''
              if (!next) return
              if (
                !['application/pdf', 'image/png', 'image/jpeg'].includes(next.type) ||
                next.size > 10_000_000 ||
                next.size < 16
              ) {
                setError('Choose a PDF, PNG or JPG file up to 10 MB.')
                return
              }
              setError('')
              setFile(next)
              setAttachmentId(undefined)
            }}
          />
          {self ? (
            <SelectField
              label="Supporting document"
              required={selected?.rules?.document === 'Required'}
              placeholder="Choose an existing document"
              value={documents.find((d) => d.id === attachmentId)?.title ?? 'None'}
              options={['None', ...documents.map((d) => d.title)]}
              onChange={(name) => setAttachmentId(documents.find((d) => d.title === name)?.id)}
            />
          ) : (
            <div className="leave-attachment-row">
              <Button
                className="secondary leave-file-button"
                title="PDF, PNG or JPG up to 10 MB"
                disabled={!person || busy}
                onClick={() => input.current?.click()}
              >
                <Paperclip size={16} strokeWidth={1.5} />
                <span>{file ? file.name : 'Attach file'}</span>
              </Button>
              {file && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Remove attachment"
                  disabled={busy}
                  onClick={() => {
                    setFile(null)
                    setAttachmentId(undefined)
                  }}
                >
                  <X size={16} strokeWidth={1.5} />
                </button>
              )}
            </div>
          )}
        </div>
        <section className="leave-owned-balance" aria-label="Time off balance">
          <div className="leave-balance">
            <div>
              <strong>{amount ? valueText(amount) : '—'}</strong>
              <span>Duration</span>
            </div>
            <div>
              <strong>
                {!selected || !amount || timeError
                  ? '—'
                  : insufficient
                    ? 'Insufficient'
                    : valueText(remaining)}
              </strong>
              <span>After recording</span>
            </div>
          </div>
          <p className="hint">
            {person && selected
              ? `${valueText(selected.remaining)} available for ${person.name} · ${self ? 'Approval follows the policy settings.' : 'Approved when recorded.'}`
              : `Select an employee to see their ${hourly ? 'permission' : 'leave'} types and balance.`}
          </p>
        </section>
      </div>
    </DetailDialog>
  )
}
export function ReviewLeave({
  request: r,
  readOnly = false,
  state,
  workspaceId,
  onClose,
  onSaved,
}: {
  readOnly?: boolean
  request: LeaveRequest
  state: AdminLeaves
  workspaceId: string
  onClose: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const person = state.people.find((p) => p.id === r.memberId)!
  const [action, setAction] = useState<'reject' | 'cancel' | null>(null),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [balance, setBalance] = useState<LeaveOption | null>(null)
  useEffect(() => {
    let live = true
    api<LeaveOption[]>(
      `leaves/options?${new URLSearchParams({ workspaceId, id: r.memberId, date: r.startDate, requestId: r.id })}`,
    )
      .then((o) => {
        if (live) setBalance(o.find((x) => x.name === r.type) ?? null)
      })
      .catch(() => {
        if (live) setError('Could not load this balance. Close and reopen the request to retry.')
      })
    return () => {
      live = false
    }
  }, [r.id, workspaceId])
  async function review(next: 'approve' | 'reject' | 'cancel') {
    setBusy(true)
    setError('')
    try {
      await api('employee/leave-review', {
        workspaceId,
        id: r.memberId,
        requestId: r.id,
        action: next,
        reason,
      })
      await onSaved(
        next === 'approve'
          ? 'Request approved.'
          : next === 'reject'
            ? 'Request rejected.'
            : 'Time off cancelled.',
      )
      onClose()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const hourly = r.unit === 'hour'
  const valueText = (n: number | null) => amountText(n, hourly ? 'hour' : 'day')
  const charge = hourly
    ? chargedHours(
        state,
        r.memberId,
        Object.keys(r.minutesByDate).length ? r.minutesByDate : { [r.startDate]: r.minutes },
      )
    : chargedAmount(
        state,
        r.memberId,
        r.type,
        r.startDate,
        r.endDate,
        r.duration,
        r.policyRules?.countAs,
      )
  const insufficient = balance?.remaining != null && balance.remaining < charge
  const own = r.memberId === state.viewerMemberId
  return (
    <>
      <DetailDialog
        className={action === 'reject' ? 'leave-decision-dialog' : 'leave-review-dialog'}
        closeIcon={
          action === 'reject' ? undefined : (
            <img src="/leaves/drawer-close.svg" width={16} height={16} alt="" />
          )
        }
        description={
          action === 'reject' ? `${person.name} will see the reason for your decision.` : undefined
        }
        dirty={!!action && !!reason.trim()}
        title={action === 'reject' ? 'Reject this request?' : 'Request details'}
        onClose={onClose}
        busy={busy}
        footer={
          readOnly ? (
            <Button className="secondary" data-dialog-close>
              Close
            </Button>
          ) : action === 'reject' ? (
            <>
              <Button className="secondary" disabled={busy} onClick={() => setAction(null)}>
                Keep request
              </Button>
              <Button
                busy={busy}
                disabled={action === 'reject' && !reason.trim()}
                onClick={() => void review(action)}
              >
                {action === 'reject'
                  ? 'Reject request'
                  : hourly
                    ? 'Cancel permission'
                    : 'Cancel leave'}
              </Button>
            </>
          ) : (
            <>
              {r.status === 'pending' && !own ? (
                <>
                  <Button className="secondary" disabled={busy} onClick={() => setAction('reject')}>
                    Reject
                  </Button>
                  <Button
                    busy={busy}
                    disabled={insufficient}
                    onClick={() => void review('approve')}
                  >
                    Approve
                  </Button>
                </>
              ) : (
                <>
                  {['pending', 'approved'].includes(r.status) && (
                    <Button
                      className="secondary"
                      disabled={busy}
                      onClick={() => setAction('cancel')}
                    >
                      Cancel time off
                    </Button>
                  )}
                  <Button className="secondary" data-dialog-close>
                    Close
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        <Notice>{error}</Notice>
        {action !== 'reject' && (
          <div className="leave-person">
            <Avatar name={person.name} image={mediaUrl(person.avatarKey)} />
            <div>
              <strong>{person.name}</strong>
              <span>{[person.jobTitle, person.department].filter(Boolean).join(' · ')}</span>
            </div>
          </div>
        )}
        {action === 'reject' ? (
          <div className="leave-form-stack">
            {action === 'reject' && (
              <label className="field">
                Reason
                <textarea
                  value={reason}
                  maxLength={2000}
                  rows={4}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={busy}
                />
              </label>
            )}
          </div>
        ) : (
          <>
            <dl className="leave-detail-list">
              {[
                ['Requested on', prettyDate(r.createdAt), 'detail-date'],
                ['Policy', r.type, 'detail-policy'],
                [
                  'Date',
                  r.startDate === r.endDate
                    ? prettyDate(r.startDate)
                    : `${prettyDate(r.startDate)} → ${prettyDate(r.endDate)}`,
                  'detail-date',
                ],
                ...(hourly ? [['Time', `${r.startTime}–${r.endTime}`, 'detail-clock']] : []),
                ['Duration', requestAmountText(r), 'detail-clock'],
              ].map(([k, v, icon]) => (
                <div key={k}>
                  <dt>
                    <img src={`/leaves/${icon}.svg`} width={14} height={14} alt="" />
                    {k}
                  </dt>
                  <dd title={k === 'Time' ? (r.timeZone ?? undefined) : undefined}>
                    {k === 'Policy' ? (
                      <span
                        className={`leave-type-tag ${hourly ? 'is-permission' : /sick|patern|matern/i.test(r.type) ? 'orange' : /unpaid/i.test(r.type) ? 'red' : ''}`}
                      >
                        {v}
                      </span>
                    ) : (
                      v
                    )}
                  </dd>
                </div>
              ))}
              <div>
                <dt>
                  <img src="/leaves/detail-status.svg" width={14} height={14} alt="" />
                  Status
                </dt>
                <dd>
                  <LeaveStatus status={r.status} />
                </dd>
              </div>
            </dl>
            <section className="leave-detail-section">
              <h3>Details</h3>
              <span>Reason</span>
              <p>{r.reason || 'No reason provided'}</p>
              <span>Attachment</span>
              <p>
                {r.attachmentId ? (
                  <a
                    href={`/api/app/employee/document-file?${new URLSearchParams({ workspaceId, id: r.memberId, documentId: r.attachmentId, download: '1' })}`}
                  >
                    Download attachment
                  </a>
                ) : (
                  'No attachment'
                )}
              </p>
              {r.rejectionReason && (
                <>
                  <span>Decision note</span>
                  <p>{r.rejectionReason}</p>
                </>
              )}
            </section>
            {balance && (
              <section className="leave-detail-section">
                <h3>{hourly ? 'Permission balance' : 'Leave balance'}</h3>
                {r.status === 'pending' && insufficient && (
                  <Notice>
                    The balance changed. Refresh and review the available balance before approving.
                  </Notice>
                )}
                <dl className="leave-detail-list">
                  <div>
                    <dt>
                      <img src="/leaves/balance-current.svg" width={14} height={14} alt="" />
                      Current balance
                    </dt>
                    <dd>{valueText(balance.remaining)}</dd>
                  </div>
                  <div>
                    <dt>
                      <img src="/leaves/balance-after.svg" width={14} height={14} alt="" />
                      {r.status === 'pending'
                        ? 'After approval'
                        : r.status === 'cancelled'
                          ? 'Returned'
                          : 'Deducted'}
                    </dt>
                    <dd>
                      {valueText(
                        r.status === 'pending'
                          ? balance.remaining === null
                            ? null
                            : balance.remaining - charge
                          : r.status === 'rejected'
                            ? 0
                            : charge,
                      )}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
            {r.reviewedAt && r.reviewedBy && r.status !== 'pending' && (
              <section className="leave-detail-section">
                <h3>
                  {r.status === 'approved'
                    ? 'Approved'
                    : r.status === 'rejected'
                      ? 'Rejected'
                      : 'Cancelled'}{' '}
                  by {state.people.find((p) => p.userId === r.reviewedBy)?.name ?? 'Former member'}
                </h3>
                <p>
                  {new Intl.DateTimeFormat('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                    timeZone: state.timeZone,
                  }).format(new Date(r.reviewedAt))}
                </p>
              </section>
            )}
            {own && r.status === 'pending' && (
              <p className="hint">Another authorized reviewer must review your request.</p>
            )}
          </>
        )}
      </DetailDialog>
      {action === 'cancel' && (
        <DetailDialog
          className="leave-cancel-dialog"
          title={hourly ? 'Cancel this permission?' : 'Cancel this leave?'}
          headerIcon={
            <div className="leave-cancel-icon">
              <img src="/leaves/cancel-alert.svg" width={84} height={84} alt="" />
            </div>
          }
          description={`${person.name}’s ${hourly ? 'permission' : 'leave'} on ${prettyDate(r.startDate)}${hourly ? `, ${r.startTime}–${r.endTime}` : r.endDate !== r.startDate ? `–${prettyDate(r.endDate)}` : ''} will be cancelled.${r.status === 'approved' && charge > 0 ? ` The ${valueText(charge)} will be returned to their balance.` : ''} The request stays in the history.`}
          onClose={() => setAction(null)}
          busy={busy}
          footer={
            <>
              <Button className="secondary" disabled={busy} onClick={() => setAction(null)}>
                Keep request
              </Button>
              <Button className="destructive" busy={busy} onClick={() => void review('cancel')}>
                {hourly ? 'Cancel permission' : 'Cancel leave'}
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
        </DetailDialog>
      )}
    </>
  )
}
