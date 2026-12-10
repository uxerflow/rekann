import './content-skeleton.css'

/** Reserve the final layout while independent data and code requests are pending. */
export function ContentSkeleton({
  label,
  layout = 'table',
}: {
  label: string
  layout?: 'company' | 'profile' | 'table' | 'editor'
}) {
  return (
    <div
      className={`content-skeleton content-skeleton-${layout}`}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      <span className="sr-only">{label}</span>
      <div className="content-skeleton-main" aria-hidden="true">
        {(layout === 'company' || layout === 'profile') && (
          <span className="skeleton-block skeleton-avatar" />
        )}
        <span className="skeleton-block skeleton-heading" />
        <span className="skeleton-block skeleton-description" />
        <div className="content-skeleton-rows">
          {Array.from({ length: layout === 'company' ? 4 : 6 }, (_, i) => (
            <div className="content-skeleton-row" key={i}>
              <span className="skeleton-block" />
              <span className="skeleton-block" />
              <span className="skeleton-block" />
            </div>
          ))}
        </div>
      </div>
      {layout !== 'table' && (
        <aside aria-hidden="true">
          <span className="skeleton-block skeleton-heading" />
          {Array.from({ length: 5 }, (_, i) => (
            <span className="skeleton-block" key={i} />
          ))}
        </aside>
      )}
    </div>
  )
}
