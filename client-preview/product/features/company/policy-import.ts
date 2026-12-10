import type { PolicyDocument, RichNode } from '../../shared/company'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
export async function convertPolicyPdf(
  file: File,
  onProgress: (value: number) => void,
  signal: AbortSignal,
): Promise<PolicyDocument> {
  if (file.size > 20 * 1024 * 1024 || !file.name.toLowerCase().endsWith('.pdf'))
    throw new Error('Choose a PDF up to 20 MB.')
  const bytes = await file.arrayBuffer()
  if (signal.aborted) throw new Error('Import cancelled.')
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    stopAtErrors: true,
  })
  const cancel = () => void task.destroy()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 100) throw new Error('Choose a PDF with up to 100 pages.')
    const chapters: PolicyDocument['chapters'] = []
    let blocks: RichNode[] = [],
      title = 'Imported policy',
      chars = 0
    const flush = () => {
      if (blocks.length) {
        chapters.push({ id: crypto.randomUUID(), title, content: { type: 'doc', content: blocks } })
        blocks = []
      }
    }
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      if (signal.aborted) throw new Error('Import cancelled.')
      const page = await pdf.getPage(pageNumber)
      const text = await page.getTextContent()
      let line = ''
      const lines: string[] = []
      for (const item of text.items) {
        if (!('str' in item)) continue
        line += item.str + ' '
        if (item.hasEOL) {
          lines.push(line.trim())
          line = ''
        }
      }
      if (line.trim()) lines.push(line.trim())
      for (const value of lines) {
        if (!value) continue
        chars += value.length
        if (chars > 140000) throw new Error('The PDF is too long. Import a shorter policy.')
        if (/^(chapter|bab)\s+[\divxlc]+[\s:—–.-]/i.test(value)) {
          flush()
          title =
            value.replace(/^(chapter|bab)\s+[\divxlc]+[\s:—–.-]+/i, '').slice(0, 160) ||
            `Chapter ${chapters.length + 1}`
          continue
        }
        const heading = /^(article|section|pasal)\s+[\divxlc]+[\s:—–.-]/i.test(value)
        blocks.push({
          type: heading ? 'heading' : 'paragraph',
          ...(heading ? { attrs: { level: 2 } } : {}),
          content: [{ type: 'text', text: value }],
        })
      }
      onProgress(Math.round((pageNumber / pdf.numPages) * 100))
      page.cleanup()
    }
    flush()
    if (!chapters.length)
      throw new Error(
        'No selectable text was found. Choose a text PDF instead of a scanned or image-only PDF.',
      )
    if (chapters.length > 40)
      throw new Error('The PDF has too many chapters. Import a shorter policy.')
    return { title: file.name.replace(/\.pdf$/i, '').slice(0, 160), chapters }
  } finally {
    signal.removeEventListener('abort', cancel)
    await task.destroy()
  }
}
