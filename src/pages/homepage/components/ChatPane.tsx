import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_QUESTION_LENGTH, type ApiResult, type Citation, type QueryRequest, type QueryResponse } from '../../../api/contracts'
import { isInvalidSession, requestIssue, type RequestIssue } from '../requestIssue'
import ExpiredSessionNotice from './ExpiredSessionNotice'
import RetryButton from './RetryButton'

const submitClass = 'min-h-11 rounded-md bg-accent-fill px-3 font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50'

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

  return (
    <div className="rounded-lg border border-line bg-workspace p-3">
      {response.status === 'insufficient_evidence' && <p className="mb-1 font-medium">Insufficient evidence</p>}
      <p className="whitespace-pre-wrap wrap-anywhere">{response.answer}</p>
      {response.citations.length > 0 && (
        <div className="mt-3 border-t border-line pt-2 text-muted-ink">
          <p className="font-medium">Sources</p>
          <ul className="mt-1 space-y-1">
            {response.citations.map((citation) => (
              <li key={citation.chunkId}>
                <button
                  type="button"
                  aria-controls="pdf-pane"
                  onClick={() => onOpenCitation(citation)}
                  className="min-h-11 max-w-full cursor-pointer rounded px-1 text-left wrap-anywhere text-accent underline underline-offset-2 hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {citation.filename}{citation.pageNumber !== null ? ` · Page ${citation.pageNumber}` : ''}
                </button>
              </li>
            ))}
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
      className={`flex min-w-0 flex-col bg-panel ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <header className="flex min-h-14 items-center border-b border-line px-5">
        <h2 id="chat-pane-title" className="text-base font-semibold">Q&amp;A</h2>
      </header>
      <div
        ref={conversationRef}
        role="log"
        aria-label="Conversation"
        className="max-h-[55svh] min-h-44 flex-1 space-y-4 overflow-y-auto px-5 py-4"
      >
        {!turns.length && !pending && (
          <div className="grid min-h-36 place-content-center text-center">
            <h3 className="text-base font-semibold">No questions yet</h3>
            <p className="mt-2 text-muted-ink">Ask about an uploaded document.</p>
          </div>
        )}
        {turns.map(({ id, message, response }) => (
          <div key={id} className="space-y-2">
            <p className="ml-4 rounded-lg bg-accent-soft p-3 whitespace-pre-wrap wrap-anywhere">{message}</p>
            <ChatResponse response={response} onOpenCitation={onOpenCitation} />
          </div>
        ))}
        {pending && <p className="text-muted-ink">Checking your documents…</p>}
      </div>
      <form onSubmit={submit} className="grid gap-2 border-t border-line p-4">
        <label htmlFor="question" className="font-medium">
          {clarification ? 'Clarification reply' : 'Question'}
        </label>
        <textarea
          id="question"
          rows={2}
          maxLength={remainingLength}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          disabled={composerDisabled}
          readOnly={pending}
          className="min-w-0 resize-y rounded-md border border-line bg-workspace p-2 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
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
    </section>
  )
}
