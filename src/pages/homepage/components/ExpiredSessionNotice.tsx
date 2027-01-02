export default function ExpiredSessionNotice({ busy, onRestart }: { busy: boolean; onRestart: () => void }) {
  return (
    <div className="space-y-2 rounded-md border border-line bg-workspace p-3">
      <p role="status" className="text-muted-ink">Your session expired. Start a new session to re-upload the documents in this workspace.</p>
      <button
        type="button"
        disabled={busy}
        onClick={onRestart}
        className="min-h-11 rounded-md border border-line px-3 text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
      >
        Start new session and re-upload
      </button>
    </div>
  )
}
