export default function WorkspaceProgress({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center gap-2 rounded-md border border-line bg-accent-soft px-3 py-2 text-accent">
      <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  )
}
