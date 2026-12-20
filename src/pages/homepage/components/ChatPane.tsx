export default function ChatPane({ mobileActive }: { mobileActive: boolean }) {
  return (
    <section
      id="chat-pane"
      aria-labelledby="chat-pane-title"
      className={`flex min-w-0 flex-col bg-panel ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <header className="flex min-h-14 items-center border-b border-line px-5">
        <h2 id="chat-pane-title" className="text-base font-semibold">Q&amp;A</h2>
      </header>
      <div className="grid min-h-56 flex-1 place-items-center px-5 py-8 text-center">
        <div>
          <span className="mx-auto mb-4 grid size-11 place-items-center rounded-xl bg-accent-soft text-accent">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5"
            >
              <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
              <path d="M8 9h8m-8 4h5" />
            </svg>
          </span>
          <h3 className="text-base font-semibold">No questions yet</h3>
          <p className="mt-2 text-muted-ink">Questions and answers will appear here.</p>
        </div>
      </div>
    </section>
  )
}
