import type { ApiFailure, AskPdfApi, Citation, QueryRequest, QueryResponse, StartSessionResponse } from './contracts.ts'

const SESSION_DURATION_MS = 60 * 60 * 1000
const MAX_QUESTION_LENGTH = 2000
const MAX_MOCK_EXCERPT_LENGTH = 200

type MockError = {
  status: number
  code: string
  message: string
  retryAfterSeconds?: number
}

type QueryStatus = QueryResponse['status']

type MockOptions = {
  restoredSession?: StartSessionResponse
  queryStatus?: QueryStatus | ((request: QueryRequest) => QueryStatus)
  failures?: Partial<Record<keyof AskPdfApi, readonly MockError[]>>
}

type MockUpload = {
  payload: string
  citations: Citation[]
}

type MockSession = {
  expiresAt: number
  uploads: Map<string, MockUpload>
}

function failure({ status, code, message, retryAfterSeconds }: MockError): ApiFailure {
  return { ok: false, status, error: { code, message, requestId: crypto.randomUUID() }, retryAfterSeconds }
}

function invalidSession(): ApiFailure {
  return failure({ status: 401, code: 'INVALID_SESSION', message: 'Start a new session and try again.' })
}

function insufficientEvidence(answer: string): QueryResponse {
  return { status: 'insufficient_evidence', answer, clarification: null, citations: [] }
}

export function createMockApi({ restoredSession, queryStatus = 'answered', failures }: MockOptions = {}): AskPdfApi {
  const sessions = new Map<string, MockSession>()
  if (restoredSession) {
    sessions.set(restoredSession.sessionToken, { expiresAt: Date.parse(restoredSession.expiresAt), uploads: new Map() })
  }
  const queuedFailures = {
    startSession: [...(failures?.startSession ?? [])],
    ingest: [...(failures?.ingest ?? [])],
    query: [...(failures?.query ?? [])],
  }

  function getSession(token: string) {
    const session = sessions.get(token)
    if (session && Date.now() < session.expiresAt) return session
    sessions.delete(token)
  }

  return {
    async startSession() {
      const queued = queuedFailures.startSession.shift()
      if (queued) return failure(queued)

      const sessionToken = crypto.randomUUID()
      const expiresAt = Date.now() + SESSION_DURATION_MS
      sessions.set(sessionToken, { expiresAt, uploads: new Map() })
      return { ok: true, data: { sessionToken, expiresAt: new Date(expiresAt).toISOString() } }
    },

    async ingest(request, sessionToken) {
      const session = getSession(sessionToken)
      if (!session) return invalidSession()
      const queued = queuedFailures.ingest.shift()
      if (queued) return failure(queued)

      const { filename, kind } = request
      const documentId = request.documentId.toLowerCase()
      const pages = kind === 'pdf'
        ? request.pages.map(({ pageNumber, text }) => ({ pageNumber, text }))
          .sort((a, b) => a.pageNumber - b.pageNumber)
        : [{ pageNumber: null, text: request.content }]
      const payload = JSON.stringify({ filename, kind, pages })
      const existing = session.uploads.get(documentId)
      if (existing) {
        if (existing.payload !== payload) {
          return failure({ status: 409, code: 'DOCUMENT_CONFLICT', message: 'This document ID already has different content.' })
        }
        return { ok: true, data: { documentId, chunkCount: existing.citations.length } }
      }

      // One excerpt per non-empty page is enough to exercise citation navigation.
      const citations = pages.filter(({ text }) => text.trim()).map(({ pageNumber, text }) => ({
        chunkId: crypto.randomUUID(),
        documentId,
        filename,
        pageNumber,
        excerpt: text.trim().slice(0, MAX_MOCK_EXCERPT_LENGTH),
      }))
      if (!citations.length) {
        return failure({ status: 422, code: 'NO_EXTRACTABLE_TEXT', message: 'This document has no extractable text.' })
      }

      session.uploads.set(documentId, { payload, citations })
      return { ok: true, data: { documentId, chunkCount: citations.length } }
    },

    async query(request, sessionToken) {
      const session = getSession(sessionToken)
      if (!session) return invalidSession()
      const queued = queuedFailures.query.shift()
      if (queued) return failure(queued)
      if (!request.question.trim() || request.question.length > MAX_QUESTION_LENGTH) {
        return failure({ status: 400, code: 'INVALID_INPUT', message: 'Send a question with 1 to 2,000 characters.' })
      }
      if (!session.uploads.size) {
        return { ok: true, data: insufficientEvidence('Upload a document before asking a question about it.') }
      }
      const status = typeof queryStatus === 'function' ? queryStatus(request) : queryStatus
      if (status === 'needs_clarification') {
        return {
          ok: true,
          data: { status, answer: null, clarification: 'Which part of the document should I look at?', citations: [] },
        }
      }
      if (status === 'insufficient_evidence') {
        return { ok: true, data: insufficientEvidence('The uploaded documents do not contain enough information to answer.') }
      }

      const citations = Array.from(session.uploads.values()).reverse()
        .flatMap((upload) => upload.citations)
        .slice(0, 2)
        .map((citation) => ({ ...citation }))
      return {
        ok: true,
        data: { status: 'answered', answer: citations.map(({ excerpt }) => excerpt).join('\n\n'), clarification: null, citations },
      }
    },
  }
}
