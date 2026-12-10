import { z } from 'zod'

// Hosted free-beta limits. Self-hosters can change these explicit caps.
export const storageLimits = {
  workspace: 50_000_000,
  file: 10_000_000,
  platform: 7_000_000_000,
  workspaces: 50,
  batch: 5,
  uploadsPerDay: 1000,
  readsPerDay: 10000,
  undoMs: 30_000,
} as const
export const documentTypes = ['application/pdf', 'image/png', 'image/jpeg'] as const
export const documentScope = z.object({ workspaceId: z.string().min(1), documentId: z.uuid() })
export const documentName = z
  .string()
  .trim()
  .min(1, 'Enter a file name.')
  .max(200, 'Use 200 characters or fewer.')
  .refine(
    (v) => !/[\x00-\x1f\x7f/\\]/.test(v),
    'Use a file name without slashes or control characters.',
  )
export const companyUploadInput = documentScope.extend({ name: documentName })
export const documentChangeInput = documentScope.extend({
  version: z.number().int().positive(),
  name: documentName.optional(),
  access: z.enum(['admins', 'everyone', 'selected']).optional(),
  departments: z.array(z.string().min(1).max(100)).max(50).default([]),
  roles: z
    .array(z.enum(['manager', 'employee']))
    .max(2)
    .default([]),
})
export type DocumentAccess = 'admins' | 'everyone' | 'selected'
export function mayReadDocument(
  doc: { access: DocumentAccess; departments: string[]; roles: string[] },
  member: { role: string; department: string | null },
) {
  return (
    member.role === 'admin' ||
    doc.access === 'everyone' ||
    (doc.access === 'selected' &&
      doc.departments.includes(member.department || '') &&
      doc.roles.includes(member.role))
  )
}
export function formatBytes(size: number) {
  return size >= 1_000_000
    ? `${Number((size / 1_000_000).toFixed(1))} MB`
    : size >= 1000
      ? `${Number((size / 1000).toFixed(1))} KB`
      : `${size} B`
}
export function fileValidation(file: Pick<File, 'size' | 'type' | 'name'>) {
  if (file.size > storageLimits.file) return 'This file exceeds the 10 MB limit.'
  if (file.size < 16) return 'This file is empty or invalid.'
  if (
    !documentTypes.includes(file.type as (typeof documentTypes)[number]) ||
    !/\.(pdf|png|jpe?g)$/i.test(file.name)
  )
    return 'Choose a PDF, PNG or JPG file.'
  return ''
}
