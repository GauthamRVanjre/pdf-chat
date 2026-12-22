import { useRef, useState } from 'react'
import { createMockApi } from '../../api/mock'
import { prepareDocumentUpload } from './prepareDocumentUpload'

type UploadedDocument = {
  documentId: string
  file: File
} & (
  | { kind: 'pdf' }
  | { kind: 'markdown' | 'text'; content: string }
)

type UploadStatus =
  | { state: 'idle' }
  | { state: 'uploading' | 'complete' | 'error'; message: string }

export function useDocumentUploads() {
  const [api] = useState(createMockApi)
  const sessionToken = useRef<string>(null)
  const [documents, setDocuments] = useState<UploadedDocument[]>([])
  const [status, setStatus] = useState<UploadStatus>({ state: 'idle' })

  async function upload(file: File) {
    setStatus({ state: 'uploading', message: `Reading ${file.name}…` })
    try {
      const request = await prepareDocumentUpload(file)
      if (!sessionToken.current) {
        const session = await api.startSession({})
        if (!session.ok) throw new Error(session.error.message)
        sessionToken.current = session.data.sessionToken
      }

      const result = await api.ingest(request, sessionToken.current)
      if (!result.ok) throw new Error(result.error.message)

      const base = { documentId: result.data.documentId, file }
      const uploaded: UploadedDocument = request.kind === 'pdf'
        ? { ...base, kind: request.kind }
        : { ...base, kind: request.kind, content: request.content }
      setDocuments((current) => [...current, uploaded])
      setStatus({ state: 'complete', message: `Added ${file.name}.` })
      return uploaded
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The document could not be uploaded. Try again.'
      setStatus({ state: 'error', message })
    }
  }

  return { documents, status, upload }
}
