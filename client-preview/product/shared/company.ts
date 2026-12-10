import { z } from 'zod'

const id = z.string().min(1).max(100)
const short = z.string().trim().max(160)
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const companyScope = z.object({ workspaceId: id })
export const departmentInput = z.object({
  id: z.uuid(),
  name: short.min(1),
  description: z.string().trim().max(500),
  managerId: z.string().max(100),
})
const timeZone = z.string().refine((v) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: v })
    return true
  } catch {
    return false
  }
}, 'Choose a valid time zone.')
const minute = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
export const scheduleDay = z
  .object({
    day: z.number().int().min(0).max(6),
    enabled: z.boolean(),
    start: clock,
    end: clock,
    breakType: z.enum(['None', 'Fixed', 'Flexible']),
    breakStart: clock,
    breakEnd: clock,
    breakMinutes: z.number().int().min(0).max(240),
    lateMinutes: z.number().int().min(0).max(120),
  })
  .superRefine((day, ctx) => {
    if (!day.enabled) return
    const start = minute(day.start),
      end = minute(day.end) + (day.end < day.start ? 1440 : 0)
    if (start === end)
      ctx.addIssue({ code: 'custom', message: 'Start and end time must differ.', path: ['end'] })
    if (day.breakType === 'Fixed') {
      const bs = minute(day.breakStart) + (day.breakStart < day.start ? 1440 : 0)
      const be = minute(day.breakEnd) + (day.breakEnd < day.start ? 1440 : 0)
      if (bs < start || be > end || bs >= be)
        ctx.addIssue({
          code: 'custom',
          message: 'The break must fit within working hours.',
          path: ['breakEnd'],
        })
    }
    if (day.breakType === 'Flexible' && day.breakMinutes >= end - start)
      ctx.addIssue({
        code: 'custom',
        message: 'The break must be shorter than the workday.',
        path: ['breakMinutes'],
      })
  })
export const scheduleInput = z
  .object({
    id: z.uuid(),
    name: short.min(1),
    timeZone,
    isDefault: z.boolean(),
    days: z.array(scheduleDay).length(7),
  })
  .refine(
    (v) => new Set(v.days.map((d) => d.day)).size === 7 && v.days.some((d) => d.enabled),
    'Choose at least one working day.',
  )
export const questionInput = z.object({
  id: z.uuid(),
  topic: short.min(1),
  question: z.string().trim().min(1).max(240),
  answer: z.string().trim().min(1).max(10000),
})
export const companyProfileInput = z.object({
  companySize: short.default(''),
  addressCountry: short.default(''),
  name: short.min(1),
  description: z.string().trim().max(2000),
  industry: short,
  country: short,
  timeZone: timeZone,
  vision: z.string().trim().max(3000),
  mission: z.string().trim().max(3000),
  founded: z.string().regex(/^$|^\d{4}$/),
  currency: z.string().max(3),
  address: z.string().trim().max(500),
  city: short,
  province: short,
  zipCode: z.string().max(20),
  phone: z.string().max(40),
  email: z.union([z.literal(''), z.email()]),
  website: z.string().max(2048),
  instagram: z.string().max(2048),
  x: z.string().max(2048),
  threads: z.string().max(2048),
  facebook: z.string().max(2048),
})
export type CompanyProfile = z.infer<typeof companyProfileInput>
export type Department = z.infer<typeof departmentInput>
export type WorkSchedule = z.infer<typeof scheduleInput>
export type GuideQuestion = z.infer<typeof questionInput>
export const emptyCompanyProfile: CompanyProfile = {
  companySize: '',
  addressCountry: '',
  name: '',
  description: '',
  industry: '',
  country: '',
  timeZone: 'UTC',
  vision: '',
  mission: '',
  founded: '',
  currency: '',
  address: '',
  city: '',
  province: '',
  zipCode: '',
  phone: '',
  email: '',
  website: '',
  instagram: '',
  x: '',
  threads: '',
  facebook: '',
}

export type RichNode = {
  type: string
  text?: string
  attrs?: Record<string, string | number | boolean | null>
  marks?: { type: string; attrs?: Record<string, string | number | boolean | null> }[]
  content?: RichNode[]
}
const kinds = new Set([
  'doc',
  'paragraph',
  'heading',
  'text',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'hardBreak',
  'horizontalRule',
])
export function safeLink(value: string) {
  try {
    const u = new URL(value)
    return ['https:', 'http:', 'mailto:'].includes(u.protocol) && !u.username && !u.password
  } catch {
    return false
  }
}
export function validRichDocument(value: unknown): value is RichNode {
  let nodes = 0,
    characters = 0
  function check(n: unknown, depth: number): boolean {
    if (!n || typeof n !== 'object' || depth > 12 || ++nodes > 10000) return false
    const v = n as RichNode
    if (!kinds.has(v.type)) return false
    if (['text', 'hardBreak', 'horizontalRule'].includes(v.type) && v.content?.length) return false
    if (v.type !== 'text' && v.text !== undefined) return false
    if (v.type === 'heading' && ![1, 2, 3].includes(Number(v.attrs?.level))) return false
    if (v.type === 'text') {
      if (typeof v.text !== 'string' || !v.text.length) return false
      characters += v.text.length
      if (characters > 150000) return false
    }
    if (v.attrs) {
      for (const [key, val] of Object.entries(v.attrs)) {
        if (v.type === 'heading' && key === 'level' && [1, 2, 3].includes(Number(val))) continue
        if (
          v.type === 'orderedList' &&
          key === 'start' &&
          Number.isInteger(val) &&
          Number(val) > 0 &&
          Number(val) < 10000
        )
          continue
        return false
      }
    }
    if (
      v.marks &&
      (!Array.isArray(v.marks) ||
        v.marks.length > 6 ||
        !v.marks.every(
          (m) =>
            ['bold', 'italic', 'underline', 'strike', 'code', 'link'].includes(m.type) &&
            (m.type !== 'link'
              ? !m.attrs
              : m.attrs &&
                typeof m.attrs.href === 'string' &&
                safeLink(m.attrs.href) &&
                Object.keys(m.attrs).every((k) =>
                  ['href', 'target', 'rel', 'class', 'title'].includes(k),
                )),
        ))
    )
      return false
    if (v.content && (!Array.isArray(v.content) || !v.content.every((c) => check(c, depth + 1))))
      return false
    if (
      ['doc', 'blockquote', 'bulletList', 'orderedList', 'listItem'].includes(v.type) &&
      !v.content?.length
    )
      return false
    const children = v.content ?? []
    if (
      ['paragraph', 'heading'].includes(v.type) &&
      children.some((c) => !['text', 'hardBreak'].includes(c.type))
    )
      return false
    if (
      ['bulletList', 'orderedList'].includes(v.type) &&
      children.some((c) => c.type !== 'listItem')
    )
      return false
    if (v.type === 'listItem' && children[0]?.type !== 'paragraph') return false
    if (
      ['doc', 'blockquote', 'listItem'].includes(v.type) &&
      children.some((c) => ['doc', 'text', 'hardBreak', 'listItem'].includes(c.type))
    )
      return false
    return true
  }
  return (value as RichNode)?.type === 'doc' && check(value, 0)
}
export const chapterInput = z.object({
  id: z.uuid(),
  title: short,
  content: z.custom<RichNode>(
    validRichDocument,
    'The document contains unsupported or oversized content.',
  ),
})
export const policyDocument = z
  .object({ title: short, chapters: z.array(chapterInput).min(1).max(40) })
  .refine(
    (v) => new Set(v.chapters.map((c) => c.id)).size === v.chapters.length,
    'Chapter IDs must be unique.',
  )
export type PolicyDocument = z.infer<typeof policyDocument>
export type PolicyChapter = z.infer<typeof chapterInput>
export const policySaveInput = companyScope.extend({
  id: z.uuid(),
  version: z.number().int().nonnegative(),
  document: policyDocument,
})
export const policyActionInput = companyScope.extend({
  id: z.uuid(),
  version: z.number().int().positive(),
  action: z.enum(['publish', 'access', 'delete']),
  departments: z.array(short.min(1)).max(100).default([]),
})
export type PolicyView = {
  id: string
  version: number
  document: PolicyDocument
  published: boolean
  hasChanges: boolean
  departments: string[]
  updatedAt: string
  canEdit: boolean
}
export function emptyPolicy(): PolicyDocument {
  return {
    title: '',
    chapters: [
      {
        id: crypto.randomUUID(),
        title: '',
        content: { type: 'doc', content: [{ type: 'paragraph' }] },
      },
    ],
  }
}
export function documentText(node: RichNode): string {
  return node.text ?? node.content?.map(documentText).join(' ') ?? ''
}
