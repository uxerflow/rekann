import { Link } from '@tanstack/react-router'
import { Avatar, mediaUrl } from './product/components/ui'
import { Chart, DashboardMetrics, Legend, QuickNotes } from './product/features/workspace/dashboard'
import { people, departments, studioTimeZone, workspaceData } from './people'
import { getOverview } from './operations-data'
import './overview.css'
export function Overview() {
  const now = new Date()
  const summary = getOverview(now)
  const base = '/w/' + workspaceData.workspace.slug
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: studioTimeZone,
    }).format(now),
  )
  const counts = departments.map((d) => people.filter((p) => p.department === d.name).length)
  const attendance = [
    { label: 'On time', count: summary.onTime, color: '#1da578', marker: 'green' },
    { label: 'Late', count: summary.late, color: '#ff9228', marker: 'orange' },
    { label: 'Absent', count: summary.absent, color: '#ff5262', marker: 'red' },
  ]
  if (summary.notCheckedIn > 0)
    attendance.push({
      label: 'Awaiting check-in',
      count: summary.notCheckedIn,
      color: '#b8b8b8',
      marker: 'neutral',
    })
  const attendanceValues = attendance.map((item) => item.count)
  return (
    <div className="dashboard preview-overview" data-state="filled">
      <div className="dashboard-heading">
        <h1>
          Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'},{' '}
          {workspaceData.employee.firstName}
        </h1>
        <p>Here is your workforce overview and HR insights for today.</p>
      </div>
      <DashboardMetrics
        present={summary.present}
        pending={summary.pending}
        reports={summary.missingReports}
      />
      <div className="dashboard-middle">
        <section className="dashboard-card attention-card">
          <header>
            <h2>Needs your attention</h2>
            <Link to={base + '/leaves'} search={{ tab: 'requests' }}>
              See all <img src="/dashboard/see-all.svg" width="14" height="14" alt="" />
            </Link>
          </header>
          <div className="attention-list">
            {summary.requests.slice(0, 4).map((r) => (
              <div className="attention-row" key={r.id}>
                <img
                  className="attention-icon"
                  src="/dashboard/time-off.svg"
                  alt=""
                  width="36"
                  height="36"
                />
                <div>
                  <h3>{r.person.name}</h3>
                  <p>{r.description}</p>
                </div>
                <Link
                  className="dashboard-small-button"
                  to={base + '/leaves'}
                  search={{ tab: 'requests', request: r.id }}
                >
                  Review
                </Link>
              </div>
            ))}
          </div>
          {!summary.requests.length && (
            <div className="dashboard-empty">
              <h3>You’re all caught up</h3>
            </div>
          )}
        </section>
        <QuickNotes storageKey="rekann:client-preview:notes" />
      </div>
      <div className="dashboard-bottom">
        <section className="dashboard-card detail-card">
          <header>
            <h2>Today’s attendance</h2>
            <strong>
              {summary.scheduled
                ? `${Math.round((summary.present / summary.scheduled) * 100)}%`
                : '—'}
            </strong>
          </header>
          <Chart values={attendanceValues} colors={attendance.map((item) => item.color)} />
          {!summary.scheduled && <p className="attendance-caption">No one is scheduled today.</p>}
          <Legend
            labels={attendance.map((item) => item.label)}
            values={attendanceValues}
            markers={attendance.map((item) => item.marker)}
          />
          <footer>
            Last updated:{' '}
            <span>
              {new Intl.DateTimeFormat('en-GB', {
                timeZone: studioTimeZone,
                hour: '2-digit',
                minute: '2-digit',
                timeZoneName: 'short',
              }).format(now)}
            </span>
          </footer>
        </section>
        <section className="dashboard-card detail-card">
          <header>
            <div>
              <h2>Who’s off today</h2>
              <strong>
                {summary.outToday} {summary.outToday === 1 ? 'employee' : 'employees'}
              </strong>
            </div>
            <Link to={base + '/leaves'}>
              See all <img src="/dashboard/see-all.svg" width="14" height="14" alt="" />
            </Link>
          </header>
          {summary.away.length ? (
            <div className="off-list">
              {summary.away.map((a) => (
                <Link to={base + '/leaves'} search={{ request: a.id }} key={a.id}>
                  <Avatar name={a.person.name} image={mediaUrl(a.person.avatarKey)} />
                  <span>
                    <b>{a.person.name}</b>
                    <small>{a.description}</small>
                  </span>
                  <img src="/dashboard/row-chevron.svg" width="14" height="14" alt="" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="dashboard-empty">
              <h3>No one is off today</h3>
            </div>
          )}
        </section>
        <section className="dashboard-card detail-card">
          <header>
            <h2>Employees by department</h2>
            <strong>{people.length} employees</strong>
          </header>
          <Chart values={counts} colors={['#008cff', '#ff9228', '#1da578', '#705cff']} />
          <Legend
            labels={departments.map((d) => d.name)}
            values={counts}
            markers={['blue', 'orange', 'green', 'purple']}
          />
        </section>
      </div>
    </div>
  )
}
