import { lazy, Suspense } from 'react'
import { TeamDirectory } from './product/features/team/team-directory'
import { CompanyScreen } from './product/features/company/company-screen'
import { ContentSkeleton } from './product/components/content-skeleton'
import { workspaceData, viewer } from './people'

const EmployeeRecord = lazy(() =>
  import('./product/features/team/employee-record').then((m) => ({ default: m.EmployeeRecordScreen })),
)
const Policy = lazy(() =>
  import('./product/features/company/policy-editor').then((m) => ({ default: m.PolicyEditor })),
)
export function PeopleScreen({
  view,
  employeeId,
}: {
  view: 'team' | 'company'
  employeeId?: string
}) {
  if (employeeId)
    return (
      <Suspense fallback={<ContentSkeleton label="Loading employee" layout="profile" />}>
        <EmployeeRecord
          data={workspaceData}
          viewer={viewer}
          recordId={employeeId}
          workProfileOnly
        />
      </Suspense>
    )
  if (view === 'company') return <CompanyScreen data={workspaceData} />
  return <TeamDirectory data={workspaceData} onAdd={() => {}} />
}
export function PolicyPreview({ id }: { id: string }) {
  return (
    <Suspense fallback={<ContentSkeleton label="Loading policy" />}>
      <Policy data={workspaceData} id={id} />
    </Suspense>
  )
}
