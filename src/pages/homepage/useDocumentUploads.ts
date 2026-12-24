import { useEffect, useRef, useState } from 'react'
import type { AskPdfApi, IngestRequest, QueryRequest, StartSessionResponse } from '../../api/contracts'
import { createMockApi } from '../../api/mock'
import { prepareDocumentUpload } from './prepareDocumentUpload'
import { readSavedSession, readStoredUploads, saveSession, saveStoredUpload } from './workspaceStorage'

const STORAGE_WARNING = 'This browser could not save uploads for refresh recovery. You can still use them in this tab.'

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

async function ingestDocument(api: AskPdfApi, sessionToken: string, request: IngestRequest, file: File): Promise<UploadedDocument> {
  const result = await api.ingest(request, sessionToken)
  if (!result.ok) throw new Error(result.error.message)

  const base = { documentId: result.data.documentId, file }
  return request.kind === 'pdf'
    ? { ...base, kind: request.kind }
    : { ...base, kind: request.kind, content: request.content }
}

export function useDocumentUploads() {
  const api = useRef<AskPdfApi>(null)
  const session = useRef<StartSessionResponse>(null)
  const canSaveSession = useRef(true)
  const [documents, setDocuments] = useState<UploadedDocument[]>([])
  const [status, setStatus] = useState<UploadStatus>({ state: 'idle' })
  const [restoring, setRestoring] = useState(true)
  const [storageWarning, setStorageWarning] = useState('')

  useEffect(() => {
    let active = true

    async function restoreUploads() {
      let saved: StartSessionResponse | null = null
      let warning = ''
      let sessionStorageAvailable = true
      try {
        saved = readSavedSession()
      } catch {
        sessionStorageAvailable = false
        warning = STORAGE_WARNING
      }

      // The mock's in-memory state is rebuilt after reload using the original upload IDs.
      const client = createMockApi({ restoredSession: saved ?? undefined })
      const recovered: UploadedDocument[] = []
      try {
        const stored = await readStoredUploads(saved?.sessionToken)
        if (saved) {
          for (const { documentId, file } of stored) {
            if (!active || Date.parse(saved.expiresAt) <= Date.now()) break
            try {
              const request = await prepareDocumentUpload(file, documentId)
              if (!active) return
              recovered.push(await ingestDocument(client, saved.sessionToken, request, file))
            } catch {
              warning = 'Some saved uploads could not be restored. Upload those files again.'
            }
          }
        }
      } catch {
        warning = saved ? 'Saved uploads could not be restored. Upload the files again.' : STORAGE_WARNING
      }

      if (!active) return
      const stillActive = saved && Date.parse(saved.expiresAt) > Date.now()
      session.current = stillActive ? saved : null
      api.current = client
      canSaveSession.current = sessionStorageAvailable
      setDocuments(stillActive ? recovered : [])
      setStorageWarning(warning)
      setRestoring(false)
    }

    void restoreUploads()
    return () => { active = false }
  }, [])

  async function upload(file: File) {
    const client = api.current
    if (!client) return
    setStatus({ state: 'uploading', message: `Reading ${file.name}…` })
    try {
      const request = await prepareDocumentUpload(file)
      if (!session.current) {
        const result = await client.startSession({})
        if (!result.ok) throw new Error(result.error.message)
        session.current = result.data
        if (canSaveSession.current) {
          try {
            saveSession(result.data)
          } catch {
            canSaveSession.current = false
            setStorageWarning(STORAGE_WARNING)
          }
        }
      }

      const uploaded = await ingestDocument(client, session.current.sessionToken, request, file)
      if (canSaveSession.current) {
        try {
          await saveStoredUpload(session.current, uploaded.documentId, file)
        } catch {
          setStorageWarning(STORAGE_WARNING)
        }
      }
      setDocuments((current) => [...current, uploaded])
      setStatus({ state: 'complete', message: `Added ${file.name}.` })
      return uploaded
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The document could not be uploaded. Try again.'
      setStatus({ state: 'error', message })
    }
  }

  async function query(request: QueryRequest) {
    if (!api.current || !session.current) throw new Error('Upload a document before asking a question.')
    return api.current.query(request, session.current.sessionToken)
  }

  return { documents, status, upload, query, restoring, storageWarning }
}
