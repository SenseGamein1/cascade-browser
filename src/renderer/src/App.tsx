import React, { useEffect, useRef, useState } from 'react'
import { INTERNAL_URLS, isInternalUrl } from '../../shared/format'
import type { BrowserSnapshot, DownloadEngineSnapshot, FindResult } from '../../shared/types'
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

    const unsubBrowser = window.cascade.onBrowserStateChanged((snap) => {
      setBrowser(snap)
    })
    const unsubDownloads = window.cascade.onDownloadSnapshotUpdated((snap) => {
      setDownloads(snap)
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
      unsubStarted()
      unsubFind()
      unsubShortcut()
    }
  }, [])

  useEffect(() => {
    if (!browser) return
    document.documentElement.classList.toggle('dark', browser.resolvedDark)
  }, [browser?.resolvedDark])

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
          miniHudOpen={miniHudOpen}
          onToggleMiniHud={() => setMiniHudOpen((v) => !v)}
          onToggleFind={() => setFindOpen((v) => !v)}
          focusOmniboxTick={focusOmniboxTick}
          downloadPulse={downloadPulse}
        />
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
              <SettingsView browser={browser} />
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
