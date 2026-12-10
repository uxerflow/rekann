import { Link } from '@tanstack/react-router'
import { Avatar } from './product/components/ui'
import { Chart, Legend, QuickNotes } from './product/features/workspace/dashboard'
import { people, departments, workspaceData } from './people'
import { getOverview } from './operations'
export function Overview() {
  const summary = getOverview()
  const base = '/w/' + workspaceData.workspace.slug
  const now = new Date()
  const date = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Jakarta',
  }).format(now)
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Jakarta',
    }).format(now),
  )
  const counts = departments.map((d) => people.filter((p) => p.department === d.name).length)
  return (
    <div className="dashboard" data-state="filled">
      <div className="dashboard-heading">
        <h1>
          Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'},{' '}
          {workspaceData.employee.firstName}
        </h1>
        <p>{date} · Your team at Acme</p>
      </div>
      <div className="dashboard-metrics">
        {[
          ['Present today', summary.present, 'Employees checked in', 'present', 'attendance'],
          ['Pending approvals', summary.pending, 'Time-off requests', 'approvals', 'leaves'],
          [
            'Team members',
            people.length,
            'Across ' + departments.length + ' departments',
            'setup-employee',
            'team',
          ],
        ].map(([label, value, hint, icon, target]) => (
          <Link
            key={label}
            to={base + '/' + target}
            search={target === 'leaves' ? { tab: 'requests' } : {}}
            className="dashboard-metric"
          >
            <div>
              <h2>{label}</h2>
              <strong>{value}</strong>
              <p>{hint}</p>
            </div>
            <img width="96" height="90" alt="" src={'/dashboard/' + icon + '.svg'} />
          </Link>
        ))}
      </div>
      <div className="dashboard-middle">
        <section className="dashboard-card attention-card">
          <header>
            <h2>Needs your attention</h2>
            <Link to={base + '/leaves'} search={{ tab: 'requests' }}>
              See all
            </Link>
          </header>
          <div className="attention-list">
            {summary.requests.slice(0, 3).map((r, i) => (
              <div className="attention-row" key={i}>
                <img
                  className="attention-icon"
                  src="/dashboard/time-off.svg"
                  alt=""
                  width="36"
                  height="36"
                />
                <div>
                  <h3>{r.name}</h3>
                  <p>{r.description}</p>
                </div>
                <Link
                  className="dashboard-small-button"
                  to={base + '/leaves'}
                  search={{ tab: 'requests', request: r.id }}
                >
                  View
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
            <strong>{Math.round((summary.present / people.length) * 100)}%</strong>
          </header>
          <Chart
            values={[
              summary.present,
              summary.outToday,
              people.length - summary.present - summary.outToday,
            ]}
            colors={['#1da578', '#ff9228', '#008cff']}
          />
          <Legend
            labels={['Checked in', 'Time off', 'Other team members']}
            values={[
              summary.present,
              summary.outToday,
              people.length - summary.present - summary.outToday,
            ]}
            markers={['green', 'orange', 'blue']}
          />
        </section>
        <section className="dashboard-card detail-card">
          <header>
            <div>
              <h2>Who’s off today</h2>
              <strong>
                {summary.outToday} {summary.outToday === 1 ? 'employee' : 'employees'}
              </strong>
            </div>
          </header>
          {summary.away.length ? (
            <div className="off-list">
              {summary.away.map((a) => (
                <Link to={base + '/leaves'} key={a.name}>
                  <Avatar name={a.name} />
                  <span>
                    <b>{a.name}</b>
                    <small>{a.description}</small>
                  </span>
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
