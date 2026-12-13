import crypto from 'node:crypto'
import { BrowserWindow, clipboard, Menu, WebContentsView } from 'electron'
import { INTERNAL_URLS, isInternalUrl, normalizeUrlInput } from '../shared/format'
import type { BrowserSettings, FindResult, TabInfo } from '../shared/types'

export interface TabManagerHooks {
  onTabsChanged: () => void
  onShortcut: (action: string) => void
  onFindResult: (result: FindResult) => void
  onRecordVisit: (url: string, title: string, favicon?: string) => void
  onDownloadUrl: (url: string, referrer?: string) => void
  getSettings: () => BrowserSettings
  partition?: string
}

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

export class TabManager {
  private readonly win: BrowserWindow
  private readonly hooks: TabManagerHooks
  private tabs: TabInfo[] = []
  private closedTabs: Array<{ url: string; title: string }> = []
  private activeTabId = ''
  private readonly views = new Map<string, WebContentsView>()
  private inset = { top: 88, right: 0, hideWebView: false }
  private suspendTimer: ReturnType<typeof setInterval> | null = null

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

  canReopenClosed(): boolean {
    return this.closedTabs.length > 0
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
    const internalSingles = [
      INTERNAL_URLS.DOWNLOADS,
      INTERNAL_URLS.SETTINGS,
      INTERNAL_URLS.HISTORY,
      INTERNAL_URLS.BOOKMARKS
    ]
    if (internalSingles.includes(rawUrl as (typeof internalSingles)[number])) {
      const existing = this.tabs.find((t) => t.url === rawUrl)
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
      pinned: false,
      muted: false,
      audible: false,
      zoomFactor: Math.max(0.5, Math.min(2.0, (settings.defaultZoomPercent || 100) / 100)),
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

    if (this.hooks.getSettings().muteBackgroundTabs) {
      for (const t of this.tabs) {
        const view = this.views.get(t.id)
        if (view) {
          view.webContents.setAudioMuted(t.muted || t.id !== tabId)
        }
      }
    }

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

    const closed = this.tabs[idx]
    if (closed.url && closed.url !== INTERNAL_URLS.NEWTAB) {
      this.closedTabs.push({ url: closed.url, title: closed.title })
      if (this.closedTabs.length > 25) this.closedTabs.shift()
    }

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

  reopenClosedTab(): void {
    const last = this.closedTabs.pop()
    if (!last) return
    this.createTab(last.url, true)
  }

  pinTab(tabId: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return
    tab.pinned = !tab.pinned
    // Keep pinned tabs grouped cleanly at the left
    const pinned = this.tabs.filter((t) => t.pinned)
    const unpinned = this.tabs.filter((t) => !t.pinned)
    this.tabs = [...pinned, ...unpinned]
    this.hooks.onTabsChanged()
  }

  muteTab(tabId: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return
    tab.muted = !tab.muted
    const view = this.views.get(tabId)
    view?.webContents.setAudioMuted(tab.muted)
    this.hooks.onTabsChanged()
  }

  duplicateTab(tabId: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return
    this.createTab(tab.url, true)
  }

  closeOtherTabs(tabId: string): void {
    const keep = this.tabs.find((t) => t.id === tabId)
    if (!keep) return
    for (const tab of [...this.tabs]) {
      if (tab.id !== tabId && !tab.pinned) {
        this.destroyView(tab.id)
      }
    }
    this.tabs = this.tabs.filter((t) => t.id === tabId || t.pinned)
    this.activateTab(tabId)
  }

  setTabZoom(tabId: string, zoomFactor: number): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return
    const clamped = Math.max(0.5, Math.min(2.0, Number(zoomFactor.toFixed(2))))
    tab.zoomFactor = clamped
    const view = this.views.get(tabId)
    view?.webContents.setZoomFactor(clamped)
    this.hooks.onTabsChanged()
  }

  findInPage(tabId: string, text: string, opts?: { forward?: boolean; findNext?: boolean }): void {
    const view = this.views.get(tabId)
    if (!view || !text.trim()) return
    view.webContents.findInPage(text, {
      forward: opts?.forward ?? true,
      findNext: opts?.findNext ?? false
    })
  }

  stopFindInPage(tabId: string): void {
    const view = this.views.get(tabId)
    view?.webContents.stopFindInPage('clearSelection')
  }

  printPage(tabId: string): void {
    const view = this.views.get(tabId)
    view?.webContents.print()
  }

  async savePageAsPdf(tabId: string): Promise<{ filename: string; url: string; buffer: Buffer } | null> {
    const tab = this.tabs.find((t) => t.id === tabId)
    const view = this.views.get(tabId)
    if (!tab || !view) return null
    const buffer = await view.webContents.printToPDF({ printBackground: true })
    const safeTitle = (tab.title || 'page').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 60)
    return {
      filename: `${safeTitle}.pdf`,
      url: tab.url,
      buffer
    }
  }

  async capturePageScreenshot(
    tabId: string
  ): Promise<{ filename: string; url: string; buffer: Buffer } | null> {
    const tab = this.tabs.find((t) => t.id === tabId)
    const view = this.views.get(tabId)
    if (!tab || !view) return null
    const img = await view.webContents.capturePage()
    const safeTitle = (tab.title || 'screenshot').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 60)
    return {
      filename: `${safeTitle}.png`,
      url: tab.url,
      buffer: img.toPNG()
    }
  }

  openDevTools(tabId: string): void {
    const view = this.views.get(tabId)
    if (view) {
      view.webContents.openDevTools({ mode: 'detach' })
    } else {
      this.win.webContents.openDevTools({ mode: 'detach' })
    }
  }

  showTabContextMenu(tabId: string): void {
    const tab = this.tabs.find((t) => t.id === tabId)
    if (!tab) return
    const menu = Menu.buildFromTemplate([
      { label: 'New Tab', click: () => this.createTab(INTERNAL_URLS.NEWTAB, true) },
      { type: 'separator' },
      { label: 'Reload', enabled: !isInternalUrl(tab.url), click: () => this.reloadTab(tabId) },
      { label: 'Duplicate Tab', click: () => this.duplicateTab(tabId) },
      { label: tab.pinned ? 'Unpin Tab' : 'Pin Tab', click: () => this.pinTab(tabId) },
      {
        label: tab.muted ? 'Unmute Site' : 'Mute Site',
        enabled: !isInternalUrl(tab.url),
        click: () => this.muteTab(tabId)
      },
      {
        label: 'Suspend Tab (Save RAM)',
        enabled: !isInternalUrl(tab.url) && !tab.suspended,
        click: () => this.suspendTab(tabId)
      },
      { type: 'separator' },
      { label: 'Copy Page URL', click: () => clipboard.writeText(tab.url) },
      { type: 'separator' },
      { label: 'Close Tab', click: () => this.closeTab(tabId) },
      { label: 'Close Other Tabs', click: () => this.closeOtherTabs(tabId) },
      {
        label: 'Reopen Closed Tab',
        enabled: this.closedTabs.length > 0,
        click: () => this.reopenClosedTab()
      }
    ])
    menu.popup({ window: this.win })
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
    if (!tab || isInternalUrl(tab.url) || tab.pinned) return
    this.destroyView(tabId)
    tab.suspended = true
    tab.isLoading = false
    tab.audible = false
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
      if (tab.id !== this.activeTabId && !tab.suspended && !tab.pinned && !isInternalUrl(tab.url)) {
        this.destroyView(tab.id)
        tab.suspended = true
        tab.isLoading = false
        tab.audible = false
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
        !tab.pinned &&
        !isInternalUrl(tab.url) &&
        now - tab.lastActiveAt >= thresholdMs
      ) {
        this.destroyView(tab.id)
        tab.suspended = true
        tab.isLoading = false
        tab.audible = false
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
        spellcheck: settings.spellcheckEnabled,
        partition: this.hooks.partition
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
    wc.setZoomFactor(tab.zoomFactor || 1)
    wc.setAudioMuted(tab.muted || (settings.muteBackgroundTabs && tab.id !== this.activeTabId))

    wc.setWindowOpenHandler(({ url }) => {
      this.createTab(url, true)
      return { action: 'deny' }
    })

    wc.on('found-in-page', (_ev, result) => {
      this.hooks.onFindResult({
        activeMatchOrdinal: result.activeMatchOrdinal,
        matches: result.matches,
        requestId: result.requestId
      })
    })

    wc.on('media-started-playing', () => {
      tab.audible = true
      this.hooks.onTabsChanged()
    })

    wc.on('media-paused', () => {
      tab.audible = false
      this.hooks.onTabsChanged()
    })

    wc.on('context-menu', (_ev, params) => {
      const template: Electron.MenuItemConstructorOptions[] = []
      if (params.linkURL) {
        template.push(
          { label: 'Open Link in New Tab', click: () => this.createTab(params.linkURL, true) },
          {
            label: 'Download Link with Cascade',
            click: () => this.hooks.onDownloadUrl(params.linkURL, tab.url)
          },
          { label: 'Copy Link Address', click: () => clipboard.writeText(params.linkURL) },
          { type: 'separator' }
        )
      }
      if (params.hasImageContents && params.srcURL) {
        template.push(
          {
            label: 'Save Image with Cascade',
            click: () => this.hooks.onDownloadUrl(params.srcURL, tab.url)
          },
          { label: 'Copy Image Address', click: () => clipboard.writeText(params.srcURL) },
          { type: 'separator' }
        )
      }
      if (params.selectionText.trim()) {
        const sel = params.selectionText.trim()
        template.push(
          { label: 'Copy', role: 'copy' },
          {
            label: `Search for "${sel.slice(0, 28)}${sel.length > 28 ? '...' : ''}"`,
            click: () => this.createTab(sel, true)
          },
          { type: 'separator' }
        )
      }
      if (params.isEditable) {
        template.push(
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { type: 'separator' }
        )
      }
      template.push(
        {
          label: 'Back',
          enabled: wc.navigationHistory.canGoBack(),
          click: () => this.goBack(tab.id)
        },
        {
          label: 'Forward',
          enabled: wc.navigationHistory.canGoForward(),
          click: () => this.goForward(tab.id)
        },
        { label: 'Reload', click: () => this.reloadTab(tab.id) },
        { type: 'separator' },
        { label: 'Print...', click: () => wc.print() },
        {
          label: 'Inspect Element',
          click: () => wc.inspectElement(params.x, params.y)
        }
      )
      Menu.buildFromTemplate(template).popup({ window: this.win })
    })

    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return
      const mod = process.platform === 'darwin' ? input.meta : input.control
      const key = input.key.toLowerCase()

      if (mod && input.shift && key === 't') {
        event.preventDefault()
        this.reopenClosedTab()
      } else if (mod && input.shift && key === 'n') {
        event.preventDefault()
        this.hooks.onShortcut('new-private-window')
      } else if (mod && input.shift && key === 'o') {
        event.preventDefault()
        this.hooks.onShortcut('bookmarks')
      } else if (mod && input.shift && key === 'b') {
        event.preventDefault()
        this.hooks.onShortcut('toggle-bookmarks')
      } else if (mod && input.shift && key === 'i') {
        event.preventDefault()
        this.openDevTools(tab.id)
      } else if (input.key === 'F12') {
        event.preventDefault()
        this.openDevTools(tab.id)
      } else if (mod && key === 'j') {
        event.preventDefault()
        this.hooks.onShortcut('downloads')
      } else if (mod && key === 'h') {
        event.preventDefault()
        this.hooks.onShortcut('history')
      } else if (mod && key === 'f') {
        event.preventDefault()
        this.hooks.onShortcut('find-in-page')
      } else if (mod && key === 'p') {
        event.preventDefault()
        this.printPage(tab.id)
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
      } else if (mod && (key === '=' || key === '+')) {
        event.preventDefault()
        this.setTabZoom(tab.id, tab.zoomFactor + 0.1)
      } else if (mod && key === '-') {
        event.preventDefault()
        this.setTabZoom(tab.id, tab.zoomFactor - 0.1)
      } else if (mod && key === '0') {
        event.preventDefault()
        this.setTabZoom(tab.id, 1)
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
      this.hooks.onRecordVisit(tab.url, tab.title, tab.favicon)
    })

    wc.on('page-title-updated', (_ev, title) => {
      tab.title = title || tab.url
      this.hooks.onTabsChanged()
      this.hooks.onRecordVisit(tab.url, tab.title, tab.favicon)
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
    if (url === INTERNAL_URLS.DOWNLOADS) return 'Downloads'
    if (url === INTERNAL_URLS.SETTINGS) return 'Settings'
    if (url === INTERNAL_URLS.HISTORY) return 'History'
    if (url === INTERNAL_URLS.BOOKMARKS) return 'Bookmarks'
    if (url === INTERNAL_URLS.NEWTAB) return 'New Tab'
    return url
  }
}
