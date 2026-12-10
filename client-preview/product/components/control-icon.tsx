// Native Figma exports at 16 px / 1.2 px, matching the shipped Company controls.
// Keep the natural dimensions: scaling a 24 px glyph down also thins its stroke.
export function ControlIcon({
  name,
}: {
  name: 'calendar' | 'department' | 'status' | 'search' | 'notification' | 'chevron-down'
}) {
  return (
    <img
      src={name === 'chevron-down' ? '/icons/chevron-down.svg' : `/icons/controls/${name}.svg`}
      width={16}
      height={16}
      alt=""
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    />
  )
}
