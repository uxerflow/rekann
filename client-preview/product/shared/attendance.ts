import { z } from 'zod'
import type { WorkSchedule } from './company'
import { dayInZone } from './employee-detail'

export const attendanceModes = ['Fixed', 'Flexible', 'Not required'] as const
export const attendanceStatuses = [
  'Present',
  'Late',
  'Not checked in',
  'Working',
  'Missing clock-out',
  'Time off',
  'Absent',
  'Not required',
  'Day off',
] as const
export type AttendanceContext = {
  mode: (typeof attendanceModes)[number]
  schedule: WorkSchedule | null
  timeZone: string
  location: string
}
export type AttendanceChange = {
  id: string
  at: string
  actor: string
  reason: string
  before: { clockIn: string; clockOut: string | null } | null
  after: { clockIn: string; clockOut: string }
  kind: 'added' | 'corrected'
}
export const attendanceSaveInput = z.object({
  workspaceId: z.string().min(1).max(100),
  memberId: z.string().min(1).max(100),
  recordId: z.uuid(),
  requestId: z.uuid(),
  version: z.number().int().min(0),
  date: z.iso.date(),
  clockIn: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  clockOut: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  nextDay: z.boolean().default(false),
  reason: z.string().trim().min(1, 'Enter a reason for this change.').max(2000),
})
export const addDate = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const timeFormatters = new Map<string, Intl.DateTimeFormat>()
export function timeText(date: Date | string, zone: string, seconds = false) {
  const key = `${zone}:${seconds}`
  let formatter = timeFormatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      ...(seconds ? { second: '2-digit' } : {}),
    })
    if (timeFormatters.size >= 64) timeFormatters.delete(timeFormatters.keys().next().value!)
    timeFormatters.set(key, formatter)
  }
  return formatter.format(new Date(date))
}
// Cache only deterministic timezone conversions, never member or workspace data.
// Bound isolate memory and return a fresh Date so callers cannot mutate cached values.
const wallTimes = new Map<string, number>()
// Resolve wall-clock input explicitly; reject skipped/repeated DST times rather than guessing.
export function wallTime(
  date: string,
  time: string,
  zone: string,
  disambiguation: 'reject' | 'compatible' = 'reject',
): Date {
  const key = `${date}:${time}:${zone}:${disambiguation}`
  const cached = wallTimes.get(key)
  if (cached !== undefined) return new Date(cached)
  const result = resolveWallTime(date, time, zone, disambiguation)
  if (wallTimes.size >= 1024) wallTimes.delete(wallTimes.keys().next().value!)
  wallTimes.set(key, result.getTime())
  return result
}
function resolveWallTime(
  date: string,
  time: string,
  zone: string,
  disambiguation: 'reject' | 'compatible',
): Date {
  const base = Date.parse(`${date}T${time}:00Z`)
  const candidates = new Set<number>()
  const offsets = new Set<number>()
  const later: { instant: number; distance: number }[] = []
  for (const shift of [-36, -12, 0, 12, 36]) {
    const probe = new Date(base + shift * 3600000)
    const shown = `${dayInZone(probe, zone)}T${timeText(probe, zone)}:00Z`
    const offset = Date.parse(shown) - probe.getTime()
    if (offsets.has(offset)) continue
    offsets.add(offset)
    const candidate = base - offset
    const local = Date.parse(
      `${dayInZone(new Date(candidate), zone)}T${timeText(new Date(candidate), zone)}:00Z`,
    )
    if (local > base) later.push({ instant: candidate, distance: local - base })
    if (local === base) candidates.add(candidate)
  }
  // Recurring schedules use the earlier repeated instant, or shift forward by the DST gap.
  // Manually entered records retain strict validation and never silently shift.
  if (disambiguation === 'compatible') {
    if (candidates.size) return new Date(Math.min(...candidates))
    if (later.length) return new Date(later.sort((a, b) => a.distance - b.distance)[0].instant)
  }
  if (candidates.size !== 1)
    throw new Error(
      'This local time is ambiguous or unavailable because of a daylight-saving change. Choose another time.',
    )
  return new Date([...candidates][0])
}
export function scheduleWindow(date: string, context: AttendanceContext) {
  const day = context.schedule?.days.find(
    (d) => d.day === new Date(`${date}T12:00:00Z`).getUTCDay(),
  )
  if (!day?.enabled || context.mode === 'Not required') return null
  const endDate = day.end < day.start ? addDate(date, 1) : date
  const start = wallTime(date, day.start, context.timeZone, 'compatible'),
    end = wallTime(endDate, day.end, context.timeZone, 'compatible')
  let breakStart: Date | null = null,
    breakEnd: Date | null = null
  if (day.breakType === 'Fixed') {
    breakStart = wallTime(
      day.breakStart < day.start ? addDate(date, 1) : date,
      day.breakStart,
      context.timeZone,
      'compatible',
    )
    breakEnd = wallTime(
      day.breakEnd < day.start ? addDate(date, 1) : date,
      day.breakEnd,
      context.timeZone,
      'compatible',
    )
  }
  const breakMinutes =
    breakStart && breakEnd
      ? (breakEnd.getTime() - breakStart.getTime()) / 60000
      : day.breakType === 'Flexible'
        ? day.breakMinutes
        : 0
  return {
    day,
    start,
    end,
    breakStart,
    breakEnd,
    breakMinutes,
    target: Math.max(0, (end.getTime() - start.getTime()) / 60000 - breakMinutes),
  }
}
export function weeklyTarget(context: AttendanceContext) {
  if (!context.schedule || context.mode === 'Not required') return null
  const minute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  return context.schedule.days
    .filter((d) => d.enabled)
    .reduce((total, d) => {
      const duration = (minute(d.end) - minute(d.start) + 1440) % 1440
      const rest =
        d.breakType === 'Fixed'
          ? (minute(d.breakEnd) - minute(d.breakStart) + 1440) % 1440
          : d.breakType === 'Flexible'
            ? d.breakMinutes
            : 0
      return total + Math.max(0, duration - rest)
    }, 0)
}
export function attendanceSummary(
  date: string,
  context: AttendanceContext,
  records: { clockIn: Date | string; clockOut: Date | string | null }[],
  fullDayOff = false,
  now = new Date(),
) {
  const window = scheduleWindow(date, context)
  const today = dayInZone(now, context.timeZone)
  let minutes = 0
  for (const r of records) {
    const start = new Date(r.clockIn).getTime(),
      end = Math.max(
        start,
        Math.min(r.clockOut ? new Date(r.clockOut).getTime() : now.getTime(), now.getTime()),
      )
    const fixedBreak =
      window?.breakStart && window.breakEnd
        ? Math.max(
            0,
            Math.min(end, window.breakEnd.getTime()) - Math.max(start, window.breakStart.getTime()),
          ) / 60000
        : 0
    minutes += Math.max(0, (end - start) / 60000 - fixedBreak)
  }
  if (records.length && window?.day.breakType === 'Flexible')
    minutes = Math.max(0, minutes - window.breakMinutes)
  const first = records.length
    ? Math.min(...records.map((r) => new Date(r.clockIn).getTime()))
    : null
  const lateMinutes =
    context.mode === 'Fixed' && window && first !== null
      ? Math.max(0, Math.ceil((first - window.start.getTime()) / 60000) - window.day.lateMinutes)
      : 0
  let status: (typeof attendanceStatuses)[number]
  if (records.some((r) => !r.clockOut))
    status = (context.mode === 'Fixed' && window ? now >= window.end : date < today)
      ? 'Missing clock-out'
      : 'Working'
  else if (records.length) status = lateMinutes ? 'Late' : 'Present'
  else if (context.mode === 'Not required') status = 'Not required'
  else if (fullDayOff) status = 'Time off'
  else if (context.schedule && !window) status = 'Day off'
  else if (context.mode === 'Fixed' && window && now >= window.end) status = 'Absent'
  else status = 'Not checked in'
  return {
    status,
    minutes: Math.floor(minutes),
    target: context.mode === 'Fixed' ? (window?.target ?? null) : null,
    lateMinutes,
  }
}
export const hoursText = (minutes: number) =>
  `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${Math.floor(minutes % 60)}m` : ''}`
