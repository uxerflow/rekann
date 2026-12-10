import type { WorkSchedule } from './company'
import { addDays } from './leaves'

export const clockMinutes = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
export function permissionWindow(date: string, startTime: string, endTime: string) {
  const start = clockMinutes(startTime),
    end = clockMinutes(endTime)
  return {
    startDate: date,
    endDate: end < start ? addDays(date, 1) : date,
    start,
    end: end < start ? end + 1440 : end,
  }
}
export function scheduleFor(person: { workSchedule?: string }, schedules: WorkSchedule[]) {
  return person.workSchedule
    ? schedules.find((s) => s.name === person.workSchedule || s.id === person.workSchedule)
    : schedules.find((s) => s.isDefault)
}
export function permissionDuration(
  schedule: WorkSchedule | undefined,
  date: string,
  startTime: string,
  endTime: string,
) {
  if (!schedule)
    return {
      minutes: 0,
      error: 'Assign a working schedule in Company before recording permission.',
    }
  if (!date || !startTime || !endTime) return { minutes: 0, error: '' }
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!valid.test(startTime) || !valid.test(endTime))
    return { minutes: 0, error: 'Choose a valid start and end time.' }
  const request = permissionWindow(date, startTime, endTime)
  if (request.start % 15 || request.end % 15)
    return { minutes: 0, error: 'Choose times in 15-minute increments.' }
  if (request.end === request.start)
    return { minutes: 0, error: 'End time must be after start time.' }
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  // Early-morning requests may belong to the previous day's overnight shift.
  const candidates = [0, -1].flatMap((offset) => {
    const day = schedule.days.find((d) => d.day === (weekday + offset + 7) % 7 && d.enabled)
    if (!day) return []
    const start = clockMinutes(day.start) + offset * 1440
    let end = clockMinutes(day.end) + offset * 1440
    if (end <= start) end += 1440
    return [{ day, start, end }]
  })
  const shift = candidates.find((s) => request.start >= s.start && request.end <= s.end)
  if (
    !shift &&
    clockMinutes(endTime) < clockMinutes(startTime) &&
    !candidates.some((s) => s.end > 1440)
  )
    return { minutes: 0, error: 'End time must be after start time.' }
  if (!shift)
    return {
      minutes: 0,
      error: 'Permission must fit within the employee’s scheduled working hours.',
    }
  let intervals = [[request.start, request.end]]
  let minutes = request.end - request.start
  if (shift.day.breakType === 'Fixed') {
    let start = clockMinutes(shift.day.breakStart) + Math.floor(shift.start / 1440) * 1440
    if (start < shift.start) start += 1440
    let end = clockMinutes(shift.day.breakEnd) + Math.floor(start / 1440) * 1440
    if (end <= start) end += 1440
    intervals = [
      [request.start, Math.min(request.end, start)],
      [Math.max(request.start, end), request.end],
    ].filter(([a, b]) => b > a)
    minutes = intervals.reduce((sum, [a, b]) => sum + b - a, 0)
  }
  if (shift.day.breakType === 'Flexible' && shift.day.breakMinutes) {
    // There is no clock interval to subtract for a flexible break. Full-shift
    // absence includes the whole break; partial absence cannot be guessed.
    if (request.start !== shift.start || request.end !== shift.end)
      return {
        minutes: 0,
        error:
          'Set a fixed break in the working schedule to calculate partial permission accurately.',
      }
    if (request.end > 1440)
      return { minutes: 0, error: 'Set a fixed break for overnight permission.' }
    minutes -= shift.day.breakMinutes
    intervals = [[request.start, request.start + minutes]]
  }
  const minutesByDate: Record<string, number> = {}
  for (const [start, end] of intervals)
    for (let cursor = start; cursor < end; ) {
      const boundary = Math.min(end, (Math.floor(cursor / 1440) + 1) * 1440)
      const day = addDays(date, Math.floor(cursor / 1440))
      minutesByDate[day] = (minutesByDate[day] ?? 0) + boundary - cursor
      cursor = boundary
    }
  return minutes > 0
    ? { minutes, minutesByDate, error: '' }
    : { minutes: 0, error: 'Choose working time outside the scheduled break.' }
}
export type TimeOffRange = {
  startDate: string
  endDate: string
  unit?: string
  duration?: string
  startTime?: string | null
  endTime?: string | null
}
export function timeOffBounds(r: TimeOffRange) {
  const hourly = r.unit === 'hour' || r.duration === 'Hours'
  return [
    Date.parse(r.startDate) / 60000 + (hourly && r.startTime ? clockMinutes(r.startTime) : 0),
    Date.parse(r.endDate) / 60000 + (hourly && r.endTime ? clockMinutes(r.endTime) : 1440),
  ]
}
export function timeOffOverlaps(a: TimeOffRange, b: TimeOffRange) {
  const [as, ae] = timeOffBounds(a),
    [bs, be] = timeOffBounds(b)
  return as < be && bs < ae
}
export const amountText = (amount: number | null, unit: 'day' | 'hour' = 'day') =>
  amount === null ? 'Unlimited' : `${Number(amount.toFixed(2))} ${unit}${amount === 1 ? '' : 's'}`
export const requestAmount = (r: { unit?: string; minutes?: number; halfDays: number }) =>
  r.unit === 'hour' ? (r.minutes ?? 0) / 60 : r.halfDays / 2
export const requestAmountText = (r: {
  unit?: 'day' | 'hour'
  minutes?: number
  halfDays: number
}) => amountText(requestAmount(r), r.unit)
