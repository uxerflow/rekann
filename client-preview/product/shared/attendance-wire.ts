import type { AttendancePageData } from '../server/attendance'
import type { AttendanceContext } from './attendance'
import type { WorkSchedule } from './company'

// Request-scoped dictionaries preserve distinct historical schedule snapshots.
// No member data is cached across requests, users or workspaces.
export function encodeAttendancePage(data: AttendancePageData) {
  const schedules: WorkSchedule[] = []
  const indexes = new Map<string, number>()
  function context(value: AttendanceContext) {
    if (!value.schedule) return { ...value, schedule: null }
    const key = JSON.stringify(value.schedule)
    let index = indexes.get(key)
    if (index === undefined) {
      index = schedules.length
      indexes.set(key, index)
      schedules.push(value.schedule)
    }
    return { ...value, schedule: index }
  }
  const row = (value: AttendancePageData['rows'][number]) => ({
    ...value,
    context: context(value.context),
  })
  return {
    ...data,
    members: data.members.map((member) => ({ ...member, context: context(member.context) })),
    rows: data.rows.map(row),
    selectedRow: data.selectedRow ? row(data.selectedRow) : null,
    schedules,
  }
}
export type AttendancePageWire = ReturnType<typeof encodeAttendancePage>
export function decodeAttendancePage(
  data: AttendancePageWire | AttendancePageData,
): AttendancePageData {
  if (!('schedules' in data)) return data
  const { schedules, ...rest } = data
  function context(value: AttendancePageWire['members'][number]['context']): AttendanceContext {
    const schedule = value.schedule === null ? null : schedules[value.schedule]
    if (schedule === undefined) throw new Error('Attendance could not be loaded. Please try again.')
    return { ...value, schedule }
  }
  const row = (value: AttendancePageWire['rows'][number]) => ({
    ...value,
    context: context(value.context),
  })
  return {
    ...rest,
    members: data.members.map((member) => ({ ...member, context: context(member.context) })),
    rows: data.rows.map(row),
    selectedRow: data.selectedRow ? row(data.selectedRow) : null,
  }
}
