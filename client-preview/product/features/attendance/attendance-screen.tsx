import { decodeAttendancePage, type AttendancePageWire } from '../../shared/attendance-wire'
import { useEffect, useMemo, useRef, useState } from 'react'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'
import { Avatar, Button, Field, mediaUrl } from '../../components/ui'
import { SelectField } from '../../components/select-field'
import { DatePicker } from '../../components/date-picker'
import { ScrollArea } from '../../components/scroll-area'
import { ControlIcon } from '../../components/control-icon'
import { DetailDialog } from '../team/detail-dialog'
import { DetailToast } from '../team/detail-toast'
import { DashboardShell } from '../workspace/dashboard-shell'
import { api, messageOf } from '../../lib/api'
import type { Bootstrap, WorkspaceDetails } from '../../server/workspaces'
import type { AttendanceData, AttendancePageData, AttendanceRow } from '../../server/attendance'
import {
  addDate,
  attendanceStatuses,
  hoursText,
  scheduleWindow,
  timeText,
  weeklyTarget,
  type AttendanceContext,
} from '../../shared/attendance'
import { dayInZone } from '../../shared/employee-detail'
import '../team/employee-detail.css'
import './attendance.css'

export function AttendanceIcon({ name, size = 16 }: { name: string; size?: number }) {
  if (name === 'date') return <ControlIcon name="calendar" />
  return <img src={`/attendance/${name}.svg`} width={size} height={size} alt="" />
}
const dateLabel = (date: string, full = false) =>
  new Intl.DateTimeFormat('en-US', {
    weekday: full ? 'long' : 'short',
    month: full ? 'long' : 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`))
export function AttendancePage({ data, viewer }: { data: WorkspaceDetails; viewer: Bootstrap }) {
  const [title, setTitle] = useState('Attendance'),
    [notice, setNotice] = useState('')
  return (
    <DashboardShell
      data={data}
      viewer={viewer}
      view="attendance"
      title={title}
      backHref={title !== 'Attendance' ? `/w/${data.workspace.slug}/attendance` : undefined}
      backLabel="Back to attendance"
      onUnavailable={(name) => setNotice(`${name} is not available yet.`)}
    >
      {notice && (
        <div role="status" className="dashboard-notice">
          {notice}
          <button
            className="icon-button"
            aria-label="Dismiss message"
            onClick={() => setNotice('')}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <AttendanceScreen
        workspaceId={data.workspace.id}
        slug={data.workspace.slug}
        zone={data.workspace.timeZone}
        onTitle={setTitle}
      />
    </DashboardShell>
  )
}
export function AttendanceScreen({
  workspaceId,
  slug,
  zone,
  onTitle,
  showDetailBack = false,
}: {
  workspaceId: string
  slug: string
  zone: string
  showDetailBack?: boolean
  onTitle?: (s: string) => void
}) {
  const [data, setData] = useState<AttendancePageData | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('Today'),
    [period, setPeriod] = useState('Last 7 days'),
    [department, setDepartment] = useState('All departments'),
    [status, setStatus] = useState('All statuses'),
    [query, setQuery] = useState('')
  const [page, setPage] = useState(1),
    [recordDate, setRecordDate] = useState<string | null>(null),
    [pageSize, setPageSize] = useState('15'),
    [selected, setSelected] = useState<string | null>(null),
    [rules, setRules] = useState(false),
    [form, setForm] = useState<{
      row?: AttendanceRow
      session?: AttendanceRow['sessions'][number]
    } | null>(null),
    [toast, setToast] = useState(''),
    [revision, setRevision] = useState(0)
  const today = data?.today ?? dayInZone(new Date(), zone)
  const end =
    recordDate ?? (tab === 'Today' ? today : period === 'Yesterday' ? addDate(today, -1) : today)
  const start =
    recordDate ??
    (tab === 'Today' || period === 'Today' || period === 'Yesterday'
      ? end
      : addDate(today, period === 'Last 30 days' ? -29 : -6))
  const [search, setSearch] = useState(query)
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 250)
    return () => clearTimeout(timer)
  }, [query])
  const generation = useRef(0)
  const pending = useRef(false)
  useEffect(() => {
    let live = true
    const gen = ++generation.current
    pending.current = true
    setLoading(true)
    setError('')
    api<AttendancePageWire>(
      `attendance?${new URLSearchParams({
        workspaceId,
        format: 'compact',
        start,
        end,
        page: String(page),
        pageSize,
        department,
        status,
        query: search,
        selected: selected ?? '',
      })}`,
    )
      .then((value) => {
        if (live && gen === generation.current) {
          setData(decodeAttendancePage(value))
          setLoading(false)
        }
      })
      .catch((e) => {
        if (live) {
          setError(messageOf(e))
          setLoading(false)
        }
      })
      .finally(() => {
        if (gen === generation.current) pending.current = false
      })
    return () => {
      live = false
    }
  }, [workspaceId, start, end, revision, page, pageSize, department, status, search, selected])
  useEffect(() => {
    setPage(1)
  }, [tab, period, department, status, query, pageSize])
  const current =
      data?.rows.find((r) => r.key === selected) ??
      (data?.selectedRow?.key === selected ? data.selectedRow : undefined),
    member = data?.members.find((m) => m.id === current?.memberId)
  useEffect(() => {
    onTitle?.(member?.name ?? 'Attendance')
  }, [member?.name, onTitle])
  useEffect(() => {
    // Historical views and hidden tabs must not keep a sleeping database awake.
    if (tab !== 'Today' || recordDate || rules || error) return
    const refresh = () => {
      if (document.visibilityState === 'visible' && !pending.current) setRevision((r) => r + 1)
    }
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [tab, recordDate, rules, error])
  const membersById = useMemo(() => new Map(data?.members.map((m) => [m.id, m])), [data?.members])
  const filtered = data?.rows ?? []
  const total = data?.pagination.total ?? 0
  const pages = Math.max(1, Math.ceil(total / Number(pageSize))),
    safePage = data?.pagination.page ?? 1,
    displayed = filtered
  function view(row: AttendanceRow) {
    setSelected(row.key)
  }
  const workHref = `/w/${slug}/company?tab=working-days`
  const add = () => setForm({})
  const reload = () => setRevision((r) => r + 1)
  const canManage = data?.canManage ?? false
  return (
    <div className="attendance-screen">
      {showDetailBack && current && !rules && (
        <div className="attendance-toolbar">
          <Button
            className="secondary"
            onClick={() => {
              setSelected(null)
              setRecordDate(null)
            }}
          >
            <ChevronLeft size={16} />
            Back to attendance
          </Button>
        </div>
      )}
      {toast && <DetailToast message={toast} onDismiss={() => setToast('')} />}
      {rules ? (
        <AttendanceRules data={data} workHref={workHref} onBack={() => setRules(false)} />
      ) : current && member ? (
        <AttendanceDetail
          row={current}
          member={member}
          canManage={canManage && member.active}
          workHref={workHref}
          memberHref={`/w/${slug}/team/records/${member.recordId}`}
          onEdit={(session) => setForm({ row: current, session })}
        />
      ) : (
        <>
          <div className="attendance-toolbar">
            <nav aria-label="Attendance views">
              {['Today', 'History'].map((t) => (
                <button
                  key={t}
                  className="button secondary"
                  aria-current={tab === t ? 'page' : undefined}
                  onClick={() => {
                    setTab(t)
                    setRecordDate(null)
                    setSelected(null)
                  }}
                >
                  {t}
                </button>
              ))}
            </nav>
            <div className="attendance-actions">
              <Button className="secondary" onClick={() => setRules(true)}>
                <AttendanceIcon name="settings" />
                Attendance rules
              </Button>
              {canManage && (
                <Button onClick={add}>
                  <AttendanceIcon name="plus" />
                  Add missing time
                </Button>
              )}
            </div>
          </div>
          <div className="attendance-filters">
            <SelectField
              compact
              required={false}
              label="Department"
              placeholder="All"
              value={department}
              options={[
                'All departments',
                ...new Set(data?.members.map((m) => m.department).filter(Boolean) ?? []),
              ]}
              prefix={
                <>
                  <ControlIcon name="department" />
                  Department
                </>
              }
              displayValue={department === 'All departments' ? 'All' : department}
              onChange={setDepartment}
              menuWidth={172}
            />
            <SelectField
              compact
              required={false}
              label="Status"
              placeholder="All"
              value={status}
              options={['All statuses', ...attendanceStatuses]}
              prefix={
                <>
                  <ControlIcon name="status" />
                  Status
                </>
              }
              displayValue={status === 'All statuses' ? 'All' : status}
              onChange={setStatus}
              menuWidth={176}
            />
            {tab === 'History' ? (
              <SelectField
                compact
                required={false}
                label="Date range"
                placeholder="Last 7 days"
                value={period}
                options={['Today', 'Yesterday', 'Last 7 days', 'Last 30 days']}
                prefix={
                  <>
                    <ControlIcon name="calendar" />
                    Date
                  </>
                }
                onChange={setPeriod}
                menuWidth={183}
              />
            ) : (
              <span className="attendance-date">
                <ControlIcon name="calendar" />
                <span>Date</span>
                {dateLabel(today)}
              </span>
            )}
            <label className="attendance-search">
              <ControlIcon name="search" />
              <input
                aria-label="Search members"
                placeholder="Search members..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  aria-label="Clear search"
                  className="icon-button"
                  onClick={() => setQuery('')}
                >
                  <X size={14} />
                </button>
              )}
            </label>
          </div>
          <ScrollArea className="attendance-table-scroll" horizontal gutter={false} type="auto">
            <table className="attendance-table">
              <colgroup>
                <col />
                <col />
                <col />
                <col />
                <col />
                <col />
                <col />
              </colgroup>
              <thead>
                <tr>
                  {[
                    ['Employee', 'employee'],
                    ['Clock-in', 'table-in'],
                    ['Clock-out', 'table-out'],
                    ['Work hours', 'table-hours'],
                    ['Status', 'table-status'],
                    ['Work location', 'location'],
                    ['', ''],
                  ].map(([text, icon], i) => (
                    <th key={i} scope="col">
                      {icon && <AttendanceIcon name={icon} />} {text}
                    </th>
                  ))}
                </tr>
              </thead>
              {!loading && !error && (
                <tbody>
                  {displayed.map((r, i) => {
                    const m = membersById.get(r.memberId)!
                    return (
                      <AttendanceTableRow
                        key={r.key}
                        row={r}
                        member={m}
                        showDate={
                          tab === 'History' && (i === 0 || displayed[i - 1].date !== r.date)
                        }
                        onView={() => view(r)}
                      />
                    )
                  })}
                </tbody>
              )}
            </table>
            {loading && (
              <div className="attendance-skeleton" role="status" aria-label="Loading attendance">
                {Array.from({ length: 7 }, (_, i) => (
                  <div key={i}>
                    {Array.from({ length: 7 }, (_, j) => (
                      <span key={j} />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
          {!loading && error ? (
            <AttendanceEmpty
              kind="error"
              title="Attendance could not be loaded"
              body="Check your connection and try again. Your attendance records have not changed."
              action="Try again"
              onClick={reload}
            />
          ) : !loading && !filtered.length ? (
            <AttendanceEmpty
              kind={
                query || department !== 'All departments' || status !== 'All statuses'
                  ? 'search'
                  : 'empty'
              }
              title={
                query || department !== 'All departments' || status !== 'All statuses'
                  ? 'No matching members'
                  : 'No attendance records yet'
              }
              body={
                query || department !== 'All departments' || status !== 'All statuses'
                  ? 'Try a different search or clear your filters.'
                  : 'Records appear when your team logs working time. Add missing time if a record was missed.'
              }
              action={
                query || department !== 'All departments' || status !== 'All statuses'
                  ? 'Clear filters'
                  : canManage
                    ? 'Add missing time'
                    : undefined
              }
              onClick={() => {
                if (query || department !== 'All departments' || status !== 'All statuses') {
                  setQuery('')
                  setDepartment('All departments')
                  setStatus('All statuses')
                } else add()
              }}
            />
          ) : null}
          {!loading && !error && filtered.length > 0 && (
            <div className="attendance-pagination">
              <span>
                Viewing{' '}
                <strong>
                  {(safePage - 1) * Number(pageSize) + 1} to{' '}
                  {Math.min(safePage * Number(pageSize), total)}
                </strong>{' '}
                of {total} {tab === 'Today' ? 'employees' : 'records'}
              </span>
              <div>
                <button
                  className="icon-button"
                  aria-label="Previous page"
                  disabled={safePage === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="attendance-page">{safePage}</span>
                <button
                  className="icon-button"
                  aria-label="Next page"
                  disabled={safePage >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight size={16} />
                </button>
                <span>Items per page</span>
                <SelectField
                  compact
                  required={false}
                  label="Items per page"
                  placeholder="15"
                  value={pageSize}
                  options={['10', '15', '30', '50']}
                  onChange={setPageSize}
                />
              </div>
            </div>
          )}
        </>
      )}
      {form && data && (
        <AttendanceForm
          data={data}
          workspaceId={workspaceId}
          initial={form}
          onClose={() => setForm(null)}
          onExisting={(date, id) => {
            setRecordDate(date)
            setSelected(`${id}:${date}`)
            setForm(null)
            reload()
          }}
          onSaved={() => {
            setForm(null)
            setToast(
              form.session
                ? 'Attendance updated. The change is recorded in the timeline.'
                : 'Attendance record added.',
            )
            reload()
          }}
        />
      )}
    </div>
  )
}
function AttendanceTableRow({
  row: r,
  member: m,
  showDate,
  onView,
}: {
  row: AttendanceRow
  member: AttendanceData['members'][number]
  showDate: boolean
  onView: () => void
}) {
  const first = r.sessions[0],
    last = r.sessions[r.sessions.length - 1]
  return (
    <>
      {showDate && (
        <tr className="attendance-day">
          <th colSpan={7} scope="rowgroup">
            {dateLabel(r.date)}
          </th>
        </tr>
      )}
      <tr>
        <td>
          <div className="attendance-person">
            <Avatar name={m.name} image={mediaUrl(m.avatarKey)} />
            <div>
              <span>{m.name}</span>
              <small>{m.department || '—'}</small>
            </div>
          </div>
        </td>
        <td>{first ? timeText(first.clockIn, r.context.timeZone, true) : '—'}</td>
        <td>{last?.clockOut ? timeText(last.clockOut, r.context.timeZone, true) : '—'}</td>
        <td>
          <div className="attendance-hours">
            <div className="attendance-progress">
              <span
                style={{ width: `${r.target ? Math.min(100, (r.minutes / r.target) * 100) : 0}%` }}
              />
            </div>
            <small>
              {r.context.mode === 'Not required'
                ? '—'
                : `${hoursText(r.minutes)}${r.target !== null ? ` / ${hoursText(r.target)}` : ''}`}
            </small>
          </div>
        </td>
        <td>
          <span
            className={`attendance-badge status-${r.status.toLowerCase().replaceAll(' ', '-')}`}
          >
            {r.status}
          </span>
        </td>
        <td>{r.context.location}</td>
        <td>
          <Button className="secondary" onClick={onView}>
            View record
          </Button>
        </td>
      </tr>
    </>
  )
}
function AttendanceEmpty({
  kind,
  title,
  body,
  action,
  onClick,
}: {
  kind: 'empty' | 'search' | 'error'
  title: string
  body: string
  action?: string
  onClick: () => void
}) {
  return (
    <div
      className={`attendance-empty ${kind === 'search' ? 'attendance-empty-search' : ''}`}
      role={kind === 'error' ? 'alert' : undefined}
    >
      <div>
        {kind !== 'search' && <AttendanceIcon name={kind} size={48} />}
        <div>
          <h2>{title}</h2>
          <p>{body}</p>
        </div>
        {action && <Button onClick={onClick}>{action}</Button>}
      </div>
    </div>
  )
}
function ScheduleFacts({ context, date }: { context: AttendanceContext; date: string }) {
  const w = scheduleWindow(date, context)
  return (
    <dl className="attendance-facts">
      {[
        [
          'schedule',
          'Schedule',
          context.mode === 'Not required'
            ? 'No schedule assigned'
            : (context.schedule?.name ?? 'No schedule assigned'),
        ],
        ['zone', 'Timezone', context.timeZone],
        [
          'hours',
          'Hours',
          context.mode === 'Not required'
            ? 'Not required'
            : context.mode === 'Flexible'
              ? weeklyTarget(context) === null
                ? 'No weekly target assigned'
                : `${hoursText(weeklyTarget(context)!)} per week`
              : w
                ? `${w.day.start} – ${w.day.end}${w.day.end < w.day.start ? ' (+1 day)' : ''}`
                : 'No scheduled hours',
        ],
        [
          'schedule-break',
          'Break',
          w?.day.breakType === 'Fixed'
            ? `${w.day.breakStart}–${w.day.breakEnd} · ${hoursText(w.breakMinutes)}`
            : w?.breakMinutes
              ? `${w.breakMinutes} minutes`
              : 'Not applicable',
        ],
        [
          'tolerance',
          'Late tolerance',
          context.mode === 'Fixed' && w ? `${w.day.lateMinutes} minutes` : 'Not applicable',
        ],
      ].map(([icon, label, value]) => (
        <div key={label}>
          <dt>
            <AttendanceIcon name={icon} size={14} />
            {label}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
function AttendanceDetail({
  row: r,
  member: m,
  canManage,
  workHref,
  memberHref,
  onEdit,
}: {
  row: AttendanceRow
  member: AttendanceData['members'][number]
  canManage: boolean
  workHref: string
  memberHref: string
  onEdit: (s?: AttendanceRow['sessions'][number]) => void
}) {
  const w = scheduleWindow(r.date, r.context),
    flexible = r.context.mode === 'Flexible'
  const [scheduleOpen, setScheduleOpen] = useState(true)
  return (
    <div className={`attendance-detail ${scheduleOpen ? '' : 'attendance-detail-collapsed'}`}>
      <main>
        <div className="attendance-detail-heading">
          <div>
            <h1>{m.name}</h1>
            <p>
              {dateLabel(r.date, true)} <span>·</span> {m.department || '—'}
            </p>
          </div>
          {canManage && r.context.mode !== 'Not required' && (
            <Button onClick={() => onEdit(r.sessions[0])}>
              {r.sessions.length ? 'Correct time' : 'Add missing time'}
            </Button>
          )}
        </div>
        <div className="attendance-metrics">
          <section>
            <header>
              {flexible ? 'Schedule' : 'Arrival'}
              <AttendanceIcon name="arrival-tile" size={24} />
            </header>
            <strong className={r.lateMinutes ? 'attendance-warning' : ''}>
              {flexible ? 'Flexible' : r.status}
            </strong>
            <p>
              {flexible
                ? 'No fixed start time'
                : r.lateMinutes
                  ? `${r.lateMinutes} min beyond tolerance`
                  : r.status === 'Not required'
                    ? 'Time recording is not required'
                    : r.status === 'Not checked in'
                      ? 'No clock-in recorded yet'
                      : r.status === 'Day off'
                        ? 'No scheduled working hours'
                        : 'Attendance for this workday'}
            </p>
          </section>
          <section>
            <header>
              Work hours
              <AttendanceIcon name="hours-tile" size={24} />
            </header>
            <strong className="attendance-hour-value">
              {r.target !== null && (
                <span
                  className="attendance-target-ring"
                  style={{
                    background: `conic-gradient(#0cc78b ${Math.min(100, (r.minutes / Math.max(1, r.target)) * 100)}%, #e5e5e5 0)`,
                  }}
                  aria-hidden="true"
                />
              )}
              {r.context.mode === 'Not required'
                ? '—'
                : `${hoursText(r.minutes)}${r.target !== null ? ` / ${hoursText(r.target)}` : ' recorded'}`}
            </strong>
            <p>
              {flexible && weeklyTarget(r.context) !== null
                ? 'Weekly target applies'
                : r.target === null
                  ? 'No target assigned'
                  : r.minutes >= r.target
                    ? 'Target met'
                    : 'Target not met'}
            </p>
          </section>
        </div>
        <p
          className={`attendance-insight ${['Late', 'Missing clock-out', 'Absent'].includes(r.status) ? 'attention' : ''}`}
        >
          {flexible
            ? 'Flexible schedule. Arrival time is not evaluated for lateness.'
            : r.status === 'Not required'
              ? 'This member is excluded from attendance exceptions.'
              : r.status === 'Missing clock-out'
                ? 'Clock-out is missing. Confirm the end time before correcting this record.'
                : r.status === 'Time off'
                  ? 'Approved time off applies to this workday.'
                  : r.lateMinutes
                    ? r.target !== null && r.minutes >= r.target
                      ? 'Arrived after the allowed time and completed the required work hours.'
                      : 'Arrived after the allowed time. Review recorded hours against the assigned target.'
                    : r.status === 'Absent'
                      ? 'No time was recorded after the scheduled workday ended.'
                      : 'Review this member’s recorded time and assigned schedule.'}
        </p>
        <section className="attendance-timeline">
          <h2>Timeline</h2>
          {!r.sessions.length && !r.timeOff.length && (
            <p>
              {r.status === 'Not required'
                ? 'No attendance record is required for this member.'
                : 'No attendance records for this day.'}
            </p>
          )}
          {r.sessions.map((s, index) => (
            <div key={s.id} className="attendance-session">
              <Timeline
                icon="clock-in"
                time={timeText(s.clockIn, r.context.timeZone)}
                title="Checked in"
                description={s.changes[0]?.kind === 'added' ? 'Manually recorded' : 'Web clock-in'}
              />
              {index === 0 && w && w.breakMinutes > 0 && (
                <Timeline
                  icon="break"
                  time={
                    w.day.breakType === 'Fixed'
                      ? `${w.day.breakStart}–${w.day.breakEnd}`
                      : `${w.breakMinutes} min`
                  }
                  title="Scheduled break"
                  description={`${hoursText(w.breakMinutes)} excluded when applicable`}
                />
              )}
              {s.clockOut && (
                <Timeline
                  icon="clock-out"
                  time={timeText(s.clockOut, r.context.timeZone)}
                  title="Checked out"
                  description={s.changes.length ? 'Verified time' : 'Web clock-out'}
                />
              )}
              {r.sessions.length > 1 && canManage && (
                <Button className="secondary" onClick={() => onEdit(s)}>
                  Correct this session
                </Button>
              )}
              {s.changes.map((c) => (
                <Timeline
                  key={c.id}
                  icon="clock-in"
                  time={timeText(c.at, r.context.timeZone)}
                  title={`${c.kind === 'added' ? 'Time added' : 'Time corrected'} by ${c.actor}`}
                  description={`${c.reason}${c.before ? ` · ${timeText(c.before.clockIn, r.context.timeZone)}–${c.before.clockOut ? timeText(c.before.clockOut, r.context.timeZone) : '—'} → ${timeText(c.after.clockIn, r.context.timeZone)}–${timeText(c.after.clockOut, r.context.timeZone)}` : ''}`}
                />
              ))}
            </div>
          ))}
          {r.timeOff.map((l, i) => (
            <Timeline
              key={i}
              icon="date"
              time={l.duration === 'Hours' ? `${l.startTime}–${l.endTime}` : l.duration}
              title={l.type}
              description="Approved time off"
            />
          ))}
        </section>
      </main>
      <aside>
        <header className="attendance-aside-header">
          {scheduleOpen && <h2>Assigned schedule</h2>}
          <button
            className="icon-button"
            aria-label={scheduleOpen ? 'Hide assigned schedule' : 'Show assigned schedule'}
            title={scheduleOpen ? 'Hide assigned schedule' : 'Show assigned schedule'}
            aria-expanded={scheduleOpen}
            onClick={() => setScheduleOpen(!scheduleOpen)}
          >
            <AttendanceIcon name="sidebar" />
          </button>
        </header>
        {scheduleOpen && (
          <>
            <ScheduleFacts context={r.context} date={r.date} />
            <div className="attendance-schedule-footer">
              <p>Assigned to this member. Changes are managed in work settings.</p>
              <a className="button secondary" href={canManage ? memberHref : workHref}>
                View work settings
              </a>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
function Timeline({
  icon,
  time,
  title,
  description,
}: {
  icon: string
  time: string
  title: string
  description: string
}) {
  return (
    <div className="attendance-event">
      <AttendanceIcon name={icon} />
      <span>{time}</span>
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
    </div>
  )
}
function AttendanceRules({
  data,
  workHref,
  onBack,
}: {
  data: AttendanceData | null
  workHref: string
  onBack: () => void
}) {
  return (
    <div className="attendance-rules">
      <h1>Attendance rules</h1>
      <p>Understand how schedules and time records affect attendance.</p>
      <section>
        <h2>Attendance follows each member’s work settings</h2>
        <p>Fixed, flexible and untracked members can work in the same company.</p>
        <div className="attendance-rule-card">
          <h3>Fixed schedule</h3>
          <p>Arrival is compared with the assigned start time and late tolerance.</p>
        </div>
        <div className="attendance-rule-card">
          <h3>Flexible schedule</h3>
          <p>
            Review recorded hours against the assigned target; no fixed arrival time is assumed.
          </p>
        </div>
      </section>
      <section>
        <h2>Company default schedule</h2>
        <div className="attendance-rule-card">
          <ScheduleFacts
            context={{
              mode: 'Fixed',
              schedule: data?.defaultSchedule ?? null,
              timeZone: data?.defaultSchedule?.timeZone ?? data?.timeZone ?? 'UTC',
              location: '',
            }}
            date={data?.today ?? dayInZone(new Date(), 'UTC')}
          />
        </div>
      </section>
      <section>
        <h2>Members without required time tracking</h2>
        <p>These members are excluded from missing-time and absence alerts.</p>
        <div className="attendance-rule-card">
          <h3>Assignment</h3>
          <p>
            Controlled by the member’s work settings, including freelance and contractor profiles.
          </p>
        </div>
      </section>
      <footer>
        <Button className="secondary" onClick={onBack}>
          Back to attendance
        </Button>
        <a href={workHref} className="button">
          View work settings
        </a>
      </footer>
    </div>
  )
}
function AttendanceForm({
  data,
  workspaceId,
  initial,
  onClose,
  onSaved,
  onExisting,
}: {
  data: AttendanceData
  workspaceId: string
  initial: { row?: AttendanceRow; session?: AttendanceRow['sessions'][number] }
  onClose: () => void
  onSaved: () => void
  onExisting: (date: string, memberId: string) => void
}) {
  const s = initial.session,
    r = initial.row
  const [memberId, setMemberId] = useState(r?.memberId ?? ''),
    [date, setDate] = useState(r?.date ?? data.today),
    [clockIn, setClockIn] = useState(s ? timeText(s.clockIn, r!.context.timeZone) : ''),
    [clockOut, setClockOut] = useState(
      s?.clockOut ? timeText(s.clockOut, r!.context.timeZone) : '',
    ),
    [nextDay, setNextDay] = useState(
      !!(s?.clockOut && dayInZone(new Date(s.clockOut), r!.context.timeZone) !== r!.date),
    ),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [errors, setErrors] = useState<Record<string, string>>({})
  const [recordId] = useState(s?.id ?? crypto.randomUUID()),
    [requestId] = useState(crypto.randomUUID())
  const members = data.members.filter((m) => m.active && m.context.mode !== 'Not required')
  const selected = members.find((m) => m.id === memberId),
    label = (m: (typeof members)[number]) => `${m.name} · ${m.department || m.id}`
  const dirty =
    !!(reason || (!s && (clockIn || clockOut || memberId))) ||
    !!(
      s &&
      (clockIn !== timeText(s.clockIn, r!.context.timeZone) ||
        clockOut !== (s.clockOut ? timeText(s.clockOut, r!.context.timeZone) : '') ||
        date !== r!.date ||
        nextDay !==
          !!(s.clockOut && dayInZone(new Date(s.clockOut), r!.context.timeZone) !== r!.date))
    )
  async function save() {
    const validation: Record<string, string> = {}
    if (!memberId) validation.member = 'Choose a member.'
    if (!date) validation.date = 'Choose a date.'
    if (!clockIn) validation.clockIn = 'Enter clock-in time.'
    if (!clockOut) validation.clockOut = 'Enter clock-out time.'
    if (!reason.trim()) validation.reason = 'Enter a reason for this change.'
    if (clockIn && clockOut && !nextDay && clockOut <= clockIn)
      validation.clockOut = 'Clock-out must be after clock-in.'
    setErrors(validation)
    if (Object.keys(validation).length) return
    setBusy(true)
    setError('')
    try {
      await api('attendance/save', {
        workspaceId,
        memberId,
        recordId,
        requestId,
        version: s?.version ?? 0,
        date,
        clockIn,
        clockOut,
        nextDay,
        reason,
      })
      onSaved()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <DetailDialog
      title={s ? 'Correct time' : 'Add missing time'}
      description={
        s
          ? `${selected?.name ?? 'Member'} · ${dateLabel(date)}`
          : 'Add verified working time for a team member.'
      }
      className="attendance-dialog"
      onClose={onClose}
      busy={busy}
      dirty={dirty}
      footer={
        <>
          <Button className="secondary" data-dialog-close disabled={busy}>
            Cancel
          </Button>
          {error.includes('record already exists') ? (
            <Button onClick={() => onExisting(date, memberId)}>View existing record</Button>
          ) : (
            <Button busy={busy} onClick={() => void save()}>
              {s ? 'Save changes' : 'Add record'}
            </Button>
          )}
        </>
      }
    >
      <fieldset disabled={busy}>
        {!s &&
          (r ? (
            <Field label="Member" value={selected?.name ?? ''} readOnly />
          ) : (
            <div>
              <SelectField
                label="Member"
                placeholder="Select member"
                value={selected ? label(selected) : ''}
                options={members.map(label)}
                searchable
                onChange={(v) => setMemberId(members.find((m) => label(m) === v)?.id ?? '')}
              />
              {errors.member && <small role="alert">{errors.member}</small>}
            </div>
          ))}
        <div>
          <DatePicker label="Date" value={date} onChange={setDate} today={data.today} required />
          {errors.date && <small role="alert">{errors.date}</small>}
        </div>
        <div className="attendance-times">
          <div>
            <Field
              label="Clock-in"
              aria-label="Clock-in"
              required
              type="time"
              value={clockIn}
              onChange={(e) => setClockIn(e.target.value)}
              aria-invalid={!!errors.clockIn}
            />
            {errors.clockIn && <small role="alert">{errors.clockIn}</small>}
          </div>
          <div>
            <Field
              label="Clock-out"
              aria-label="Clock-out"
              required
              type="time"
              value={clockOut}
              onChange={(e) => setClockOut(e.target.value)}
              aria-invalid={!!errors.clockOut}
            />
            {errors.clockOut && <small role="alert">{errors.clockOut}</small>}
          </div>
        </div>
        {(selected?.context.schedule?.days.some((d) => d.enabled && d.end < d.start) ||
          nextDay) && (
          <label className="attendance-nextday">
            <input
              type="checkbox"
              checked={nextDay}
              onChange={(e) => setNextDay(e.target.checked)}
            />
            Clock-out is on the next day
          </label>
        )}
        <label className="field">
          <span>
            Reason{' '}
            <span className="required" aria-hidden="true">
              *
            </span>
          </span>
          <textarea
            aria-label="Reason"
            value={reason}
            maxLength={2000}
            placeholder="Add a note"
            aria-invalid={!!errors.reason}
            onChange={(e) => {
              setReason(e.target.value)
              if (e.target.value.trim()) setErrors((old) => ({ ...old, reason: '' }))
            }}
          />
          {errors.reason && <small role="alert">{errors.reason}</small>}
        </label>
        {error && (
          <p className="attendance-form-error" role="alert">
            {error}
          </p>
        )}
      </fieldset>
    </DetailDialog>
  )
}
