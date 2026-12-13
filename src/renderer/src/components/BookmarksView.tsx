import React, { useMemo, useState } from 'react'
import { Bookmark, Download, Globe, Pencil, Search, Trash2, Check, X } from 'lucide-react'
import { isInternalUrl } from '../../../shared/format'
import type { BookmarkItem } from '../../../shared/types'

interface BookmarksViewProps {
  bookmarks: BookmarkItem[]
  activeTabId: string
}

export const BookmarksView: React.FC<BookmarksViewProps> = ({ bookmarks, activeTabId }) => {
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editUrl, setEditUrl] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return bookmarks
    return bookmarks.filter(
      (b) => b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q)
    )
  }, [bookmarks, search])

  const startEdit = (bm: BookmarkItem): void => {
    setEditingId(bm.id)
    setEditTitle(bm.title)
    setEditUrl(bm.url)
  }

  const saveEdit = async (id: string): Promise<void> => {
    await window.cascade.updateBookmark(id, {
      title: editTitle.trim() || editUrl.trim(),
      url: editUrl.trim()
    })
    setEditingId(null)
  }

  const exportHtml = async (): Promise<void> => {
    const html = await window.cascade.exportBookmarksHtml()
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'cascade-bookmarks.html'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0b0f18] px-6 py-7">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Bookmarks</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {bookmarks.length} saved bookmarks
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bookmarks..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            <button
              onClick={() => void exportHtml()}
              className="h-8 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export HTML</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111622] divide-y divide-slate-200/70 dark:divide-white/[0.06]">
          {filtered.map((bm) => (
            <div
              key={bm.id}
              className="px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.025] transition"
            >
              {isInternalUrl(bm.url) ? (
                <Bookmark className="w-4 h-4 text-sky-500 shrink-0" />
              ) : bm.favicon ? (
                <img src={bm.favicon} alt="" className="w-4 h-4 rounded-sm shrink-0" />
              ) : (
                <Globe className="w-4 h-4 text-slate-400 shrink-0" />
              )}

              {editingId === bm.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-white/10 bg-transparent text-xs flex-1 outline-none"
                  />
                  <input
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-white/10 bg-transparent text-xs font-mono flex-1 outline-none"
                  />
                  <button
                    onClick={() => void saveEdit(bm.id)}
                    className="p-1 text-emerald-500"
                    title="Save"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="p-1 text-slate-400"
                    title="Cancel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div
                    onClick={() => void window.cascade.navigateTab(activeTabId, bm.url)}
                    className="flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {bm.title}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono truncate">{bm.url}</div>
                  </div>
                  <button
                    onClick={() => startEdit(bm)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    title="Edit bookmark"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => void window.cascade.removeBookmark(bm.id)}
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-500"
                    title="Delete bookmark"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
