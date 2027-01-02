import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_QUESTION_LENGTH, type ApiResult, type Citation, type QueryRequest, type QueryResponse } from '../../../api/contracts'
import { isInvalidSession, requestIssue, type RequestIssue } from '../requestIssue'
import ExpiredSessionNotice from './ExpiredSessionNotice'
import RetryButton from './RetryButton'
import WorkspaceProgress from './WorkspaceProgress'

const submitClass = 'min-h-11 rounded-lg bg-accent-fill px-4 font-semibold text-on-accent hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50'
const questionClass = 'ml-4 rounded-lg border border-line bg-panel px-3 py-2.5 whitespace-pre-wrap wrap-anywhere'

type ChatPaneProps = {
  mobileActive: boolean
  hasDocuments: boolean
  restoring: boolean
  query: (request: QueryRequest) => Promise<ApiResult<QueryResponse>>
  onOpenCitation: (citation: Citation) => void
  sessionExpired: boolean
  restartingBlocked: boolean
  onRestartSession: () => void
}

type Turn = { id: string; message: string; response: QueryResponse }
type Clarification = { question: string; replies: string[] }

function clarificationPrefix({ question, replies }: Clarification) {
  const original = `Original question:\n${question}\n\nClarification reply:\n`
  return replies.length ? `${original}${replies.join('\n\n')}\n\n` : original
}

function ChatResponse({ response, onOpenCitation }: { response: QueryResponse; onOpenCitation: ChatPaneProps['onOpenCitation'] }) {
  if (response.status === 'needs_clarification') {
    return (
      <div className="rounded-lg border border-line bg-accent-soft p-3">
        <p className="font-medium text-accent">Clarification needed</p>
        <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{response.clarification}</p>
      </div>
    )
  }

  const insufficientEvidence = response.status === 'insufficient_evidence'
  return (
    <div className={`rounded-lg border p-3 ${insufficientEvidence ? 'border-red-500/50 bg-red-950/40' : 'border-line bg-panel'}`}>
      {insufficientEvidence && <p className="mb-1 font-semibold text-red-300">Insufficient evidence</p>}
      <p className="whitespace-pre-wrap wrap-anywhere">{response.answer}</p>
      {response.citations.length > 0 && (
        <div className="mt-3 border-t border-line pt-2 text-muted-ink">
          <p className="font-medium">Sources</p>
          <ul className="mt-2 grid gap-2">
            {response.citations.map((citation) => {
              const action = citation.pageNumber === null ? 'Open document' : `Open page ${citation.pageNumber}`
              const documentName = citation.filename.replace(/\.(pdf|md|markdown|txt)$/i, '').replaceAll('_', ' ').trim() || citation.filename
              return (
                <li key={citation.chunkId} className="min-w-0">
                  <button
                    type="button"
                    aria-controls="pdf-pane"
                    aria-label={`${action} · ${citation.filename}`}
                    title={citation.filename}
                    onClick={() => onOpenCitation(citation)}
                    className="grid min-h-11 w-full cursor-pointer gap-0.5 rounded-lg border border-line bg-accent-soft px-2.5 py-1.5 text-left text-sm wrap-anywhere hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span className="font-medium text-accent">{action}</span>
                    <span className="text-xs text-muted-ink">{documentName}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

export default function ChatPane({
  mobileActive, hasDocuments, restoring, query, onOpenCitation, sessionExpired, restartingBlocked, onRestartSession,
}: ChatPaneProps) {
  const conversationRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [clarification, setClarification] = useState<Clarification | null>(null)
  const [pending, setPending] = useState(false)
  const [issue, setIssue] = useState<RequestIssue | null>(null)
  const prefix = clarification ? clarificationPrefix(clarification) : ''
  const remainingLength = Math.max(0, MAX_QUESTION_LENGTH - prefix.length)
  const composerDisabled = restoring || !hasDocuments || remainingLength === 0
  const canSubmit = !composerDisabled && !sessionExpired && !pending && Boolean(draft.trim())

  useEffect(() => {
    const conversation = conversationRef.current
    if (conversation) conversation.scrollTop = conversation.scrollHeight
  }, [turns, pending, mobileActive])

  async function submitQuestion() {
    const message = draft.trim()
    if (!canSubmit || message.length > remainingLength || (issue?.retryAt && Date.now() < issue.retryAt)) return

    setPending(true)
    setIssue(null)
    try {
      const result = await query({ question: prefix + message })
      if (!result.ok) {
        if (!isInvalidSession(result)) setIssue(requestIssue(result))
        return
      }
      const turn = { id: crypto.randomUUID(), message, response: result.data }
      setTurns((previous) => [...previous, turn])
      setClarification(result.data.status === 'needs_clarification'
        ? { question: clarification?.question ?? message, replies: clarification ? [...clarification.replies, message] : [] }
        : null)
      setDraft('')
    } catch {
      setIssue({ message: 'The question could not be sent. Try again.', retryAt: Date.now() })
    } finally {
      setPending(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitQuestion()
  }

  return (
    <section
      id="chat-pane"
      aria-labelledby="chat-pane-title"
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden bg-workspace ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <header className="flex min-h-14 shrink-0 items-center border-b border-line bg-panel px-3 sm:px-4">
        <h2 id="chat-pane-title" className="text-lg font-semibold">Document Q&amp;A</h2>
      </header>
      <div
        ref={conversationRef}
        role="log"
        aria-label="Conversation"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-4"
      >
        <div className="mx-auto max-w-2xl space-y-4">
          {!turns.length && !pending && (
            <div className="grid min-h-36 place-content-center text-center">
              <h3 className="text-base font-semibold">No questions yet</h3>
            </div>
          )}
          {turns.map(({ id, message, response }) => (
            <div key={id} className="space-y-2">
              <p className={questionClass}>{message}</p>
              <ChatResponse response={response} onOpenCitation={onOpenCitation} />
            </div>
          ))}
          {pending && (
            <div className="space-y-2">
              <p className={questionClass}>{draft.trim()}</p>
              <WorkspaceProgress>Finding an answer…</WorkspaceProgress>
            </div>
          )}
        </div>
      </div>
      <footer className="max-h-3/5 shrink-0 overflow-y-auto overscroll-contain border-t border-line bg-panel p-3 sm:p-4">
        <form onSubmit={submit} className="mx-auto grid max-w-2xl gap-2">
          <label htmlFor="question" className="font-medium">
            {clarification ? 'Clarification reply' : 'Question'}
          </label>
          <textarea
            id="question"
            rows={2}
            enterKeyHint="send"
            maxLength={remainingLength}
            value={pending ? '' : draft}
            placeholder="Ask about your document…"
            onChange={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              if (!event.repeat) void submitQuestion()
            }}
            disabled={composerDisabled}
            readOnly={pending}
            className="max-h-32 min-w-0 resize-y rounded-md border border-line bg-workspace p-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
          />
          {restoring && <p className="text-muted-ink">Restoring uploaded documents…</p>}
          {!restoring && !hasDocuments && <p className="text-muted-ink">Upload a document to ask questions.</p>}
          {remainingLength === 0 && <p className="text-muted-ink">This thread reached the question limit. Start a new question.</p>}
          {issue && <p role="alert" className="wrap-anywhere text-muted-ink">{issue.message}</p>}
          {sessionExpired && <ExpiredSessionNotice busy={restartingBlocked || pending} onRestart={onRestartSession} />}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {clarification && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setClarification(null)
                  setDraft('')
                  setIssue((current) => current?.retryAt && Date.now() < current.retryAt ? current : null)
                }}
                className="min-h-11 rounded-md px-2 text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
              >
                Start a new question
              </button>
            )}
            {issue?.retryAt != null && !sessionExpired ? (
              <RetryButton
                key={issue.retryAt}
                retryAt={issue.retryAt}
                label="Retry question"
                className={submitClass}
                disabled={!canSubmit}
                onRetry={submitQuestion}
              />
            ) : (
              <button type="submit" disabled={!canSubmit} className={submitClass}>
                {clarification ? 'Send reply' : 'Ask question'}
              </button>
            )}
          </div>
        </form>
      </footer>
    </section>
  )
}
