import { useEffect, useState } from 'react'

type RetryButtonProps = {
  retryAt: number
  label: string
  className: string
  disabled?: boolean
  onRetry: () => void
}

export default function RetryButton({ retryAt, label, className, disabled, onRetry }: RetryButtonProps) {
  function secondsRemaining() {
    return Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
  }

  const [seconds, setSeconds] = useState(secondsRemaining)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
      setSeconds(remaining)
      if (remaining === 0) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [retryAt])

  return (
    <button
      type="button"
      disabled={disabled || seconds > 0}
      className={className}
      onClick={() => { if (Date.now() >= retryAt) onRetry() }}
    >
      {seconds > 0 ? `Retry in ${seconds}s` : label}
    </button>
  )
}
