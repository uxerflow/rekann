import { AiWorkspace } from './product/features/ai/ai-workspace'
import { DocumentsScreen } from './product/features/documents/documents-screen'
import { people, workspaceData } from './people'
import { demoAi } from './showcase-chat'
import onboarding from './showcase-files/first-week.pdf?inline'
import handover from './showcase-files/handover.pdf?inline'
import visit from './showcase-files/visit-brief.pdf?inline'

const samples = [
  ['first-week', 'Your first week at the studio.pdf', '2026-11-17', onboarding],
  ['handover', 'Project handover checklist.pdf', '2026-10-08', handover],
  ['visit-brief', 'Before a client site visit.pdf', '2026-09-24', visit],
].map(([id, name, date, uri]) => {
  const bytes = Uint8Array.from(atob(uri.split(',')[1]), (ch) => ch.charCodeAt(0))
  return { id, name, createdAt: date + 'T02:00:00Z', bytes }
})

export function handleShowcase(path: string, method: string, body: unknown) {
  const url = new URL(path.replace(/^\//, ''), 'https://demo.invalid/')
  if (url.pathname === '/documents' && method === 'GET') {
    return {
      admin: false,
      members: [],
      storage: null,
      departments: [],
      manageable: [],
      documents: samples.map(({ bytes, ...file }) => ({
        ...file,
        workspaceId: workspaceData.workspace.id,
        access: 'everyone',
        mime: 'application/pdf',
        size: bytes.byteLength,
        version: 1,
        departments: [],
        roles: [],
      })),
    }
  }
  if (url.pathname === '/documents/file' && method === 'GET') {
    const file = samples.find((s) => s.id === url.searchParams.get('documentId'))
    return file
      ? new Response(file.bytes, { headers: { 'Content-Type': 'application/pdf' } })
      : Response.json({ error: 'Document not found.' }, { status: 404 })
  }
  if (url.pathname.startsWith('/ai/')) {
    const payload =
      body && typeof body === 'object' && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {}
    return demoAi(url, method, payload)
  }
}

export function ShowcaseScreen({ view }: { view: 'documents' | 'ai' }) {
  const { id, slug } = workspaceData.workspace
  return view === 'documents' ? (
    <DocumentsScreen workspaceId={id} />
  ) : (
    <AiWorkspace workspaceId={id} slug={slug} name={people[0].firstName} sampleMode />
  )
}
