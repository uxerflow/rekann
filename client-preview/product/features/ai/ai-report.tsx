import { useState } from 'react'
import type { AiReport as Report } from '../../shared/ai'
import { ScrollArea } from '../../components/scroll-area'

export function AiReport({ report }: { report: Report }) {
  const [view, setView] = useState<'chart' | 'table'>(report.bars?.length ? 'chart' : 'table')
  const total = report.bars?.reduce((sum, bar) => sum + bar.value, 0) ?? 0
  return (
    <div className="ai-report">
      {!!report.metrics?.length && (
        <div className="ai-metrics">
          {report.metrics.map((metric) => (
            <div key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
              <small>{metric.detail}</small>
            </div>
          ))}
        </div>
      )}
      <section className="ai-report-card" aria-label={report.title}>
        <header>
          <h3>{report.title}</h3>
          {!!report.bars?.length && (
            <div className="ai-report-views" aria-label="Result view">
              <button aria-pressed={view === 'chart'} onClick={() => setView('chart')}>
                Chart
              </button>
              <button aria-pressed={view === 'table'} onClick={() => setView('table')}>
                Table
              </button>
            </div>
          )}
        </header>
        {view === 'chart' && !!report.bars?.length ? (
          <div className="ai-report-bars">
            {report.bars.map((bar) => (
              <div key={bar.label}>
                <div>
                  <span>{bar.label}</span>
                  <span>
                    {total ? Math.round((bar.value / total) * 100) : 0}% · {bar.value}
                  </span>
                </div>
                <div className="ai-report-track">
                  <span style={{ width: `${total ? (bar.value / total) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : report.rows.length ? (
          <ScrollArea className="ai-report-table-scroll" horizontal>
            <table>
              <thead>
                <tr>
                  {report.columns.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, i) => (
                      <td key={i}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        ) : (
          <p className="ai-report-empty">No matching records</p>
        )}
        <footer>
          {report.caption}
          {view === 'table' && report.count > report.rows.length && (
            <span>
              {' '}
              · Showing {report.rows.length} of {report.count}
            </span>
          )}
        </footer>
      </section>
    </div>
  )
}
