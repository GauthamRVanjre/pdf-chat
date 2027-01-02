export const MAX_QUESTION_LENGTH = 2000

export type StartSessionRequest = Record<string, never>

export type StartSessionResponse = {
  sessionToken: string
  expiresAt: string
}

export type PdfPageInput = {
  /** One-based physical page number, including blank pages. */
  pageNumber: number
  text: string
}

export type IngestRequest = {
  documentId: string
  filename: string
} & (
  | { kind: 'pdf'; pages: PdfPageInput[]; content?: never }
  | { kind: 'markdown' | 'text'; content: string; pages?: never }
)

export type IngestResponse = {
  documentId: string
  chunkCount: number
}

export type QueryRequest = {
  question: string
}

export type Citation = {
  chunkId: string
  documentId: string
  filename: string
  excerpt: string
  /** One-based physical PDF page, or null for Markdown and TXT. */
  pageNumber: number | null
}

export type QueryResponse =
  | { status: 'answered'; answer: string; clarification: null; citations: Citation[] }
  | { status: 'needs_clarification'; answer: null; clarification: string; citations: [] }
  | { status: 'insufficient_evidence'; answer: string; clarification: null; citations: [] }

export type ApiErrorResponse = {
  error: {
    code: string
    message: string
    requestId: string
  }
}

export type ApiFailure = ApiErrorResponse & {
  ok: false
  status: number
  retryAfterSeconds?: number
}

export type ApiResult<T> = { ok: true; data: T } | ApiFailure

export interface AskPdfApi {
  startSession(request: StartSessionRequest): Promise<ApiResult<StartSessionResponse>>
  ingest(request: IngestRequest, sessionToken: string): Promise<ApiResult<IngestResponse>>
  query(request: QueryRequest, sessionToken: string): Promise<ApiResult<QueryResponse>>
}
