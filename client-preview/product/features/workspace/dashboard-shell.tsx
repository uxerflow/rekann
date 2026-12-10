import { Link } from '@tanstack/react-router'
import { ControlIcon } from '../../components/control-icon'
import { AiWorkspace } from '../ai/ai-workspace'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, LogOut } from 'lucide-react'
import type { Bootstrap, WorkspaceDetails } from '../../server/workspaces'
import { Avatar, Brand, mediaUrl, useHydrated } from '../../components/ui'
import { ScrollArea } from '../../components/scroll-area'
import { messageOf, signOut } from '../../lib/api'
import './dashboard.css'
import { DashboardAssistant } from './dashboard-assistant'

export function DashboardShell({
  data,
  viewer,
  view,
  children,
  onUnavailable,
  title,
  hideAssistant = false,
  backHref,
  backLabel = 'Back to directory',
}: {
  data: WorkspaceDetails
  viewer: Bootstrap
  view: string
  children: ReactNode
  onUnavailable: (name: string) => void
  title?: string
  hideAssistant?: boolean
  backHref?: string
  backLabel?: string
}) {
  const preview = Boolean(import.meta.env.VITE_CLIENT_PREVIEW)
  const hydrated = useHydrated()
  const base = `/w/${data.workspace.slug}`
  const menu = useRef<HTMLDialogElement>(null)
  const assistant = useRef<HTMLDialogElement>(null)
  const [collapsed, setCollapsed] = useState(view === 'ai')
  useEffect(() => {
    setCollapsed(view === 'ai')
  }, [view])
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [assistantExpanded, setAssistantExpanded] = useState(false)
  const assistantTrigger = useRef<HTMLElement | null>(null)
  function openAssistant() {
    if (assistant.current?.open) {
      closeAssistant()
      return
    }
    setAssistantExpanded(false)
    assistantTrigger.current = document.activeElement as HTMLElement
    setAssistantOpen(true)
    if (window.matchMedia('(max-width: 1000px)').matches) assistant.current?.showModal()
    else assistant.current?.show()
  }
  function closeAssistant() {
    assistant.current?.close()
    setAssistantOpen(false)
    assistantTrigger.current?.focus()
  }
  useEffect(() => {
    if (!assistantOpen) return
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeAssistant()
    }
    // Keep the drawer non-modal on desktop and modal on narrow screens.
    const narrow = window.matchMedia('(max-width: 1000px)')
    const changeMode = () => {
      const dialog = assistant.current
      if (!dialog?.open) return
      dialog.close()
      if (narrow.matches) dialog.showModal()
      else dialog.show()
    }
    document.addEventListener('keydown', onEscape)
    narrow.addEventListener('change', changeMode)
    return () => {
      document.removeEventListener('keydown', onEscape)
      narrow.removeEventListener('change', changeMode)
    }
  }, [assistantOpen])
  useEffect(() => {
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('assistantPreview')) {
      openAssistant()
    }
  }, [])
  function nav() {
    return (
      <>
        <div className="dash-sidebar-brand">
          <a href="/" aria-label="Rekann home" className="brand">
            <img src="/dashboard/sidebar-brand.svg" width="93" height="32" alt="Rekann" />
          </a>
          <button
            className="icon-button desktop-collapse"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            disabled={!hydrated}
            onClick={() => setCollapsed((value) => !value)}
          >
            <img src="/dashboard/sidebar-collapse.svg" alt="" />
          </button>
        </div>
        <label className="dash-switcher">
          <Avatar name={data.workspace.name} image={mediaUrl(data.workspace.logoKey)} />
          <select
            disabled={preview}
            aria-label="Switch workspace"
            value={data.workspace.slug}
            onChange={(e) =>
              window.location.assign(
                e.target.value === '__new'
                  ? '/onboarding/company?newWorkspace=true'
                  : `/w/${e.target.value}`,
              )
            }
          >
            {viewer.workspaces.map((w) => (
              <option key={w.id} value={w.slug}>
                {w.name}
              </option>
            ))}
            {!preview && <option value="__new">Create a workspace</option>}
          </select>
        </label>
        <ScrollArea className="dash-nav-scroll" gutter={!(view === 'ai' && collapsed)}>
          <nav aria-label="Workspace navigation">
            {[
              {
                label: '',
                items: [
                  ['Dashboard', 'grid-view', base, 'overview'],
                  ['Rekann AI', 'rekann-assistant', `${base}/ai`, 'ai'],
                  ['Team directory', 'user-group-02', `${base}/team`, 'team'],
                  ['Company', 'building-06', `${base}/company`, 'company'],
                  ['Daily report', 'analytics-01', '', ''],
                ],
              },
              {
                label: 'TIME',
                items: [
                  ['Attendance', 'clock-01', `${base}/attendance`, 'attendance'],
                  [
                    'Time off',
                    'calendar-off',
                    data.permissions.admin ? `${base}/leaves` : '',
                    'leaves',
                  ],
                  ['Timesheet', 'clock-add', '', ''],
                ],
              },
              {
                label: 'MANAGE',
                items: [
                  ['Documents', 'folder-03', `${base}/documents`, 'documents'],
                  ['Salary', 'dollar-square', '', ''],
                ],
              },
              {
                label: 'MANAGEMENT',
                items: [
                  ['Attendance report', 'file-text', '', ''],
                  ['Review report', 'book-edit', '', ''],
                  ['Announcements', 'megaphone-03', '', ''],
                ],
              },
            ]
              .filter((group) => group.label !== 'MANAGEMENT' || data.permissions.admin)
              .map((group) => (
                <div className="dash-nav-group" key={group.label}>
                  {group.label && <p>{group.label}</p>}
                  <div className="dash-nav-items">
                    {group.items.map(([label, Icon, href, key]) => {
                      const icon = `/dashboard/${Icon}.svg`
                      return href && href !== 'assistant' ? (
                        <Link
                          key={String(label)}
                          title={String(label)}
                          aria-label={String(label)}
                          aria-current={view === key ? 'page' : undefined}
                          to={String(href)}
                          activeOptions={{ exact: true, includeSearch: false }}
                          onClick={() => menu.current?.close()}
                        >
                          <img src={icon} width="14" height="14" alt="" />
                          <span>{String(label)}</span>
                        </Link>
                      ) : (
                        <button
                          key={String(label)}
                          title={preview ? String(label) + ' · Unavailable in preview' : String(label)}
                          disabled={preview}
                          aria-label={String(label)}
                          onClick={() => {
                            menu.current?.close()
                            if (href === 'assistant') openAssistant()
                            else onUnavailable(String(label))
                          }}
                        >
                          <img src={icon} width="14" height="14" alt="" />
                          <span>{String(label)}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
          </nav>
        </ScrollArea>
        <div className="dash-sidebar-footer">
          <a href={preview ? undefined : `${base}/profile`}>
            <Avatar
              name={`${data.employee.firstName} ${data.employee.lastName}`}
              image={mediaUrl(data.employee.avatarKey)}
            />
            <span>{data.employee.firstName || viewer.user.name}</span>
          </a>
          <button
            className="icon-button"
            hidden={preview}
            aria-label="Sign out"
            disabled={!hydrated}
            onClick={() => void signOut().catch((e) => onUnavailable(messageOf(e)))}
          >
            <LogOut size={16} />
          </button>
          {preview && data.permissions.admin && (
            <button className="icon-button" disabled aria-label="Settings" title="Settings · Unavailable in preview">
              <img src="/dashboard/settings.svg" alt="" />
            </button>
          )}
          {!preview && (data.permissions.admin || data.permissions.invite || data.permissions.remove) && (
            <a className="icon-button" href={`${base}/access`} aria-label="Settings">
              <img src="/dashboard/settings.svg" alt="" />
            </a>
          )}
        </div>
      </>
    )
  }
  return (
    <div
      className={`dash-shell ${view === 'ai' ? 'dash-ai' : ''} ${collapsed ? 'dash-collapsed' : ''} ${assistantOpen ? 'dash-assistant-open' : ''}`}
    >
      <aside className="dash-sidebar">{nav()}</aside>
      <dialog
        ref={menu}
        className="dash-menu-dialog"
        aria-label="Workspace menu"
        onClick={(e) => {
          if (e.target === e.currentTarget) menu.current?.close()
        }}
      >
        <aside>
          {nav()}
          <button
            className="dash-mobile-close icon-button"
            aria-label="Close menu"
            onClick={() => menu.current?.close()}
          >
            <img src="/dashboard/close.svg" alt="" />
          </button>
        </aside>
      </dialog>
      <div className="dash-body">
        <header className="dash-topbar">
          <div className="dash-desktop-title">
            {collapsed && view !== 'ai' && (
              <button
                className="icon-button"
                aria-label="Expand sidebar"
                disabled={!hydrated}
                onClick={() => setCollapsed(false)}
              >
                <img src="/dashboard/sidebar-collapse.svg" alt="" />
              </button>
            )}
            <>
              {backHref ? (
                <a href={backHref} className="icon-button" aria-label={backLabel}>
                  <ArrowLeft size={14} />
                </a>
              ) : (
                <img
                  src={
                    view === 'ai'
                      ? '/dashboard/rekann-assistant.svg'
                      : view === 'company'
                        ? '/dashboard/building-06.svg'
                        : view === 'documents'
                          ? '/dashboard/folder-03.svg'
                          : view === 'leaves'
                            ? '/dashboard/calendar-off.svg'
                            : '/dashboard/header-grid.svg'
                  }
                  width="14"
                  height="14"
                  alt=""
                />
              )}
            </>
            <span>
              {title ??
                (view === 'company'
                  ? 'Company'
                  : view === 'documents'
                    ? 'Documents'
                    : view === 'leaves'
                      ? 'Time off'
                      : view === 'ai'
                        ? 'Rekann AI'
                        : view === 'overview'
                          ? 'Dashboard'
                          : view === 'team'
                            ? 'Team directory'
                            : 'Settings')}
            </span>
          </div>
          <button
            className="dash-mobile-only icon-button"
            aria-label="Open menu"
            disabled={!hydrated}
            onClick={() => menu.current?.showModal()}
          >
            <img src="/dashboard/menu.svg" alt="" />
          </button>
          <div className="dash-mobile-only">
            <Brand />
          </div>
          <div className="dash-top-actions">
            <span className="dash-timezone">
              <img src="/dashboard/header-time.svg" width="16" height="16" alt="" />
              <WorkspaceClock timeZone={data.workspace.timeZone} />
              <span>{data.workspace.timeZone.replaceAll('_', ' ')}</span>
            </span>
            <button
              className="icon-button dash-notifications"
              aria-label="Notifications"
              disabled={preview || !hydrated}
              onClick={() => onUnavailable('Notifications')}
            >
              <ControlIcon name="notification" />
            </button>
            {!hideAssistant && view !== 'ai' && (
              <button
                className="dash-assistant-trigger"
                aria-label="Open Assistant"
                aria-expanded={assistantOpen}
                aria-controls="workspace-assistant"
                disabled={!hydrated}
                onClick={() => openAssistant()}
              >
                <img src="/dashboard/assistant-logo.svg" alt="" />
                <span>Assistant</span>
              </button>
            )}
          </div>
        </header>
        <main
          className={
            view === 'attendance'
              ? 'attendance-main'
              : view === 'company'
                ? 'company-main'
                : view === 'documents'
                  ? 'documents-main'
                  : view === 'leaves'
                    ? 'leaves-main'
                    : view === 'overview'
                      ? 'dash-main'
                      : view === 'ai'
                        ? 'ai-main'
                        : view === 'team'
                          ? 'directory-main'
                          : 'workspace-main'
          }
        >
          {children}
        </main>
      </div>
      <dialog
        ref={assistant}
        id="workspace-assistant"
        className={`dash-assistant-dialog ${assistantExpanded ? 'assistant-expanded' : ''}`}
        aria-labelledby="assistant-title"
        onCancel={(event) => {
          event.preventDefault()
          closeAssistant()
        }}
      >
        {assistantOpen &&
          (import.meta.env.DEV && new URLSearchParams(location.search).has('assistantPreview') ? (
            <DashboardAssistant
              key={data.workspace.id}
              open={assistantOpen}
              expanded={assistantExpanded}
              onExpand={() => setAssistantExpanded(!assistantExpanded)}
              onClose={closeAssistant}
            />
          ) : (
            <AiWorkspace
              key={data.workspace.id}
              workspaceId={data.workspace.id}
              slug={data.workspace.slug}
              name={data.employee.firstName}
              compact
              sampleMode={preview}
              onClose={closeAssistant}
            />
          ))}
      </dialog>
    </div>
  )
}

export function WorkspaceClock({ timeZone }: { timeZone: string }) {
  const [time, setTime] = useState('—')
  useEffect(() => {
    const format = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    const update = () => setTime(format.format(new Date()))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [timeZone])
  return <time aria-label="Workspace local time">{time}</time>
}
