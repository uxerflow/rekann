import { useId, type ReactNode } from 'react'
import { DetailDialog } from '../team/detail-dialog'
import { ControlIcon } from '../../components/control-icon'
import '../team/employee-detail.css'
export { DetailDialog as CompanyDialog }
export function CompanyIcon({ name }: { name: string }) {
  if (name === 'calendar') return <ControlIcon name="calendar" />
  return <img src={`/company/${name}.svg`} width="16" height="16" alt="" />
}
export function Tip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return (
    <span className="company-tip" aria-describedby={id}>
      {children}
      <span id={id} role="tooltip">
        {label}
      </span>
    </span>
  )
}
export function EmptyCompany({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <div className="company-empty">
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  )
}
export function csvDownload(name: string, rows: string[][]) {
  const blob = new Blob(
    [
      '\uFEFF' +
        rows
          .map((r) =>
            r
              .map((v) => '"' + (/^[=+@\-\t\r]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"')
              .join(','),
          )
          .join('\r\n'),
    ],
    { type: 'text/csv;charset=utf-8' },
  )
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
