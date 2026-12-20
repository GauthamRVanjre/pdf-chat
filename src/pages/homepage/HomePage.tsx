import type { CSSProperties } from 'react'
import ChatPane from './components/ChatPane'
import PdfPane from './components/PdfPane'
import { DEFAULT_PDF_PANE_PERCENT } from './constants'

const paneStyle = {
  '--pdf-pane-width': `${DEFAULT_PDF_PANE_PERCENT}%`,
} as CSSProperties

export default function HomePage() {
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
        className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,var(--pdf-pane-width))_minmax(0,1fr)]"
        style={paneStyle}
      >
        <PdfPane />
        <ChatPane />
      </main>
    </div>
  )
}
