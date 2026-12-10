import { useState } from 'react'
export function AccessPicker({
  departments,
  value,
  onChange,
}: {
  departments: string[]
  value: string[]
  onChange: (v: string[]) => void
}) {
  const [specific, setSpecific] = useState(value.length > 0)
  return (
    <div className="policy-access">
      <h3>Who can read this policy?</h3>
      <label>
        <input
          type="radio"
          name="policy-access"
          checked={!specific}
          onChange={() => {
            setSpecific(false)
            onChange([])
          }}
        />
        <span>
          All members<small>Everyone in your company can read this policy.</small>
        </span>
      </label>
      <label>
        <input
          type="radio"
          name="policy-access"
          checked={specific}
          disabled={!departments.length}
          onChange={() => {
            setSpecific(true)
            onChange([departments[0]])
          }}
        />
        <span>
          Specific departments<small>Only members in the selected departments can read it.</small>
        </span>
      </label>
      {specific && (
        <div className="policy-access-departments">
          {departments.map((d) => (
            <label key={d}>
              <input
                type="checkbox"
                checked={value.includes(d)}
                disabled={value.length === 1 && value.includes(d)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...value, d] : value.filter((x) => x !== d))
                }
              />
              {d}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
