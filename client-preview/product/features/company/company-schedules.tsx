import { useState } from 'react'
import type { CompanyData } from '../../server/company'
import type { WorkSchedule } from '../../shared/company'
import { scheduleInput } from '../../shared/company'
import { Avatar, Button, Field, Notice } from '../../components/ui'
import { messageOf } from '../../lib/api'
import type { CompanyMutation } from './company-screen'
import { CompanyDialog, CompanyIcon, EmptyCompany } from './company-ui'
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export function CompanySchedules({
  company,
  mutate,
  busy,
}: {
  company: CompanyData
  mutate: CompanyMutation
  busy: boolean
}) {
  const [draft, setDraft] = useState<WorkSchedule | null>(null),
    [remove, setRemove] = useState<WorkSchedule | null>(null),
    [replacement, setReplacement] = useState(''),
    [error, setError] = useState('')
  function create() {
    setDraft({
      id: crypto.randomUUID(),
      name: '',
      timeZone: company.profile.timeZone,
      isDefault: company.schedules.length === 0,
      days: [1, 2, 3, 4, 5, 6, 0].map((day) => ({
        day,
        enabled: day > 0 && day < 6,
        start: '09:00',
        end: '17:00',
        breakType: 'None',
        breakStart: '12:00',
        breakEnd: '13:00',
        breakMinutes: 60,
        lateMinutes: 0,
      })),
    })
  }
  function patchDay(day: number, patch: Partial<WorkSchedule['days'][number]>) {
    if (draft)
      setDraft({ ...draft, days: draft.days.map((d) => (d.day === day ? { ...d, ...patch } : d)) })
  }
  async function save() {
    if (!draft) return
    const valid = scheduleInput.safeParse(draft)
    if (!valid.success) {
      setError(valid.error.issues[0].message)
      return
    }
    try {
      await mutate('schedule', valid.data)
      setDraft(null)
      setError('')
    } catch (e) {
      setError(messageOf(e))
    }
  }
  return (
    <>
      {!draft && (
        <div className="company-tab-actions">
          {company.admin && (
            <Button onClick={create}>
              <CompanyIcon name="plus" />
              Add Schedule
            </Button>
          )}
        </div>
      )}
      <div className="company-page">
        <header className="company-page-heading">
          <h1>
            {draft
              ? company.schedules.some((s) => s.id === draft.id)
                ? 'Edit schedule'
                : 'Add schedule'
              : 'Working hours'}
          </h1>
          <p>
            {draft
              ? 'Set a shared weekly schedule. Assign it when adding a member.'
              : 'Manage work schedules, breaks, and attendance tolerance for your company.'}
          </p>
        </header>
        <Notice>{error}</Notice>
        {draft ? (
          <>
            <div className="company-schedule-fields">
              <Field
                label="Schedule name"
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
              <Field
                label="Timezone"
                required
                value={draft.timeZone}
                onChange={(e) => setDraft({ ...draft, timeZone: e.target.value })}
              />
            </div>
            <div className="company-table-scroll">
              <table className="company-schedule-table">
                <thead>
                  <tr>
                    {[
                      'Day',
                      'Clock In',
                      'Clock Out',
                      'Break',
                      'Break times',
                      'Late tolerance',
                      '',
                    ].map((h, i) => (
                      <th key={i}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {draft.days.map((d) => (
                    <tr key={d.day}>
                      <td>
                        <label>
                          <input
                            type="checkbox"
                            checked={d.enabled}
                            onChange={(e) => patchDay(d.day, { enabled: e.target.checked })}
                          />
                          {weekdays[d.day]}
                        </label>
                      </td>
                      {d.enabled ? (
                        <>
                          <td>
                            <input
                              aria-label={`${weekdays[d.day]} clock in`}
                              type="time"
                              value={d.start}
                              onChange={(e) => patchDay(d.day, { start: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              aria-label={`${weekdays[d.day]} clock out`}
                              type="time"
                              value={d.end}
                              onChange={(e) => patchDay(d.day, { end: e.target.value })}
                            />
                          </td>
                          <td>
                            <select
                              aria-label={`${weekdays[d.day]} break`}
                              value={d.breakType}
                              onChange={(e) =>
                                patchDay(d.day, { breakType: e.target.value as typeof d.breakType })
                              }
                            >
                              {['None', 'Fixed', 'Flexible'].map((t) => (
                                <option key={t}>{t}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            {d.breakType === 'Fixed' ? (
                              <div className="company-break-times">
                                <input
                                  aria-label={`${weekdays[d.day]} break start`}
                                  type="time"
                                  value={d.breakStart}
                                  onChange={(e) => patchDay(d.day, { breakStart: e.target.value })}
                                />
                                <input
                                  aria-label={`${weekdays[d.day]} break end`}
                                  type="time"
                                  value={d.breakEnd}
                                  onChange={(e) => patchDay(d.day, { breakEnd: e.target.value })}
                                />
                              </div>
                            ) : d.breakType === 'Flexible' ? (
                              <label>
                                <input
                                  aria-label={`${weekdays[d.day]} break minutes`}
                                  type="number"
                                  min={0}
                                  max={240}
                                  value={d.breakMinutes}
                                  onChange={(e) =>
                                    patchDay(d.day, { breakMinutes: Number(e.target.value) })
                                  }
                                />{' '}
                                min
                              </label>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>
                            <label>
                              <input
                                type="number"
                                min={0}
                                max={120}
                                aria-label={`${weekdays[d.day]} late tolerance`}
                                value={d.lateMinutes}
                                onChange={(e) =>
                                  patchDay(d.day, { lateMinutes: Number(e.target.value) })
                                }
                              />{' '}
                              min
                            </label>
                          </td>
                          <td>
                            <Button
                              className="secondary"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  days: draft.days.map((other) =>
                                    other.enabled ? { ...d, day: other.day } : other,
                                  ),
                                })
                              }
                            >
                              Copy
                            </Button>
                          </td>
                        </>
                      ) : (
                        <td colSpan={6} className="hint">
                          Non-working day
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <label className="company-checkbox">
              <input
                type="checkbox"
                checked={draft.isDefault}
                onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })}
              />
              Set as default schedule
            </label>
            <footer className="company-form-footer">
              <p>
                Changes stay in this form until you save. Historical attendance is never
                recalculated.
              </p>
              <Button className="secondary" disabled={busy} onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button busy={busy} onClick={() => void save()}>
                Save Schedule
              </Button>
            </footer>
          </>
        ) : !company.schedules.length ? (
          <EmptyCompany
            title="No schedules yet"
            description="Create a schedule with working days, hours, breaks and late tolerance. Members choose from these schedules during Add Member."
          >
            {company.admin && <Button onClick={create}>Add schedule</Button>}
          </EmptyCompany>
        ) : (
          <div className="company-schedule-grid">
            {company.schedules.map((s) => (
              <section className="company-schedule-card" key={s.id}>
                <header>
                  <div className="company-schedule-name">
                    <Avatar name={s.name} />
                    <div>
                      <h2>
                        {s.name}
                        {s.isDefault && <span className="company-badge">Default</span>}
                      </h2>
                      <small>
                        {company.people.filter((p) => p.workSchedule === s.name).length}{' '}
                        members{' '}
                      </small>
                    </div>
                  </div>
                  {company.admin && (
                    <details className="company-menu">
                      <summary aria-label={`Actions for ${s.name}`}>
                        <CompanyIcon name="more" />
                      </summary>
                      <div>
                        <button onClick={() => setDraft(s)}>Edit</button>
                        <button
                          onClick={() =>
                            setDraft({
                              ...s,
                              id: crypto.randomUUID(),
                              name: `${s.name} copy`,
                              isDefault: false,
                            })
                          }
                        >
                          Duplicate
                        </button>
                        <button className="danger" onClick={() => setRemove(s)}>
                          Delete schedule
                        </button>
                      </div>
                    </details>
                  )}
                </header>
                <div className="company-schedule-summary">
                  {groupDays(s).map((group, i) => (
                    <div className="company-schedule-summary-row" key={i}>
                      <span>
                        <CompanyIcon name="calendar" />
                        {group.names}
                      </span>
                      <span>
                        <CompanyIcon name="hours" />
                        {group.day.start} → {group.day.end}
                      </span>
                      <span>
                        <CompanyIcon name="break" />
                        {group.day.breakType === 'None'
                          ? 'No break'
                          : group.day.breakType === 'Fixed'
                            ? `Fixed break (${group.day.breakStart} → ${group.day.breakEnd})`
                            : `Flexible break (${group.day.breakMinutes} minutes)`}
                      </span>
                      <span>
                        <CompanyIcon name="timezone" />
                        {s.timeZone}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
      {remove && (
        <CompanyDialog
          title="Delete schedule"
          description="Choose a replacement schedule for affected members, or leave them unassigned."
          onClose={() => setRemove(null)}
          footer={
            <>
              <Button className="secondary" onClick={() => setRemove(null)}>
                Cancel
              </Button>
              <Button
                className="destructive"
                busy={busy}
                onClick={() =>
                  void mutate('schedule', remove, true, replacement)
                    .then(() => {
                      setRemove(null)
                      setError('')
                    })
                    .catch((e) => setError(messageOf(e)))
                }
              >
                Delete schedule
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          <label className="field">
            Replacement schedule
            <select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
              <option value="">Unassigned</option>
              {company.schedules
                .filter((s) => s.id !== remove.id)
                .map((s) => (
                  <option key={s.id}>{s.name}</option>
                ))}
            </select>
          </label>
        </CompanyDialog>
      )}
    </>
  )
}

function groupDays(schedule: WorkSchedule) {
  const groups: { day: WorkSchedule['days'][number]; days: number[] }[] = []
  for (const day of schedule.days.filter((d) => d.enabled)) {
    const match = groups.find(
      (g) => JSON.stringify({ ...g.day, day: 0 }) === JSON.stringify({ ...day, day: 0 }),
    )
    if (match) match.days.push(day.day)
    else groups.push({ day, days: [day.day] })
  }
  return groups.map((g) => ({
    ...g,
    names:
      g.days.length > 1 && g.days.every((d, i) => !i || d === (g.days[i - 1] + 1) % 7)
        ? `${weekdays[g.days[0]]} → ${weekdays[g.days.at(-1)!]}`
        : g.days.map((d) => weekdays[d]).join(', '),
  }))
}
