import { AttendanceScreen } from './product/features/attendance/attendance-screen'
import { LeavesScreen } from './product/features/leaves/leaves-screen'
import { workspaceData } from './people'
export { getOverview, handleOperations } from './operations-data'

export function OperationsScreen({ view }: { view: 'attendance' | 'leaves' }) {
  const { id, slug, timeZone } = workspaceData.workspace
  return view === 'attendance' ? (
    <AttendanceScreen workspaceId={id} slug={slug} zone={timeZone} showDetailBack />
  ) : (
    <LeavesScreen workspaceId={id} admin readOnly />
  )
}
