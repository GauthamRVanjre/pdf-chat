import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PDFDocumentLoadingTask, PDFPageProxy } from 'pdfjs-dist'
import { PDF_RENDER_MARGIN } from '../constants'
import { loadPdf } from '../pdf'
import PdfPage from './PdfPage'

type PdfViewerProps = {
  source: string | File
  jump: { pageNumber: number | null }
  mobileActive: boolean
}

type PageFrame = { page: PDFPageProxy; aspectRatio: number }

export default function PdfViewer({ source, jump, mobileActive }: PdfViewerProps) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const handledJump = useRef<PdfViewerProps['jump']>(null)
  const [pages, setPages] = useState<PageFrame[]>([])
  const [visiblePages, setVisiblePages] = useState<Set<number>>(() => new Set())
  const [pageNumber, setPageNumber] = useState(1)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let active = true
    let loading: PDFDocumentLoadingTask | undefined

    async function openDocument() {
      loading = await loadPdf(source)
      if (!active) {
        void loading.promise.catch(() => {})
        await loading.destroy()
        return
      }
      const document = await loading.promise
      // Read page geometry up front so citation positions do not shift as canvases render.
      const pageList = await Promise.all(
        Array.from({ length: document.numPages }, async (_, index) => {
          const page = await document.getPage(index + 1)
          const { width, height } = page.getViewport({ scale: 1 })
          return { page, aspectRatio: width / height }
        }),
      )
      if (active) setPages(pageList)
    }

    void openDocument().catch(() => {
      if (active) setLoadFailed(true)
    })

    return () => {
      active = false
      void loading?.destroy().catch(() => {})
    }
  }, [source])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || !pages.length) return

    const observer = new IntersectionObserver((entries) => {
      setVisiblePages((previous) => {
        const next = new Set(previous)
        for (const { target, isIntersecting } of entries) {
          const number = Number(target.getAttribute('data-pdf-page'))
          if (isIntersecting) next.add(number)
          else next.delete(number)
        }
        return next
      })
    }, { root: viewport, rootMargin: PDF_RENDER_MARGIN })
    for (const page of viewport.querySelectorAll('[data-pdf-page]')) observer.observe(page)
    return () => observer.disconnect()
  }, [pages])

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    const targetNumber = jump.pageNumber
    if (!viewport?.clientHeight || targetNumber === null || handledJump.current === jump) return
    const target = viewport.querySelector<HTMLElement>(`[data-pdf-page="${targetNumber}"]`)
    if (!target) return

    handledJump.current = jump
    viewport.scrollTop = target.offsetTop
    viewport.focus({ preventScroll: true })
  }, [jump, mobileActive, pages])

  function trackCurrentPage(viewport: HTMLDivElement) {
    const offset = viewport.scrollTop
    if (!offset) {
      setPageNumber(1)
      return
    }
    if (offset + viewport.clientHeight >= viewport.scrollHeight - 1) {
      setPageNumber(pages.length)
      return
    }
    const frames = Array.from(viewport.querySelectorAll<HTMLElement>('[data-pdf-page]'))
    const current = frames.findLast((frame) => frame.offsetTop <= offset + 1)
    setPageNumber(Number(current?.dataset.pdfPage ?? 1))
  }

  if (!pages.length) {
    return (
      <div className="grid min-h-56 flex-1 place-items-center p-4">
        <p role="status" className="text-muted-ink">{loadFailed ? 'Could not open this PDF.' : 'Opening PDF…'}</p>
      </div>
    )
  }

  return (
    <div className="min-w-0">
      <p role="status" className="border-b border-line bg-panel px-5 py-2 text-right text-muted-ink tabular-nums">
        Page {pageNumber} of {pages.length}
      </p>
      <div
        ref={viewportRef}
        role="region"
        tabIndex={0}
        aria-label="PDF pages"
        className="h-[65svh] min-h-56 overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        onScroll={(event) => trackCurrentPage(event.currentTarget)}
      >
        <div className="relative flex flex-col items-center gap-4 p-4 sm:p-8">
          {pages.map(({ page, aspectRatio }) => (
            <div
              key={page.pageNumber}
              data-pdf-page={page.pageNumber}
              className="w-full max-w-[38rem] last:min-h-[max(65svh,14rem)]"
            >
              <div style={{ aspectRatio }} className="overflow-hidden rounded-sm bg-paper shadow-xl shadow-black/20">
                {visiblePages.has(page.pageNumber) && <PdfPage page={page} />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
