import React, { useMemo, useState } from 'react'
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FolderInput,
  FolderOpen,
  Gauge,
  Hash,
  Layers,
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
  AlertCircle,
  Zap
} from 'lucide-react'
import {
  extractUrlsFromText,
  formatBytes,
  formatCountdown,
  formatEta,
  formatRelativeDay,
  formatSpeed,
  getDomainLabel,
  SPEED_PRESETS_BPS
} from '../../../shared/format'
import type {
  BrowserSettings,
  DownloadEngineSnapshot,
  DownloadItemRecord,
  DownloadPriority,
  PostAction
} from '../../../shared/types'
import { CategoryIconBadge } from './CategoryBadge'
import { SpeedLimitPopover } from './SpeedLimitPopover'

type NavFilter =
  | 'all'
  | 'active'
  | 'scheduled'
  | 'completed'
  | 'paused'
  | 'videos'
  | 'archives'
  | 'installers'
  | 'documents'
  | 'audio'
  | 'images'

interface DownloadsStudioProps {
  snapshot: DownloadEngineSnapshot
  settings: BrowserSettings
}

export const DownloadsStudio: React.FC<DownloadsStudioProps> = ({ snapshot, settings }) => {
  const [nav, setNav] = useState<NavFilter>('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showGlobalCap, setShowGlobalCap] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showBatchModal, setShowBatchModal] = useState(false)

  // Add URL modal state
  const [newUrl, setNewUrl] = useState('')
  const [newFilename, setNewFilename] = useState('')
  const [newExactPath, setNewExactPath] = useState<string | null>(null)
  const [newPriority, setNewPriority] = useState<DownloadPriority>('normal')
  const [newLimitBps, setNewLimitBps] = useState<number | null>(null)
  const [newSegments, setNewSegments] = useState<number>(settings.defaultSegments || 4)
  const [newScheduleDelayMin, setNewScheduleDelayMin] = useState<number>(0)
  const [newPostAction, setNewPostAction] = useState<PostAction>(settings.defaultPostAction || 'notify')

  // Batch import modal state
  const [batchRawText, setBatchRawText] = useState('')
  const [batchPriority, setBatchPriority] = useState<DownloadPriority>('normal')
  const [batchLimitBps, setBatchLimitBps] = useState<number | null>(null)
  const [batchSegments, setBatchSegments] = useState<number>(settings.defaultSegments || 4)

  // Inspector state
  const [expectedHash, setExpectedHash] = useState('')
  const [hashMatches, setHashMatches] = useState<Record<string, boolean | undefined>>({})
  const [hashingId, setHashingId] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const parsedBatchUrls = useMemo(() => extractUrlsFromText(batchRawText), [batchRawText])

  const counts = useMemo(() => {
    const items = snapshot.items
    return {
      all: items.length,
      active: items.filter((i) => i.status === 'downloading' || i.status === 'queued').length,
      scheduled: items.filter((i) => i.status === 'scheduled').length,
      completed: items.filter((i) => i.status === 'completed').length,
      paused: items.filter((i) => i.status === 'paused' || i.status === 'error').length,
      videos: items.filter((i) => i.category === 'videos').length,
      archives: items.filter((i) => i.category === 'archives').length,
      installers: items.filter((i) => i.category === 'installers').length,
      documents: items.filter((i) => i.category === 'documents').length,
      audio: items.filter((i) => i.category === 'audio').length,
      images: items.filter((i) => i.category === 'images').length
    }
  }, [snapshot.items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return snapshot.items.filter((item) => {
      if (nav === 'active' && item.status !== 'downloading' && item.status !== 'queued') return false
      if (nav === 'scheduled' && item.status !== 'scheduled') return false
      if (nav === 'completed' && item.status !== 'completed') return false
      if (nav === 'paused' && item.status !== 'paused' && item.status !== 'error') return false
      if (['videos', 'archives', 'installers', 'documents', 'audio', 'images'].includes(nav)) {
        if (item.category !== nav) return false
      }
      if (!q) return true
      return (
        item.filename.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      )
    })
  }, [snapshot.items, nav, search])

  const groupedItems = useMemo(() => {
    const active: DownloadItemRecord[] = []
    const today: DownloadItemRecord[] = []
    const yesterday: DownloadItemRecord[] = []
    const older: DownloadItemRecord[] = []

    for (const item of filteredItems) {
      if (item.status === 'downloading' || item.status === 'queued' || item.status === 'scheduled') {
        active.push(item)
      } else {
        const day = formatRelativeDay(item.completedAt || item.createdAt)
        if (day === 'Today') today.push(item)
        else if (day === 'Yesterday') yesterday.push(item)
        else older.push(item)
      }
    }

    const groups: Array<{ label: string; items: DownloadItemRecord[] }> = []
    if (active.length) groups.push({ label: 'Active & Queued', items: active })
    if (today.length) groups.push({ label: 'Today', items: today })
    if (yesterday.length) groups.push({ label: 'Yesterday', items: yesterday })
    if (older.length) groups.push({ label: 'Older', items: older })
    return groups
  }, [filteredItems])

  const selectedItem = useMemo(
    () => snapshot.items.find((d) => d.id === selectedId) ?? null,
    [snapshot.items, selectedId]
  )

  // Paste URL anywhere on Downloads page to open Add dialog pre-filled
  const handleContainerPaste = (e: React.ClipboardEvent): void => {
    const targetTag = (e.target as HTMLElement).tagName
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return
    const text = e.clipboardData.getData('text').trim()
    if (/^https?:\/\//i.test(text)) {
      setNewUrl(text)
      setShowAddModal(true)
    }
  }

  const handleDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    const uriList = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')
    const urls = extractUrlsFromText(uriList)
    if (urls.length === 1) {
      setNewUrl(urls[0])
      setShowAddModal(true)
    } else if (urls.length > 1) {
      setBatchRawText(urls.join('\n'))
      setShowBatchModal(true)
    }
  }

  const handlePickCustomSavePath = async (): Promise<void> => {
    const fallbackName =
      newFilename.trim() || newUrl.split('/').pop()?.split('?')[0] || 'download'
    const picked = await window.cascade.pickSavePath(fallbackName)
    if (picked) {
      setNewExactPath(picked)
    }
  }

  const handleAddSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanUrl = newUrl.trim()
    if (!cleanUrl) return

    let exactSavePath = newExactPath ?? undefined
    if (!exactSavePath && settings.askSaveLocation) {
      const fallbackName =
        newFilename.trim() || cleanUrl.split('/').pop()?.split('?')[0] || 'download'
      const picked = await window.cascade.pickSavePath(fallbackName)
      if (!picked) return
      exactSavePath = picked
    }

    const scheduledAt =
      newScheduleDelayMin > 0 ? Date.now() + newScheduleDelayMin * 60_000 : null

    const id = await window.cascade.addDownload({
      url: cleanUrl,
      filename: newFilename.trim() || undefined,
      exactSavePath,
      priority: newPriority,
      speedLimitBps: newLimitBps,
      segments: newSegments,
      scheduledAt,
      postAction: newPostAction
    })

    setSelectedId(id)
    setNewUrl('')
    setNewFilename('')
    setNewExactPath(null)
    setNewScheduleDelayMin(0)
    setShowAddModal(false)
  }

  const handleBatchSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (parsedBatchUrls.length === 0) return
    await window.cascade.addBatchDownloads(
      parsedBatchUrls.map((url) => ({
        url,
        priority: batchPriority,
        speedLimitBps: batchLimitBps,
        segments: batchSegments
      }))
    )
    setBatchRawText('')
    setShowBatchModal(false)
  }

  const handleVerifyChecksum = async (id: string): Promise<void> => {
    setHashingId(id)
    try {
      const res = await window.cascade.computeChecksum(id, expectedHash)
      setHashMatches((prev) => ({ ...prev, [id]: res.matches }))
    } finally {
      setHashingId(null)
    }
  }

  const copyText = async (key: string, value: string): Promise<void> => {
    await navigator.clipboard.writeText(value)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1400)
  }

  const miniSparkPath = useMemo(() => {
    const vals = snapshot.speedHistory.slice(-24)
    const peak = Math.max(1024, ...vals)
    return vals
      .map((v, i) => {
        const x = (i / Math.max(1, vals.length - 1)) * 84
        const y = 20 - Math.min(1, v / peak) * 16
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')
  }, [snapshot.speedHistory])

  const folderDisplayName = settings.folderRules.baseDir.split(/[/\\]/).filter(Boolean).pop() || 'Downloads'

  return (
    <div
      tabIndex={0}
      onPaste={handleContainerPaste}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className="h-full flex overflow-hidden bg-slate-50 dark:bg-[#0b0f18] text-slate-900 dark:text-slate-100 outline-none"
    >
      {/* Left Finder-Style Sidebar */}
      <aside className="w-56 shrink-0 border-r border-slate-200/80 dark:border-white/[0.07] bg-slate-100/70 dark:bg-[#0e131f] flex flex-col justify-between select-none">
        <div className="p-3 space-y-5 overflow-y-auto">
          <div>
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Library
            </div>
            <div className="space-y-0.5">
              {(
                [
                  ['all', 'All Downloads', counts.all],
                  ['active', 'In Progress', counts.active],
                  ['scheduled', 'Scheduled', counts.scheduled],
                  ['completed', 'Completed', counts.completed],
                  ['paused', 'Paused & Failed', counts.paused]
                ] as const
              ).map(([id, label, count]) => (
                <button
                  key={id}
                  onClick={() => setNav(id)}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition ${
                    nav === id
                      ? 'bg-slate-900/10 dark:bg-white/10 font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span>{label}</span>
                  <span className="tabular-nums text-[11px] text-slate-400">{count}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              File Types
            </div>
            <div className="space-y-0.5">
              {(
                [
                  ['videos', 'Videos', counts.videos],
                  ['archives', 'Archives', counts.archives],
                  ['installers', 'Installers', counts.installers],
                  ['documents', 'Documents', counts.documents],
                  ['audio', 'Audio', counts.audio],
                  ['images', 'Images', counts.images]
                ] as const
              ).map(([id, label, count]) => (
                <button
                  key={id}
                  onClick={() => setNav(id)}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition ${
                    nav === id
                      ? 'bg-slate-900/10 dark:bg-white/10 font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span>{label}</span>
                  <span className="tabular-nums text-[11px] text-slate-400">{count}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Quick Controls: Ask Where to Save + Focus Cap + Destination */}
        <div className="p-3 border-t border-slate-200/80 dark:border-white/[0.07] space-y-2.5 text-xs">
          <label className="flex items-center justify-between gap-2 cursor-pointer px-1">
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              Ask where to save
            </span>
            <input
              type="checkbox"
              checked={settings.askSaveLocation}
              onChange={(e) =>
                void window.cascade.updateSettings({ askSaveLocation: e.target.checked })
              }
              className="accent-sky-500 rounded cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-2 cursor-pointer px-1">
            <span className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" />
              Focus cap ({formatSpeed(settings.focusModeLimitBps)})
            </span>
            <input
              type="checkbox"
              checked={settings.focusModeEnabled}
              onChange={(e) =>
                void window.cascade.updateSettings({ focusModeEnabled: e.target.checked })
              }
              className="accent-amber-500 rounded cursor-pointer"
            />
          </label>

          <button
            onClick={() => void window.cascade.openFolderPath(settings.folderRules.baseDir)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900/5 dark:bg-white/5 hover:bg-slate-900/10 dark:hover:bg-white/10 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 transition"
            title={settings.folderRules.baseDir}
          >
            <span className="flex items-center gap-1.5 truncate">
              <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{folderDisplayName}</span>
            </span>
            <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean, Quiet Header Toolbar */}
        <header className="h-14 px-5 border-b border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between gap-3 shrink-0 bg-white/70 dark:bg-[#0e131f]/70">
          <div className="flex items-baseline gap-3 min-w-0">
            <h1 className="text-base font-semibold tracking-tight">Downloads</h1>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {snapshot.activeCount > 0
                ? `${snapshot.activeCount} active · ${formatSpeed(snapshot.aggregateSpeedBps)}`
                : `${snapshot.items.length} files · ${formatBytes(snapshot.totalDownloadedBytes)}`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Search */}
            <div className="hidden md:flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search downloads..."
                className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400"
              />
              {search && (
                <button onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600">
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Quiet Bandwidth Cap Button + Mini Waveform */}
            <div className="relative">
              <button
                onClick={() => setShowGlobalCap((v) => !v)}
                className={`h-8 px-2.5 rounded-lg border text-xs flex items-center gap-2 transition ${
                  snapshot.effectiveGlobalLimitBps
                    ? 'border-amber-400/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                }`}
                title="Global Bandwidth Limit"
              >
                <svg viewBox="0 0 84 22" className="w-14 h-4 hidden sm:block">
                  <path
                    d={miniSparkPath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    className="text-sky-500"
                    strokeLinecap="round"
                  />
                </svg>
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="tabular-nums text-[11px]">
                  {snapshot.effectiveGlobalLimitBps
                    ? formatSpeed(snapshot.effectiveGlobalLimitBps)
                    : 'No cap'}
                </span>
              </button>

              {showGlobalCap && (
                <div className="absolute right-0 top-10 z-30">
                  <SpeedLimitPopover
                    title="Global Bandwidth Cap"
                    currentBps={snapshot.globalSpeedLimitBps}
                    onChange={(bps) => void window.cascade.setGlobalSpeedLimit(bps)}
                    onClose={() => setShowGlobalCap(false)}
                  />
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-slate-200 dark:bg-white/10" />

            <button
              onClick={() => setShowAddModal(true)}
              className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium flex items-center gap-1.5 hover:opacity-90 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add URL</span>
            </button>

            <button
              onClick={() => setShowBatchModal(true)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-medium flex items-center gap-1.5 transition"
              title="Batch import multiple URLs"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Batch</span>
            </button>

            {snapshot.activeCount > 0 ? (
              <button
                onClick={() => void window.cascade.pauseAllDownloads()}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs transition"
                title="Pause All"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            ) : (
              counts.paused > 0 && (
                <button
                  onClick={() => void window.cascade.resumeAllDownloads()}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs transition"
                  title="Resume All"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
              )
            )}

            {counts.completed > 0 && (
              <button
                onClick={() => void window.cascade.clearCompletedDownloads()}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs text-slate-500 transition"
                title="Clear Finished from List"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Scrollable List + Optional Right Inspector */}
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 overflow-y-auto px-5 py-3">
            {groupedItems.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-16 px-6 max-w-md mx-auto space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-200/70 dark:bg-white/5 flex items-center justify-center text-slate-500">
                  <Download className="w-5 h-5" />
                </div>
                <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  {snapshot.items.length === 0
                    ? 'No downloads yet'
                    : 'Nothing matches your current filter'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Files you download while browsing appear here automatically. You can also paste a
                  URL anywhere on this page (<span className="font-mono">Ctrl/Cmd + V</span>) or
                  drag links directly onto this window.
                </p>
              </div>
            ) : (
              <div className="space-y-5 max-w-4xl">
                {groupedItems.map((group) => (
                  <section key={group.label}>
                    <h2 className="text-[11px] font-medium text-slate-400 dark:text-slate-500 px-2 pb-1.5">
                      {group.label}
                    </h2>
                    <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.07] bg-white dark:bg-[#111622] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
                      {group.items.map((item) => {
                        const pct =
                          item.totalBytes > 0
                            ? Math.min(
                                100,
                                Math.round((item.downloadedBytes / item.totalBytes) * 100)
                              )
                            : item.status === 'completed'
                              ? 100
                              : 0
                        const isSelected = selectedId === item.id
                        const isThrottled = Boolean(item.speedLimitBps)

                        const metaParts: string[] = [getDomainLabel(item.url)]
                        if (item.status === 'completed') {
                          metaParts.push(formatBytes(item.totalBytes || item.downloadedBytes))
                        } else {
                          metaParts.push(
                            `${formatBytes(item.downloadedBytes)}${
                              item.totalBytes > 0 ? ` of ${formatBytes(item.totalBytes)}` : ''
                            }`
                          )
                        }
                        if (item.status === 'downloading') {
                          metaParts.push(formatSpeed(item.speedBps))
                          if (item.etaSeconds !== null) {
                            metaParts.push(`${formatEta(item.etaSeconds)} left`)
                          }
                        } else if (item.status === 'paused') {
                          metaParts.push('Paused')
                        } else if (item.status === 'queued') {
                          metaParts.push('Queued')
                        } else if (item.status === 'scheduled' && item.scheduledAt) {
                          metaParts.push(`Starts in ${formatCountdown(item.scheduledAt)}`)
                        }
                        if (isThrottled && item.speedLimitBps && item.status !== 'completed') {
                          metaParts.push(`Capped ${formatSpeed(item.speedLimitBps)}`)
                        }
                        if (item.segmentsActual > 1 && item.status === 'downloading') {
                          metaParts.push(`${item.segmentsActual}×`)
                        }

                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedId(isSelected ? null : item.id)}
                            className={`group px-4 py-3 flex items-center gap-3.5 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-sky-50/70 dark:bg-sky-500/[0.08]'
                                : 'hover:bg-slate-50 dark:hover:bg-white/[0.025]'
                            }`}
                          >
                            <CategoryIconBadge category={item.category} size="sm" />

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {item.filename}
                                </span>
                                {item.priority === 'high' && item.status !== 'completed' && (
                                  <span className="text-[10px] font-medium text-rose-500">
                                    High
                                  </span>
                                )}
                              </div>

                              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate mt-0.5">
                                {item.errorMessage ? (
                                  <span className="text-rose-500 inline-flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3" />
                                    {item.errorMessage}
                                  </span>
                                ) : (
                                  metaParts.join(' · ')
                                )}
                              </div>

                              {item.status !== 'completed' && item.status !== 'cancelled' && (
                                <div className="mt-2 flex items-center gap-2.5">
                                  <div className="flex-1 h-[3px] rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        item.status === 'error'
                                          ? 'bg-rose-500'
                                          : item.status === 'paused' || isThrottled
                                            ? 'bg-amber-500'
                                            : 'bg-sky-500'
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] tabular-nums text-slate-400 w-7 text-right">
                                    {pct}%
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Quiet Action Buttons */}
                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {item.status === 'downloading' && (
                                <button
                                  onClick={() => void window.cascade.pauseDownload(item.id)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition"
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
                                  className="p-1.5 rounded-lg text-sky-600 dark:text-sky-400 hover:bg-sky-500/15 transition"
                                  title="Resume"
                                >
                                  <Play className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {item.status === 'error' && (
                                <button
                                  onClick={() => void window.cascade.retryDownload(item.id)}
                                  className="p-1.5 rounded-lg text-sky-600 dark:text-sky-400 hover:bg-sky-500/15 transition"
                                  title="Retry"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {item.status === 'completed' && (
                                <>
                                  <button
                                    onClick={() => void window.cascade.openDownloadedFile(item.id)}
                                    className="px-2 py-1 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/10 transition"
                                  >
                                    Open
                                  </button>
                                  <button
                                    onClick={() => void window.cascade.showDownloadedInFolder(item.id)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition"
                                    title="Show in Folder"
                                  >
                                    <FolderOpen className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}

                              <button
                                onClick={() => setSelectedId(isSelected ? null : item.id)}
                                className={`p-1.5 rounded-lg transition ${
                                  isSelected
                                    ? 'text-sky-600 dark:text-sky-400 bg-sky-500/10'
                                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                                }`}
                                title="Inspect File Details"
                              >
                                <ChevronRight
                                  className={`w-3.5 h-3.5 transition-transform ${
                                    isSelected ? 'rotate-90' : ''
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>

          {/* Right Slide-in Inspector (Finder/Transmit style) */}
          {selectedItem && (
            <aside className="w-80 shrink-0 border-l border-slate-200/80 dark:border-white/[0.07] bg-white/90 dark:bg-[#0e131f] overflow-y-auto p-4 space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-400">Inspector</div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white break-words mt-0.5">
                    {selectedItem.filename}
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedId(null)}
                  className="p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Priority & Speed Limit */}
              {selectedItem.status !== 'completed' && selectedItem.status !== 'cancelled' && (
                <div className="space-y-3 pt-1 border-t border-slate-200/70 dark:border-white/[0.07]">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 mb-1.5">Priority</div>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/5">
                      {(['low', 'normal', 'high'] as const).map((p) => (
                        <button
                          key={p}
                          onClick={() => void window.cascade.setDownloadPriority(selectedItem.id, p)}
                          className={`py-1 rounded-md text-[11px] font-medium capitalize transition ${
                            selectedItem.priority === p
                              ? 'bg-white dark:bg-slate-800 shadow-sm text-slate-900 dark:text-white'
                              : 'text-slate-500'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 mb-1.5">
                      <span className="flex items-center gap-1">
                        <Gauge className="w-3.5 h-3.5" />
                        Speed Cap
                      </span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">
                        {selectedItem.speedLimitBps
                          ? formatSpeed(selectedItem.speedLimitBps)
                          : 'Unlimited'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {SPEED_PRESETS_BPS.map((preset) => (
                        <button
                          key={preset.label}
                          onClick={() =>
                            void window.cascade.setFileSpeedLimit(selectedItem.id, preset.bps)
                          }
                          className={`py-1 rounded-md text-[10px] font-medium transition ${
                            selectedItem.speedLimitBps === preset.bps
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Source & Path */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span>Source URL</span>
                    <button
                      onClick={() => void copyText('url', selectedItem.url)}
                      className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                    >
                      {copiedKey === 'url' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'url' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-white/[0.04] font-mono text-[10px] text-slate-600 dark:text-slate-300 break-all max-h-20 overflow-y-auto">
                    {selectedItem.url}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span>Local File</span>
                    <button
                      onClick={() => void copyText('path', selectedItem.savePath)}
                      className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedKey === 'path' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-white/[0.04] font-mono text-[10px] text-slate-600 dark:text-slate-300 break-all">
                    {selectedItem.savePath}
                  </div>
                </div>
              </div>

              {/* Segments Map */}
              {selectedItem.segments.length > 1 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
                  <div className="text-[11px] text-slate-500">
                    Connections ({selectedItem.segments.length})
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {selectedItem.segments.map((seg) => {
                      const total = Math.max(1, seg.end - seg.start + 1)
                      const spct = Math.min(100, Math.round((seg.downloaded / total) * 100))
                      return (
                        <div
                          key={seg.index}
                          className="p-1.5 rounded-md bg-slate-100 dark:bg-white/[0.04] space-y-1"
                        >
                          <div className="flex justify-between text-[9px] font-mono text-slate-500">
                            <span>#{seg.index + 1}</span>
                            <span>{spct}%</span>
                          </div>
                          <div className="h-1 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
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
              {selectedItem.status === 'completed' && (
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      Integrity Checksums
                    </span>
                    <button
                      disabled={hashingId === selectedItem.id}
                      onClick={() => void handleVerifyChecksum(selectedItem.id)}
                      className="px-2 py-1 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium flex items-center gap-1"
                    >
                      <Hash className="w-3 h-3" />
                      <span>{hashingId === selectedItem.id ? 'Hashing...' : 'Compute'}</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    value={expectedHash}
                    onChange={(e) => setExpectedHash(e.target.value)}
                    placeholder="Paste SHA-256, MD5, SHA-1, or SHA-512..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] font-mono text-[10px] outline-none"
                  />

                  {hashMatches[selectedItem.id] !== undefined && (
                    <div
                      className={`text-[11px] font-medium px-2 py-1 rounded-md ${
                        hashMatches[selectedItem.id]
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {hashMatches[selectedItem.id] ? '✓ Checksum matches' : '✗ Hash mismatch'}
                    </div>
                  )}

                  {(selectedItem.checksumSha256 || selectedItem.checksumMd5) && (
                    <div className="space-y-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {selectedItem.checksumSha256 && (
                        <div className="truncate" title={selectedItem.checksumSha256}>
                          SHA256: {selectedItem.checksumSha256}
                        </div>
                      )}
                      {selectedItem.checksumMd5 && (
                        <div className="truncate" title={selectedItem.checksumMd5}>
                          MD5: {selectedItem.checksumMd5}
                        </div>
                      )}
                      {selectedItem.checksumSha1 && (
                        <div className="truncate" title={selectedItem.checksumSha1}>
                          SHA1: {selectedItem.checksumSha1}
                        </div>
                      )}
                      {selectedItem.checksumSha512 && (
                        <div className="truncate" title={selectedItem.checksumSha512}>
                          SHA512: {selectedItem.checksumSha512}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Footer Actions */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
                {selectedItem.status === 'completed' && (
                  <button
                    onClick={() => void window.cascade.moveDownloadedFile(selectedItem.id)}
                    className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2 font-medium"
                  >
                    <FolderInput className="w-3.5 h-3.5 text-slate-400" />
                    <span>Move / Rename File...</span>
                  </button>
                )}

                <button
                  onClick={() => void window.cascade.restartDownload(selectedItem.id)}
                  className="w-full py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                  <span>Re-download from Scratch</span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      void window.cascade.removeDownload(selectedItem.id)
                      setSelectedId(null)
                    }}
                    className="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-medium"
                  >
                    Remove
                  </button>
                  <button
                    onClick={() => {
                      void window.cascade.deleteFromDisk(selectedItem.id)
                      setSelectedId(null)
                    }}
                    className="py-1.5 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 font-medium"
                  >
                    Delete File
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Add Single URL Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAddSubmit}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141926] p-5 w-full max-w-lg shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Add Download</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Download URL
                </label>
                <input
                  required
                  autoFocus
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://example.com/file.zip"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Filename (optional)
                  </label>
                  <input
                    type="text"
                    value={newFilename}
                    onChange={(e) => setNewFilename(e.target.value)}
                    placeholder="Auto-detected"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Save To
                  </label>
                  <button
                    type="button"
                    onClick={() => void handlePickCustomSavePath()}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] text-left truncate text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
                  >
                    {newExactPath ? newExactPath : settings.askSaveLocation ? 'Will ask on start...' : 'Auto-sorted folder (Choose...)'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as DownloadPriority)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                  >
                    <option value="high">High</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Connections
                  </label>
                  <select
                    value={newSegments}
                    onChange={(e) => setNewSegments(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                  >
                    <option value={1}>1 stream</option>
                    <option value={4}>4 segments</option>
                    <option value={8}>8 segments</option>
                    <option value={16}>16 segments</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Speed Cap
                  </label>
                  <select
                    value={newLimitBps ?? 0}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      setNewLimitBps(v > 0 ? v : null)
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                  >
                    <option value={0}>Unlimited</option>
                    <option value={250 * 1024}>250 KB/s</option>
                    <option value={500 * 1024}>500 KB/s</option>
                    <option value={1024 * 1024}>1 MB/s</option>
                    <option value={5 * 1024 * 1024}>5 MB/s</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Schedule
                  </label>
                  <select
                    value={newScheduleDelayMin}
                    onChange={(e) => setNewScheduleDelayMin(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                  >
                    <option value={0}>Start immediately</option>
                    <option value={1}>In 1 minute</option>
                    <option value={15}>In 15 minutes</option>
                    <option value={60}>In 1 hour</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    When Done
                  </label>
                  <select
                    value={newPostAction}
                    onChange={(e) => setNewPostAction(e.target.value as PostAction)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                  >
                    <option value="notify">Notify me</option>
                    <option value="open">Open file</option>
                    <option value="show_in_folder">Show in folder</option>
                    <option value="none">Do nothing</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
              >
                Download
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Batch Import Modal */}
      {showBatchModal && (
        <div className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleBatchSubmit}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141926] p-5 w-full max-w-lg shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Batch URL Import</h2>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Paste URLs or text containing links ({parsedBatchUrls.length} detected)
                </label>
                <textarea
                  rows={5}
                  autoFocus
                  value={batchRawText}
                  onChange={(e) => setBatchRawText(e.target.value)}
                  placeholder="https://example.com/part1.zip&#10;https://example.com/part2.zip"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] font-mono text-[11px] outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={batchPriority}
                  onChange={(e) => setBatchPriority(e.target.value as DownloadPriority)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                >
                  <option value="high">High priority</option>
                  <option value="normal">Normal priority</option>
                  <option value="low">Low priority</option>
                </select>
                <select
                  value={batchSegments}
                  onChange={(e) => setBatchSegments(Number(e.target.value))}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                >
                  <option value={1}>1 stream</option>
                  <option value={4}>4 segments</option>
                  <option value={8}>8 segments</option>
                </select>
                <select
                  value={batchLimitBps ?? 0}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    setBatchLimitBps(v > 0 ? v : null)
                  }}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a2030] outline-none"
                >
                  <option value={0}>Unlimited cap</option>
                  <option value={500 * 1024}>500 KB/s</option>
                  <option value={1024 * 1024}>1 MB/s</option>
                  <option value={5 * 1024 * 1024}>5 MB/s</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                disabled={parsedBatchUrls.length === 0}
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-40"
              >
                Queue {parsedBatchUrls.length} Files
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
