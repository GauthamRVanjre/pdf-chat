import type { ApiFailure, AskPdfApi, Citation, QueryRequest, QueryResponse, StartSessionResponse } from './contracts.ts'
import { MAX_QUESTION_LENGTH } from './contracts.ts'

const SESSION_DURATION_MS = 60 * 60 * 1000
const QUESTION_WINDOW_MS = 60 * 1000
const QUESTIONS_PER_WINDOW = 5
const MAX_MOCK_EXCERPT_LENGTH = 200
const COMMON_QUESTION_WORDS = new Set(
  'about and are can could does explain for from how into me of on or original please question reply tell than that the their them there these they this was were what when where which who why will with would you your clarification'.split(' '),
)
const VAGUE_QUESTION = /^(?:tell me (?:more|about (?:it|this))|(?:what|how) about (?:it|this)|(?:what|which) (?:is|one is) it)[?!.]*$/i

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
  questionWindow?: { endsAt: number; count: number }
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

function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
}

function matchingCitations(question: string, citations: Citation[]): Citation[] {
  const keywords = new Set(words(question).filter((word) => word.length > 2 && !COMMON_QUESTION_WORDS.has(word)))
  return citations.filter(({ excerpt }) => words(excerpt).some((word) => keywords.has(word)))
}

export function createMockApi({ restoredSession, queryStatus, failures }: MockOptions = {}): AskPdfApi {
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
      const now = Date.now()
      if (!session.questionWindow || session.questionWindow.endsAt <= now) {
        session.questionWindow = { endsAt: now + QUESTION_WINDOW_MS, count: 0 }
      }
      if (session.questionWindow.count >= QUESTIONS_PER_WINDOW) {
        return failure({
          status: 429,
          code: 'RATE_LIMITED',
          message: 'Wait before asking another question.',
          retryAfterSeconds: Math.ceil((session.questionWindow.endsAt - now) / 1000),
        })
      }
      session.questionWindow.count++
      if (!session.uploads.size) {
        return { ok: true, data: insufficientEvidence('Upload a document before asking a question about it.') }
      }
      const status = typeof queryStatus === 'function' ? queryStatus(request) : queryStatus
      if (status === 'needs_clarification' || (!status && VAGUE_QUESTION.test(request.question.trim()))) {
        return {
          ok: true,
          data: { status: 'needs_clarification', answer: null, clarification: 'Which part of the document should I look at?', citations: [] },
        }
      }
      const availableCitations = Array.from(session.uploads.values()).reverse().flatMap((upload) => upload.citations)
      const evidence = status === 'answered' ? availableCitations : matchingCitations(request.question, availableCitations)
      if (status === 'insufficient_evidence' || !evidence.length) {
        return { ok: true, data: insufficientEvidence('The uploaded documents do not contain enough information to answer.') }
      }

      const citations = evidence.slice(0, 2).map((citation) => ({ ...citation }))
      return {
        ok: true,
        data: { status: 'answered', answer: citations.map(({ excerpt }) => excerpt).join('\n\n'), clarification: null, citations },
      }
    },
  }
}
