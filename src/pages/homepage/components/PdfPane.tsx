import { useEffect, useState } from 'react'
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'
import sampleUrl from '../assets/reading-room-guide.pdf?url'
import { loadPdf } from '../pdf'
import { DOCUMENT_UPLOAD_ACCEPT } from '../prepareDocumentUpload'
import type { useDocumentUploads } from '../useDocumentUploads'
import PdfPage from './PdfPage'

const pageButtonClass = 'min-h-11 rounded-md border border-line px-3 font-medium hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:hover:bg-transparent'

type PdfPaneProps = {
  mobileActive: boolean
  uploads: ReturnType<typeof useDocumentUploads>
}

export default function PdfPane({ mobileActive, uploads }: PdfPaneProps) {
  const { documents, status, upload, restoring, storageWarning } = uploads
  const [selectedId, setSelectedId] = useState('')
  const [document, setDocument] = useState<PDFDocumentProxy>()
  const [pageNumber, setPageNumber] = useState(1)
  const [loadFailed, setLoadFailed] = useState(false)
  const selectedDocument = documents.find(({ documentId }) => documentId === selectedId)
  const textDocument = selectedDocument?.kind === 'pdf' ? undefined : selectedDocument
  const pdfSource = textDocument ? undefined : selectedDocument?.file ?? sampleUrl

  function selectDocument(documentId: string) {
    if (documentId === selectedId) return
    setSelectedId(documentId)
    setDocument(undefined)
    setPageNumber(1)
    setLoadFailed(false)
  }

  useEffect(() => {
    if (!pdfSource) return
    let active = true
    let loading: PDFDocumentLoadingTask | undefined

    async function openDocument(source: string | File) {
      loading = await loadPdf(source)
      if (!active) {
        // Observe a pending rejection before destroying the task.
        void loading.promise.catch(() => {})
        await loading.destroy()
        return
      }
      const pdf = await loading.promise
      if (active) setDocument(pdf)
    }

    void openDocument(pdfSource).catch(() => {
      if (active) setLoadFailed(true)
    })

    return () => {
      active = false
      void loading?.destroy().catch(() => {})
    }
  }, [pdfSource])

  return (
    <section
      id="pdf-pane"
      aria-labelledby="pdf-pane-title"
      className={`flex min-w-0 flex-col ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-panel px-5 py-2">
        <h2 id="pdf-pane-title" className="text-base font-semibold">{textDocument ? 'Document viewer' : 'PDF viewer'}</h2>
        {document && (
          <div role="group" aria-label="PDF page controls" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={pageButtonClass}
              disabled={pageNumber === 1}
              onClick={() => setPageNumber((page) => Math.max(1, page - 1))}
            >
              Previous
            </button>
            <span role="status" className="whitespace-nowrap text-muted-ink tabular-nums">
              Page {pageNumber} of {document.numPages}
            </span>
            <button
              type="button"
              className={pageButtonClass}
              disabled={pageNumber === document.numPages}
              onClick={() => setPageNumber((page) => Math.min(document.numPages, page + 1))}
            >
              Next
            </button>
          </div>
        )}
      </header>
      <div className="grid gap-2 border-b border-line bg-panel px-5 py-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 max-w-full gap-1 text-muted-ink">
            Document
            <select
              value={selectedId}
              onChange={(event) => selectDocument(event.currentTarget.value)}
              className="min-h-11 w-full min-w-0 max-w-72 rounded-md border border-line bg-workspace px-3 text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              <option value="">Reading room guide (sample)</option>
              {documents.map(({ documentId, file }) => (
                <option key={documentId} value={documentId}>{file.name}</option>
              ))}
            </select>
          </label>
          <label className="relative grid min-h-11 cursor-pointer place-items-center rounded-md border border-line px-3 font-medium hover:bg-accent-soft focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent has-disabled:cursor-wait has-disabled:opacity-50">
            Upload document
            <input
              type="file"
              accept={DOCUMENT_UPLOAD_ACCEPT}
              disabled={restoring || status.state === 'uploading'}
              className="absolute inset-0 size-full cursor-[inherit] opacity-0"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (!file) return
                const uploaded = await upload(file)
                if (uploaded) selectDocument(uploaded.documentId)
              }}
            />
          </label>
        </div>
        {restoring && <p role="status" className="text-muted-ink">Checking for saved uploads…</p>}
        {storageWarning && <p role="alert" className="wrap-anywhere text-muted-ink">{storageWarning}</p>}
        {status.state !== 'idle' && (
          <p role={status.state === 'error' ? 'alert' : 'status'} className="wrap-anywhere text-muted-ink">
            {status.message}
          </p>
        )}
      </div>
      <div className="grid min-h-96 flex-1 place-items-center p-4 sm:p-8">
        {textDocument ? (
          <pre aria-label={textDocument.file.name} className="w-full min-w-0 max-w-3xl self-start rounded-md border border-line bg-panel p-4 font-mono whitespace-pre-wrap wrap-anywhere">
            {textDocument.content}
          </pre>
        ) : document ? (
          <PdfPage key={pageNumber} document={document} pageNumber={pageNumber} />
        ) : (
          <p role="status" className="text-muted-ink">
            {loadFailed ? 'Could not open this PDF.' : 'Opening PDF…'}
          </p>
        )}
      </div>
    </section>
  )
}
