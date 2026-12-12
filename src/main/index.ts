import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, Notification, session, shell } from 'electron'
import { categorizeFile, INTERNAL_URLS } from '../shared/format'
import { IPC_CHANNELS } from '../shared/ipc'
import type {
  AddDownloadOptions,
  BookmarkItem,
  BrowserSettings,
  BrowserSnapshot,
  DownloadPriority,
  DownloadStartedEvent
} from '../shared/types'
import { isTrackerOrAdUrl } from './adblocker'
import { maybeCaptureDemoScreenshots } from './captureDemo'
import { DownloadEngine } from './download/downloadEngine'
import { CascadeStore } from './store'
import { TabManager } from './tabManager'

let mainWindow: BrowserWindow | null = null
let popupWindow: BrowserWindow | null = null
let popupHideTimer: NodeJS.Timeout | null = null
let popupHovering = false
let topBarHeight = 88

let store: CascadeStore
let downloadEngine: DownloadEngine
let tabManager: TabManager
let blockedCount = 0

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

// Apply hardwareAcceleration preference before Electron initializes GPU
try {
  const earlyStatePath = path.join(app.getPath('userData'), 'cascade-state.json')
  if (fs.existsSync(earlyStatePath)) {
    const parsed = JSON.parse(fs.readFileSync(earlyStatePath, 'utf-8')) as {
      settings?: { hardwareAcceleration?: boolean }
    }
    if (parsed.settings?.hardwareAcceleration === false) {
      app.disableHardwareAcceleration()
    }
  }
} catch {
  // ignore
}

function resolveIconPath(): string | undefined {
  const candidates = [
    path.join(process.resourcesPath, 'assets/icon.png'),
    path.join(__dirname, '../../assets/icon.png'),
    path.join(app.getAppPath(), 'assets/icon.png')
  ]
  for (const p of candidates) {
    if (fs.existsSync(p)) return p
  }
  return undefined
}

function getResolvedDark(): boolean {
  const mode = store.getSettings().theme
  if (mode === 'dark') return true
  if (mode === 'light') return false
  return nativeTheme.shouldUseDarkColors
}

function getBrowserSnapshot(): BrowserSnapshot {
  return {
    tabs: tabManager.getTabs(),
    activeTabId: tabManager.getActiveTabId(),
    bookmarks: store.getState().bookmarks,
    blockedCount,
    settings: store.getSettings(),
    resolvedDark: getResolvedDark(),
    versions: {
      app: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node
    }
  }
}

function broadcastBrowserSnapshot(): void {
  const snap = getBrowserSnapshot()
  if (mainWindow && !mainWindow.isDestroyed() && tabManager) {
    mainWindow.webContents.send(IPC_CHANNELS.BROWSER_STATE_CHANGED, snap)
  }
  if (popupWindow && !popupWindow.isDestroyed()) {
    popupWindow.webContents.send(IPC_CHANNELS.BROWSER_STATE_CHANGED, snap)
  }
}

function broadcastShortcut(action: string): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.webContents.send(IPC_CHANNELS.SHORTCUT_TRIGGERED, action)
}

function handleShortcutAction(action: string): void {
  if (action === 'downloads') {
    tabManager.createTab(INTERNAL_URLS.DOWNLOADS, true)
  } else if (action === 'new-tab') {
    tabManager.createTab(INTERNAL_URLS.NEWTAB, true)
    broadcastShortcut('focus-omnibox')
  } else if (action === 'close-tab') {
    tabManager.closeTab(tabManager.getActiveTabId())
  } else if (action === 'focus-omnibox') {
    broadcastShortcut('focus-omnibox')
  } else if (action === 'toggle-bookmarks') {
    const current = store.getSettings().showBookmarksBar
    store.updateSettings({ showBookmarksBar: !current })
    broadcastBrowserSnapshot()
  }
}

async function applyProxySettings(): Promise<void> {
  const settings = store.getSettings()
  if (settings.proxyMode === 'direct') {
    await session.defaultSession.setProxy({ mode: 'direct' })
  } else if (settings.proxyMode === 'custom' && settings.proxyServer.trim()) {
    await session.defaultSession.setProxy({
      mode: 'fixed_servers',
      proxyRules: settings.proxyServer.trim()
    })
  } else {
    await session.defaultSession.setProxy({ mode: 'system' })
  }
}

function positionPopupWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed() || !popupWindow || popupWindow.isDestroyed()) return
  const bounds = mainWindow.getBounds()
  const width = 376
  const x = Math.max(bounds.x + 12, bounds.x + bounds.width - width - 16)
  const y = bounds.y + Math.max(54, topBarHeight) + 8
  popupWindow.setBounds({ x, y, width, height: 156 })
}

function schedulePopupDismiss(): void {
  if (popupHideTimer) {
    clearTimeout(popupHideTimer)
    popupHideTimer = null
  }
  if (popupHovering) return
  const durationSec = store.getSettings().downloadPopupDurationSec
  if (!durationSec || durationSec <= 0) return

  popupHideTimer = setTimeout(() => {
    popupHideTimer = null
    if (!popupHovering && popupWindow && !popupWindow.isDestroyed()) {
      popupWindow.hide()
    }
  }, durationSec * 1000)
}

function ensurePopupWindow(): BrowserWindow {
  if (popupWindow && !popupWindow.isDestroyed()) return popupWindow

  popupWindow = new BrowserWindow({
    width: 376,
    height: 156,
    parent: mainWindow ?? undefined,
    frame: false,
    transparent: process.platform !== 'linux',
    backgroundColor: process.platform === 'linux' ? (getResolvedDark() ? '#0f172a' : '#ffffff') : '#00000000',
    focusable: false,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    hasShadow: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void popupWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?mode=popup`)
  } else {
    void popupWindow.loadFile(path.join(__dirname, '../renderer/index.html'), {
      search: 'mode=popup'
    })
  }

  popupWindow.on('closed', () => {
    popupWindow = null
  })

  return popupWindow
}

function showDownloadStartedPopup(event: DownloadStartedEvent): void {
  if (process.env.CASCADE_CAPTURE_DIR) return
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.DOWNLOAD_STARTED, event)
  }

  const settings = store.getSettings()
  if (settings.autoOpenDownloadsTab && tabManager) {
    tabManager.createTab(INTERNAL_URLS.DOWNLOADS, true)
  }

  if (!settings.showDownloadStartedPopup || !mainWindow || mainWindow.isDestroyed()) return

  const win = ensurePopupWindow()
  const sendPayload = (): void => {
    if (win.isDestroyed()) return
    win.webContents.send(IPC_CHANNELS.BROWSER_STATE_CHANGED, getBrowserSnapshot())
    win.webContents.send(IPC_CHANNELS.DOWNLOAD_SNAPSHOT_UPDATED, downloadEngine.getSnapshot())
    win.webContents.send(IPC_CHANNELS.DOWNLOAD_STARTED, event)
    positionPopupWindow()
    win.showInactive()
    schedulePopupDismiss()
  }

  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', sendPayload)
  } else {
    sendPayload()
  }
}

function isLocalhostOrLan(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  )
}

function setupSessionInterceptors(): void {
  const defaultSession = session.defaultSession

  // Ad/Tracker Blocker + HTTPS-Only upgrade
  defaultSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    const settings = store.getSettings()

    if (settings.httpsOnlyMode && details.resourceType === 'mainFrame' && details.url.startsWith('http://')) {
      try {
        const parsed = new URL(details.url)
        if (!isLocalhostOrLan(parsed.hostname)) {
          parsed.protocol = 'https:'
          callback({ redirectURL: parsed.toString() })
          return
        }
      } catch {
        // ignore invalid URL
      }
    }

    if (
      settings.adBlockEnabled &&
      details.resourceType !== 'mainFrame' &&
      isTrackerOrAdUrl(details.url)
    ) {
      blockedCount++
      broadcastBrowserSnapshot()
      callback({ cancel: true })
      return
    }
    callback({})
  })

  // DNT / GPC headers, third-party cookie stripping & User-Agent override
  defaultSession.webRequest.onBeforeSendHeaders({ urls: ['<all_urls>'] }, (details, callback) => {
    const settings = store.getSettings()
    const headers = { ...details.requestHeaders }

    if (settings.sendDntHeader) {
      headers['DNT'] = '1'
      headers['Sec-GPC'] = '1'
    }

    if (settings.userAgentMode === 'chrome') {
      headers['User-Agent'] = CHROME_UA
    } else if (settings.userAgentMode === 'custom' && settings.customUserAgent.trim()) {
      headers['User-Agent'] = settings.customUserAgent.trim()
    }

    if (settings.blockThirdPartyCookies && details.resourceType !== 'mainFrame' && details.referrer) {
      try {
        const reqHost = new URL(details.url).hostname
        const refHost = new URL(details.referrer).hostname
        if (reqHost !== refHost && !reqHost.endsWith(`.${refHost}`) && !refHost.endsWith(`.${reqHost}`)) {
          delete headers['Cookie']
          delete headers['cookie']
        }
      } catch {
        // ignore
      }
    }

    callback({ requestHeaders: headers })
  })

  // Intercept all browser downloads into Cascade's custom download engine
  defaultSession.on('will-download', async (_event, item, webContents) => {
    const settings = store.getSettings()
    const url = item.getURL()
    const filename = item.getFilename() || 'download'
    const totalBytes = item.getTotalBytes()
    const mimeType = item.getMimeType()
    const referrer = webContents?.getURL()
    const userAgent = webContents?.getUserAgent()

    let exactSavePath: string | undefined
    if (settings.askSaveLocation && mainWindow && !mainWindow.isDestroyed()) {
      const category = categorizeFile(filename, mimeType)
      const defaultDir = settings.folderRules.enabled
        ? path.join(settings.folderRules.baseDir, settings.folderRules.subfolders[category] || 'Other')
        : settings.folderRules.baseDir
      const picked = await dialog.showSaveDialog(mainWindow, {
        title: 'Save File',
        defaultPath: path.join(defaultDir, filename)
      })
      if (picked.canceled || !picked.filePath) {
        item.cancel()
        return
      }
      exactSavePath = picked.filePath
    }

    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      await downloadEngine.attachElectronFallback(item, exactSavePath)
      return
    }

    // Hand off completely to Cascade's custom throttled/segmented engine
    item.cancel()

    let cookieHeader: string | undefined
    try {
      const cookies = await defaultSession.cookies.get({ url })
      if (cookies.length > 0) {
        cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
      }
    } catch {
      // ignore cookie lookup issues
    }

    await downloadEngine.addDownload({
      url,
      filename,
      exactSavePath,
      totalBytes,
      mimeType,
      referrer,
      cookieHeader,
      userAgent
    })
  })
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.BROWSER_GET_SNAPSHOT, () => getBrowserSnapshot())
  ipcMain.handle(IPC_CHANNELS.TAB_CREATE, (_e, url?: string) => {
    tabManager.createTab(url || INTERNAL_URLS.NEWTAB, true)
  })
  ipcMain.handle(IPC_CHANNELS.TAB_ACTIVATE, (_e, id: string) => tabManager.activateTab(id))
  ipcMain.handle(IPC_CHANNELS.TAB_CLOSE, (_e, id: string) => tabManager.closeTab(id))
  ipcMain.handle(IPC_CHANNELS.TAB_NAVIGATE, (_e, id: string, q: string) =>
    tabManager.navigateTab(id, q)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_BACK, (_e, id: string) => tabManager.goBack(id))
  ipcMain.handle(IPC_CHANNELS.TAB_FORWARD, (_e, id: string) => tabManager.goForward(id))
  ipcMain.handle(IPC_CHANNELS.TAB_RELOAD, (_e, id: string) => tabManager.reloadTab(id))
  ipcMain.handle(IPC_CHANNELS.TAB_STOP, (_e, id: string) => tabManager.stopTab(id))
  ipcMain.handle(IPC_CHANNELS.TAB_SUSPEND, (_e, id: string) => tabManager.suspendTab(id))
  ipcMain.handle(IPC_CHANNELS.TAB_SUSPEND_INACTIVE, () => tabManager.suspendInactiveTabs())

  ipcMain.handle(
    IPC_CHANNELS.BOOKMARK_TOGGLE,
    (_e, item: Omit<BookmarkItem, 'id' | 'createdAt'>) => {
      const list = [...store.getState().bookmarks]
      const existingIdx = list.findIndex((b) => b.url === item.url)
      if (existingIdx >= 0) {
        list.splice(existingIdx, 1)
      } else {
        list.push({
          ...item,
          id: crypto.randomUUID(),
          createdAt: Date.now()
        })
      }
      store.setBookmarks(list)
      broadcastBrowserSnapshot()
    }
  )

  ipcMain.handle(IPC_CHANNELS.BOOKMARK_REMOVE, (_e, id: string) => {
    const next = store.getState().bookmarks.filter((b) => b.id !== id)
    store.setBookmarks(next)
    broadcastBrowserSnapshot()
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, async (_e, patch: Partial<BrowserSettings>) => {
    const updated = store.updateSettings(patch)
    if (patch.globalSpeedLimitBps !== undefined) {
      downloadEngine.setGlobalSpeedLimit(patch.globalSpeedLimitBps)
    }
    if (patch.maxConcurrentDownloads !== undefined) {
      downloadEngine.processQueue()
    }
    if (patch.proxyMode !== undefined || patch.proxyServer !== undefined) {
      await applyProxySettings()
    }
    broadcastBrowserSnapshot()
    return updated
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, async () => {
    const reset = store.resetSettings()
    downloadEngine.setGlobalSpeedLimit(reset.globalSpeedLimitBps)
    await applyProxySettings()
    broadcastBrowserSnapshot()
    return reset
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_EXPORT, () => {
    return JSON.stringify(store.getSettings(), null, 2)
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_IMPORT, async (_e, rawJson: string) => {
    const parsed = JSON.parse(rawJson) as Partial<BrowserSettings>
    const updated = store.updateSettings(parsed)
    downloadEngine.setGlobalSpeedLimit(updated.globalSpeedLimitBps)
    await applyProxySettings()
    broadcastBrowserSnapshot()
    return updated
  })

  ipcMain.handle(IPC_CHANNELS.PRIVACY_CLEAR_DATA, async (_e, kind: 'cache' | 'cookies' | 'all') => {
    if (kind === 'cache' || kind === 'all') {
      await session.defaultSession.clearCache()
    }
    if (kind === 'cookies' || kind === 'all') {
      await session.defaultSession.clearStorageData()
    }
  })

  ipcMain.handle(IPC_CHANNELS.PRIVACY_RESET_BLOCKED, () => {
    blockedCount = 0
    broadcastBrowserSnapshot()
  })

  ipcMain.handle(
    IPC_CHANNELS.OVERLAY_INSET,
    (_e, inset: { top?: number; right?: number; hideWebView?: boolean }) => {
      if (typeof inset.top === 'number') {
        topBarHeight = inset.top
        positionPopupWindow()
      }
      tabManager.setOverlayInset(inset)
    }
  )

  ipcMain.handle(IPC_CHANNELS.OPEN_PATH_DIALOG, async (_e, defaultPath?: string) => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      defaultPath,
      properties: ['openDirectory', 'createDirectory']
    })
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })

  ipcMain.handle(IPC_CHANNELS.OPEN_FOLDER_PATH, async (_e, folderPath: string) => {
    await fs.promises.mkdir(folderPath, { recursive: true })
    await shell.openPath(folderPath)
  })

  // Window & popup controls
  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, () => mainWindow?.minimize())
  ipcMain.handle(IPC_CHANNELS.WINDOW_MAXIMIZE, () => {
    if (!mainWindow) return false
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
    return mainWindow.isMaximized()
  })
  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, () => mainWindow?.close())
  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, () => mainWindow?.isMaximized() ?? false)
  ipcMain.handle(IPC_CHANNELS.POPUP_DISMISS, () => {
    popupHovering = false
    if (popupHideTimer) {
      clearTimeout(popupHideTimer)
      popupHideTimer = null
    }
    popupWindow?.hide()
  })
  ipcMain.handle(IPC_CHANNELS.POPUP_HOVER, (_e, hovering: boolean) => {
    popupHovering = hovering
    if (hovering && popupHideTimer) {
      clearTimeout(popupHideTimer)
      popupHideTimer = null
    } else if (!hovering) {
      schedulePopupDismiss()
    }
  })
  ipcMain.handle(IPC_CHANNELS.POPUP_OPEN_STUDIO, () => {
    popupWindow?.hide()
    tabManager.createTab(INTERNAL_URLS.DOWNLOADS, true)
    mainWindow?.focus()
  })

  // Download engine IPC
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_GET_SNAPSHOT, () => downloadEngine.getSnapshot())
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_ADD, (_e, opts: AddDownloadOptions) =>
    downloadEngine.addDownload(opts)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_PAUSE, (_e, id: string) => downloadEngine.pause(id))
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_RESUME, (_e, id: string) => downloadEngine.resume(id))
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_CANCEL, (_e, id: string) => downloadEngine.cancel(id))
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_RETRY, (_e, id: string) => downloadEngine.retry(id))
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_RESTART, (_e, id: string) => downloadEngine.restart(id))
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_REMOVE, (_e, id: string) => downloadEngine.remove(id))
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_DELETE_DISK, (_e, id: string) =>
    downloadEngine.deleteFromDisk(id)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_PAUSE_ALL, () => downloadEngine.pauseAll())
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_RESUME_ALL, () => downloadEngine.resumeAll())
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_CLEAR_COMPLETED, () => downloadEngine.clearCompleted())
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_SET_FILE_LIMIT, (_e, id: string, bps: number | null) =>
    downloadEngine.setFileSpeedLimit(id, bps)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_SET_GLOBAL_LIMIT, (_e, bps: number | null) =>
    downloadEngine.setGlobalSpeedLimit(bps)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_SET_PRIORITY, (_e, id: string, priority: DownloadPriority) =>
    downloadEngine.setPriority(id, priority)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_OPEN_FILE, async (_e, id: string) => {
    const item = downloadEngine.getSnapshot().items.find((d) => d.id === id)
    if (!item) return false
    const err = await shell.openPath(item.savePath)
    return err === ''
  })
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_SHOW_IN_FOLDER, (_e, id: string) => {
    const item = downloadEngine.getSnapshot().items.find((d) => d.id === id)
    if (!item) return
    shell.showItemInFolder(item.savePath)
  })
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_COMPUTE_CHECKSUM, (_e, id: string, expected?: string) =>
    downloadEngine.computeChecksum(id, expected)
  )
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 940,
    minHeight: 620,
    show: false,
    frame: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    backgroundColor: getResolvedDark() ? '#0b0e17' : '#f4f7fc',
    icon: resolveIconPath(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  tabManager = new TabManager(mainWindow, {
    onTabsChanged: () => {
      store.setLastSessionTabs(tabManager.getTabs().map((t) => t.url))
      broadcastBrowserSnapshot()
    },
    onShortcut: handleShortcutAction,
    getSettings: () => store.getSettings()
  })
  tabManager.init(store.getState().lastSessionTabs)

  mainWindow.on('move', () => positionPopupWindow())
  mainWindow.on('resize', () => positionPopupWindow())
  mainWindow.on('hide', () => popupWindow?.hide())

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const mod = process.platform === 'darwin' ? input.meta : input.control
    const key = input.key.toLowerCase()

    if (mod && key === 'j') {
      event.preventDefault()
      handleShortcutAction('downloads')
    } else if (mod && key === 't') {
      event.preventDefault()
      handleShortcutAction('new-tab')
    } else if (mod && key === 'w') {
      event.preventDefault()
      handleShortcutAction('close-tab')
    } else if (mod && key === 'l') {
      event.preventDefault()
      handleShortcutAction('focus-omnibox')
    } else if ((mod && key === 'r') || input.key === 'F5') {
      event.preventDefault()
      tabManager.reloadTab(tabManager.getActiveTabId())
    } else if (mod && input.shift && key === 'b') {
      event.preventDefault()
      handleShortcutAction('toggle-bookmarks')
    } else if (input.alt && input.key === 'ArrowLeft') {
      event.preventDefault()
      tabManager.goBack(tabManager.getActiveTabId())
    } else if (input.alt && input.key === 'ArrowRight') {
      event.preventDefault()
      tabManager.goForward(tabManager.getActiveTabId())
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
    if (process.env.CASCADE_CAPTURE_DIR && mainWindow) {
      void maybeCaptureDemoScreenshots(mainWindow, store, tabManager, () => {
        const wave = Array.from({ length: 60 }, (_, i) =>
          Math.round(11_500_000 + Math.sin(i * 0.28) * 3_200_000 + Math.cos(i * 0.13) * 2_400_000)
        )
        downloadEngine.reloadFromStore(wave)
        broadcastBrowserSnapshot()
      })
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.cascade.browser')

  app.on('browser-window-created', (_ev, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  store = new CascadeStore(app.getPath('userData'), app.getPath('downloads'))
  downloadEngine = new DownloadEngine(store, {
    onSnapshot: (snapshot) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.DOWNLOAD_SNAPSHOT_UPDATED, snapshot)
      }
      if (popupWindow && !popupWindow.isDestroyed()) {
        popupWindow.webContents.send(IPC_CHANNELS.DOWNLOAD_SNAPSHOT_UPDATED, snapshot)
      }
    },
    onStarted: (item) => {
      showDownloadStartedPopup({ item, timestamp: Date.now() })
    },
    onOpenFile: async (filePath) => {
      const err = await shell.openPath(filePath)
      return err === ''
    },
    onShowInFolder: (filePath) => {
      shell.showItemInFolder(filePath)
    },
    onNotify: (title, body) => {
      if (Notification.isSupported()) {
        new Notification({ title, body }).show()
      }
    }
  })

  nativeTheme.on('updated', () => {
    broadcastBrowserSnapshot()
  })

  await applyProxySettings()
  setupSessionInterceptors()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('before-quit', async () => {
  downloadEngine?.dispose()
  tabManager?.dispose()
  popupWindow?.close()
  await store?.flush()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
