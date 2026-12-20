import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { KEYBOARD_RESIZE_STEP_PERCENT } from '../constants'

type SplitDividerProps = {
  value: number
  min: number
  max: number
  paneWidth: number
  onResize: (percent: number) => void
}

export default function SplitDivider({ value, min, max, paneWidth, onResize }: SplitDividerProps) {
  const drag = useRef<{ pointerId: number; startX: number; startPercent: number } | null>(null)

  function resize(percent: number) {
    onResize(Math.max(min, Math.min(max, Math.round(percent))))
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag.current || paneWidth <= 0) return

    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startPercent: value }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start || start.pointerId !== event.pointerId || paneWidth <= 0) return

    const deltaPercent = (event.clientX - start.startX) / paneWidth * 100
    resize(start.startPercent + deltaPercent)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case 'ArrowLeft':
        resize(value - KEYBOARD_RESIZE_STEP_PERCENT)
        break
      case 'ArrowRight':
        resize(value + KEYBOARD_RESIZE_STEP_PERCENT)
        break
      case 'Home':
        resize(min)
        break
      case 'End':
        resize(max)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-labelledby="pdf-pane-title"
      aria-description="Resize the PDF and Q&A panes with the left and right arrow keys."
      aria-controls="pdf-pane"
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`PDF viewer ${value}%, Q&A ${100 - value}%`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointerId === event.pointerId) drag.current = null
      }}
      onKeyDown={handleKeyDown}
      className="group relative hidden touch-none cursor-col-resize place-items-center border-x border-line bg-workspace select-none hover:bg-accent-soft focus-visible:z-10 focus-visible:bg-accent-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent active:bg-accent-soft lg:grid"
    >
      <span aria-hidden="true" className="h-9 w-1 rounded-full bg-muted-ink group-hover:bg-accent group-focus-visible:bg-accent" />
    </div>
  )
}
