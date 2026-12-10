import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type ButtonHTMLAttributes,
} from 'react'
import { EyeOff, LoaderCircle, ImagePlus, X, CircleAlert } from 'lucide-react'
import './content-skeleton.css'
import { avatarColors } from '../shared/avatar-colors'
import { GradientPicker } from './gradient-picker'
import { ScrollArea } from './scroll-area'
import { avatarInitials, initialAvatar } from '../lib/initial-avatar'

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a href="/" aria-label="Rekann home" className="brand">
      <img
        src={compact ? '/brand/rekann-compact.svg' : '/brand/rekann.svg'}
        width={compact ? 90.5668 : 108.4801}
        height={compact ? 20 : 24}
        alt="Rekann"
      />
    </a>
  )
}
export function useHydrated() {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return ready
}
export function FormFields({ children, busy = false }: { children: ReactNode; busy?: boolean }) {
  const ready = useHydrated()
  return (
    <fieldset className="form-stack form-fields" disabled={!ready || busy}>
      {children}
    </fieldset>
  )
}
export function Button({
  busy,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  const ready = useHydrated()
  return (
    <button
      {...props}
      disabled={!ready || props.disabled || busy}
      className={`button ${className}`}
      aria-busy={busy || undefined}
    >
      {busy && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
      {children}
    </button>
  )
}
export function Notice({ children, success = false }: { children?: ReactNode; success?: boolean }) {
  return children ? (
    <div className={`notice ${success ? 'success' : ''}`} role={success ? 'status' : 'alert'}>
      <CircleAlert size={16} aria-hidden="true" />
      <span>{children}</span>
    </div>
  ) : null
}
export function Field({
  label,
  hint,
  compact = false,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; compact?: boolean }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id} className={compact ? 'sr-only' : undefined}>
        {label}
        {props.required && <span className="required"> *</span>}
      </label>
      <div className="input-wrap">
        {compact && <img src="/icons/mail.svg" alt="" className="input-icon" />}
        <input {...props} id={id} aria-describedby={hint ? `${id}-hint` : undefined} />
      </div>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
    </div>
  )
}
export function PasswordField({
  label = 'Password',
  hint,
  compact = false,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; compact?: boolean }) {
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  const [visited, setVisited] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const value = String(props.value ?? input.current?.value ?? '')
  const incomplete = visited && value.length > 0 && value.length < (props.minLength ?? 0)
  const showHint = !!hint && (focused || incomplete)
  const id = useId()
  return (
    <div
      className="field"
      onFocusCapture={() => {
        setFocused(true)
        setVisited(true)
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      <label htmlFor={id} className={compact ? 'sr-only' : undefined}>
        {label}
      </label>
      <div className="password-field">
        {compact && <img src="/icons/password.svg" alt="" className="input-icon" />}
        <input
          {...props}
          ref={input}
          id={id}
          type={visible ? 'text' : 'password'}
          aria-describedby={showHint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? (
            <EyeOff size={16} />
          ) : (
            <img src="/icons/eye.svg" width="16" height="16" alt="" />
          )}
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="hint" hidden={!showHint}>
          {hint}
        </p>
      )}
    </div>
  )
}
export function Loading({ text = 'Loading your workspace…' }: { text?: string }) {
  return (
    <main className="loading-page">
      <LoaderCircle className="spin" size={24} aria-hidden="true" />
      <p role="status">{text}</p>
    </main>
  )
}
export function Avatar({
  name,
  image,
  large = false,
  placeholder = false,
}: {
  name: string
  image?: string | null
  large?: boolean
  placeholder?: boolean
}) {
  const initials = placeholder ? null : (
    <span>{name.trim() ? avatarInitials(name) : <ImagePlus size={large ? 28 : 18} />}</span>
  )
  return (
    <div className={`avatar ${large ? 'large' : ''}`}>
      {image ? <AvatarPhoto key={image} src={image} fallback={initials} /> : initials}
    </div>
  )
}
function AvatarPhoto({ src, fallback }: { src: string; fallback: ReactNode }) {
  const image = useRef<HTMLImageElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const node = image.current!
    let active = true
    const failed = () => {
      if (active) setState('error')
    }
    const loaded = () => {
      void node.decode().then(() => {
        if (active) setState('ready')
      }, failed)
    }
    node.addEventListener('load', loaded)
    node.addEventListener('error', failed)
    if (node.complete) {
      if (node.naturalWidth) loaded()
      else failed()
    }
    return () => {
      active = false
      node.removeEventListener('load', loaded)
      node.removeEventListener('error', failed)
    }
  }, [src])
  return (
    <>
      {state === 'loading' && <span className="avatar-loading skeleton-block" aria-hidden="true" />}
      {state === 'error' && fallback}
      <img
        ref={image}
        src={src}
        alt=""
        decoding="async"
        className="avatar-image"
        data-state={state}
      />
    </>
  )
}
export function mediaUrl(key?: string | null) {
  if (
    import.meta.env.VITE_CLIENT_PREVIEW &&
    key &&
    (key === 'demo-brand/acme.svg' || /^demo-portraits\/p\d{2}\.webp$/.test(key))
  )
    return '/' + key
  return key ? `/api/app/media?key=${encodeURIComponent(key)}` : undefined
}
export function ImagePicker({
  label,
  value,
  onChange,
  avatarName,
  onColorChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  avatarName?: string
  onColorChange?: (index: number) => void
}) {
  const id = useId()
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const [avatarPickerOpened, setAvatarPickerOpened] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const initials = avatarInitials(avatarName || '')
  async function chooseGradient(src: string) {
    setAvatarBusy(true)
    try {
      const image = new Image()
      image.src = src
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 320
      // Oreo assets are circular. Enlarge and center-crop them so square
      // profile frames do not expose the SVG's white outer corners.
      const size = 480
      canvas.getContext('2d')!.drawImage(image, (320 - size) / 2, (320 - size) / 2, size, size)
      onChange(canvas.toDataURL('image/png'))
      setError('')
      dialog.current?.close()
    } catch {
      setError('Unable to load this avatar. Please try again.')
    } finally {
      setAvatarBusy(false)
    }
  }
  function chooseAvatar(index: number) {
    if (onColorChange) onColorChange(index)
    else onChange(initialAvatar(index, initials))
    dialog.current?.close()
  }
  async function read(file?: File) {
    if (!file) return
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5_000_000) {
      setError('Choose a PNG or JPEG image smaller than 5 MB.')
      return
    }
    try {
      const bitmap = await createImageBitmap(file)
      if (bitmap.width > 12_000 || bitmap.height > 12_000) {
        bitmap.close()
        throw new Error('Image dimensions are too large.')
      }
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 320
      const context = canvas.getContext('2d')!
      const side = Math.min(bitmap.width, bitmap.height)
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, 320, 320)
      context.drawImage(
        bitmap,
        (bitmap.width - side) / 2,
        (bitmap.height - side) / 2,
        side,
        side,
        0,
        0,
        320,
        320,
      )
      bitmap.close()
      onChange(canvas.toDataURL('image/jpeg', 0.85))
      setError('')
    } catch {
      setError('Unable to read this image. Please choose another file.')
    }
  }
  return (
    <div className="field">
      <label htmlFor={id} className="image-picker-label">
        {label}
      </label>
      <div className="image-picker">
        <Avatar name="" image={value} placeholder />
        <div>
          <p className="hint">100 × 100px recommended. PNG or JPG format.</p>
          <div className="image-picker-actions">
            {avatarName !== undefined && (
              <Button
                className="secondary small"
                type="button"
                onClick={() => {
                  setAvatarPickerOpened(true)
                  dialog.current?.showModal()
                }}
              >
                Choose avatar
              </Button>
            )}
            <label className="button secondary small file-button" htmlFor={id}>
              {label === 'Company logo' ? 'Upload logo' : 'Upload image'}
              <input
                id={id}
                type="file"
                accept="image/png,image/jpeg"
                onChange={(event) => void read(event.target.files?.[0])}
              />
            </label>
          </div>
        </div>
        {value && (
          <button
            className="icon-button clear-image"
            type="button"
            aria-label="Clear selected image"
            onClick={() => onChange('')}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <Notice>{error}</Notice>
      {avatarName !== undefined && (
        <dialog
          ref={dialog}
          className="avatar-dialog"
          aria-labelledby={`${id}-avatar-title`}
          onClick={(event) => {
            if (event.target === event.currentTarget) dialog.current?.close()
          }}
        >
          <ScrollArea className="avatar-dialog-scroll">
            <div className="avatar-dialog-header">
              <h2 id={`${id}-avatar-title`}>Choose an avatar</h2>
              <button
                type="button"
                className="icon-button"
                aria-label="Close avatar picker"
                onClick={() => dialog.current?.close()}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p className="hint">Choose a color or gradient for your profile.</p>
            {avatarPickerOpened && (
              <>
                <h3 className="avatar-section-title">Colors</h3>
                <div className="avatar-options">
                  {avatarColors.map((color, index) => (
                    <button
                      key={color.background}
                      type="button"
                      className="avatar-option"
                      style={{ background: color.background, color: color.foreground }}
                      disabled={avatarBusy}
                      aria-label={`Choose avatar ${index + 1}`}
                      onClick={() => chooseAvatar(index)}
                    >
                      {initials}
                    </button>
                  ))}
                </div>
                <GradientPicker
                  disabled={avatarBusy}
                  onChoose={(src) => void chooseGradient(src)}
                />
                <Notice>{error}</Notice>
              </>
            )}
          </ScrollArea>
        </dialog>
      )}
    </div>
  )
}

export function OtpInput({
  value,
  onChange,
  invalid = false,
}: {
  value: string
  onChange: (value: string) => void
  invalid?: boolean
}) {
  const [cursor, setCursor] = useState(value.length)
  return (
    <div className={`otp-control ${invalid ? 'invalid' : ''}`}>
      <div className="otp-slots" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} style={{ display: 'contents' }}>
            {index === 3 && <span className="otp-divider" />}
            <span className={`otp-slot ${index === Math.min(cursor, 5) ? 'current' : ''}`}>
              {value[index]}
            </span>
          </span>
        ))}
      </div>
      <input
        className="otp-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        minLength={6}
        required
        value={value}
        onChange={(event) => {
          const next = event.target.value.replace(/\D/g, '').slice(0, 6)
          onChange(next)
          setCursor(next.length)
        }}
        onSelect={(event) => setCursor(event.currentTarget.selectionStart ?? value.length)}
        autoFocus
        aria-label="6-digit verification code"
        aria-invalid={invalid || undefined}
      />
    </div>
  )
}
