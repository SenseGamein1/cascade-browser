import crypto from 'node:crypto'
import { BrowserWindow, WebContentsView } from 'electron'
import { INTERNAL_URLS, isInternalUrl, normalizeUrlInput } from '../shared/format'
import type { BrowserSettings, TabInfo } from '../shared/types'

export interface TabManagerHooks {
  onTabsChanged: () => void
  onShortcut: (action: string) => void
  getSettings: () => BrowserSettings
}

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export class TabManager {
  private readonly win: BrowserWindow
  private readonly hooks: TabManagerHooks
  private tabs: TabInfo[] = []
  private activeTabId = ''
  private readonly views = new Map<string, WebContentsView>()
  private inset = { top: 88, right: 0, hideWebView: false }
  private suspendTimer: NodeJS.Timeout | null = null

  constructor(win: BrowserWindow, hooks: TabManagerHooks) {
    this.win = win
    this.hooks = hooks

    this.win.on('resize', () => this.layoutActiveView())
    this.suspendTimer = setInterval(() => this.checkAutoSuspend(), 30_000)
  }

  init(lastSessionTabs?: string[]): void {
    if (this.tabs.length > 0) return
    const settings = this.hooks.getSettings()
    if (settings.startupBehavior === 'restore' && lastSessionTabs && lastSessionTabs.length > 0) {
      lastSessionTabs.forEach((url, idx) => {
        this.createTab(url, idx === 0)
      })
      return
    }
    if (settings.startupBehavior === 'downloads') {
      this.createTab(INTERNAL_URLS.DOWNLOADS, true)
      return
    }
    if (settings.startupBehavior === 'homepage' && settings.homepageUrl.trim()) {
      this.createTab(settings.homepageUrl.trim(), true)
      return
    }
    this.createTab(INTERNAL_URLS.NEWTAB, true)
  }

  dispose(): void {
    if (this.suspendTimer) clearInterval(this.suspendTimer)
    for (const view of this.views.values()) {
      try {
        this.win.contentView.removeChildView(view)
        view.webContents.close()
      } catch {
        // ignore
      }
    }
    this.views.clear()
  }

  getTabs(): TabInfo[] {
    return this.tabs.map((t) => ({ ...t }))
  }

  getActiveTabId(): string {
    return this.activeTabId
  }

  setOverlayInset(patch: { top?: number; right?: number; hideWebView?: boolean }): void {
    this.inset = {
      top: patch.top ?? this.inset.top,
      right: patch.right ?? this.inset.right,
      hideWebView: patch.hideWebView ?? this.inset.hideWebView
    }
    this.layoutActiveView()
  }

  createTab(rawUrl: string = INTERNAL_URLS.NEWTAB, activate = true): string {
    if (rawUrl === INTERNAL_URLS.DOWNLOADS) {
      const existing = this.tabs.find((t) => t.url === INTERNAL_URLS.DOWNLOADS)
      if (existing) {
        this.activateTab(existing.id)
        return existing.id
      }
    }
    if (rawUrl === INTERNAL_URLS.SETTINGS) {
      const existing = this.tabs.find((t) => t.url === INTERNAL_URLS.SETTINGS)
      if (existing) {
        this.activateTab(existing.id)
        return existing.id
      }
    }

    const settings = this.hooks.getSettings()
    const id = crypto.randomUUID()
    const normalized = isInternalUrl(rawUrl)
      ? rawUrl
      : normalizeUrlInput(rawUrl, settings.searchEngine, settings.customSearchUrl)

    const tab: TabInfo = {
      id,
      url: normalized,
      title: this.defaultTitleForUrl(normalized),
      isLoading: !isInternalUrl(normalized),
      canGoBack: false,
      canGoForward: false,
      suspended: false,
      lastActiveAt: Date.now()
    }

    this.tabs.push(tab)
    if (activate) {
      this.activeTabId = id
    }

    if (!isInternalUrl(normalized) && activate) {
      this.ensureViewForTab(tab)
    }

    this.layoutActiveView()
    this.hooks.onTabsChanged()
    return id
  }

  activateTab(tabId: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return

    this.activeTabId = tabId
    tab.lastActiveAt = Date.now()

    if (!isInternalUrl(tab.url)) {
      if (tab.suspended || !this.views.has(tab.id)) {
        tab.suspended = false
        tab.isLoading = true
        this.ensureViewForTab(tab)
      }
    }

    this.layoutActiveView()
    this.hooks.onTabsChanged()
  }

  closeTab(tabId: string): void {
    const idx = this.tabs.findIndex((t) => t.id === tabId)
    if (idx === -1) return

    this.destroyView(tabId)
    this.tabs.splice(idx, 1)

    if (this.tabs.length === 0) {
      this.createTab(INTERNAL_URLS.NEWTAB)
      return
    }

    if (this.activeTabId === tabId) {
      const next = this.tabs[Math.min(idx, this.tabs.length - 1)]
      this.activateTab(next.id)
    } else {
      this.hooks.onTabsChanged()
    }
  }

  navigateTab(tabId: string, urlOrQuery: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return

    const settings = this.hooks.getSettings()
    const target = normalizeUrlInput(urlOrQuery, settings.searchEngine, settings.customSearchUrl)
    tab.url = target
    tab.suspended = false
    tab.lastActiveAt = Date.now()

    if (isInternalUrl(target)) {
      this.destroyView(tab.id)
      tab.title = this.defaultTitleForUrl(target)
      tab.favicon = undefined
      tab.isLoading = false
      tab.canGoBack = false
      tab.canGoForward = false
      this.layoutActiveView()
      this.hooks.onTabsChanged()
      return
    }

    tab.isLoading = true
    const existing = this.views.get(tab.id)
    if (existing) {
      void existing.webContents.loadURL(target)
    } else {
      this.ensureViewForTab(tab)
    }
    this.layoutActiveView()
    this.hooks.onTabsChanged()
  }

  goBack(tabId: string): void {
    const view = this.views.get(tabId)
    if (view && view.webContents.navigationHistory.canGoBack()) {
      view.webContents.navigationHistory.goBack()
    }
  }

  goForward(tabId: string): void {
    const view = this.views.get(tabId)
    if (view && view.webContents.navigationHistory.canGoForward()) {
      view.webContents.navigationHistory.goForward()
    }
  }

  reloadTab(tabId: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return
    if (isInternalUrl(tab.url)) return
    const view = this.views.get(tabId)
    if (view) {
      view.webContents.reload()
    } else {
      tab.suspended = false
      this.ensureViewForTab(tab)
    }
  }

  stopTab(tabId: string): void {
    const view = this.views.get(tabId)
    view?.webContents.stop()
  }

  suspendTab(tabId: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab || isInternalUrl(tab.url)) return
    this.destroyView(tabId)
    tab.suspended = true
    tab.isLoading = false
    if (tabId === this.activeTabId) {
      const other = this.tabs.find((t) => t.id !== tabId)
      if (other) {
        this.activateTab(other.id)
        return
      }
    }
    this.hooks.onTabsChanged()
  }

  suspendInactiveTabs(): void {
    let changed = false
    for (const tab of this.tabs) {
      if (tab.id !== this.activeTabId && !tab.suspended && !isInternalUrl(tab.url)) {
        this.destroyView(tab.id)
        tab.suspended = true
        tab.isLoading = false
        changed = true
      }
    }
    if (changed) {
      this.hooks.onTabsChanged()
    }
  }

  private checkAutoSuspend(): void {
    const minutes = this.hooks.getSettings().tabSuspendMinutes
    if (!minutes || minutes <= 0) return

    const thresholdMs = minutes * 60_000
    const now = Date.now()
    let changed = false

    for (const tab of this.tabs) {
      if (
        tab.id !== this.activeTabId &&
        !tab.suspended &&
        !isInternalUrl(tab.url) &&
        now - tab.lastActiveAt >= thresholdMs
      ) {
        this.destroyView(tab.id)
        tab.suspended = true
        tab.isLoading = false
        changed = true
      }
    }

    if (changed) {
      this.hooks.onTabsChanged()
    }
  }

  private ensureViewForTab(tab: TabInfo): WebContentsView {
    const existing = this.views.get(tab.id)
    if (existing) return existing

    const settings = this.hooks.getSettings()
    const view = new WebContentsView({
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: settings.spellcheckEnabled
      }
    })

    this.views.set(tab.id, view)
    this.win.contentView.addChildView(view)
    const wc = view.webContents

    if (settings.userAgentMode === 'chrome') {
      wc.setUserAgent(CHROME_UA)
    } else if (settings.userAgentMode === 'custom' && settings.customUserAgent.trim()) {
      wc.setUserAgent(settings.customUserAgent.trim())
    }

    wc.setWindowOpenHandler(({ url }) => {
      this.createTab(url, true)
      return { action: 'deny' }
    })

    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return
      const mod = process.platform === 'darwin' ? input.meta : input.control
      const key = input.key.toLowerCase()

      if (mod && key === 'j') {
        event.preventDefault()
        this.hooks.onShortcut('downloads')
      } else if (mod && key === 't') {
        event.preventDefault()
        this.hooks.onShortcut('new-tab')
      } else if (mod && key === 'w') {
        event.preventDefault()
        this.hooks.onShortcut('close-tab')
      } else if (mod && key === 'l') {
        event.preventDefault()
        this.hooks.onShortcut('focus-omnibox')
      } else if ((mod && key === 'r') || input.key === 'F5') {
        event.preventDefault()
        this.reloadTab(tab.id)
      } else if (mod && input.shift && key === 'b') {
        event.preventDefault()
        this.hooks.onShortcut('toggle-bookmarks')
      } else if (input.alt && input.key === 'ArrowLeft') {
        event.preventDefault()
        this.goBack(tab.id)
      } else if (input.alt && input.key === 'ArrowRight') {
        event.preventDefault()
        this.goForward(tab.id)
      }
    })

    const syncNavState = (): void => {
      tab.url = wc.getURL() || tab.url
      tab.canGoBack = wc.navigationHistory.canGoBack()
      tab.canGoForward = wc.navigationHistory.canGoForward()
      this.hooks.onTabsChanged()
    }

    wc.on('did-start-loading', () => {
      tab.isLoading = true
      this.hooks.onTabsChanged()
    })

    wc.on('did-stop-loading', () => {
      tab.isLoading = false
      syncNavState()
    })

    wc.on('page-title-updated', (_ev, title) => {
      tab.title = title || tab.url
      this.hooks.onTabsChanged()
    })

    wc.on('page-favicon-updated', (_ev, favicons) => {
      if (favicons.length > 0) {
        tab.favicon = favicons[0]
        this.hooks.onTabsChanged()
      }
    })

    wc.on('did-navigate', syncNavState)
    wc.on('did-navigate-in-page', syncNavState)

    void wc.loadURL(tab.url)
    return view
  }

  private destroyView(tabId: string): void {
    const view = this.views.get(tabId)
    if (!view) return
    this.views.delete(tabId)
    try {
      this.win.contentView.removeChildView(view)
      view.webContents.close()
    } catch {
      // ignore
    }
  }

  private layoutActiveView(): void {
    const [width, height] = this.win.getContentSize()
    const activeTab = this.tabs.find((t) => t.id === this.activeTabId)
    const showActiveWebView =
      Boolean(activeTab) &&
      !isInternalUrl(activeTab!.url) &&
      !activeTab!.suspended &&
      !this.inset.hideWebView

    for (const [id, view] of this.views.entries()) {
      if (id === this.activeTabId && showActiveWebView) {
        const x = 0
        const y = Math.max(0, Math.round(this.inset.top))
        const w = Math.max(200, Math.round(width - this.inset.right))
        const h = Math.max(100, Math.round(height - y))
        view.setVisible(true)
        view.setBounds({ x, y, width: w, height: h })
      } else {
        view.setVisible(false)
      }
    }
  }

  private defaultTitleForUrl(url: string): string {
    if (url === INTERNAL_URLS.DOWNLOADS) return 'Downloads Studio'
    if (url === INTERNAL_URLS.SETTINGS) return 'Settings'
    if (url === INTERNAL_URLS.NEWTAB) return 'New Tab'
    return url
  }
}
