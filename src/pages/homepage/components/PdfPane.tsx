import { useEffect, useState } from 'react'
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import sampleUrl from '../assets/reading-room-guide.pdf?url'
import PdfPage from './PdfPage'

const pageButtonClass = 'min-h-11 rounded-md border border-line px-3 font-medium hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50 disabled:hover:bg-transparent'

export default function PdfPane({ mobileActive }: { mobileActive: boolean }) {
  const [document, setDocument] = useState<PDFDocumentProxy>()
  const [pageNumber, setPageNumber] = useState(1)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let active = true
    let loading: PDFDocumentLoadingTask | undefined

    async function openSample() {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist')
      if (!active) return

      GlobalWorkerOptions.workerSrc = workerUrl
      loading = getDocument({ url: sampleUrl })
      const pdf = await loading.promise
      if (active) setDocument(pdf)
    }

    void openSample().catch(() => {
      if (active) setLoadFailed(true)
    })

    return () => {
      active = false
      void loading?.destroy().catch(() => {})
    }
  }, [])

  return (
    <section
      id="pdf-pane"
      aria-labelledby="pdf-pane-title"
      className={`flex min-w-0 flex-col ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-panel px-5 py-2">
        <h2 id="pdf-pane-title" className="text-base font-semibold">PDF viewer</h2>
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
      <div className="grid min-h-96 flex-1 place-items-center p-4 sm:p-8">
        {document ? (
          <PdfPage key={pageNumber} document={document} pageNumber={pageNumber} />
        ) : (
          <p role="status" className="text-muted-ink">
            {loadFailed ? 'Could not open the sample PDF.' : 'Opening sample PDF…'}
          </p>
        )}
      </div>
    </section>
  )
}
