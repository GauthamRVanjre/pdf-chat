import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'

type PdfPageProps = {
  document: PDFDocumentProxy
  pageNumber: number
}

export default function PdfPage({ document, pageNumber }: PdfPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'rendering' | 'ready' | 'error'>('rendering')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let active = true
    let renderTask: RenderTask | undefined

    async function renderPage(target: HTMLCanvasElement) {
      const page = await document.getPage(pageNumber)
      if (!active) return

      const viewport = page.getViewport({ scale: window.devicePixelRatio })
      target.width = Math.ceil(viewport.width)
      target.height = Math.ceil(viewport.height)
      renderTask = page.render({ canvas: target, viewport })
      await renderTask.promise
      if (active) setStatus('ready')
    }

    void renderPage(canvas).catch(() => {
      if (active) setStatus('error')
    })

    return () => {
      active = false
      renderTask?.cancel()
    }
  }, [document, pageNumber])

  return (
    <>
      <canvas
        ref={canvasRef}
        hidden={status !== 'ready'}
        role="img"
        aria-label={`PDF page ${pageNumber}`}
        className="h-auto w-full max-w-[38rem] rounded-sm border border-paper-line bg-paper shadow-xl shadow-black/20"
      />
      {status !== 'ready' && (
        <p role="status" className="text-muted-ink">
          {status === 'error' ? `Could not display page ${pageNumber}.` : 'Rendering page…'}
        </p>
      )}
    </>
  )
}
