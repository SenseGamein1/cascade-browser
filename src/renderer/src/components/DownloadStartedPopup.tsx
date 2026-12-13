import React, { useEffect, useState } from 'react'
import { ArrowUpRight, FolderOpen, Pause, Play, Sparkles, X } from 'lucide-react'
import { formatBytes, formatEta, formatSpeed, getDomainLabel } from '../../../shared/format'
import type { BrowserSnapshot, DownloadEngineSnapshot, DownloadItemRecord } from '../../../shared/types'
import { CategoryIconBadge, getStatusAccent } from './CategoryBadge'

export const DownloadStartedPopup: React.FC = () => {
  const [browser, setBrowser] = useState<BrowserSnapshot | null>(null)
  const [snapshot, setSnapshot] = useState<DownloadEngineSnapshot | null>(null)
  const [targetId, setTargetId] = useState<string | null>(null)

  useEffect(() => {
    void window.cascade.getBrowserSnapshot().then(setBrowser)
    void window.cascade.getDownloadSnapshot().then((snap) => {
      setSnapshot(snap)
      if (snap.items.length > 0) {
        setTargetId((prev) => prev ?? snap.items[0].id)
      }
    })

    const unsubB = window.cascade.onBrowserStateChanged(setBrowser)
    const unsubD = window.cascade.onDownloadSnapshotUpdated(setSnapshot)
    const unsubS = window.cascade.onDownloadStarted((ev) => {
      setTargetId(ev.item.id)
    })

    return () => {
      unsubB()
      unsubD()
      unsubS()
    }
  }, [])

  useEffect(() => {
    if (!browser) return
    const root = document.documentElement
    root.classList.toggle('dark', browser.resolvedDark)
    root.dataset.accent = browser.settings.accentTheme || 'sapphire'
    root.dataset.surface = browser.settings.surfaceStyle || 'frosted'
    root.dataset.font = browser.settings.fontScale || 'default'
  }, [
    browser?.resolvedDark,
    browser?.settings.accentTheme,
    browser?.settings.surfaceStyle,
    browser?.settings.fontScale
  ])

  const item: DownloadItemRecord | undefined =
    snapshot?.items.find((d) => d.id === targetId) ?? snapshot?.items[0]

  if (!item) {
    return null
  }

  const pct =
    item.totalBytes > 0
      ? Math.min(100, Math.round((item.downloadedBytes / item.totalBytes) * 100))
      : item.status === 'completed'
        ? 100
        : 0
  const accent = getStatusAccent(item.status, Boolean(item.speedLimitBps))

  return (
    <div
      onMouseEnter={() => void window.cascade.setDownloadPopupHover(true)}
      onMouseLeave={() => void window.cascade.setDownloadPopupHover(false)}
      className="h-screen w-screen p-1.5 bg-transparent select-none"
    >
      <div className="h-full w-full glass-elevated rounded-2xl p-3 shadow-glass dark:shadow-glass-dark flex flex-col justify-between border border-sky-500/25">
        {/* Top Row: Status Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {item.status === 'completed'
                ? 'Download completed'
                : item.status === 'paused'
                  ? 'Download paused'
                  : 'Download started'}
            </span>
          </div>
          <button
            onClick={() => void window.cascade.dismissDownloadPopup()}
            className="p-1 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
            aria-label="Dismiss popup"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Middle Row: File Info & Progress */}
        <div className="flex items-center gap-2.5 min-w-0">
          <CategoryIconBadge category={item.category} size="sm" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {item.filename}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
              <span>{getDomainLabel(item.url)}</span>
              <span>·</span>
              <span>
                {formatBytes(item.downloadedBytes)}
                {item.totalBytes > 0 ? ` / ${formatBytes(item.totalBytes)}` : ''}
              </span>
              {item.status === 'downloading' && (
                <>
                  <span>·</span>
                  <span className="font-mono text-sky-600 dark:text-sky-400">
                    {formatSpeed(item.speedBps)}
                  </span>
                  <span>· {formatEta(item.etaSeconds)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Progress + Actions */}
        <div className="space-y-2">
          <div className="h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${accent.barCls} transition-all duration-300`}
              style={{ width: `${item.status === 'queued' ? 12 : pct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {item.status === 'downloading' && (
                <button
                  onClick={() => void window.cascade.pauseDownload(item.id)}
                  className="px-2 py-1 rounded-lg bg-slate-900/5 dark:bg-white/10 hover:bg-amber-500/20 text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 transition"
                >
                  <Pause className="w-3 h-3" />
                  <span>Pause</span>
                </button>
              )}
              {(item.status === 'paused' || item.status === 'error') && (
                <button
                  onClick={() => void window.cascade.resumeDownload(item.id)}
                  className="px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-medium text-sky-600 dark:text-sky-300 flex items-center gap-1 transition"
                >
                  <Play className="w-3 h-3" />
                  <span>Resume</span>
                </button>
              )}
              {item.status === 'completed' && (
                <button
                  onClick={() => void window.cascade.showDownloadedInFolder(item.id)}
                  className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1 transition"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Show in Folder</span>
                </button>
              )}
            </div>

            <button
              onClick={() => void window.cascade.openStudioFromPopup()}
              className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-[11px] font-semibold flex items-center gap-1 hover:brightness-105 transition"
            >
              <span>Downloads Studio</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
