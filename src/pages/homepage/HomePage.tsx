import { useEffect, useRef, useState, type CSSProperties } from 'react'
import ChatPane from './components/ChatPane'
import PdfPane from './components/PdfPane'
import SplitDivider from './components/SplitDivider'
import {
  DEFAULT_PDF_PANE_PERCENT,
  DIVIDER_WIDTH,
  MIN_CHAT_PANE_WIDTH,
  MIN_PDF_PANE_WIDTH,
} from './constants'

export default function HomePage() {
  const workspaceRef = useRef<HTMLElement>(null)
  const [workspaceWidth, setWorkspaceWidth] = useState(0)
  const [requestedPercent, setRequestedPercent] = useState(DEFAULT_PDF_PANE_PERCENT)

  useEffect(() => {
    const workspace = workspaceRef.current
    if (!workspace) return

    const observer = new ResizeObserver(([entry]) => {
      setWorkspaceWidth(entry.contentRect.width)
    })
    observer.observe(workspace)

    return () => observer.disconnect()
  }, [])

  const paneWidth = workspaceWidth - DIVIDER_WIDTH
  const canFitBothPanes = paneWidth >= MIN_PDF_PANE_WIDTH + MIN_CHAT_PANE_WIDTH
  const minPercent = canFitBothPanes ? Math.ceil(MIN_PDF_PANE_WIDTH / paneWidth * 100) : 0
  const maxPercent = canFitBothPanes ? Math.floor((1 - MIN_CHAT_PANE_WIDTH / paneWidth) * 100) : 100
  const pdfPercent = Math.max(minPercent, Math.min(maxPercent, requestedPercent))
  const paneStyle = {
    '--divider-width': `${DIVIDER_WIDTH}px`,
    '--pdf-pane-width': `calc((100% - var(--divider-width)) * ${pdfPercent / 100})`,
  } as CSSProperties

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-panel px-5 py-3 sm:px-6">
        <span className="grid size-9 place-items-center rounded-lg bg-accent-fill text-white">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5"
          >
            <path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6" />
          </svg>
        </span>
        <h1 className="text-xl font-semibold tracking-tight">Ask PDF</h1>
      </header>
      <main
        ref={workspaceRef}
        className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,var(--pdf-pane-width))_var(--divider-width)_minmax(0,1fr)]"
        style={paneStyle}
      >
        <PdfPane />
        <SplitDivider
          value={pdfPercent}
          min={minPercent}
          max={maxPercent}
          paneWidth={paneWidth}
          onResize={setRequestedPercent}
        />
        <ChatPane />
      </main>
    </div>
  )
}
