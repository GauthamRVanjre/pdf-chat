import type { ApiFailure, ApiResult, AskPdfApi, Citation, IngestResponse, QueryResponse, StartSessionResponse } from './contracts'

const REQUEST_TIMEOUT_MS = 60_000

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSession(value: unknown): value is StartSessionResponse {
  return isObject(value) && typeof value.sessionToken === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value.sessionToken) &&
    typeof value.expiresAt === 'string' && Number.isFinite(Date.parse(value.expiresAt))
}

function isIngestResponse(value: unknown): value is IngestResponse {
  return isObject(value) && typeof value.documentId === 'string' &&
    typeof value.chunkCount === 'number' && Number.isInteger(value.chunkCount) && value.chunkCount > 0
}

function isCitation(value: unknown): value is Citation {
  return isObject(value) && typeof value.chunkId === 'string' && typeof value.documentId === 'string' &&
    typeof value.filename === 'string' && typeof value.excerpt === 'string' &&
    (value.pageNumber === null || (typeof value.pageNumber === 'number' &&
      Number.isInteger(value.pageNumber) && value.pageNumber > 0))
}

function isQueryResponse(value: unknown): value is QueryResponse {
  if (!isObject(value) || !Array.isArray(value.citations)) return false
  switch (value.status) {
    case 'answered':
      return typeof value.answer === 'string' && value.clarification === null &&
        value.citations.length > 0 && value.citations.every(isCitation)
    case 'needs_clarification':
      return value.answer === null && typeof value.clarification === 'string' && value.citations.length === 0
    case 'insufficient_evidence':
      return typeof value.answer === 'string' && value.clarification === null && value.citations.length === 0
    default:
      return false
  }
}

function fallbackError(status: number, code: string, message: string, requestId = ''): ApiFailure {
  return { ok: false, status, error: { code, message, requestId } }
}

function readFailure(response: Response, body: unknown): ApiFailure {
  const error = isObject(body) && isObject(body.error) ? body.error : undefined
  const failure = fallbackError(
    response.status,
    typeof error?.code === 'string' ? error.code : `HTTP_${response.status}`,
    typeof error?.message === 'string' ? error.message : 'The request could not be completed.',
    typeof error?.requestId === 'string' ? error.requestId : response.headers.get('X-Request-Id') ?? '',
  )
  const retryAfter = response.headers.get('Retry-After')
  if (retryAfter && /^\d+$/.test(retryAfter) && Number.isSafeInteger(Number(retryAfter))) {
    failure.retryAfterSeconds = Number(retryAfter)
  }
  return failure
}

export function createLiveApi(): AskPdfApi {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  async function post<T>(
    endpoint: 'start-session' | 'ingest' | 'user-query',
    request: object,
    validate: (value: unknown) => value is T,
    sessionToken?: string,
  ): Promise<ApiResult<T>> {
    if (!url || !publishableKey?.startsWith('sb_publishable_')) {
      return fallbackError(400, 'MISSING_API_CONFIG', 'Ask PDF is missing its public Supabase configuration.')
    }

    const headers = new Headers({ apikey: publishableKey, 'Content-Type': 'application/json' })
    if (sessionToken) headers.set('X-Session-Token', sessionToken)
    try {
      const response = await fetch(`${url}/functions/v1/${endpoint}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      const body: unknown = await response.json().catch(() => null)
      if (!response.ok) return readFailure(response, body)
      return validate(body)
        ? { ok: true, data: body }
        : fallbackError(502, 'INVALID_API_RESPONSE', 'Ask PDF received an unexpected server response.', response.headers.get('X-Request-Id') ?? '')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        return fallbackError(408, 'REQUEST_TIMEOUT', 'The request timed out. Try again.')
      }
      return fallbackError(0, 'NETWORK_ERROR', 'Could not reach Ask PDF. Check your connection and try again.')
    }
  }

  return {
    startSession: (request) => post('start-session', request, isSession),
    ingest: (request, token) => post('ingest', request, isIngestResponse, token),
    query: (request, token) => post('user-query', request, isQueryResponse, token),
  }
}
