import { useRef, useState } from 'react'
import { createMockApi } from '../../api/mock'
import { preparePdfUpload } from './pdf'

type UploadedPdf = {
  documentId: string
  file: File
}

type UploadStatus =
  | { state: 'idle' }
  | { state: 'uploading' | 'complete' | 'error'; message: string }

export function usePdfUploads() {
  const [api] = useState(createMockApi)
  const sessionToken = useRef<string>(null)
  const [documents, setDocuments] = useState<UploadedPdf[]>([])
  const [status, setStatus] = useState<UploadStatus>({ state: 'idle' })

  async function upload(file: File) {
    setStatus({ state: 'uploading', message: `Reading ${file.name}…` })
    try {
      const request = await preparePdfUpload(file)
      if (!sessionToken.current) {
        const session = await api.startSession({})
        if (!session.ok) throw new Error(session.error.message)
        sessionToken.current = session.data.sessionToken
      }

      const result = await api.ingest(request, sessionToken.current)
      if (!result.ok) throw new Error(result.error.message)

      const uploaded = { documentId: result.data.documentId, file }
      setDocuments((current) => [...current, uploaded])
      setStatus({ state: 'complete', message: `Added ${file.name}.` })
      return uploaded
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The PDF could not be uploaded. Try again.'
      setStatus({ state: 'error', message })
    }
  }

  return { documents, status, upload }
}
