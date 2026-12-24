import type { ApiFailure } from '../../api/contracts'

export type RequestIssue = { message: string; retryAt: number | null }

export function isInvalidSession(failure: ApiFailure) {
  return failure.status === 401 && failure.error.code === 'INVALID_SESSION'
}

export function requestIssue(failure: ApiFailure): RequestIssue {
  const retryable = failure.status === 0 || failure.status === 408 || failure.status === 429 || failure.status >= 500
  const delay = failure.retryAfterSeconds ?? 0
  const delayMs = Number.isFinite(delay) ? Math.max(0, delay) * 1000 : 0
  return {
    message: failure.error.message,
    retryAt: retryable ? Date.now() + delayMs : null,
  }
}
