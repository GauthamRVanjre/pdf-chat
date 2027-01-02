import type { IngestRequest } from '../../api/contracts'
import { MAX_INGEST_JSON_BYTES } from './constants'
import { readPdfPages } from './pdf'

export const DOCUMENT_UPLOAD_ACCEPT = '.pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain'

export function getDocumentKind(file: File): IngestRequest['kind'] {
  if (/\.(md|markdown)$/i.test(file.name)) return 'markdown'
  if (/\.txt$/i.test(file.name)) return 'text'
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return 'pdf'
  throw new Error('Choose a PDF, Markdown, or TXT file.')
}

export async function readTextFile(file: File): Promise<string> {
  const unreadable = 'This text file could not be read. Save it as UTF-8 and try again.'
  let content: string
  try {
    content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch {
    throw new Error(unreadable)
  }
  if (content.includes('\0')) throw new Error(unreadable)
  if (!content.trim()) throw new Error('This file is empty. Choose a file that contains text.')
  return content
}

export async function prepareDocumentUpload(file: File, documentId: string = crypto.randomUUID()): Promise<IngestRequest> {
  const kind = getDocumentKind(file)
  const base = { documentId, filename: file.name }
  const tooLarge = 'This document has too much text for one upload. Split it into smaller files and try again.'
  if (kind !== 'pdf' && file.size > MAX_INGEST_JSON_BYTES) {
    throw new Error(tooLarge)
  }
  const request: IngestRequest = kind === 'pdf'
    ? { ...base, kind, pages: await readPdfPages(file) }
    : { ...base, kind, content: await readTextFile(file) }

  if (new TextEncoder().encode(JSON.stringify(request)).length > MAX_INGEST_JSON_BYTES) {
    throw new Error(tooLarge)
  }
  return request
}
