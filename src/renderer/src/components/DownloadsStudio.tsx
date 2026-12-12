import React, { useMemo, useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FolderOpen,
  Gauge,
  Hash,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
  AlertCircle
} from 'lucide-react'
import {
  formatBytes,
  formatCountdown,
  formatEta,
  formatSpeed,
  getDomainLabel,
  SPEED_PRESETS_BPS
} from '../../../shared/format'
import type {
  DownloadEngineSnapshot,
  DownloadItemRecord,
  DownloadPriority,
  PostAction
} from '../../../shared/types'
import { CascadeLogo } from './CascadeLogo'
import { CategoryIconBadge, getStatusAccent } from './CategoryBadge'
import { SpeedLimitPopover } from './SpeedLimitPopover'
import { SpeedSparkline } from './SpeedSparkline'

type FilterTab =
  | 'all'
  | 'active'
  | 'completed'
  | 'paused'
  | 'videos'
  | 'archives'
  | 'documents'
  | 'apps'

interface DownloadsStudioProps {
  snapshot: DownloadEngineSnapshot
}

export const DownloadsStudio: React.FC<DownloadsStudioProps> = ({ snapshot }) => {
  const [filter, setFilter] = useState<FilterTab>('all')
  const [search, setSearch] = useState('')
  const [openLimitId, setOpenLimitId] = useState<string | null>(null)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [showAddModal, setShowAddModal] = useState(false)

  // Add Download form state
  const [newUrl, setNewUrl] = useState('')
  const [newFilename, setNewFilename] = useState('')
  const [newPriority, setNewPriority] = useState<DownloadPriority>('normal')
  const [newLimitBps, setNewLimitBps] = useState<number | null>(null)
  const [newSegments, setNewSegments] = useState<number>(4)
  const [newScheduleDelayMin, setNewScheduleDelayMin] = useState<number>(0)
  const [newPostAction, setNewPostAction] = useState<PostAction>('notify')

  // Checksum verification local UI state
  const [expectedHashes, setExpectedHashes] = useState<Record<string, string>>({})
  const [hashMatches, setHashMatches] = useState<Record<string, boolean | undefined>>({})
  const [hashingId, setHashingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return snapshot.items.filter((item) => {
      if (filter === 'active') {
        if (item.status !== 'downloading' && item.status !== 'queued' && item.status !== 'scheduled') {
          return false
        }
      } else if (filter === 'completed' && item.status !== 'completed') {
        return false
      } else if (filter === 'paused' && item.status !== 'paused' && item.status !== 'error') {
        return false
      } else if (filter === 'videos' && item.category !== 'videos') {
        return false
      } else if (filter === 'archives' && item.category !== 'archives') {
        return false
      } else if (filter === 'documents' && item.category !== 'documents') {
        return false
      } else if (filter === 'apps' && item.category !== 'installers') {
        return false
      }

      if (!q) return true
      return (
        item.filename.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      )
    })
  }, [snapshot.items, filter, search])

  const filterTabs: Array<{ id: FilterTab; label: string; count: number }> = useMemo(() => {
    const items = snapshot.items
    return [
      { id: 'all', label: 'All', count: items.length },
      {
        id: 'active',
        label: 'Active',
        count: items.filter((i) => ['downloading', 'queued', 'scheduled'].includes(i.status)).length
      },
      {
        id: 'completed',
        label: 'Completed',
        count: items.filter((i) => i.status === 'completed').length
      },
      {
        id: 'paused',
        label: 'Paused',
        count: items.filter((i) => i.status === 'paused' || i.status === 'error').length
      },
      { id: 'videos', label: 'Videos', count: items.filter((i) => i.category === 'videos').length },
      {
        id: 'archives',
        label: 'Archives',
        count: items.filter((i) => i.category === 'archives').length
      },
      {
        id: 'documents',
        label: 'Documents',
        count: items.filter((i) => i.category === 'documents').length
      },
      {
        id: 'apps',
        label: 'Apps',
        count: items.filter((i) => i.category === 'installers').length
      }
    ]
  }, [snapshot.items])

  const toggleExpand = (id: string): void => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const cyclePriority = (item: DownloadItemRecord): void => {
    const order: DownloadPriority[] = ['high', 'normal', 'low']
    const next = order[(order.indexOf(item.priority) + 1) % order.length]
    void window.cascade.setDownloadPriority(item.id, next)
  }

  const handleAddSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanUrl = newUrl.trim()
    if (!cleanUrl) return
    const scheduledAt =
      newScheduleDelayMin > 0 ? Date.now() + newScheduleDelayMin * 60_000 : null

    await window.cascade.addDownload({
      url: cleanUrl,
      filename: newFilename.trim() || undefined,
      priority: newPriority,
      speedLimitBps: newLimitBps,
      segments: newSegments,
      scheduledAt,
      postAction: newPostAction
    })

    setNewUrl('')
    setNewFilename('')
    setNewScheduleDelayMin(0)
    setShowAddModal(false)
  }

  const handleVerifyChecksum = async (id: string): Promise<void> => {
    setHashingId(id)
    try {
      const res = await window.cascade.computeChecksum(id, expectedHashes[id])
      setHashMatches((prev) => ({ ...prev, [id]: res.matches }))
    } finally {
      setHashingId(null)
    }
  }

  const handleCopyUrl = async (item: DownloadItemRecord): Promise<void> => {
    await navigator.clipboard.writeText(item.url)
    setCopiedId(item.id)
    setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500)
  }

  return (
    <div className="h-full overflow-y-auto cascade-ambient-bg px-6 py-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Hero Overview Bar */}
        <section className="glass-panel rounded-3xl p-5 shadow-glass dark:shadow-glass-dark">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-3">
                <CascadeLogo className="w-10 h-10 shrink-0" />
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Downloads Studio
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Real-time per-file bandwidth control, multi-segment acceleration &amp; smart
                    auto-sorting
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div className="px-3 py-1.5 rounded-2xl bg-sky-500/12 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
                  <span>{snapshot.activeCount} Active</span>
                  <span className="font-mono">· {formatSpeed(snapshot.aggregateSpeedBps)}</span>
                </div>
                <div className="px-3 py-1.5 rounded-2xl bg-violet-500/12 text-violet-700 dark:text-violet-300 text-xs font-semibold">
                  {snapshot.queuedCount} Queued
                </div>
                <div className="px-3 py-1.5 rounded-2xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  {snapshot.completedCount} Completed
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  onClick={() => setShowAddModal(true)}
                  className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:brightness-105 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-sky-500/25 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Download</span>
                </button>
                <button
                  onClick={() => void window.cascade.pauseAllDownloads()}
                  className="px-3 py-2 rounded-2xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition"
                >
                  <Pause className="w-3.5 h-3.5 text-amber-500" />
                  <span>Pause All</span>
                </button>
                <button
                  onClick={() => void window.cascade.resumeAllDownloads()}
                  className="px-3 py-2 rounded-2xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition"
                >
                  <Play className="w-3.5 h-3.5 text-sky-500" />
                  <span>Resume All</span>
                </button>
                <button
                  onClick={() => void window.cascade.clearCompletedDownloads()}
                  className="px-3 py-2 rounded-2xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition"
                >
                  <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>Clear History</span>
                </button>
              </div>
            </div>

            {/* Right: Sparkline + Global Limiter */}
            <div className="lg:w-[360px] space-y-3 bg-slate-900/[0.03] dark:bg-white/[0.03] rounded-2xl p-3.5 ring-1 ring-slate-900/[0.05] dark:ring-white/[0.06]">
              <SpeedSparkline
                history={snapshot.speedHistory}
                currentSpeed={snapshot.aggregateSpeedBps}
              />

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
                    Global Bandwidth Cap
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    {snapshot.globalSpeedLimitBps
                      ? formatSpeed(snapshot.globalSpeedLimitBps)
                      : 'Unlimited'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20480}
                  step={128}
                  value={
                    snapshot.globalSpeedLimitBps
                      ? Math.min(20480, Math.round(snapshot.globalSpeedLimitBps / 1024))
                      : 0
                  }
                  onChange={(e) => {
                    const kb = Number(e.target.value)
                    void window.cascade.setGlobalSpeedLimit(kb <= 0 ? null : kb * 1024)
                  }}
                  className="w-full accent-sky-500 cursor-pointer h-1.5"
                />
                <div className="flex flex-wrap gap-1">
                  {SPEED_PRESETS_BPS.map((preset) => {
                    const active = snapshot.globalSpeedLimitBps === preset.bps
                    return (
                      <button
                        key={preset.label}
                        onClick={() => void window.cascade.setGlobalSpeedLimit(preset.bps)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-medium transition ${
                          active
                            ? preset.bps === null
                              ? 'bg-sky-500 text-white'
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
            </div>
          </div>
        </section>

        {/* Filter Pills + Live Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {filterTabs.map((tab) => {
              const active = filter === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-2xl text-xs font-medium transition flex items-center gap-1.5 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                      : 'glass-panel text-slate-600 dark:text-slate-300 hover:bg-white/90 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      active
                        ? 'bg-white/20 dark:bg-slate-900/15'
                        : 'bg-slate-900/5 dark:bg-white/10'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="glass-panel rounded-2xl px-3 h-9 flex items-center gap-2 md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by filename or source..."
              className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none"
            />
            {search && (
              <button onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Download Cards */}
        {filteredItems.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-500 mx-auto flex items-center justify-center">
              <Plus className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {snapshot.items.length === 0
                ? 'Ready for your first download'
                : 'No downloads match this filter'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Browse any website in Cascade or click &ldquo;New Download&rdquo; to queue a direct
              URL with live per-file throttling, multi-thread acceleration, and checksum verification.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const pct =
                item.totalBytes > 0
                  ? Math.min(100, Math.round((item.downloadedBytes / item.totalBytes) * 100))
                  : item.status === 'completed'
                    ? 100
                    : 0
              const isThrottled = Boolean(item.speedLimitBps)
              const accent = getStatusAccent(item.status, isThrottled)
              const expanded = Boolean(expandedIds[item.id])

              return (
                <article
                  key={item.id}
                  className={`glass-panel rounded-3xl p-4 transition-all duration-200 hover:ring-1 hover:ring-sky-500/30 relative ${
                    openLimitId === item.id ? 'z-40' : 'z-0'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center gap-3.5">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <CategoryIconBadge category={item.category} />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-md">
                            {item.filename}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${accent.badgeCls}`}
                          >
                            {accent.label}
                          </span>
                          <button
                            onClick={() => cyclePriority(item)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize transition ${
                              item.priority === 'high'
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                : item.priority === 'low'
                                  ? 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
                                  : 'bg-sky-500/10 text-sky-600 dark:text-sky-300'
                            }`}
                            title="Click to cycle priority (High / Normal / Low)"
                          >
                            {item.priority}
                          </button>
                          {item.segmentsActual > 1 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/12 text-indigo-600 dark:text-indigo-300">
                              {item.segmentsActual}× threads
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                          <span>{getDomainLabel(item.url)}</span>
                          <span>·</span>
                          <span>
                            {formatBytes(item.downloadedBytes)}
                            {item.totalBytes > 0 ? ` / ${formatBytes(item.totalBytes)}` : ''}
                          </span>
                          {item.status === 'downloading' && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-sky-600 dark:text-sky-400 font-medium">
                                {formatSpeed(item.speedBps)}
                              </span>
                              <span>·</span>
                              <span>ETA {formatEta(item.etaSeconds)}</span>
                            </>
                          )}
                          {item.status === 'scheduled' && item.scheduledAt && (
                            <>
                              <span>·</span>
                              <span className="text-violet-600 dark:text-violet-300 flex items-center gap-1">
                                <CalendarClock className="w-3 h-3" />
                                Starts in {formatCountdown(item.scheduledAt)}
                              </span>
                            </>
                          )}
                          {item.errorMessage && (
                            <span className="text-rose-500 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              {item.errorMessage}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Quick Actions */}
                    <div className="flex items-center gap-1.5 shrink-0 relative">
                      {/* Inline Speed-Limit Button + Popover */}
                      {item.status !== 'completed' && item.status !== 'cancelled' && (
                        <div className="relative">
                          <button
                            onClick={() =>
                              setOpenLimitId(openLimitId === item.id ? null : item.id)
                            }
                            className={`h-8 px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition ${
                              isThrottled
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/25'
                                : 'bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-600 dark:text-slate-300'
                            }`}
                            title="Set live speed cap for this file"
                          >
                            <Gauge className="w-3.5 h-3.5" />
                            <span className="font-mono text-[11px]">
                              {item.speedLimitBps ? formatSpeed(item.speedLimitBps) : 'Max'}
                            </span>
                          </button>

                          {openLimitId === item.id && (
                            <div className="absolute right-0 top-10 z-30">
                              <SpeedLimitPopover
                                title="File Speed Cap"
                                currentBps={item.speedLimitBps}
                                onChange={(bps) =>
                                  void window.cascade.setFileSpeedLimit(item.id, bps)
                                }
                                onClose={() => setOpenLimitId(null)}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {item.status === 'downloading' && (
                        <button
                          onClick={() => void window.cascade.pauseDownload(item.id)}
                          className="h-8 w-8 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-amber-500/20 text-slate-700 dark:text-slate-200 flex items-center justify-center transition"
                          title="Pause"
                        >
                          <Pause className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {(item.status === 'paused' ||
                        item.status === 'queued' ||
                        item.status === 'scheduled') && (
                        <button
                          onClick={() => void window.cascade.resumeDownload(item.id)}
                          className="h-8 w-8 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 flex items-center justify-center transition"
                          title="Start / Resume"
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {item.status === 'error' && (
                        <button
                          onClick={() => void window.cascade.retryDownload(item.id)}
                          className="h-8 w-8 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 flex items-center justify-center transition"
                          title="Retry"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {item.status !== 'completed' && item.status !== 'cancelled' && (
                        <button
                          onClick={() => void window.cascade.cancelDownload(item.id)}
                          className="h-8 w-8 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-rose-500/20 hover:text-rose-500 text-slate-500 dark:text-slate-400 flex items-center justify-center transition"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {item.status === 'completed' && (
                        <>
                          <button
                            onClick={() => void window.cascade.openDownloadedFile(item.id)}
                            className="h-8 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-1 transition"
                            title="Open File"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open</span>
                          </button>
                          <button
                            onClick={() => void window.cascade.showDownloadedInFolder(item.id)}
                            className="h-8 w-8 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-600 dark:text-slate-300 flex items-center justify-center transition"
                            title="Show in Folder"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        onClick={() => toggleExpand(item.id)}
                        className="h-8 w-8 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-500 dark:text-slate-400 flex items-center justify-center transition"
                        title="Toggle Inspector"
                      >
                        {expanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Animated Progress Bar */}
                  {item.status !== 'completed' && (
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex-1 h-2 rounded-full bg-slate-900/[0.07] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${accent.barCls} transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 w-9 text-right">
                        {pct}%
                      </span>
                    </div>
                  )}

                  {/* Expandable Inspector Drawer */}
                  {expanded && (
                    <div className="mt-3.5 pt-3.5 border-t border-slate-900/[0.06] dark:border-white/[0.08] space-y-3 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Source URL
                          </span>
                          <div className="flex items-center gap-2 bg-slate-900/[0.04] dark:bg-white/[0.05] rounded-xl px-2.5 py-1.5">
                            <span className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300 flex-1">
                              {item.url}
                            </span>
                            <button
                              onClick={() => void handleCopyUrl(item)}
                              className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 shrink-0"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Save Location
                          </span>
                          <div className="bg-slate-900/[0.04] dark:bg-white/[0.05] rounded-xl px-2.5 py-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
                            {item.savePath}
                          </div>
                        </div>
                      </div>

                      {/* Segment Visualizer */}
                      {item.segments.length > 1 && (
                        <div className="space-y-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Segment Workers ({item.segments.length})
                          </span>
                          <div className="grid grid-cols-4 md:grid-cols-8 gap-1.5">
                            {item.segments.map((seg) => {
                              const total = Math.max(1, seg.end - seg.start + 1)
                              const spct = Math.min(100, Math.round((seg.downloaded / total) * 100))
                              return (
                                <div
                                  key={seg.index}
                                  className="rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.05] p-1.5 space-y-1"
                                >
                                  <div className="flex justify-between text-[10px] font-mono text-slate-500">
                                    <span>#{seg.index + 1}</span>
                                    <span>{spct}%</span>
                                  </div>
                                  <div className="h-1 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full bg-sky-500 rounded-full"
                                      style={{ width: `${spct}%` }}
                                    />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* Checksum Verifier */}
                      {item.status === 'completed' && (
                        <div className="bg-slate-900/[0.03] dark:bg-white/[0.04] rounded-2xl p-3 space-y-2">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-emerald-500" />
                              Checksum Verification (SHA-256 &amp; MD5)
                            </span>
                            <button
                              disabled={hashingId === item.id}
                              onClick={() => void handleVerifyChecksum(item.id)}
                              className="px-3 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1.5 transition"
                            >
                              <Hash className="w-3.5 h-3.5" />
                              <span>
                                {hashingId === item.id ? 'Computing...' : 'Compute & Verify'}
                              </span>
                            </button>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={expectedHashes[item.id] ?? ''}
                              onChange={(e) =>
                                setExpectedHashes((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value
                                }))
                              }
                              placeholder="Optional: paste expected SHA-256 or MD5 hash to compare..."
                              className="flex-1 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 ring-1 ring-slate-900/10 dark:ring-white/10 font-mono text-[11px] outline-none"
                            />
                            {hashMatches[item.id] !== undefined && (
                              <span
                                className={`px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1 ${
                                  hashMatches[item.id]
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {hashMatches[item.id] ? 'Hash Matches' : 'Mismatch'}
                              </span>
                            )}
                          </div>

                          {(item.checksumSha256 || item.checksumMd5) && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              <div className="truncate">SHA-256: {item.checksumSha256}</div>
                              <div className="truncate">MD5: {item.checksumMd5}</div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Bottom Inspector Actions */}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          onClick={() => void window.cascade.restartDownload(item.id)}
                          className="px-3 py-1.5 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1.5 transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Re-download</span>
                        </button>
                        <button
                          onClick={() => void window.cascade.removeDownload(item.id)}
                          className="px-3 py-1.5 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-600 dark:text-slate-300 font-medium transition"
                        >
                          Remove from List
                        </button>
                        <button
                          onClick={() => void window.cascade.deleteFromDisk(item.id)}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 font-medium flex items-center gap-1.5 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete from Disk</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* New Download Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAddSubmit}
            className="glass-elevated rounded-3xl p-6 w-full max-w-lg shadow-glass dark:shadow-glass-dark space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                New Download
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Download URL
                </label>
                <input
                  required
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://example.com/archive.zip"
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Custom Filename (optional)
                </label>
                <input
                  type="text"
                  value={newFilename}
                  onChange={(e) => setNewFilename(e.target.value)}
                  placeholder="Auto-detected from server if blank"
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as DownloadPriority)}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
                  >
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Connections (Threads)
                  </label>
                  <select
                    value={newSegments}
                    onChange={(e) => setNewSegments(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
                  >
                    <option value={1}>1 stream</option>
                    <option value={4}>4 segments</option>
                    <option value={8}>8 segments</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Per-File Speed Cap
                  </label>
                  <select
                    value={newLimitBps ?? 0}
                    onChange={(e) => {
                      const val = Number(e.target.value)
                      setNewLimitBps(val > 0 ? val : null)
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
                  >
                    <option value={0}>Unlimited</option>
                    <option value={250 * 1024}>250 KB/s</option>
                    <option value={500 * 1024}>500 KB/s</option>
                    <option value={1024 * 1024}>1 MB/s</option>
                    <option value={5 * 1024 * 1024}>5 MB/s</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Schedule Start
                  </label>
                  <select
                    value={newScheduleDelayMin}
                    onChange={(e) => setNewScheduleDelayMin(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
                  >
                    <option value={0}>Start Immediately</option>
                    <option value={1}>In 1 minute</option>
                    <option value={15}>In 15 minutes</option>
                    <option value={60}>In 1 hour</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  On Completion
                </label>
                <select
                  value={newPostAction}
                  onChange={(e) => setNewPostAction(e.target.value as PostAction)}
                  className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
                >
                  <option value="notify">Show Desktop Notification</option>
                  <option value="open">Open File Automatically</option>
                  <option value="show_in_folder">Reveal in Folder</option>
                  <option value="none">Do Nothing</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-2xl bg-slate-900/5 dark:bg-white/10 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-semibold shadow-md shadow-sky-500/25"
              >
                Start Download
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
