import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from '@tanstack/react-router'
import { Avatar, Button, Field, ImagePicker, Notice, mediaUrl } from '../../components/ui'
import { SelectField } from '../../components/select-field'
import { ScrollArea } from '../../components/scroll-area'
import { countries } from '../../shared/countries'
import { timeZones } from '../../shared/time-zones'
import { companyProfileInput, type CompanyProfile } from '../../shared/company'
import type { CompanyData } from '../../server/company'
import type { WorkspaceDetails } from '../../server/workspaces'
import { api, messageOf } from '../../lib/api'
import type { CompanyMutation } from './company-screen'
import { CompanyDialog, CompanyIcon } from './company-ui'
const industries = [
  'Agency & consulting',
  'Design studio',
  'Education',
  'Finance',
  'Healthcare',
  'Hospitality',
  'Manufacturing',
  'Nonprofit',
  'Retail',
  'Technology',
  'Other',
]
const socials = ['instagram', 'x', 'threads', 'facebook'] as const
export function ProfileForm({
  company,
  section,
  data,
  busy,
  mutate,
  close,
}: {
  company: CompanyData
  section: string
  data: WorkspaceDetails
  busy: boolean
  mutate: CompanyMutation
  close: () => void
}) {
  const router = useRouter(),
    [draft, setDraft] = useState(company.profile),
    [step, setStep] = useState(section === 'address' ? 1 : section === 'contact' ? 2 : 0),
    [photo, setPhoto] = useState(''),
    [error, setError] = useState(''),
    [saving, setSaving] = useState(false),
    [leave, setLeave] = useState(false),
    [socialRows, setSocialRows] = useState<string[]>(socials.filter((k) => company.profile[k]))
  const full = section === 'profile',
    dirty = JSON.stringify(draft) !== JSON.stringify(company.profile) || !!photo,
    content = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => {
    if (full) {
      const before = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = before
      }
    }
  }, [full])
  function exit() {
    if (dirty) setLeave(true)
    else close()
  }
  function patch(key: keyof CompanyProfile, value: string) {
    setDraft((d) => ({ ...d, [key]: value }))
  }
  function field(key: keyof CompanyProfile, label: string, required = false) {
    return (
      <Field
        key={key}
        label={label}
        required={required}
        value={draft[key]}
        onChange={(e) => patch(key, e.target.value)}
        type={key === 'email' ? 'email' : 'text'}
        maxLength={key === 'founded' ? 4 : undefined}
      />
    )
  }
  function select(
    key: keyof CompanyProfile,
    label: string,
    options: readonly string[],
    required = false,
  ) {
    return (
      <SelectField
        key={key}
        label={label}
        placeholder={`Select ${label.toLowerCase()}`}
        options={options}
        value={draft[key]}
        onChange={(v) => patch(key, v)}
        searchable
        required={required}
      />
    )
  }
  async function save() {
    const parsed = companyProfileInput.safeParse(draft)
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    setSaving(true)
    setError('')
    try {
      await mutate('profile', parsed.data)
      if (photo) await api('media', { workspaceId: data.workspace.id, kind: 'logo', data: photo })
      await router.invalidate()
      close()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setSaving(false)
    }
  }
  const buttons = (
    <>
      <Button
        className="secondary"
        disabled={saving || busy}
        onClick={() => (step && full ? setStep(step - 1) : exit())}
      >
        {step && full ? 'Back' : 'Cancel'}
      </Button>
      <Button type="submit" busy={saving || busy}>
        {full && step < 2 ? 'Continue' : 'Save changes'}
      </Button>
    </>
  )
  const form = (
    <form
      ref={content}
      onSubmit={(e) => {
        e.preventDefault()
        if (full && step < 2) {
          setStep(step + 1)
          content.current?.scrollIntoView({ block: 'start' })
          return
        }
        void save()
      }}
    >
      <Notice>{error}</Notice>
      <div className={`form-stack company-profile-fields step-${step}`}>
        {step === 0 && (
          <>
            {full && (
              <ImagePicker
                label="Company logo"
                value={photo || mediaUrl(data.workspace.logoKey) || ''}
                onChange={setPhoto}
              />
            )}{' '}
            {field('name', 'Company name', true)}
            {full &&
              (['description', 'vision', 'mission'] as const).map((k) => (
                <label className="field company-profile-description" key={k}>
                  Company {k}
                  <textarea
                    rows={3}
                    value={draft[k]}
                    maxLength={k === 'description' ? 2000 : 3000}
                    onChange={(e) => patch(k, e.target.value)}
                  />
                  <small>
                    {draft[k].length}/{k === 'description' ? 2000 : 3000}
                  </small>
                </label>
              ))}
            {select('country', 'Location', countries)}
            {select('industry', 'Industry', industries)}
            {field('founded', 'Founded')}
            {select('companySize', 'Company Size', [
              '1–10 members',
              '10–25 members',
              '26–50 members',
              '51–100 members',
              '101–250 members',
              '251–500 members',
              '500+ members',
            ])}
            {select('timeZone', 'Timezone', timeZones, true)}
            {select('currency', 'Primary currency', [
              'IDR',
              'USD',
              'SGD',
              'MYR',
              'EUR',
              'GBP',
              'AUD',
              'JPY',
              'INR',
            ])}
          </>
        )}
        {step === 1 && (
          <>
            {field('address', 'Address')}
            <div className="company-profile-pair">
              {field('city', 'City')}
              {field('province', 'Province / State')}
            </div>
            <div className="company-profile-pair">
              {field('zipCode', 'Zip Code')}
              {select('addressCountry', 'Country', countries)}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            {field('email', 'Company email')}
            {field('phone', 'Company phone')}
            {field('website', 'Website')}
            <h3>Social links</h3>
            <div className="company-social-links">
              {socialRows.map((key, i) => (
                <div className="company-social-row" key={i}>
                  <SelectField
                    label="Social media"
                    placeholder="Social media"
                    value={key}
                    options={socials.filter((k) => k === key || !socialRows.includes(k))}
                    required={false}
                    onChange={(value) => {
                      const previous = draft[key as keyof CompanyProfile]
                      patch(key as keyof CompanyProfile, '')
                      patch(value as keyof CompanyProfile, previous)
                      setSocialRows((rows) => rows.map((k, index) => (index === i ? value : k)))
                    }}
                  />
                  <Field
                    label="Link"
                    placeholder="e.g. social.com/company-name"
                    value={draft[key as keyof CompanyProfile]}
                    onChange={(e) => patch(key as keyof CompanyProfile, e.target.value)}
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${key} link`}
                    onClick={() => {
                      patch(key as keyof CompanyProfile, '')
                      setSocialRows((rows) => rows.filter((_, index) => index !== i))
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
              <Button
                className="secondary"
                disabled={socialRows.length === 4}
                onClick={() =>
                  setSocialRows((rows) => [...rows, socials.find((k) => !rows.includes(k))!])
                }
              >
                <CompanyIcon name="plus" />
                Add social link
              </Button>
            </div>
          </>
        )}
      </div>
      <footer className="company-profile-footer">{buttons}</footer>
    </form>
  )
  const discard = leave && (
    <CompanyDialog
      title="Discard changes?"
      children={null}
      description="Your company profile changes have not been saved."
      onClose={() => setLeave(false)}
      footer={
        <>
          <Button className="secondary" onClick={() => setLeave(false)}>
            Keep editing
          </Button>
          <Button className="destructive" onClick={close}>
            Discard changes
          </Button>
        </>
      }
    />
  )
  if (!full)
    return (
      <>
        <CompanyDialog
          title={
            step === 0
              ? 'Company Information'
              : step === 1
                ? 'Address Information'
                : 'Company contact'
          }
          onClose={exit}
          busy={saving || busy}
        >
          {form}
        </CompanyDialog>
        {discard}
      </>
    )
  return createPortal(
    <div className="company-profile-page">
      <header>
        <button className="text-button" onClick={exit}>
          <CompanyIcon name="right" />
          Edit company profile
        </button>
        <span>
          <Avatar name={data.employee.firstName} />
          {data.employee.firstName}
        </span>
      </header>
      <ScrollArea gutter={false}>
        <main>
          <ol className="company-profile-stepper">
            {['Details', 'Address', 'Contact'].map((label, i) => (
              <li key={label} aria-current={step === i ? 'step' : undefined}>
                <span>{i + 1}</span>
                {label}
                {i < 2 && <CompanyIcon name="right" />}
              </li>
            ))}
          </ol>
          <h1>
            {
              [
                'Company details',
                'Where is your company located?',
                'How can people reach your company?',
              ][step]
            }
          </h1>
          <p>
            {
              [
                'Add a few more details about your company. You can update these anytime.',
                'This will be used as your primary company address.',
                'Add your company’s public contact information.',
              ][step]
            }
          </p>
          {form}
        </main>
      </ScrollArea>
      {discard}
    </div>,
    document.body,
  )
}
