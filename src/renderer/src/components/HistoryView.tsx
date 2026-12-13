import React, { useEffect, useMemo, useState } from 'react'
import { Clock, Globe, Search, Trash2, X } from 'lucide-react'
import { formatRelativeDay, getDomainLabel } from '../../../shared/format'
import type { HistoryEntry } from '../../../shared/types'

interface HistoryViewProps {
  activeTabId: string
}

export const HistoryView: React.FC<HistoryViewProps> = ({ activeTabId }) => {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [search, setSearch] = useState('')

  useEffect(() => {
    void window.cascade.getHistory().then(setEntries)
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return entries
    return entries.filter(
      (e) => e.title.toLowerCase().includes(q) || e.url.toLowerCase().includes(q)
    )
  }, [entries, search])

  const grouped = useMemo(() => {
    const groups: Record<'Today' | 'Yesterday' | 'Older', HistoryEntry[]> = {
      Today: [],
      Yesterday: [],
      Older: []
    }
    for (const item of filtered) {
      groups[formatRelativeDay(item.visitedAt)].push(item)
    }
    return (['Today', 'Yesterday', 'Older'] as const)
      .map((label) => ({ label, items: groups[label] }))
      .filter((g) => g.items.length > 0)
  }, [filtered])

  const handleRemove = async (id: string): Promise<void> => {
    await window.cascade.removeHistoryEntry(id)
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }

  const handleClear = async (): Promise<void> => {
    await window.cascade.clearHistory()
    setEntries([])
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0b0f18] px-6 py-7">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">History</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {entries.length} visited pages saved locally
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search history..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
            {entries.length > 0 && (
              <button
                onClick={() => void handleClear()}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-rose-500/10 hover:text-rose-500 text-xs font-medium flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>
        </div>

        {grouped.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#111622] p-12 text-center space-y-2">
            <Clock className="w-6 h-6 text-slate-400 mx-auto" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No browsing history yet
            </div>
            <p className="text-xs text-slate-500">
              Pages you visit in regular windows appear here unless disabled in Privacy Settings.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {grouped.map((g) => (
              <section key={g.label}>
                <h2 className="text-[11px] font-medium text-slate-400 px-1 pb-1.5">{g.label}</h2>
                <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111622] divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {g.items.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => void window.cascade.navigateTab(activeTabId, item.url)}
                      className="px-4 py-2.5 flex items-center gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03] transition"
                    >
                      {item.favicon ? (
                        <img src={item.favicon} alt="" className="w-4 h-4 rounded-sm shrink-0" />
                      ) : (
                        <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {getDomainLabel(item.url)} · {new Date(item.visitedAt).toLocaleTimeString()}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleRemove(item.id)
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-500 transition"
                        title="Remove from history"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
