import { useRef, useState } from 'react'

/** Copies text and reports it for 1.2s. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  const timer = useRef(0)
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      return
    }
    setCopied(value)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(null), 1200)
  }
  return { copied, copy }
}
