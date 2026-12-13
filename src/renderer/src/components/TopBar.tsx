import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Camera,
  Download,
  EyeOff,
  FileDown,
  Globe,
  History,
  Home,
  Lock,
  Minus,
  Moon,
  Plus,
  Printer,
  RotateCw,
  Search,
  Settings,
  Shield,
  ShieldOff,
  Square,
  Star,
  Sun,
  Monitor,
  Volume2,
  VolumeX,
  X,
  Zap,
  MoonStar
} from 'lucide-react'
import { formatSpeed, INTERNAL_URLS, isInternalUrl } from '../../../shared/format'
import type {
  AccentTheme,
  BrowserSnapshot,
  DownloadEngineSnapshot,
  TabInfo,
  UpdateState
} from '../../../shared/types'
import { CascadeLogo } from './CascadeLogo'

interface TopBarProps {
  browser: BrowserSnapshot
  downloads: DownloadEngineSnapshot
  updateState: UpdateState | null
  miniHudOpen: boolean
  onToggleMiniHud: () => void
  onToggleFind: () => void
  focusOmniboxTick: number
  downloadPulse: boolean
}

const ACCENT_PILL_GRADIENT: Record<AccentTheme, string> = {
  sapphire: 'from-blue-600 to-cyan-500 shadow-sky-500/25',
  violet: 'from-violet-600 to-indigo-500 shadow-violet-500/25',
  emerald: 'from-emerald-600 to-teal-500 shadow-emerald-500/25',
  amber: 'from-amber-500 to-orange-500 shadow-amber-500/25',
  coral: 'from-rose-500 to-pink-500 shadow-rose-500/25'
}

export const TopBar: React.FC<TopBarProps> = ({
  browser,
  downloads,
  updateState,
  miniHudOpen,
  onToggleMiniHud,
  onToggleFind,
  focusOmniboxTick,
  downloadPulse
}) => {
  const activeTab: TabInfo | undefined = browser.tabs.find((t) => t.id === browser.activeTabId)
  const [omniboxValue, setOmniboxValue] = useState(activeTab?.url ?? INTERNAL_URLS.NEWTAB)
  const [isEditingUrl, setIsEditingUrl] = useState(false)
  const omniboxRef = useRef<HTMLInputElement | null>(null)
  const isMac = window.cascade.platform === 'darwin'
  const isCompact = browser.settings.uiDensity === 'compact'

  useEffect(() => {
    if (!isEditingUrl && activeTab) {
      setOmniboxValue(activeTab.url === INTERNAL_URLS.NEWTAB ? '' : activeTab.url)
    }
  }, [activeTab?.url, activeTab?.id, isEditingUrl])

  useEffect(() => {
    if (focusOmniboxTick > 0) {
      omniboxRef.current?.focus()
      omniboxRef.current?.select()
    }
  }, [focusOmniboxTick])

  const isBookmarked =
    Boolean(activeTab) && browser.bookmarks.some((b) => b.url === activeTab?.url)

  const handleNavigate = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!activeTab) return
    setIsEditingUrl(false)
    omniboxRef.current?.blur()
    void window.cascade.navigateTab(activeTab.id, omniboxValue)
  }

  const cycleTheme = (): void => {
    const order: Array<'light' | 'dark' | 'system'> = ['light', 'dark', 'system']
    const next = order[(order.indexOf(browser.settings.theme) + 1) % order.length]
    void window.cascade.updateSettings({ theme: next })
  }

  const ThemeIcon =
    browser.settings.theme === 'light'
      ? Sun
      : browser.settings.theme === 'dark'
        ? Moon
        : Monitor

  const activeDownloads = downloads.activeCount
  const hasActive = activeDownloads > 0
  const pillGradient = ACCENT_PILL_GRADIENT[browser.settings.accentTheme] ?? ACCENT_PILL_GRADIENT.sapphire
  const zoomPercent = activeTab ? Math.round((activeTab.zoomFactor || 1) * 100) : 100

  return (
    <header className="glass-panel border-t-0 border-x-0 select-none z-20 relative">
      {/* Row 1: Tab Strip & Window Controls */}
      <div className={`app-drag flex items-center px-2.5 gap-1.5 ${isCompact ? 'h-8' : 'h-10'}`}>
        {isMac && <div className="w-16 shrink-0" />}

        {browser.isPrivate && (
          <div className="app-no-drag px-2 py-0.5 rounded-lg bg-violet-500/20 text-violet-300 text-[10px] font-semibold flex items-center gap-1 shrink-0">
            <EyeOff className="w-3 h-3" />
            <span>Private</span>
          </div>
        )}

        <div className="app-no-drag flex items-center gap-1 flex-1 min-w-0 overflow-x-auto no-scrollbar pr-2">
          {browser.tabs.map((tab) => {
            const active = tab.id === browser.activeTabId
            const internal = isInternalUrl(tab.url)
            return (
              <div
                key={tab.id}
                onClick={() => void window.cascade.activateTab(tab.id)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  void window.cascade.showTabContextMenu(tab.id)
                }}
                title={tab.suspended ? `${tab.title} (Suspended to save RAM)` : tab.title}
                className={`group flex items-center gap-1.5 ${
                  isCompact ? 'h-6' : 'h-7'
                } ${
                  tab.pinned ? 'px-2 min-w-[34px] max-w-[38px] justify-center' : 'pl-2.5 pr-1.5 max-w-[200px] min-w-[110px]'
                } rounded-xl text-xs cursor-pointer transition-colors duration-150 shrink-0 ${
                  active
                    ? 'bg-white/90 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 shadow-sm ring-1 ring-slate-900/10 dark:ring-white/10'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/5'
                } ${tab.suspended ? 'opacity-65' : ''}`}
              >
                {tab.suspended ? (
                  <MoonStar className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                ) : tab.isLoading ? (
                  <RotateCw className="w-3.5 h-3.5 text-sky-500 animate-spin shrink-0" />
                ) : internal ? (
                  <CascadeLogo className="w-3.5 h-3.5 shrink-0" />
                ) : tab.favicon ? (
                  <img
                    src={tab.favicon}
                    alt=""
                    className="w-3.5 h-3.5 rounded-sm shrink-0 object-cover"
                  />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}

                {!tab.pinned && <span className="truncate flex-1 font-medium">{tab.title}</span>}

                {!tab.pinned && (tab.audible || tab.muted) && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      void window.cascade.muteTab(tab.id)
                    }}
                    className="p-0.5 rounded hover:bg-slate-900/10 dark:hover:bg-white/15"
                    title={tab.muted ? 'Unmute tab' : 'Mute tab'}
                  >
                    {tab.muted ? (
                      <VolumeX className="w-3 h-3 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-sky-500" />
                    )}
                  </button>
                )}

                {!tab.pinned && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      void window.cascade.closeTab(tab.id)
                    }}
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded-md hover:bg-slate-900/10 dark:hover:bg-white/15 transition"
                    aria-label="Close tab"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )
          })}

          <button
            onClick={() => void window.cascade.createTab(INTERNAL_URLS.NEWTAB)}
            className="h-7 w-7 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 transition shrink-0"
            title="New Tab (Ctrl/Cmd + T)"
          >
            <Plus className="w-4 h-4" />
          </button>

          {browser.settings.showSleepTabsButton && browser.tabs.length > 1 && (
            <button
              onClick={() => void window.cascade.suspendInactiveTabs()}
              className="h-7 px-2 flex items-center gap-1 rounded-xl text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 transition shrink-0"
              title="Suspend inactive tabs to free RAM"
            >
              <Zap className="w-3 h-3 text-amber-500" />
              <span className="hidden xl:inline">Sleep Tabs</span>
            </button>
          )}
        </div>

        {!isMac && (
          <div className="app-no-drag flex items-center gap-1 shrink-0">
            <button
              onClick={() => void window.cascade.minimizeWindow()}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 transition"
              aria-label="Minimize"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => void window.cascade.maximizeWindow()}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 transition"
              aria-label="Maximize"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              onClick={() => void window.cascade.closeWindow()}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-rose-500 hover:text-white text-slate-500 dark:text-slate-400 transition"
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Row 2: Navigation, Omnibox, Controls & Cascade Download Pill */}
      <div className={`app-no-drag flex items-center gap-2 px-3 ${isCompact ? 'py-1' : 'py-1.5'}`}>
        <div className="flex items-center gap-0.5">
          <button
            disabled={!activeTab?.canGoBack}
            onClick={() => activeTab && void window.cascade.goBack(activeTab.id)}
            className="p-1.5 rounded-xl hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-30 text-slate-600 dark:text-slate-300 transition"
            title="Back (Alt + Left)"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            disabled={!activeTab?.canGoForward}
            onClick={() => activeTab && void window.cascade.goForward(activeTab.id)}
            className="p-1.5 rounded-xl hover:bg-slate-900/10 dark:hover:bg-white/10 disabled:opacity-30 text-slate-600 dark:text-slate-300 transition"
            title="Forward (Alt + Right)"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              if (!activeTab) return
              if (activeTab.isLoading) void window.cascade.stopTab(activeTab.id)
              else void window.cascade.reloadTab(activeTab.id)
            }}
            className="p-1.5 rounded-xl hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition"
            title={activeTab?.isLoading ? 'Stop' : 'Reload (Ctrl/Cmd + R)'}
          >
            {activeTab?.isLoading ? (
              <X className="w-4 h-4" />
            ) : (
              <RotateCw className="w-4 h-4" />
            )}
          </button>
          {browser.settings.showHomeButton && (
            <button
              onClick={() =>
                activeTab &&
                void window.cascade.navigateTab(
                  activeTab.id,
                  browser.settings.homepageUrl || INTERNAL_URLS.NEWTAB
                )
              }
              className="p-1.5 rounded-xl hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition"
              title="Home"
            >
              <Home className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Unified Omnibox */}
        <form onSubmit={handleNavigate} className="flex-1 min-w-0">
          <div
            className={`flex items-center gap-2 ${
              isCompact ? 'h-7' : 'h-8'
            } px-3 rounded-2xl bg-slate-900/[0.05] dark:bg-white/[0.07] ring-1 ring-slate-900/[0.06] dark:ring-white/[0.08] focus-within:ring-2 focus-within:ring-sky-500/60 focus-within:bg-white dark:focus-within:bg-slate-900/90 transition-all`}
          >
            {activeTab?.url.startsWith('https://') ? (
              <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <input
              ref={omniboxRef}
              type="text"
              value={omniboxValue}
              onFocus={(e) => {
                setIsEditingUrl(true)
                e.target.select()
              }}
              onBlur={() => setIsEditingUrl(false)}
              onChange={(e) => setOmniboxValue(e.target.value)}
              placeholder={`Search with ${browser.settings.searchEngine} or enter website / cascade://downloads`}
              className="w-full bg-transparent text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none"
            />
            {activeTab && zoomPercent !== 100 && (
              <button
                type="button"
                onClick={() => void window.cascade.setTabZoom(activeTab.id, 1)}
                className="px-1.5 py-0.5 rounded-md bg-slate-900/10 dark:bg-white/10 text-[10px] font-mono text-slate-600 dark:text-slate-300 shrink-0"
                title="Reset zoom to 100% (Ctrl/Cmd + 0)"
              >
                {zoomPercent}%
              </button>
            )}
            {activeTab && !isInternalUrl(activeTab.url) && (
              <button
                type="button"
                onClick={() =>
                  void window.cascade.toggleBookmark({
                    title: activeTab.title || activeTab.url,
                    url: activeTab.url,
                    favicon: activeTab.favicon
                  })
                }
                className="p-0.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
                title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    isBookmarked
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-400 hover:text-amber-400'
                  }`}
                />
              </button>
            )}
          </div>
        </form>

        {/* Toolbar Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {activeTab && !isInternalUrl(activeTab.url) && (
            <>
              <button
                onClick={onToggleFind}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
                title="Find in Page (Ctrl/Cmd + F)"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => void window.cascade.capturePageScreenshot(activeTab.id)}
                className="hidden md:flex w-8 h-8 items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
                title="Capture Page Screenshot (saves to Cascade/Images)"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => void window.cascade.savePageAsPdf(activeTab.id)}
                className="hidden md:flex w-8 h-8 items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
                title="Save Page as PDF (saves to Cascade/Documents)"
              >
                <FileDown className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => void window.cascade.printPage(activeTab.id)}
                className="hidden lg:flex w-8 h-8 items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
                title="Print Page (Ctrl/Cmd + P)"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            onClick={() =>
              void window.cascade.updateSettings({
                adBlockEnabled: !browser.settings.adBlockEnabled
              })
            }
            className={`h-8 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium transition ${
              browser.settings.adBlockEnabled
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20'
                : 'text-slate-500 hover:bg-slate-900/10 dark:hover:bg-white/10'
            }`}
            title={
              browser.settings.adBlockEnabled
                ? `Ad & Tracker Shield ON (${browser.blockedCount} blocked)`
                : 'Ad & Tracker Shield OFF'
            }
          >
            {browser.settings.adBlockEnabled ? (
              <Shield className="w-3.5 h-3.5" />
            ) : (
              <ShieldOff className="w-3.5 h-3.5" />
            )}
            {browser.settings.adBlockEnabled &&
              browser.settings.showBlockedBadge &&
              browser.blockedCount > 0 && (
                <span className="font-mono text-[11px]">{browser.blockedCount}</span>
              )}
          </button>

          <button
            onClick={() => void window.cascade.createTab(INTERNAL_URLS.HISTORY)}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
            title="History (Ctrl/Cmd + H)"
          >
            <History className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() =>
              void window.cascade.updateSettings({
                showBookmarksBar: !browser.settings.showBookmarksBar
              })
            }
            className={`w-8 h-8 flex items-center justify-center rounded-xl transition ${
              browser.settings.showBookmarksBar
                ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10'
            }`}
            title="Toggle Bookmarks Bar (Ctrl/Cmd + Shift + B)"
          >
            <Bookmark className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => void window.cascade.openPrivateWindow()}
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
            title="New Private Window (Ctrl/Cmd + Shift + N)"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={cycleTheme}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
            title={`Theme: ${browser.settings.theme} (click to switch)`}
          >
            <ThemeIcon className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => void window.cascade.createTab(INTERNAL_URLS.SETTINGS)}
            className="relative w-8 h-8 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-900/10 dark:hover:bg-white/10 transition"
            title={
              updateState?.status === 'available' || updateState?.status === 'ready'
                ? `Cascade Update v${updateState.latestVersion} available`
                : 'Cascade Settings'
            }
          >
            <Settings className="w-3.5 h-3.5" />
            {(updateState?.status === 'available' || updateState?.status === 'ready') && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
            )}
          </button>

          {/* Live Cascade Download Pill */}
          <button
            onClick={onToggleMiniHud}
            onDoubleClick={() => void window.cascade.createTab(INTERNAL_URLS.DOWNLOADS)}
            className={`relative h-8 px-3 rounded-2xl flex items-center gap-2 text-xs font-semibold transition-all duration-200 ${
              miniHudOpen || hasActive
                ? `bg-gradient-to-r ${pillGradient} text-white shadow-md`
                : 'bg-slate-900/[0.06] dark:bg-white/[0.09] hover:bg-slate-900/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200'
            } ${downloadPulse ? 'ring-2 ring-cyan-300 scale-105' : ''}`}
            title="Toggle Downloads Mini-HUD (Ctrl/Cmd + J for full Downloads page)"
          >
            <Download className={`w-3.5 h-3.5 ${hasActive || downloadPulse ? 'animate-bounce' : ''}`} />
            {hasActive ? (
              <span className="font-mono text-[11px]">
                {activeDownloads}
                {browser.settings.showDownloadPillSpeed
                  ? ` · ${formatSpeed(downloads.aggregateSpeedBps)}`
                  : ''}
              </span>
            ) : (
              <span>Downloads</span>
            )}
            {downloads.effectiveGlobalLimitBps && (
              <span
                className="w-2 h-2 rounded-full bg-amber-300 ring-2 ring-white/40"
                title="Global speed cap active"
              />
            )}
          </button>
        </div>
      </div>

      {/* Row 3: Lightweight Bookmarks Bar */}
      {browser.settings.showBookmarksBar && (
        <div className="app-no-drag flex items-center gap-1.5 px-3 pb-1.5 pt-0.5 overflow-x-auto no-scrollbar border-t border-slate-900/[0.04] dark:border-white/[0.05]">
          {browser.bookmarks.map((bm) => (
            <button
              key={bm.id}
              onClick={() =>
                activeTab
                  ? void window.cascade.navigateTab(activeTab.id, bm.url)
                  : void window.cascade.createTab(bm.url)
              }
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition shrink-0"
              title={bm.url}
            >
              {isInternalUrl(bm.url) ? (
                <Download className="w-3 h-3 text-sky-500" />
              ) : bm.favicon ? (
                <img src={bm.favicon} alt="" className="w-3 h-3 rounded-sm" />
              ) : (
                <Globe className="w-3 h-3 text-slate-400" />
              )}
              <span className="max-w-[140px] truncate">{bm.title}</span>
            </button>
          ))}
        </div>
      )}
    </header>
  )
}
