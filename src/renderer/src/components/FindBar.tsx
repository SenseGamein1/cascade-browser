import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import type { FindResult } from '../../../shared/types'

interface FindBarProps {
  activeTabId: string
  result: FindResult | null
  onClose: () => void
}

export const FindBar: React.FC<FindBarProps> = ({ activeTabId, result, onClose }) => {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const triggerFind = (text: string, forward = true, findNext = false): void => {
    if (!text.trim()) {
      void window.cascade.stopFindInPage(activeTabId)
      return
    }
    void window.cascade.findInPage(activeTabId, text, { forward, findNext })
  }

  return (
    <div className="h-9 px-4 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-end gap-2 bg-white/80 dark:bg-[#0f1420]/90">
      <div className="flex items-center gap-2 px-2.5 h-7 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] w-64">
        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            triggerFind(e.target.value, true, false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              triggerFind(query, !e.shiftKey, true)
            } else if (e.key === 'Escape') {
              void window.cascade.stopFindInPage(activeTabId)
              onClose()
            }
          }}
          placeholder="Find in page..."
          className="flex-1 bg-transparent text-xs outline-none"
        />
        {query && result && (
          <span className="text-[11px] tabular-nums text-slate-400">
            {result.matches > 0 ? `${result.activeMatchOrdinal}/${result.matches}` : '0/0'}
          </span>
        )}
      </div>
      <button
        onClick={() => triggerFind(query, false, true)}
        className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500"
        title="Previous match (Shift + Enter)"
      >
        <ChevronUp className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => triggerFind(query, true, true)}
        className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500"
        title="Next match (Enter)"
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={() => {
          void window.cascade.stopFindInPage(activeTabId)
          onClose()
        }}
        className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500"
        title="Close Find Bar (Esc)"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}
