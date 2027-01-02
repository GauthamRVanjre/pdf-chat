import { useEffect, useRef, useState } from 'react'
import type { ApiFailure, ApiResult, AskPdfApi, IngestRequest, QueryRequest, StartSessionResponse } from '../../api/contracts'
import { createAskPdfApi, usesMockApi } from '../../api/client'
import { getDocumentKind, prepareDocumentUpload, readTextFile } from './prepareDocumentUpload'
import { isInvalidSession, requestIssue, type RequestIssue } from './requestIssue'
import { clearSavedSession, readSavedSession, readStoredUploads, saveSession, saveStoredUpload } from './workspaceStorage'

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
  | { state: 'uploading' | 'complete'; message: string }
  | ({ state: 'error' } & RequestIssue)

type UploadJob = { documentId: string; file: File; request?: IngestRequest }

async function ingestDocument(api: AskPdfApi, sessionToken: string, request: IngestRequest, file: File): Promise<ApiResult<UploadedDocument>> {
  const result = await api.ingest(request, sessionToken)
  if (!result.ok) return result

  const base = { documentId: result.data.documentId, file }
  const document: UploadedDocument = request.kind === 'pdf'
    ? { ...base, kind: request.kind }
    : { ...base, kind: request.kind, content: request.content }
  return { ok: true, data: document }
}

export function useDocumentUploads() {
  const api = useRef<AskPdfApi>(null)
  const session = useRef<StartSessionResponse>(null)
  const canSaveSession = useRef(true)
  const queue = useRef<UploadJob[]>([])
  const running = useRef(false)
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null)
  const [sessionExpired, setSessionExpired] = useState(false)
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

      const client = createAskPdfApi(saved ?? undefined)
      const recovered: UploadedDocument[] = []
      try {
        const stored = await readStoredUploads(saved?.sessionToken)
        if (saved) {
          for (const { documentId, file } of stored) {
            if (!active || Date.parse(saved.expiresAt) <= Date.now()) break
            try {
              if (!usesMockApi) {
                const kind = getDocumentKind(file)
                const base = { documentId, file }
                recovered.push(kind === 'pdf' ? { ...base, kind } : { ...base, kind, content: await readTextFile(file) })
                continue
              }
              // Only the mock loses its uploaded document data on refresh.
              const request = await prepareDocumentUpload(file, documentId)
              if (!active) return
              const result = await ingestDocument(client, saved.sessionToken, request, file)
              if (!result.ok) throw new Error(result.error.message)
              recovered.push(result.data)
            } catch {
              warning = 'Some saved uploads could not be restored. Upload those files again.'
            }
          }
        }
      } catch {
        warning = saved ? 'Saved uploads could not be restored. Upload the files again.' : STORAGE_WARNING
      }

      if (!active) return
      const activeSession = saved && Date.parse(saved.expiresAt) > Date.now() ? saved : null
      session.current = activeSession
      setSessionExpiresAt(activeSession ? Date.parse(activeSession.expiresAt) : null)
      api.current = client
      canSaveSession.current = sessionStorageAvailable
      setDocuments(activeSession ? recovered : [])
      setStorageWarning(warning)
      setRestoring(false)
    }

    void restoreUploads()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (sessionExpiresAt === null) return
    const timeout = window.setTimeout(() => setSessionExpired(true), Math.max(0, sessionExpiresAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [sessionExpiresAt])

  function setUploadFailure(failure: ApiFailure) {
    const expired = isInvalidSession(failure)
    const issue = requestIssue(failure)
    if (expired) setSessionExpired(true)
    else if (issue.retryAt === null) queue.current.shift()
    setStatus({
      state: 'error',
      ...issue,
      retryAt: !expired && queue.current.length ? issue.retryAt ?? Date.now() : issue.retryAt,
    })
  }

  async function ensureSession(client: AskPdfApi): Promise<ApiResult<StartSessionResponse>> {
    if (session.current) return { ok: true, data: session.current }
    setStatus({ state: 'uploading', message: 'Starting a session…' })
    const result = await client.startSession({})
    if (!result.ok) return result

    session.current = result.data
    setSessionExpiresAt(Date.parse(result.data.expiresAt))
    if (canSaveSession.current) {
      try {
        saveSession(result.data)
      } catch {
        canSaveSession.current = false
        setStorageWarning(STORAGE_WARNING)
      }
    }
    return result
  }

  async function processUploads() {
    const client = api.current
    if (!client || running.current) return
    running.current = true
    let lastUploaded: UploadedDocument | undefined
    try {
      do {
        const job = queue.current[0]
        if (job) setStatus({ state: 'uploading', message: `Reading ${job.file.name}…` })
        if (job && !job.request) {
          try {
            job.request = await prepareDocumentUpload(job.file, job.documentId)
          } catch (error) {
            queue.current.shift()
            const message = error instanceof Error ? error.message : 'The document could not be read.'
            setStatus({ state: 'error', message, retryAt: queue.current.length ? Date.now() : null })
            return lastUploaded
          }
        }
        const activeSession = await ensureSession(client)
        if (!activeSession.ok) {
          setUploadFailure(activeSession)
          return lastUploaded
        }
        if (!job?.request) break
        const currentSession = activeSession.data
        const { file } = job
        setStatus({ state: 'uploading', message: `Indexing ${file.name}…` })
        const result = await ingestDocument(client, currentSession.sessionToken, job.request, file)
        if (!result.ok) {
          setUploadFailure(result)
          return lastUploaded
        }

        lastUploaded = result.data
        if (canSaveSession.current) {
          try {
            await saveStoredUpload(currentSession, result.data.documentId, file)
          } catch {
            setStorageWarning(STORAGE_WARNING)
          }
        }
        queue.current.shift()
        setDocuments((current) => [...current, result.data])
      } while (queue.current.length)
      setStatus(lastUploaded
        ? { state: 'complete', message: `Added ${lastUploaded.file.name}.` }
        : { state: 'idle' })
      return lastUploaded
    } catch {
      setStatus({ state: 'error', message: 'The request could not be completed. Try again.', retryAt: Date.now() })
      return lastUploaded
    } finally {
      running.current = false
    }
  }

  async function upload(file: File) {
    if (sessionExpired || running.current) return
    queue.current = [{ file, documentId: crypto.randomUUID() }]
    return processUploads()
  }

  async function retryUpload() {
    if (sessionExpired || status.state !== 'error' || status.retryAt === null || Date.now() < status.retryAt) return
    return processUploads()
  }

  async function restartSession() {
    if (!sessionExpired || running.current) return
    const jobs = new Map<string, UploadJob>(documents.map(({ documentId, file }) => [documentId, { documentId, file }]))
    for (const job of queue.current) jobs.set(job.documentId, job)
    queue.current = [...jobs.values()]
    session.current = null
    setSessionExpiresAt(null)
    setSessionExpired(false)
    setDocuments([])
    if (canSaveSession.current) {
      try {
        clearSavedSession()
      } catch {
        canSaveSession.current = false
        setStorageWarning(STORAGE_WARNING)
      }
    }
    return processUploads()
  }

  async function query(request: QueryRequest) {
    if (!api.current || !session.current) throw new Error('Upload a document before asking a question.')
    const { sessionToken } = session.current
    const result = await api.current.query(request, sessionToken)
    if (!result.ok && isInvalidSession(result) && session.current?.sessionToken === sessionToken) {
      setSessionExpired(true)
    }
    return result
  }

  return { documents, status, upload, retryUpload, restartSession, sessionExpired, query, restoring, storageWarning }
}
