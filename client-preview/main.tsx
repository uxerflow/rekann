import { createRoot } from 'react-dom/client'
import {
  createRouter,
  createRootRoute,
  createRoute,
  RouterProvider,
  useLocation,
} from '@tanstack/react-router'
import { DashboardShell } from './product/features/workspace/dashboard-shell'
import { PeopleScreen, PolicyPreview } from './people-screens'
import { LeavesScreen } from './product/features/leaves/leaves-screen'
import { AttendancePage } from './product/features/attendance/attendance-screen'
import { ShowcaseScreen } from './showcase'
import { viewer, workspaceData } from './people'
import { useSampleTransport } from './transport'
import { Overview } from './overview'
import './product/styles.css'
import './preview.css'

const base = '/w/acme'
const sections = ['ai', 'team', 'company', 'attendance', 'leaves', 'documents']
function Screen() {
  const pathname = useLocation({ select: (l) => l.pathname }).replace(/\/$/, '')
  const path =
    pathname === '' || pathname === base
      ? 'overview'
      : pathname.startsWith(base + '/')
        ? pathname.slice(base.length + 1)
        : 'missing'
  const detail = /^team\/records\/(p\d+)$/.exec(path)
  if (detail) return <PeopleScreen view="team" employeeId={detail[1]} />
  const policy = /^company\/policies\/([\w-]+)$/.exec(path)
  if (policy) return <PolicyPreview id={policy[1]} />
  if (path === 'attendance') return <AttendancePage data={workspaceData} viewer={viewer} />
  const available = path === 'overview' || sections.includes(path)
  return (
    <DashboardShell
      data={workspaceData}
      viewer={viewer}
      view={path}
      onUnavailable={() => {}}
      title={available ? undefined : 'Page unavailable'}
    >
      {path === 'overview' ? (
        <Overview />
      ) : path === 'company' || path === 'team' ? (
        <PeopleScreen key={path} view={path} />
      ) : path === 'leaves' ? (
        <LeavesScreen workspaceId={workspaceData.workspace.id} admin readOnly />
      ) : path === 'documents' || path === 'ai' ? (
        <ShowcaseScreen key={path} view={path} />
      ) : (
        <section className="preview-missing">
          <h1>This page isn’t in the preview</h1>
          <a href="/">Return to dashboard</a>
        </section>
      )}
    </DashboardShell>
  )
}
const root = createRootRoute()
const home = createRoute({ getParentRoute: () => root, path: '/', component: Screen })
const workspace = createRoute({ getParentRoute: () => root, path: '/$', component: Screen })
const router = createRouter({ routeTree: root.addChildren([home, workspace]) })
useSampleTransport()
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />)
