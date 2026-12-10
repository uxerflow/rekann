import { useEffect, useRef, useState } from 'react'
import type { CompanyFile } from '../../server/documents'
import { Button, Notice } from '../../components/ui'
import { ScrollArea } from '../../components/scroll-area'
import { messageOf } from '../../lib/api'
import { DocIcon } from './documents-screen'
import type { PDFDocumentProxy } from 'pdfjs-dist'
export function DocumentPreview({
  workspaceId,
  file,
  onClose,
  onDownload,
}: {
  workspaceId: string
  file: CompanyFile
  onClose: () => void
  onDownload: () => Promise<string>
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const [url, setUrl] = useState(''),
    [downloadError, setDownloadError] = useState(''),
    [downloading, setDownloading] = useState(false),
    [pdf, setPdf] = useState<PDFDocumentProxy | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [page, setPage] = useState(1),
    [zoom, setZoom] = useState(0.8),
    [viewportWidth, setViewportWidth] = useState(800),
    [retry, setRetry] = useState(0)
  useEffect(() => {
    const d = dialog.current!
    const trigger = document.activeElement as HTMLElement | null
    d.showModal()
    const observer = new ResizeObserver(() => setViewportWidth(d.clientWidth))
    observer.observe(d)
    return () => {
      observer.disconnect()
      d.close()
      queueMicrotask(() => {
        if (trigger?.isConnected && !document.querySelector('dialog[open], :popover-open'))
          trigger.focus({ preventScroll: true })
      })
    }
  }, [])
  useEffect(() => {
    let disposed = false,
      objectUrl = '',
      task: { destroy: () => Promise<void> } | undefined
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setPdf(null)
    setUrl('')
    void (async () => {
      try {
        const res = await fetch(
          `/api/app/documents/file?workspaceId=${encodeURIComponent(workspaceId)}&documentId=${file.id}`,
          { signal: controller.signal },
        )
        if (!res.ok) {
          const data = (await res.json()) as { error: string }
          throw new Error(data.error)
        }
        const bytes = await res.arrayBuffer()
        if (disposed) return
        if (file.mime === 'application/pdf') {
          const lib = await import('pdfjs-dist')
          lib.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url,
          ).href
          const loadingTask = lib.getDocument({ data: bytes, isEvalSupported: false })
          task = loadingTask
          const document = await loadingTask.promise
          if (!disposed) setPdf(document)
        } else {
          objectUrl = URL.createObjectURL(new Blob([bytes], { type: file.mime }))
          setUrl(objectUrl)
        }
      } catch (e) {
        if (!disposed) setError(messageOf(e))
      } finally {
        if (!disposed) setLoading(false)
      }
    })()
    return () => {
      disposed = true
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      void task?.destroy()
    }
  }, [file.id, workspaceId, retry])
  useEffect(() => {
    if (!pdf || !canvas.current) return
    let stopped = false,
      render: { cancel: () => void } | undefined
    void (async () => {
      try {
        const p = await pdf.getPage(page)
        if (stopped) return
        const scale =
            (Math.min(670, viewportWidth - 82) / p.getViewport({ scale: 1 }).width) * (zoom / 0.8),
          viewport = p.getViewport({ scale }),
          c = canvas.current!,
          ratio = Math.min(devicePixelRatio, 2)
        c.width = Math.floor(viewport.width * ratio)
        c.height = Math.floor(viewport.height * ratio)
        c.style.width = `${viewport.width}px`
        c.style.height = `${viewport.height}px`
        const r = p.render({
          canvas: c,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        })
        render = r
        await r.promise
      } catch (e) {
        if (!stopped) setError(messageOf(e))
      }
    })()
    return () => {
      stopped = true
      render?.cancel()
    }
  }, [pdf, page, zoom, viewportWidth])
  return (
    <dialog
      ref={dialog}
      className={`documents-preview ${file.mime === 'application/pdf' ? 'documents-preview-pdf' : 'documents-preview-image'} ${pdf && !loading && !error ? 'documents-preview-ready' : ''}`}
      aria-labelledby="document-preview-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <header>
        <div>
          <strong id="document-preview-title">{file.name}</strong>
        </div>
        <div>
          <Button
            className="secondary"
            busy={downloading}
            onClick={async () => {
              setDownloading(true)
              try {
                setDownloadError(await onDownload())
              } finally {
                setDownloading(false)
              }
            }}
          >
            <DocIcon name="download" />
            Download
          </Button>
          <button className="icon-button" aria-label="Close preview" onClick={onClose}>
            <DocIcon name="close" />
          </button>
        </div>
      </header>
      {downloadError && (
        <div className="documents-preview-download-error">
          <Notice>{downloadError}</Notice>
        </div>
      )}
      <ScrollArea className="documents-preview-scroll" gutter={false}>
        <div className="documents-preview-content">
          {loading ? (
            <p role="status">Loading preview…</p>
          ) : error ? (
            <div className="documents-preview-error">
              <h2>Preview unavailable</h2>
              <Notice>{error}</Notice>
              <Button className="secondary" onClick={() => setRetry((n) => n + 1)}>
                Try again
              </Button>
            </div>
          ) : pdf ? (
            <canvas ref={canvas} aria-label={`Page ${page} of ${pdf.numPages}`} />
          ) : (
            <img
              src={url}
              alt={file.name}
              onError={() =>
                setError('This image could not be displayed. Download it to view the original.')
              }
            />
          )}
        </div>
      </ScrollArea>
      {pdf && !loading && !error && (
        <footer>
          <div className="documents-page-control">
            <input
              type="number"
              aria-label="Page number"
              min={1}
              max={pdf.numPages}
              value={page}
              onChange={(e) =>
                setPage(Math.min(pdf.numPages, Math.max(1, Number(e.target.value) || 1)))
              }
            />
            <span aria-hidden="true">/</span>
            <span aria-label="Total pages">{pdf.numPages}</span>
          </div>
          <span className="documents-preview-divider" aria-hidden="true" />
          <div className="documents-zoom-control">
            <button
              className="icon-button"
              aria-label="Zoom out"
              disabled={zoom <= 0.4}
              onClick={() => setZoom((z) => Math.max(0.4, Math.round((z - 0.2) * 10) / 10))}
            >
              <DocIcon name="minus" />
            </button>
            <output aria-label="Zoom level">{Math.round(zoom * 100)}%</output>
            <button
              className="icon-button"
              aria-label="Zoom in"
              disabled={zoom >= 2}
              onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.2) * 10) / 10))}
            >
              <DocIcon name="plus" />
            </button>
          </div>
        </footer>
      )}
    </dialog>
  )
}
