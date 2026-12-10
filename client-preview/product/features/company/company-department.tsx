import type { CompanyData } from '../../server/company'
import type { WorkspaceDetails } from '../../server/workspaces'
import type { Department } from '../../shared/company'
import { Avatar, Button, mediaUrl } from '../../components/ui'
import { CompanyIcon, EmptyCompany } from './company-ui'
export function CompanyDepartment({
  company,
  data,
  id,
  onBack,
  onEdit,
  onDelete,
}: {
  company: CompanyData
  data: WorkspaceDetails
  id: string
  onBack: () => void
  onEdit: (d: Department) => void
  onDelete: (d: Department) => void
}) {
  const department = company.departments.find((d) => d.id === id)
  if (!department)
    return (
      <div className="company-page">
        <Button className="secondary" onClick={onBack}>
          Back to company
        </Button>
        <EmptyCompany
          title="Department not found"
          description="This department may have been removed."
        />
      </div>
    )
  const manager = company.people.find((p) => p.id === department.managerId),
    people = company.people.filter((p) => p.department === department.name)
  return (
    <div className="company-page company-department-page">
      <button className="text-button company-department-back" onClick={onBack}>
        <CompanyIcon name="right" />
        Company
      </button>
      <header className="company-department-heading">
        <div>
          <h1>{department.name}</h1>
          <p>{department.description}</p>
        </div>
        {company.admin && (
          <div>
            <Button className="secondary" onClick={() => onEdit(department)}>
              Edit
            </Button>
            <details className="company-menu">
              <summary aria-label="Department actions">
                <CompanyIcon name="more" />
              </summary>
              <div>
                <button className="danger" onClick={() => onDelete(department)}>
                  Delete department
                </button>
              </div>
            </details>
          </div>
        )}
      </header>
      {manager && (
        <div className="company-department-manager">
          <Avatar
            name={`${manager.firstName} ${manager.lastName}`}
            image={mediaUrl(manager.avatarKey)}
          />
          <span>
            <strong>
              {manager.firstName} {manager.lastName}
            </strong>
            <small>{manager.email}</small>
          </span>
          <span className="company-department-manager-label">Department Manager</span>
        </div>
      )}
      {people.length ? (
        <table className="company-department-table">
          <thead>
            <tr>
              {['Employee', 'ID', 'Position', 'Type', 'Joined'].map((title) => (
                <th key={title}>{title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="company-department-person">
                    <Avatar name={`${p.firstName} ${p.lastName}`} image={mediaUrl(p.avatarKey)} />
                    <span>
                      {data.permissions.admin && p.recordId ? (
                        <a href={`/w/${data.workspace.slug}/team/records/${p.recordId}`}>
                          {p.firstName} {p.lastName}
                        </a>
                      ) : (
                        <strong>
                          {p.firstName} {p.lastName}
                        </strong>
                      )}
                      <small>{p.email}</small>
                    </span>
                  </div>
                </td>
                <td>{p.employeeNumber || '—'}</td>
                <td>{p.jobTitle || '—'}</td>
                <td>
                  {p.employmentType ? (
                    <span className="company-employment-badge">{p.employmentType}</span>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  {p.startDate
                    ? new Intl.DateTimeFormat('en', {
                        month: 'short',
                        day: '2-digit',
                        year: 'numeric',
                        timeZone: 'UTC',
                      }).format(new Date(p.startDate))
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <EmptyCompany
          title="No members in this department"
          description="Assign members to this department from Team directory."
        />
      )}
    </div>
  )
}
