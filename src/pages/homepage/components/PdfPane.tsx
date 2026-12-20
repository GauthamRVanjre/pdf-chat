export default function PdfPane({ mobileActive }: { mobileActive: boolean }) {
  return (
    <section
      id="pdf-pane"
      aria-labelledby="pdf-pane-title"
      className={`flex min-w-0 flex-col ${mobileActive ? '' : 'max-lg:hidden'}`}
    >
      <header className="flex min-h-14 items-center border-b border-line bg-panel px-5">
        <h2 id="pdf-pane-title" className="text-base font-semibold">PDF viewer</h2>
      </header>
      <div className="grid min-h-96 flex-1 place-items-center p-6 sm:p-10">
        <div className="grid aspect-[4/5] w-full max-w-96 place-items-center rounded-sm border border-paper-line bg-paper px-6 py-8 text-center text-paper-ink shadow-xl shadow-black/20">
          <div>
            <h3 className="text-display font-semibold tracking-tight">No PDF open</h3>
            <p className="mt-2 text-paper-muted">Your document will appear here.</p>
          </div>
        </div>
      </div>
    </section>
  )
}
