import type { CompanyData } from '../../server/company'
import type { WorkspaceDetails } from '../../server/workspaces'
import type { PolicyView } from '../../shared/company'
import type { CompanyMutation } from './company-screen'
import { ContentSkeleton } from '../../components/content-skeleton'
import { CompanyDetails } from './company-details'
import { CompanySchedules } from './company-schedules'
import { CompanyGuide } from './company-guide'
import { CompanyOrg } from './company-org'
import { PolicyList } from './policy-list'

export default function CompanyContent({
  company,
  data,
  mutate,
  busy,
  tab,
  policyRequest,
}: {
  company: CompanyData | null
  data: WorkspaceDetails
  mutate: CompanyMutation
  busy: boolean
  tab: string
  policyRequest: Promise<PolicyView[]> | null
}) {
  if (!company)
    return (
      <ContentSkeleton label="Loading company" layout={tab === 'details' ? 'company' : 'table'} />
    )
  if (tab === 'details')
    return <CompanyDetails company={company} data={data} mutate={mutate} busy={busy} />
  if (tab === 'working-days')
    return <CompanySchedules company={company} mutate={mutate} busy={busy} />
  if (tab === 'guide') return <CompanyGuide company={company} mutate={mutate} busy={busy} />
  if (tab === 'org-chart') return <CompanyOrg company={company} />
  return policyRequest ? (
    <PolicyList company={company} data={data} initialRequest={policyRequest} />
  ) : (
    <ContentSkeleton label="Loading policies" />
  )
}
