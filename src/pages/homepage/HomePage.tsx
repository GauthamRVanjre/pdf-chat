import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Citation } from '../../api/contracts'
import ChatPane from './components/ChatPane'
import PdfPane from './components/PdfPane'
import SplitDivider from './components/SplitDivider'
import { useDocumentUploads } from './useDocumentUploads'
import {
  DEFAULT_PDF_PANE_PERCENT,
  DIVIDER_WIDTH,
  MIN_CHAT_PANE_WIDTH,
  MIN_PDF_PANE_WIDTH,
} from './constants'

const workspaceViews = [
  { id: 'chat-pane', label: 'Q&A' },
  { id: 'pdf-pane', label: 'PDF viewer' },
] as const

export default function HomePage() {
  const uploads = useDocumentUploads()
  const workspaceRef = useRef<HTMLElement>(null)
  const [workspaceWidth, setWorkspaceWidth] = useState(0)
  const [requestedPercent, setRequestedPercent] = useState(DEFAULT_PDF_PANE_PERCENT)
  const [mobileView, setMobileView] = useState<(typeof workspaceViews)[number]['id']>('chat-pane')
  const [selection, setSelection] = useState<Pick<Citation, 'documentId' | 'pageNumber'>>({
    documentId: '',
    pageNumber: null,
  })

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

  function openCitation({ documentId, pageNumber }: Citation) {
    if (!uploads.documents.some((item) => item.documentId === documentId)) return
    setSelection({ documentId, pageNumber })
    setMobileView('pdf-pane')
  }

  function restartSession() {
    setMobileView('pdf-pane')
    void uploads.restartSession()
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-2 border-b border-line bg-panel px-3 py-2 sm:px-5">
        <span className="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent">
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
        <span className="ml-auto rounded-full border border-line px-2 py-1 text-xs text-muted-ink">No sign-in required</span>
      </header>
      <div
        role="group"
        aria-label="Workspace view"
        className="grid shrink-0 grid-cols-2 gap-1 border-b border-line bg-panel px-5 py-2 lg:hidden"
      >
        {workspaceViews.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-controls={id}
            aria-pressed={mobileView === id}
            onClick={() => setMobileView(id)}
            className="min-h-11 rounded-md px-3 font-medium text-muted-ink hover:bg-workspace focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
          >
            {label}
          </button>
        ))}
      </div>
      <main
        ref={workspaceRef}
        className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,var(--pdf-pane-width))_var(--divider-width)_minmax(0,1fr)]"
        style={paneStyle}
      >
        <PdfPane
          mobileActive={mobileView === 'pdf-pane'}
          uploads={uploads}
          selection={selection}
          onSelectDocument={(documentId) => setSelection({ documentId, pageNumber: null })}
          onRestartSession={restartSession}
        />
        <SplitDivider
          value={pdfPercent}
          min={minPercent}
          max={maxPercent}
          paneWidth={paneWidth}
          onResize={setRequestedPercent}
        />
        <ChatPane
          mobileActive={mobileView === 'chat-pane'}
          hasDocuments={uploads.documents.length > 0}
          restoring={uploads.restoring}
          query={uploads.query}
          onOpenCitation={openCitation}
          sessionExpired={uploads.sessionExpired}
          restartingBlocked={uploads.status.state === 'uploading'}
          onRestartSession={restartSession}
        />
      </main>
    </div>
  )
}
