import React, { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  FolderOpen,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  X
} from 'lucide-react'
import { formatBytes, formatEta, formatSpeed, INTERNAL_URLS } from '../../../shared/format'
import type { DownloadEngineSnapshot } from '../../../shared/types'
import { CategoryIconBadge, getStatusAccent } from './CategoryBadge'
import { SpeedLimitPopover } from './SpeedLimitPopover'

interface MiniHudDrawerProps {
  snapshot: DownloadEngineSnapshot
  onClose: () => void
}

export const MiniHudDrawer: React.FC<MiniHudDrawerProps> = ({ snapshot, onClose }) => {
  const [openLimitId, setOpenLimitId] = useState<string | null>(null)
  const recentItems = snapshot.items.slice(0, 8)

  useEffect(() => {
    void window.cascade.refreshFilePresence()
  }, [])

  return (
    <aside className="w-[390px] shrink-0 h-full glass-elevated border-y-0 border-r-0 flex flex-col z-20 shadow-glass dark:shadow-glass-dark">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-900/[0.06] dark:border-white/[0.1]">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Downloads
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {snapshot.activeCount} active · {formatSpeed(snapshot.aggregateSpeedBps)}
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-xl hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300 transition"
          aria-label="Close Mini-HUD"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Global Speed Cap Strip */}
      <div className="px-4 py-2.5 border-b border-slate-900/[0.06] dark:border-white/[0.1] bg-slate-900/[0.02] dark:bg-white/[0.03]">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
            Global Bandwidth Cap
          </span>
          <span className="font-mono text-amber-600 dark:text-amber-400">
            {snapshot.effectiveGlobalLimitBps
              ? formatSpeed(snapshot.effectiveGlobalLimitBps)
              : 'Unlimited'}
          </span>
        </div>
        <div className="flex gap-1">
          {[
            { label: 'Max', bps: null },
            { label: '500 KB/s', bps: 500 * 1024 },
            { label: '1 MB/s', bps: 1024 * 1024 },
            { label: '5 MB/s', bps: 5 * 1024 * 1024 }
          ].map((preset) => {
            const active = snapshot.globalSpeedLimitBps === preset.bps
            return (
              <button
                key={preset.label}
                onClick={() => void window.cascade.setGlobalSpeedLimit(preset.bps)}
                className={`flex-1 py-1 rounded-lg text-[11px] font-medium transition ${
                  active
                    ? preset.bps === null
                      ? 'accent-bg'
                      : 'bg-amber-500 text-white'
                    : 'bg-slate-900/5 dark:bg-white/5 hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Download List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {recentItems.length === 0 ? (
          <div className="text-center py-12 px-4 text-xs text-slate-500 dark:text-slate-400">
            No downloads yet. Any file you download in Cascade will appear here with live speed
            throttling.
          </div>
        ) : (
          recentItems.map((item) => {
            const isDeleted = item.status === 'completed' && Boolean(item.fileMissing)
            const pct =
              item.totalBytes > 0
                ? Math.min(100, Math.round((item.downloadedBytes / item.totalBytes) * 100))
                : item.status === 'completed'
                  ? 100
                  : 0
            const isThrottled = Boolean(item.speedLimitBps)
            const accent = getStatusAccent(item.status, isThrottled)

            return (
              <div
                key={item.id}
                className="relative rounded-xl border surface-card p-3 space-y-2 transition hover:ring-1 hover:ring-sky-500/30"
              >
                <div className="flex items-start gap-2.5">
                  <div className={isDeleted ? 'opacity-40 grayscale' : ''}>
                    <CategoryIconBadge category={item.category} size="sm" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-xs font-semibold truncate ${
                        isDeleted
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {item.filename}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                      <span>{formatBytes(item.downloadedBytes)}</span>
                      {item.totalBytes > 0 && <span>/ {formatBytes(item.totalBytes)}</span>}
                      {isDeleted && <span className="text-rose-400">Deleted</span>}
                      {item.status === 'downloading' && (
                        <span className="font-mono text-sky-600 dark:text-sky-400">
                          {formatSpeed(item.speedBps)} · {formatEta(item.etaSeconds)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {item.status !== 'completed' && (
                  <div className="h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${accent.barCls} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-0.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      isDeleted
                        ? 'bg-rose-500/15 text-rose-500 dark:text-rose-300'
                        : accent.badgeCls
                    }`}
                  >
                    {isDeleted ? 'Removed' : accent.label}
                    {!isDeleted && isThrottled && item.speedLimitBps
                      ? ` · ${formatSpeed(item.speedLimitBps)}`
                      : ''}
                  </span>

                  <div className="flex items-center gap-1">
                    {(item.status === 'downloading' ||
                      item.status === 'paused' ||
                      item.status === 'queued') && (
                      <button
                        onClick={() =>
                          setOpenLimitId(openLimitId === item.id ? null : item.id)
                        }
                        className={`p-1.5 rounded-lg text-xs transition ${
                          isThrottled
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            : 'hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 dark:text-slate-300'
                        }`}
                        title="Throttle download speed"
                      >
                        <Gauge className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {item.status === 'downloading' && (
                      <button
                        onClick={() => void window.cascade.pauseDownload(item.id)}
                        className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition"
                        title="Pause"
                      >
                        <Pause className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {(item.status === 'paused' || item.status === 'error') && (
                      <button
                        onClick={() => void window.cascade.resumeDownload(item.id)}
                        className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-sky-600 dark:text-sky-400 transition"
                        title="Resume"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {item.status === 'completed' && !isDeleted && (
                      <button
                        onClick={() => void window.cascade.showDownloadedInFolder(item.id)}
                        className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-emerald-600 dark:text-emerald-400 transition"
                        title="Show in Folder"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {item.status === 'completed' && isDeleted && (
                      <button
                        onClick={() => void window.cascade.restartDownload(item.id)}
                        className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-sky-600 dark:text-sky-400 transition"
                        title="Re-download"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {openLimitId === item.id && (
                  <div className="mt-2 flex justify-end">
                    <SpeedLimitPopover
                      currentBps={item.speedLimitBps}
                      onChange={(bps) => void window.cascade.setFileSpeedLimit(item.id, bps)}
                      onClose={() => setOpenLimitId(null)}
                    />
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Footer */}
      <div className="p-3 border-t border-slate-900/[0.06] dark:border-white/[0.1]">
        <button
          onClick={() => {
            onClose()
            void window.cascade.createTab(INTERNAL_URLS.DOWNLOADS)
          }}
          className="w-full py-2.5 px-4 rounded-xl accent-bg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition"
        >
          <span>Open All Downloads</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>
    </aside>
  )
}
