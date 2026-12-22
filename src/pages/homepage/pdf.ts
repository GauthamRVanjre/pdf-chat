import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { IngestRequest, PdfPageInput } from '../../api/contracts'
import { MAX_INGEST_JSON_BYTES } from './constants'

export async function loadPdf(source: string | File, stopAtErrors = false) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
  GlobalWorkerOptions.workerSrc = workerUrl
  const input = typeof source === 'string' ? { url: source } : { data: await source.arrayBuffer() }
  return getDocument({ ...input, stopAtErrors })
}

async function extractPages(file: File): Promise<PdfPageInput[]> {
  const loading = await loadPdf(file, true)
  try {
    const document = await loading.promise
    const pages: PdfPageInput[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber)
      const { items } = await page.getTextContent()
      const text = items.flatMap((item) => (
        'str' in item ? [item.str, item.hasEOL ? '\n' : ' '] : []
      )).join('').trim()
      pages.push({ pageNumber, text })
      page.cleanup()
    }
    return pages
  } finally {
    await loading.destroy().catch(() => {})
  }
}

export async function preparePdfUpload(file: File): Promise<Extract<IngestRequest, { kind: 'pdf' }>> {
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
    throw new Error('Choose a PDF file to upload.')
  }

  let pages: PdfPageInput[]
  try {
    pages = await extractPages(file)
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('This PDF is password protected. Unlock it and try again.')
    }
    throw new Error('This PDF could not be read. Try opening it in another PDF viewer and saving a fresh copy.')
  }

  if (!pages.some(({ text }) => text)) {
    throw new Error('This PDF has no selectable text. If it is a scan or image-only PDF, use OCR and upload the resulting PDF.')
  }

  const request = { kind: 'pdf', documentId: crypto.randomUUID(), filename: file.name, pages } as const
  if (new TextEncoder().encode(JSON.stringify(request)).length > MAX_INGEST_JSON_BYTES) {
    throw new Error('This PDF has too much text for one upload. Split it into smaller PDFs and try again.')
  }
  return request
}
