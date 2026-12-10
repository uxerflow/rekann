import { handlePeople } from './people'
import { handleOperations } from './operations-data'
import { handleShowcase } from './showcase'

export function useSampleTransport() {
  const assetFetch = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const req = new Request(
      input instanceof Request ? input : new URL(String(input), location.href),
      init,
    )
    const url = new URL(req.url)
    if (req.signal.aborted) throw new DOMException('Aborted', 'AbortError')
    if (url.protocol === 'blob:') return assetFetch(input, init)
    if (url.origin !== location.origin) return Response.error()
    if (!url.pathname.startsWith('/api/')) return assetFetch(input, init)
    if (url.pathname.startsWith('/api/app/')) {
      const path = url.pathname.slice('/api/app/'.length) + url.search
      const body = req.headers.get('content-type')?.includes('application/json')
        ? await req.json()
        : undefined
      for (const handle of [handlePeople, handleOperations, handleShowcase]) {
        const value = await handle(path, req.method, body)
        if (value !== undefined) return value instanceof Response ? value : Response.json(value)
      }
    }
    return Response.json(
      { error: 'This action is unavailable in the sample workspace.' },
      { status: 404 },
    )
  }
}
