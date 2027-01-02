import type { Citation } from '../../../api/contracts'
import sampleUrl from '../assets/reading-room-guide.pdf?url'
import { DOCUMENT_UPLOAD_ACCEPT } from '../prepareDocumentUpload'
import type { useDocumentUploads } from '../useDocumentUploads'
import ExpiredSessionNotice from './ExpiredSessionNotice'
import PdfViewer from './PdfViewer'
import RetryButton from './RetryButton'
import WorkspaceProgress from './WorkspaceProgress'

type PdfPaneProps = {
  mobileActive: boolean
  uploads: ReturnType<typeof useDocumentUploads>
  selection: Pick<Citation, 'documentId' | 'pageNumber'>
  onSelectDocument: (documentId: string) => void
  onRestartSession: () => void
}

export default function PdfPane({ mobileActive, uploads, selection, onSelectDocument, onRestartSession }: PdfPaneProps) {
  const { documents, status, upload, retryUpload, restoring, storageWarning, sessionExpired } = uploads
  const selectedDocument = documents.find(({ documentId }) => documentId === selection.documentId)
  const textDocument = selectedDocument?.kind === 'pdf' ? undefined : selectedDocument
  const retryAt = status.state === 'error' ? status.retryAt : null

  return (
    <section
      id="pdf-pane"
      aria-labelledby="pdf-pane-title"
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <div className="grid max-h-3/5 shrink-0 gap-2 overflow-y-auto border-b border-line bg-panel px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="pdf-pane-title" className="w-full text-lg font-semibold sm:w-auto">{textDocument ? 'Document viewer' : 'PDF viewer'}</h2>
          <label className="grid min-w-0 max-w-full gap-1 text-muted-ink">
            <span className="sr-only">Document</span>
            <select
              value={selectedDocument?.documentId ?? ''}
              onChange={(event) => onSelectDocument(event.currentTarget.value)}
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
              disabled={restoring || sessionExpired || status.state === 'uploading' || retryAt !== null}
              className="absolute inset-0 size-full cursor-[inherit] opacity-0"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (!file) return
                const uploaded = await upload(file)
                if (uploaded) onSelectDocument(uploaded.documentId)
              }}
            />
          </label>
        </div>
        {restoring && <WorkspaceProgress>Checking for saved uploads…</WorkspaceProgress>}
        {storageWarning && <p role="alert" className="wrap-anywhere text-muted-ink">{storageWarning}</p>}
        {status.state === 'uploading' && <WorkspaceProgress>{status.message}</WorkspaceProgress>}
        {(status.state === 'error' || status.state === 'complete') && (
          <p role={status.state === 'error' ? 'alert' : 'status'} className="wrap-anywhere text-muted-ink">
            {status.message}
          </p>
        )}
        {sessionExpired && <ExpiredSessionNotice busy={status.state === 'uploading'} onRestart={onRestartSession} />}
        {!sessionExpired && retryAt !== null && (
          <RetryButton
            key={retryAt}
            retryAt={retryAt}
            label="Retry upload"
            className="min-h-11 justify-self-start rounded-md border border-line px-3 text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
            onRetry={async () => {
              const uploaded = await retryUpload()
              if (uploaded) onSelectDocument(uploaded.documentId)
            }}
          />
        )}
      </div>
      {textDocument ? (
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-4 sm:p-8">
          <pre aria-label={textDocument.file.name} className="mx-auto w-full min-w-0 max-w-3xl rounded-md border border-line bg-panel p-4 font-mono whitespace-pre-wrap wrap-anywhere">
            {textDocument.content}
          </pre>
        </div>
      ) : (
        <PdfViewer
          key={selectedDocument?.documentId ?? ''}
          source={selectedDocument?.file ?? sampleUrl}
          jump={selection}
          mobileActive={mobileActive}
        />
      )}
    </section>
  )
}
