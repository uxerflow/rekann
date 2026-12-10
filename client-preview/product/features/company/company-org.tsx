import { useRef, useState } from 'react'
import type { CompanyData } from '../../server/company'
import { Avatar, Button, Notice, mediaUrl } from '../../components/ui'
import { CompanyDialog, EmptyCompany } from './company-ui'
import { messageOf } from '../../lib/api'
export function CompanyOrg({ company }: { company: CompanyData }) {
  const [collapsed, setCollapsed] = useState<string[]>([]),
    [exporting, setExporting] = useState(false),
    [format, setFormat] = useState('PNG'),
    [scope, setScope] = useState('current'),
    [error, setError] = useState(''),
    [zoom, setZoom] = useState(1)
  const root = useRef<HTMLDivElement>(null)
  const people = company.people
  function descendants(id: string) {
    return people.filter((p) => p.reportingManagerId === id && p.id !== id)
  }
  const roots = people.filter(
    (p) => !people.some((m) => m.id === p.reportingManagerId) || p.reportingManagerId === p.id,
  )
  const seen = new Set<string>()
  function tree(person: (typeof people)[number], ancestors: Set<string>) {
    if (ancestors.has(person.id) || seen.has(person.id)) return null
    seen.add(person.id)
    if (collapsed.includes(person.id)) {
      const mark = (id: string) => {
        for (const child of descendants(id)) {
          if (!seen.has(child.id)) {
            seen.add(child.id)
            mark(child.id)
          }
        }
      }
      mark(person.id)
    }
    const next = new Set([...ancestors, person.id])
    const children = descendants(person.id)
    const Card = children.length ? 'button' : 'div'
    return (
      <li key={person.id}>
        <Card
          className="company-org-card"
          data-person={person.id}
          aria-expanded={children.length ? !collapsed.includes(person.id) : undefined}
          onClick={
            children.length
              ? () =>
                  setCollapsed((c) =>
                    c.includes(person.id) ? c.filter((id) => id !== person.id) : [...c, person.id],
                  )
              : undefined
          }
        >
          <Avatar
            name={`${person.firstName} ${person.lastName}`}
            image={mediaUrl(person.avatarKey)}
          />
          <strong>
            {person.firstName} {person.lastName}
          </strong>
          <small>{person.jobTitle || 'Team member'}</small>
          {person.department && <span>{person.department}</span>}
          {children.length > 0 && <b>{children.length}</b>}
        </Card>
        {children.length > 0 && !collapsed.includes(person.id) && (
          <ul>{children.map((c) => tree(c, next))}</ul>
        )}
      </li>
    )
  }
  async function doExport() {
    const previous = collapsed
    try {
      setError('')
      if (scope === 'all') setCollapsed([])
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      if (format === 'PDF') {
        setExporting(false)
        await new Promise((resolve) => setTimeout(resolve, 100))
        window.print()
        return
      }
      const node = root.current!
      const bounds = node.getBoundingClientRect()
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(bounds.width * 2)
      canvas.height = Math.ceil(bounds.height * 2)
      if (canvas.width * canvas.height > 32_000_000)
        throw new Error('This chart is too large for PNG. Export as PDF instead.')
      const ctx = canvas.getContext('2d')!
      ctx.scale(2, 2)
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, bounds.width, bounds.height)
      const cards = [
        ...node.querySelectorAll<HTMLElement>('[data-person],.company-org-root strong'),
      ]
      const positions = new Map(
        cards.map((card) => [card.dataset.person ?? 'company-root', card.getBoundingClientRect()]),
      )
      ctx.strokeStyle = '#e5e5e5'
      ctx.lineWidth = 1
      for (const p of people) {
        const r = positions.get(p.id),
          manager = positions.get(p.reportingManagerId) || positions.get('company-root')
        if (!r || !manager) continue
        ctx.beginPath()
        ctx.moveTo(manager.x - bounds.x + manager.width / 2, manager.bottom - bounds.y)
        const middle = (manager.bottom + r.y) / 2 - bounds.y
        ctx.lineTo(manager.x - bounds.x + manager.width / 2, middle)
        ctx.lineTo(r.x - bounds.x + r.width / 2, middle)
        ctx.lineTo(r.x - bounds.x + r.width / 2, r.y - bounds.y)
        ctx.stroke()
      }
      for (const card of cards) {
        const r = card.getBoundingClientRect(),
          x = r.x - bounds.x,
          y = r.y - bounds.y
        ctx.fillStyle = 'white'
        ctx.beginPath()
        ctx.roundRect(x, y, r.width, r.height, 16)
        ctx.fill()
        ctx.stroke()
        const avatar = card.querySelector<HTMLElement>('.avatar')
        if (avatar) {
          const box = avatar.getBoundingClientRect(),
            style = getComputedStyle(avatar)
          ctx.fillStyle = style.backgroundColor
          ctx.beginPath()
          ctx.roundRect(box.x - bounds.x, box.y - bounds.y, box.width, box.height, box.width / 2)
          ctx.fill()
          const image = avatar.querySelector('img')
          if (image?.complete && image.naturalWidth) {
            ctx.save()
            ctx.clip()
            ctx.drawImage(image, box.x - bounds.x, box.y - bounds.y, box.width, box.height)
            ctx.restore()
          }
        }
        const textElements = card.matches('strong')
          ? [card]
          : [...card.querySelectorAll<HTMLElement>('strong,small,span,b')].filter(
              (el) => !el.children.length,
            )
        for (const el of textElements) {
          const box = el.getBoundingClientRect(),
            style = getComputedStyle(el)
          if (el.parentElement === card && el.tagName === 'SPAN') {
            ctx.fillStyle = style.backgroundColor
            ctx.beginPath()
            ctx.roundRect(box.x - bounds.x, box.y - bounds.y, box.width, box.height, 6)
            ctx.fill()
          }
          ctx.fillStyle = style.color
          ctx.font = `${style.fontWeight} ${parseFloat(style.fontSize) * zoom}px Inter`
          ctx.textBaseline = 'middle'
          ctx.textAlign = 'center'
          ctx.fillText(
            el.innerText,
            box.x - bounds.x + box.width / 2,
            box.y - bounds.y + box.height / 2,
            box.width,
          )
        }
      }
      const url = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = url
      a.download = 'company-org-chart.png'
      a.click()
      setExporting(false)
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setCollapsed(previous)
    }
  }
  return (
    <>
      <div className="company-tab-actions">
        <Button className="secondary" onClick={() => setExporting(true)}>
          Export
        </Button>
      </div>
      <div className="company-org-tools">
        <Button
          className="secondary"
          onClick={() => setZoom(Math.max(0.5, zoom - 0.1))}
          aria-label="Zoom out"
        >
          −
        </Button>
        <span>{Math.round(zoom * 100)}%</span>
        <Button
          className="secondary"
          onClick={() => setZoom(Math.min(1.5, zoom + 0.1))}
          aria-label="Zoom in"
        >
          +
        </Button>
        <Button className="secondary" onClick={() => setCollapsed([])}>
          Expand all
        </Button>
      </div>
      {people.length ? (
        <div className="company-org-scroll">
          <div className="company-org" ref={root} style={{ zoom }}>
            <div className="company-org-root">
              <strong>{company.profile.name}</strong>
            </div>
            <ul>
              {roots.map((p) => tree(p, new Set()))}
              {people.filter((p) => !seen.has(p.id)).map((p) => tree(p, new Set()))}
            </ul>
          </div>
        </div>
      ) : (
        <EmptyCompany
          title="No team members yet"
          description="Your organization chart appears when you add your team."
        />
      )}
      {exporting && (
        <CompanyDialog
          title="Export org chart"
          onClose={() => setExporting(false)}
          footer={
            <>
              <Button className="secondary" onClick={() => setExporting(false)}>
                Cancel
              </Button>
              <Button onClick={() => void doExport()}>Export Org Chart</Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          <div className="form-stack">
            <label className="field">
              Format
              <select value={format} onChange={(e) => setFormat(e.target.value)}>
                <option>PNG</option>
                <option>PDF</option>
              </select>
            </label>
            <label className="company-checkbox">
              <input
                type="radio"
                checked={scope === 'current'}
                onChange={() => setScope('current')}
              />
              Current view
            </label>
            <p className="hint">Includes expanded branches.</p>
            <label className="company-checkbox">
              <input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} />
              Entire organization
            </label>
            <p className="hint">Includes all departments and members.</p>
          </div>
        </CompanyDialog>
      )}
    </>
  )
}
