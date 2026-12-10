import {
  people,
  studioSchedule,
  studioCity,
  studioTimeZone as zone,
  researchSchedule,
  studioDepartments,
  workspaceData,
} from './people'
import type { AdminLeaves, LeavePolicy, LeaveRequest, LeaveOption } from './product/server/leaves'
import type { AttendancePageData, AttendanceRow } from './product/server/attendance'
import {
  addDate,
  attendanceSummary,
  scheduleWindow,
  wallTime,
  type AttendanceContext,
} from './product/shared/attendance'
import { dayInZone } from './product/shared/employee-detail'
import { dateDays, periodBounds, policyRules } from './product/shared/leaves'

const today = dayInZone(new Date(), zone)
const weekday = (date: string) => ![0, 6].includes(new Date(date).getUTCDay())
function businessDay(offset: number) {
  let date = today
  while (!weekday(date)) date = addDate(date, -1)
  for (let i = 0; i < Math.abs(offset); i++) {
    do {
      date = addDate(date, Math.sign(offset))
    } while (!weekday(date))
  }
  return date
}
const localTime = (date: string, time: string) => wallTime(date, time, zone)
const workspaceId = workspaceData.workspace.id
const peopleForLeave = people.map((p) => ({
  ...p,
  userId: p.id,
  active: true,
  employmentType: p.employmentType,
  gender: '',
}))
const policySeed = [
  {
    kind: 'annual',
    name: 'Annual leave',
    category: 'Annual leave',
    description:
      'Paid working days for travel, rest, and family plans. Arrange a handover with your project lead.',
    days: 25,
  },
  {
    kind: 'custom',
    name: 'Professional development leave',
    category: 'Study leave',
    description: 'Paid studio days for an agreed course, conference or professional qualification.',
    days: 3,
  },
  {
    kind: 'permission',
    name: 'Personal permission',
    category: 'Personal permission',
    description: 'Use working hours for appointments or family commitments.',
    days: 0,
  },
] as const
const policies: LeavePolicy[] = policySeed.map((p, i) => {
  const rules = policyRules.parse({
    days: p.days,
    hours: 24,
    document: 'Not required',
    notice: p.kind === 'annual' ? 3 : 0,
    approver: 'Department manager',
  })
  const date = new Date('2023-01-01T00:00:00Z')
  return {
    ...p,
    rules,
    id: 'studio-policy-' + i,
    workspaceId,
    revisions: [{ effectiveFrom: '2023-01-01', rules }],
    coveredMemberIds: [],
    version: 1,
    active: true,
    deletedAt: null,
    createdBy: people[0].id,
    createdAt: date,
    updatedAt: date,
  }
})
// Offsets are working days from this visit, so the example remains usable after a holiday or weekend.
const requestSeed: [number, number, number, number, LeaveRequest['status'], string][] = [
  [
    3,
    0,
    -1,
    0,
    'approved',
    'Visiting family in Utrecht. The design critique is covered and the team has my handover notes.',
  ],
  [6, 2, 0, 0, 'approved', 'Afternoon appointment. My review slot has moved to the morning.'],
  [
    8,
    0,
    3,
    4,
    'pending',
    'Two days away after the discovery workshop. The client team has the handover notes.',
  ],
  [12, 2, 1, 1, 'pending', 'Requesting two hours for a family appointment.'],
  [10, 0, 6, 8, 'approved', 'Short trip after the delivery milestone. Coverage has been arranged.'],
  [
    2,
    1,
    -3,
    -3,
    'approved',
    'Attending a service design course in Rotterdam. The team has the latest project files.',
  ],
  [5, 0, -13, -10, 'approved', 'Planned break between project phases.'],
  [
    14,
    0,
    -8,
    -7,
    'cancelled',
    'Travel dates changed. I will rebook once the workshop is confirmed.',
  ],
  [7, 2, -4, -4, 'approved', 'Collecting documents ahead of a scheduled studio visit.'],
  [
    9,
    1,
    0,
    0,
    'approved',
    'Attending a finance workshop on forecasting for creative studios. Emma has the supplier payment schedule.',
  ],
  [
    11,
    1,
    2,
    2,
    'pending',
    'Requesting a day for an accessible prototyping course. Freja will run our morning design review.',
  ],
  [
    4,
    0,
    5,
    6,
    'pending',
    'Taking a long-planned family break. Elise will lead the client check-ins and has the account notes.',
  ],
]
const requests: LeaveRequest[] = requestSeed.map(
  ([idx, policyIndex, start, end, status, reason], i) => {
    const person = people[idx],
      policy = policies[policyIndex],
      hourly = policy.kind === 'permission'
    const startDate = businessDay(start),
      endDate = businessDay(end)
    const createdAt = localTime(
      businessDay(Math.min(start - (policy.kind === 'annual' ? 6 : 1), -2)),
      '10:15',
    )
    const reviewedAt = status === 'pending' ? null : new Date(createdAt.getTime() + 81 * 60000)
    return {
      id: 'studio-request-' + i,
      workspaceId,
      memberId: person.id,
      type: policy.name,
      startDate,
      endDate,
      halfDays: hourly ? 0 : 2 * dateDays(startDate, endDate).length,
      unit: hourly ? 'hour' : 'day',
      minutes: hourly ? 120 : 0,
      minutesByDate: hourly ? { [startDate]: 120 } : {},
      startTime: hourly ? '15:00' : null,
      endTime: hourly ? '17:00' : null,
      timeZone: zone,
      duration: hourly ? 'Hours' : 'Full day',
      reason,
      status,
      rejectionReason: null,
      reviewedBy: reviewedAt ? person.managerId || people[0].id : null,
      reviewedAt,
      createdBy: person.id,
      createdAt,
      attachmentId: null,
      policyId: policy.id,
      policyRules: policy.rules,
    }
  },
)

function leaves(): AdminLeaves {
  return {
    people: peopleForLeave,
    policies,
    requests,
    allowances: [],
    schedules: [studioSchedule, researchSchedule],
    departments: studioDepartments,
    today,
    viewerMemberId: workspaceData.employee.id,
    timeZone: zone,
  }
}

function options(personId: string, date: string): LeaveOption[] {
  return policies.map((policy) => {
    const unit = policy.kind === 'permission' ? 'hour' : 'day'
    const allowance = unit === 'hour' ? policy.rules.hours : policy.rules.days
    const bounds = periodBounds(date, policy.rules)
    const used = requests
      .filter((r) => r.memberId === personId && r.policyId === policy.id && r.status === 'approved')
      .reduce(
        (total, r) =>
          total +
          (r.unit === 'hour'
            ? Object.entries(r.minutesByDate).reduce(
                (sum, [d, minutes]) =>
                  sum + (d >= bounds.start && d <= bounds.end ? minutes / 60 : 0),
                0,
              )
            : dateDays(r.startDate, r.endDate).filter((d) => d >= bounds.start && d <= bounds.end)
                .length),
        0,
      )
    return {
      name: policy.name,
      unit,
      allowance,
      remaining: allowance - used,
      used,
      carried: 0,
      ...bounds,
      rules: policy.rules,
      policyId: policy.id,
    }
  })
}

const members = people
  .map((p) => ({
    id: p.id,
    recordId: p.id,
    name: p.name,
    department: p.department,
    avatarKey: p.avatarKey,
    active: true,
    startDate: p.startDate,
    context: {
      mode: 'Fixed',
      schedule: p.workSchedule === researchSchedule.name ? researchSchedule : studioSchedule,
      timeZone: zone,
      location: `${studioCity} studio`,
    } satisfies AttendanceContext,
  }))
  .sort((a, b) => a.name.localeCompare(b.name))
function attendanceRow(m: (typeof members)[number], date: string, now: Date): AttendanceRow {
  const coversDate = (r: LeaveRequest) =>
    r.memberId === m.id &&
    r.status === 'approved' &&
    r.startDate <= date &&
    r.endDate >= date &&
    weekday(date)
  const timeOff = requests
    .filter(coversDate)
    .map(({ type, duration, startTime, endTime }) => ({ type, duration, startTime, endTime }))
  const away = timeOff.some((r) => r.duration === 'Full day')
  const day = Math.floor(Date.parse(date) / 86400000)
  const seed = day + Math.floor(day / 7) + Number(m.id.slice(1)) * 13
  const window = scheduleWindow(date, m.context)
  const sessions: AttendanceRow['sessions'] = []
  // Most members arrive near the start of their shift. Vary arrivals by member and week.
  // An occasional unrecorded shift stays "Not checked in" until the scheduled day ends.
  if (window && !away && (seed % 53 !== 0 || timeOff.length > 0)) {
    const offset = seed % 7 === 1 ? window.day.lateMinutes + 2 + (seed % 8) : (seed % 18) - 12
    const inTime = new Date(window.start.getTime() + offset * 60000)
    const outTime = new Date(window.end.getTime() + (seed % 16) * 60000)
    // Approved appointments split the recorded day, leaving no worked time inside the absence.
    const appointment = timeOff.find((r) => r.duration === 'Hours' && r.startTime && r.endTime)
    const addSession = (start: Date, end: Date) => {
      if (now >= start)
        sessions.push({
          id: m.id + '-' + date + '-' + sessions.length,
          clockIn: start.toISOString(),
          clockOut: now >= end ? end.toISOString() : null,
          version: 1,
          changes: [],
        })
    }
    if (appointment?.startTime && appointment.endTime) {
      addSession(inTime, localTime(date, appointment.startTime))
      addSession(localTime(date, appointment.endTime), outTime)
    } else addSession(inTime, outTime)
  }
  return {
    key: m.id + ':' + date,
    memberId: m.id,
    date,
    context: m.context,
    ...attendanceSummary(date, m.context, sessions, away, now),
    sessions,
    timeOff,
  }
}
function attendance(params: URLSearchParams): AttendancePageData {
  const start = params.get('start') || today,
    end = params.get('end') || today
  if (
    ![start, end].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d))) ||
    start > end ||
    end > today ||
    Date.parse(end) - Date.parse(start) > 30 * 86400000
  )
    throw new Error('Choose up to 31 days ending today or earlier.')
  const now = new Date()
  const all: AttendanceRow[] = []
  for (let date = end; date >= start; date = addDate(date, -1))
    for (const m of members) if (date >= m.startDate) all.push(attendanceRow(m, date, now))
  const query = (params.get('query') || '').trim().toLowerCase(),
    department = params.get('department'),
    status = params.get('status')
  const filtered = all.filter((r) => {
    const m = members.find((m) => m.id === r.memberId)!
    return (
      (!query || (m.name + ' ' + m.department).toLowerCase().includes(query)) &&
      (!department || department === 'All departments' || m.department === department) &&
      (!status || status === 'All statuses' || r.status === status)
    )
  })
  const pageSize = Math.max(1, Math.min(50, Number(params.get('pageSize')) || 15)),
    total = filtered.length
  const page = Math.max(1, Math.min(Number(params.get('page')) || 1, Math.ceil(total / pageSize)))
  return {
    today,
    timeZone: zone,
    canManage: false,
    defaultSchedule: studioSchedule,
    members,
    rows: filtered.slice((page - 1) * pageSize, page * pageSize),
    selectedRow: all.find((r) => r.key === params.get('selected')) || null,
    pagination: { page, pageSize, total },
    hasRecords: all.some((r) => r.sessions.length),
    range: { start, end },
  }
}

export function handleOperations(path: string, method: string, _body: unknown): unknown {
  const u = new URL(path, 'https://example.invalid/')
  const op = u.pathname.replace(/^\/(?:api\/app\/)?/, '')
  if (method === 'GET') {
    if (op === 'attendance') return attendance(u.searchParams)
    if (op === 'leaves') return leaves()
    if (op === 'leaves/options')
      return options(u.searchParams.get('id') || '', u.searchParams.get('date') || today)
  }
  return undefined
}

// The daily leave list includes approved appointments for the day, even before their start time.
// Full-day leave alone removes a scheduled person from the attendance denominator.
function scheduledLeaveToday(r: LeaveRequest) {
  const member = members.find((m) => m.id === r.memberId)
  return (
    r.startDate <= today &&
    today <= r.endDate &&
    !!member?.context.schedule.days[new Date(today).getUTCDay()]?.enabled
  )
}

export function operationsSummary() {
  const now = new Date()
  return {
    today,
    attendance: members.map((m) => {
      const row = attendanceRow(m, today, now)
      return {
        name: m.name,
        department: m.department,
        status: row.status,
        minutes: row.minutes,
        lateMinutes: row.lateMinutes,
      }
    }),
    leave: requests.map((r) => {
      const m = members.find((m) => m.id === r.memberId)!
      return {
        name: m.name,
        department: m.department,
        type: r.type,
        status: r.status,
        startDate: r.startDate,
        endDate: r.endDate,
        startTime: r.startTime,
        endTime: r.endTime,
        scheduledToday: scheduledLeaveToday(r),
      }
    }),
  }
}

// Sample reports submitted during an ordinary studio workday, keyed to the same attendance roster.
const reportTimes: Readonly<Record<string, string>> = {
  p01: '11:30',
  p02: '16:10',
  p03: '15:45',
  p04: '16:20',
  p05: '14:50',
  p06: '16:00',
  p07: '14:45',
  p08: '16:40',
  p09: '17:10',
  p11: '16:30',
  p12: '16:45',
  p15: '14:25',
}

export function getOverview(now = new Date()) {
  const attendance = members.map((member) => attendanceRow(member, today, now))
  const working = attendance.filter(
    (row) => !['Time off', 'Day off', 'Not required'].includes(row.status),
  )
  const present = working.filter((row) => row.sessions.length > 0)
  const late = present.filter((row) => row.lateMinutes > 0).length
  // A report is expected once the member starts work. Never count a future submission as received.
  const missingReports = present.filter(({ memberId }) => {
    const time = reportTimes[memberId]
    return !time || localTime(today, time) > now
  }).length
  const pending = requests
    .filter((r) => r.status === 'pending')
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: zone }).format(
      localTime(date, '12:00'),
    )
  const describe = (r: LeaveRequest) => ({
    id: r.id,
    person: members.find((m) => m.id === r.memberId)!,
    description:
      r.type +
      ' · ' +
      formatDate(r.startDate) +
      (r.endDate === r.startDate ? '' : '–' + formatDate(r.endDate)) +
      (r.startTime && r.endTime ? ' · ' + r.startTime + '–' + r.endTime : ''),
  })
  const away = requests
    .filter((r) => r.status === 'approved' && scheduledLeaveToday(r))
    .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''))
  return {
    present: present.length,
    scheduled: working.length,
    onTime: present.length - late,
    late,
    absent: working.filter((row) => row.status === 'Absent').length,
    notCheckedIn: working.filter((row) => row.status === 'Not checked in').length,
    missingReports,
    pending: pending.length,
    outToday: away.length,
    requests: pending.map(describe),
    away: away.map(describe),
  }
}
