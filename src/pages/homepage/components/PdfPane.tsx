import type { Citation } from '../../../api/contracts'
import sampleUrl from '../assets/reading-room-guide.pdf?url'
import { DOCUMENT_UPLOAD_ACCEPT } from '../prepareDocumentUpload'
import type { useDocumentUploads } from '../useDocumentUploads'
import PdfViewer from './PdfViewer'

type PdfPaneProps = {
  mobileActive: boolean
  uploads: ReturnType<typeof useDocumentUploads>
  selection: Pick<Citation, 'documentId' | 'pageNumber'>
  onSelectDocument: (documentId: string) => void
}

export default function PdfPane({ mobileActive, uploads, selection, onSelectDocument }: PdfPaneProps) {
  const { documents, status, upload, restoring, storageWarning } = uploads
  const selectedDocument = documents.find(({ documentId }) => documentId === selection.documentId)
  const textDocument = selectedDocument?.kind === 'pdf' ? undefined : selectedDocument

  return (
    <section
      id="pdf-pane"
      aria-labelledby="pdf-pane-title"
      className={`flex min-w-0 flex-col ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-panel px-5 py-2">
        <h2 id="pdf-pane-title" className="text-base font-semibold">{textDocument ? 'Document viewer' : 'PDF viewer'}</h2>
      </header>
      <div className="grid gap-2 border-b border-line bg-panel px-5 py-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 max-w-full gap-1 text-muted-ink">
            Document
            <select
              value={selection.documentId}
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
              disabled={restoring || status.state === 'uploading'}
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
        {restoring && <p role="status" className="text-muted-ink">Checking for saved uploads…</p>}
        {storageWarning && <p role="alert" className="wrap-anywhere text-muted-ink">{storageWarning}</p>}
        {status.state !== 'idle' && (
          <p role={status.state === 'error' ? 'alert' : 'status'} className="wrap-anywhere text-muted-ink">
            {status.message}
          </p>
        )}
      </div>
      {textDocument ? (
        <div className="grid min-h-96 flex-1 place-items-center p-4 sm:p-8">
          <pre aria-label={textDocument.file.name} className="w-full min-w-0 max-w-3xl self-start rounded-md border border-line bg-panel p-4 font-mono whitespace-pre-wrap wrap-anywhere">
            {textDocument.content}
          </pre>
        </div>
      ) : (
        <PdfViewer
          key={selection.documentId}
          source={selectedDocument?.file ?? sampleUrl}
          jump={selection}
          mobileActive={mobileActive}
        />
      )}
    </section>
  )
}
