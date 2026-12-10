import { useState } from 'react'
import { ProfileForm } from './company-profile'
import { CompanyDepartment } from './company-department'
import type { CompanyData } from '../../server/company'
import type { WorkspaceDetails } from '../../server/workspaces'
import { Avatar, Button, Field, Notice, mediaUrl } from '../../components/ui'
import { messageOf } from '../../lib/api'
import { safeLink } from '../../shared/company'
import type { Department } from '../../shared/company'
import type { CompanyMutation } from './company-screen'
import { CompanyDialog, CompanyIcon, csvDownload } from './company-ui'
const contacts = [
  ['website', 'Website'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['instagram', 'Instagram'],
  ['x', 'X'],
  ['threads', 'Threads'],
  ['facebook', 'Facebook'],
] as const
export function CompanyDetails({
  company,
  data,
  mutate,
  busy,
}: {
  company: CompanyData
  data: WorkspaceDetails
  mutate: CompanyMutation
  busy: boolean
}) {
  const p = company.profile,
    [editing, setEditing] = useState<'profile' | 'information' | 'address' | 'contact' | null>(
      null,
    ),
    [department, setDepartment] = useState<Department | null>(null),
    [deleting, setDeleting] = useState(false),
    [selectedDepartment, setSelectedDepartment] = useState(''),
    [replacement, setReplacement] = useState(''),
    [error, setError] = useState('')
  function addDepartment() {
    setDeleting(false)
    setDepartment({ id: crypto.randomUUID(), name: '', description: '', managerId: '' })
  }
  function roster() {
    csvDownload('company-roster.csv', [
      ['Name', 'Position', 'Department'],
      ...company.people.map((p) => [
        `${p.firstName} ${p.lastName}`,
        p.jobTitle,
        p.department ?? '',
      ]),
    ])
  }
  function info(title: string, fields: [string, string][], section: 'information' | 'address') {
    return (
      <section className={`company-info-card company-info-${section}`}>
        <header>
          <h3>{title}</h3>
          {company.admin && (
            <Button className="secondary" onClick={() => setEditing(section)}>
              Edit
            </Button>
          )}
        </header>
        <dl>
          {fields.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v || '—'}</dd>
            </div>
          ))}
        </dl>
      </section>
    )
  }
  return (
    <>
      {!selectedDepartment && (
        <div className="company-tab-actions">
          {company.admin && (
            <>
              <Button className="secondary" onClick={() => setEditing('profile')}>
                Edit Company Profile
              </Button>
              <Button onClick={addDepartment}>
                <CompanyIcon name="plus" />
                Add Department
              </Button>
            </>
          )}
        </div>
      )}
      {selectedDepartment ? (
        <CompanyDepartment
          company={company}
          data={data}
          id={selectedDepartment}
          onBack={() => setSelectedDepartment('')}
          onEdit={(d) => {
            setDeleting(false)
            setDepartment(d)
          }}
          onDelete={(d) => {
            setDeleting(true)
            setDepartment(d)
          }}
        />
      ) : (
        <div className="company-details-layout">
          <main className="company-details-main">
            <Avatar name={p.name} image={mediaUrl(data.workspace.logoKey)} />
            <h1>{p.name}</h1>
            <p className="company-description">
              {p.description || 'Add a description to introduce your company.'}
            </p>
            <div className="company-summary-grid">
              <section>
                <h3>
                  Team member
                  <img src="/company/members.svg" width="24" height="24" alt="" />
                </h3>
                <strong>{company.people.length}</strong>
                <small>Total members</small>
              </section>
              <section>
                <h3>
                  Departments
                  <img src="/company/departments.svg" width="24" height="24" alt="" />
                </h3>
                <strong>{company.departments.length}</strong>
                <small>Functional teams</small>
              </section>
              <section>
                <h3>Vision</h3>
                <p>{p.vision || 'No vision added yet.'}</p>
              </section>
              <section>
                <h3>Mission</h3>
                <p>{p.mission || 'No mission added yet.'}</p>
              </section>
            </div>
            <h2>Company Information</h2>
            {info(
              'Company Information',
              [
                ['Company Name', p.name],
                ['Founded', p.founded],
                ['Industry', p.industry],
                ['Timezone', p.timeZone],
                ['Company Size', p.companySize],
                ['Primary currency', p.currency],
                ['Location', p.country],
              ],
              'information',
            )}
            {info(
              'Address Information',
              [
                ['Address', p.address],
                ['City', p.city],
                ['ZIP / Postal Code', p.zipCode],
                ['Province / State', p.province],
                ['Company Phone', p.phone],
                ['Country', p.addressCountry || p.country],
              ],
              'address',
            )}
            <h2>Department</h2>
            <div className="company-departments">
              {company.departments.length ? (
                company.departments.map((d) => {
                  const manager = company.people.find((p) => p.id === d.managerId)
                  return (
                    <button
                      key={d.id}
                      className="company-department"
                      onClick={() => {
                        setSelectedDepartment(d.id)
                      }}
                    >
                      <Avatar name={d.name} />
                      <span>
                        <strong>{d.name}</strong>
                        <small>{d.description}</small>
                      </span>
                      {manager && (
                        <span className="company-manager">
                          {manager.firstName} {manager.lastName}
                        </span>
                      )}
                      <span>
                        {company.people.filter((p) => p.department === d.name).length} members
                      </span>
                    </button>
                  )
                })
              ) : (
                <p className="hint">
                  No departments yet.{company.admin && ' Add a department to organize your team.'}
                </p>
              )}
            </div>
          </main>
          <aside className="company-contact">
            <h3>
              Company contact{' '}
              {company.admin && (
                <button className="text-button" onClick={() => setEditing('contact')}>
                  Edit
                </button>
              )}
            </h3>
            <dl>
              {contacts.map(([key, label]) => (
                <div key={key}>
                  <dt>
                    <img src={`/company/${key}.svg`} width="14" height="14" alt="" />
                    {label}
                  </dt>
                  <dd>
                    {p[key] ? (
                      <a
                        href={
                          key === 'phone'
                            ? `tel:${p[key].replace(/[^+0-9]/g, '')}`
                            : key === 'email'
                              ? `mailto:${p[key]}`
                              : safeLink(p[key])
                                ? p[key]
                                : safeLink(`https://${p[key]}`)
                                  ? `https://${p[key]}`
                                  : undefined
                        }
                        target={key === 'email' || key === 'phone' ? undefined : '_blank'}
                        rel="noopener noreferrer"
                      >
                        {p[key]}
                      </a>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {company.admin && (
              <>
                <h3>Quick actions</h3>
                <div className="company-quick-actions">
                  <Button className="secondary" onClick={addDepartment}>
                    <CompanyIcon name="plus" />
                    Add department
                  </Button>
                  <a className="button secondary" href={`/w/${data.workspace.slug}/team/add`}>
                    <img src="/company/useradd.svg" width="14" height="14" alt="" />
                    Add members
                  </a>
                  <Button className="secondary" onClick={roster}>
                    <img src="/company/export.svg" width="14" height="14" alt="" />
                    Export org roster (.csv)
                  </Button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
      {editing && (
        <ProfileForm
          company={company}
          section={editing}
          data={data}
          busy={busy}
          mutate={mutate}
          close={() => setEditing(null)}
        />
      )}
      {department && (
        <CompanyDialog
          title={
            deleting
              ? 'Delete department'
              : company.departments.some((d) => d.id === department.id)
                ? 'Edit department'
                : 'Add department'
          }
          description={
            deleting
              ? 'Move members to another department, or leave them unassigned. Restricted policies keep their access restrictions.'
              : 'Add the departments in your company.'
          }
          onClose={() => {
            setDepartment(null)
            setError('')
          }}
          busy={busy}
          footer={
            <>
              <Button
                className="secondary"
                onClick={() => {
                  setDepartment(null)
                  setError('')
                }}
              >
                Cancel
              </Button>
              {!deleting && company.departments.some((d) => d.id === department.id) && (
                <Button className="secondary danger" onClick={() => setDeleting(true)}>
                  Delete
                </Button>
              )}
              <Button
                busy={busy}
                className={deleting ? 'destructive' : ''}
                onClick={() =>
                  void mutate('department', department, deleting, replacement)
                    .then(() => {
                      setDepartment(null)
                      setError('')
                    })
                    .catch((e) => setError(messageOf(e)))
                }
              >
                {deleting ? 'Delete department' : 'Save department'}
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          {deleting ? (
            <label className="field">
              Move members to
              <select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
                <option value="">Unassigned</option>
                {company.departments
                  .filter((d) => d.id !== department.id)
                  .map((d) => (
                    <option key={d.id}>{d.name}</option>
                  ))}
              </select>
            </label>
          ) : (
            <div className="form-stack">
              <Field
                label="Department Name"
                required
                value={department.name}
                onChange={(e) => setDepartment({ ...department, name: e.target.value })}
              />
              <label className="field">
                Description
                <textarea
                  value={department.description}
                  maxLength={500}
                  onChange={(e) => setDepartment({ ...department, description: e.target.value })}
                />
              </label>
              <label className="field">
                Manager
                <select
                  value={department.managerId}
                  onChange={(e) => setDepartment({ ...department, managerId: e.target.value })}
                >
                  <option value="">Select manager of this department</option>
                  {company.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </CompanyDialog>
      )}
    </>
  )
}
