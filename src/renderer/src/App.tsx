import React, { useEffect, useRef, useState } from 'react'
import { INTERNAL_URLS, isInternalUrl } from '../../shared/format'
import type { BrowserSnapshot, DownloadEngineSnapshot, FindResult, UpdateState } from '../../shared/types'
import { BookmarksView } from './components/BookmarksView'
import { DownloadsStudio } from './components/DownloadsStudio'
import { DownloadStartedPopup } from './components/DownloadStartedPopup'
import { FindBar } from './components/FindBar'
import { HistoryView } from './components/HistoryView'
import { MiniHudDrawer } from './components/MiniHudDrawer'
import { NewTabPage } from './components/NewTabPage'
import { SettingsView } from './components/SettingsView'
import { TopBar } from './components/TopBar'

export const App: React.FC = () => {
  const isPopupMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'popup'

  if (isPopupMode) {
    return <DownloadStartedPopup />
  }

  return <BrowserShell />
}

const BrowserShell: React.FC = () => {
  const [browser, setBrowser] = useState<BrowserSnapshot | null>(null)
  const [downloads, setDownloads] = useState<DownloadEngineSnapshot | null>(null)
  const [updateState, setUpdateState] = useState<UpdateState | null>(null)
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false)
  const [miniHudOpen, setMiniHudOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [findResult, setFindResult] = useState<FindResult | null>(null)
  const [focusOmniboxTick, setFocusOmniboxTick] = useState(0)
  const [downloadPulse, setDownloadPulse] = useState(false)
  const topBarRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let mounted = true
    let pulseTimer: ReturnType<typeof setTimeout> | null = null

    void window.cascade.getBrowserSnapshot().then((snap) => {
      if (mounted) setBrowser(snap)
    })
    void window.cascade.getDownloadSnapshot().then((snap) => {
      if (mounted) setDownloads(snap)
    })
    void window.cascade.getUpdateState().then((st) => {
      if (mounted) setUpdateState(st)
    })

    const unsubBrowser = window.cascade.onBrowserStateChanged((snap) => {
      setBrowser(snap)
    })
    const unsubDownloads = window.cascade.onDownloadSnapshotUpdated((snap) => {
      setDownloads(snap)
    })
    const unsubUpdate = window.cascade.onUpdateStateChanged((st) => {
      setUpdateState(st)
      if (st.status === 'available' || st.status === 'ready') {
        setUpdateBannerDismissed(false)
      }
    })
    const unsubStarted = window.cascade.onDownloadStarted(() => {
      setDownloadPulse(true)
      if (pulseTimer) clearTimeout(pulseTimer)
      pulseTimer = setTimeout(() => setDownloadPulse(false), 1800)
    })
    const unsubFind = window.cascade.onFindResult((res) => {
      setFindResult(res)
    })
    const unsubShortcut = window.cascade.onShortcutTriggered((action) => {
      if (action === 'focus-omnibox') {
        setFocusOmniboxTick((n) => n + 1)
      } else if (action === 'find-in-page') {
        setFindOpen(true)
      }
    })

    return () => {
      mounted = false
      if (pulseTimer) clearTimeout(pulseTimer)
      unsubBrowser()
      unsubDownloads()
      unsubUpdate()
      unsubStarted()
      unsubFind()
      unsubShortcut()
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

  useEffect(() => {
    const syncBounds = (): void => {
      const top = topBarRef.current ? Math.ceil(topBarRef.current.getBoundingClientRect().height) : 88
      const activeTab = browser?.tabs.find((t) => t.id === browser.activeTabId)
      const hideWebView = activeTab ? isInternalUrl(activeTab.url) : true
      void window.cascade.setOverlayInset({
        top,
        right: miniHudOpen ? 390 : 0,
        hideWebView
      })
    }

    syncBounds()
    const observer = new ResizeObserver(syncBounds)
    if (topBarRef.current) observer.observe(topBarRef.current)
    return () => observer.disconnect()
  }, [
    miniHudOpen,
    findOpen,
    updateState?.status,
    updateBannerDismissed,
    browser?.activeTabId,
    browser?.tabs,
    browser?.settings.showBookmarksBar,
    browser?.settings.uiDensity
  ])

  if (!browser || !downloads) {
    return (
      <div className="h-screen w-screen flex items-center justify-center cascade-ambient-bg text-xs text-slate-500 dark:text-slate-400">
        Launching Cascade...
      </div>
    )
  }

  const activeTab = browser.tabs.find((t) => t.id === browser.activeTabId)
  const activeUrl = activeTab?.url ?? INTERNAL_URLS.NEWTAB
  const internal = isInternalUrl(activeUrl)

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-transparent">
      <div ref={topBarRef} className="shrink-0">
        <TopBar
          browser={browser}
          downloads={downloads}
          updateState={updateState}
          miniHudOpen={miniHudOpen}
          onToggleMiniHud={() => setMiniHudOpen((v) => !v)}
          onToggleFind={() => setFindOpen((v) => !v)}
          focusOmniboxTick={focusOmniboxTick}
          downloadPulse={downloadPulse}
        />
        {updateState &&
          !updateBannerDismissed &&
          (updateState.status === 'available' || updateState.status === 'ready') && (
            <div className="h-9 px-4 border-t border-emerald-500/20 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 truncate">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="font-medium truncate">
                  {updateState.status === 'ready'
                    ? `Cascade v${updateState.latestVersion} is ready to install`
                    : `Cascade v${updateState.latestVersion} is available`}
                </span>
                {updateState.assetName && (
                  <span className="text-[11px] opacity-75 hidden sm:inline">
                    ({updateState.assetName})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {updateState.status === 'ready' ? (
                  <button
                    onClick={() => void window.cascade.installUpdate()}
                    className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 transition"
                  >
                    Install Now
                  </button>
                ) : (
                  <button
                    onClick={() => void window.cascade.downloadUpdate()}
                    className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 transition"
                  >
                    Download Update
                  </button>
                )}
                {updateState.releaseUrl && (
                  <button
                    onClick={() => void window.cascade.createTab(updateState.releaseUrl)}
                    className="px-2 py-1 rounded-md hover:bg-emerald-500/15 text-[11px] font-medium"
                  >
                    Notes
                  </button>
                )}
                <button
                  onClick={() => setUpdateBannerDismissed(true)}
                  className="px-2 py-1 rounded-md hover:bg-emerald-500/15 text-[11px]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        {findOpen && activeTab && !internal && (
          <FindBar
            activeTabId={activeTab.id}
            result={findResult}
            onClose={() => {
              setFindOpen(false)
              setFindResult(null)
            }}
          />
        )}
      </div>

      <div className="flex-1 min-h-0 flex relative">
        <main className="flex-1 min-w-0 h-full relative">
          {internal ? (
            activeUrl === INTERNAL_URLS.DOWNLOADS ? (
              <DownloadsStudio snapshot={downloads} settings={browser.settings} />
            ) : activeUrl === INTERNAL_URLS.SETTINGS ? (
              <SettingsView browser={browser} updateState={updateState} />
            ) : activeUrl === INTERNAL_URLS.HISTORY ? (
              <HistoryView activeTabId={browser.activeTabId} />
            ) : activeUrl === INTERNAL_URLS.BOOKMARKS ? (
              <BookmarksView bookmarks={browser.bookmarks} activeTabId={browser.activeTabId} />
            ) : (
              <NewTabPage browser={browser} downloads={downloads} />
            )
          ) : (
            <div className="h-full w-full pointer-events-none" />
          )}
        </main>

        {miniHudOpen && (
          <MiniHudDrawer snapshot={downloads} onClose={() => setMiniHudOpen(false)} />
        )}
      </div>
    </div>
  )
}
