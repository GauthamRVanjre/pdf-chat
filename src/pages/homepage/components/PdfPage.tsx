import { useEffect, useRef, useState } from 'react'
import type { PDFPageProxy } from 'pdfjs-dist'
import { MAX_PDF_CANVAS_EDGE } from '../constants'

export default function PdfPage({ page }: { page: PDFPageProxy }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'rendering' | 'ready' | 'error'>('rendering')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let active = true
    const size = page.getViewport({ scale: 1 })
    const scale = Math.min(window.devicePixelRatio, MAX_PDF_CANVAS_EDGE / Math.max(size.width, size.height))
    const viewport = page.getViewport({ scale })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    const renderTask = page.render({ canvas, viewport })
    void renderTask.promise.then(
      () => { if (active) setStatus('ready') },
      () => { if (active) setStatus('error') },
    )

    return () => {
      active = false
      renderTask.cancel()
    }
  }, [page])

  return (
    <>
      <canvas
        ref={canvasRef}
        hidden={status !== 'ready'}
        role="img"
        aria-label={`PDF page ${page.pageNumber}`}
        className="h-full w-full"
      />
      {status !== 'ready' && (
        <p role="status" className="p-4 text-paper-muted">
          {status === 'error' ? `Could not display page ${page.pageNumber}.` : 'Rendering page…'}
        </p>
      )}
    </>
  )
}
