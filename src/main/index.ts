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
import { UpdateManager } from './updater'

let mainWindow: BrowserWindow | null = null
let popupWindow: BrowserWindow | null = null
let popupHideTimer: ReturnType<typeof setTimeout> | null = null
let popupHovering = false
let topBarHeight = 88

let store: CascadeStore
let downloadEngine: DownloadEngine
let updateManager: UpdateManager
const tabManagers = new Map<number, TabManager>()
const configuredSessions = new Set<Electron.Session>()
const recentDownloadUrls = new Map<string, number>()
let saveDialogQueue: Promise<unknown> = Promise.resolve()
let blockedCount = 0

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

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

function getWindowManager(sender?: Electron.WebContents): {
  win: BrowserWindow | null
  tm: TabManager | undefined
} {
  const win = sender ? BrowserWindow.fromWebContents(sender) : mainWindow
  const target = win && tabManagers.has(win.id) ? win : mainWindow
  return {
    win: target,
    tm: target ? tabManagers.get(target.id) : undefined
  }
}

function buildSnapshotForWindow(win: BrowserWindow, isPrivate = false): BrowserSnapshot {
  const tm = tabManagers.get(win.id)
  return {
    tabs: tm?.getTabs() ?? [],
    activeTabId: tm?.getActiveTabId() ?? '',
    bookmarks: store.getState().bookmarks,
    blockedCount,
    canReopenClosedTab: tm?.canReopenClosed() ?? false,
    isPrivate,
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

function broadcastAllWindows(): void {
  for (const [winId, tm] of tabManagers.entries()) {
    const win = BrowserWindow.fromId(winId)
    if (win && !win.isDestroyed()) {
      const isPriv = win !== mainWindow
      void tm
      win.webContents.send(IPC_CHANNELS.BROWSER_STATE_CHANGED, buildSnapshotForWindow(win, isPriv))
    }
  }
  if (popupWindow && !popupWindow.isDestroyed() && mainWindow && !mainWindow.isDestroyed()) {
    popupWindow.webContents.send(
      IPC_CHANNELS.BROWSER_STATE_CHANGED,
      buildSnapshotForWindow(mainWindow, false)
    )
  }
}

function handleShortcutAction(win: BrowserWindow, tm: TabManager, action: string): void {
  if (action === 'downloads') {
    tm.createTab(INTERNAL_URLS.DOWNLOADS, true)
  } else if (action === 'history') {
    tm.createTab(INTERNAL_URLS.HISTORY, true)
  } else if (action === 'bookmarks') {
    tm.createTab(INTERNAL_URLS.BOOKMARKS, true)
  } else if (action === 'new-private-window') {
    createBrowserWindow(true)
  } else if (action === 'new-tab') {
    tm.createTab(INTERNAL_URLS.NEWTAB, true)
    win.webContents.send(IPC_CHANNELS.SHORTCUT_TRIGGERED, 'focus-omnibox')
  } else if (action === 'close-tab') {
    tm.closeTab(tm.getActiveTabId())
  } else if (action === 'focus-omnibox') {
    win.webContents.send(IPC_CHANNELS.SHORTCUT_TRIGGERED, 'focus-omnibox')
  } else if (action === 'find-in-page') {
    win.webContents.send(IPC_CHANNELS.SHORTCUT_TRIGGERED, 'find-in-page')
  } else if (action === 'toggle-bookmarks') {
    const current = store.getSettings().showBookmarksBar
    store.updateSettings({ showBookmarksBar: !current })
    broadcastAllWindows()
  }
}

async function applyProxySettings(): Promise<void> {
  const settings = store.getSettings()
  const config: Electron.ProxyConfig =
    settings.proxyMode === 'direct'
      ? { mode: 'direct' }
      : settings.proxyMode === 'custom' && settings.proxyServer.trim()
        ? { mode: 'fixed_servers', proxyRules: settings.proxyServer.trim() }
        : { mode: 'system' }

  for (const ses of configuredSessions) {
    await ses.setProxy(config)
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
    backgroundColor:
      process.platform === 'linux' ? (getResolvedDark() ? '#0f172a' : '#ffffff') : '#00000000',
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
  if (settings.autoOpenDownloadsTab && mainWindow) {
    tabManagers.get(mainWindow.id)?.createTab(INTERNAL_URLS.DOWNLOADS, true)
  }

  if (!settings.showDownloadStartedPopup || !mainWindow || mainWindow.isDestroyed()) return

  const win = ensurePopupWindow()
  const sendPayload = (): void => {
    if (win.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) return
    win.webContents.send(IPC_CHANNELS.BROWSER_STATE_CHANGED, buildSnapshotForWindow(mainWindow))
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

function setupSessionInterceptors(ses: Electron.Session): void {
  if (configuredSessions.has(ses)) return
  configuredSessions.add(ses)

  ses.setPermissionRequestHandler((_wc, permission, callback) => {
    const policy = store.getSettings().sitePermissionDefault
    if (policy === 'allow') {
      callback(true)
      return
    }
    if (policy === 'block') {
      callback(false)
      return
    }
    if (!mainWindow || mainWindow.isDestroyed()) {
      callback(false)
      return
    }
    void dialog
      .showMessageBox(mainWindow, {
        type: 'question',
        buttons: ['Allow', 'Block'],
        defaultId: 0,
        cancelId: 1,
        title: 'Site Permission Request',
        message: `Allow this website to access "${permission}"?`
      })
      .then((res) => callback(res.response === 0))
  })

  ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    const settings = store.getSettings()

    if (
      settings.httpsOnlyMode &&
      details.resourceType === 'mainFrame' &&
      details.url.startsWith('http://')
    ) {
      try {
        const parsed = new URL(details.url)
        if (!isLocalhostOrLan(parsed.hostname)) {
          parsed.protocol = 'https:'
          callback({ redirectURL: parsed.toString() })
          return
        }
      } catch {
        // ignore
      }
    }

    if (
      settings.adBlockEnabled &&
      details.resourceType !== 'mainFrame' &&
      isTrackerOrAdUrl(details.url)
    ) {
      blockedCount++
      broadcastAllWindows()
      callback({ cancel: true })
      return
    }
    callback({})
  })

  ses.webRequest.onBeforeSendHeaders({ urls: ['<all_urls>'] }, (details, callback) => {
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
        if (
          reqHost !== refHost &&
          !reqHost.endsWith(`.${refHost}`) &&
          !refHost.endsWith(`.${reqHost}`)
        ) {
          delete headers['Cookie']
          delete headers['cookie']
        }
      } catch {
        // ignore
      }
    }

    callback({ requestHeaders: headers })
  })

  ses.on('will-download', async (_event, item, webContents) => {
    const settings = store.getSettings()
    const url = item.getURL()
    const filename = item.getFilename() || 'download'
    const totalBytes = item.getTotalBytes()
    const mimeType = item.getMimeType()
    const referrer = webContents?.getURL()
    const userAgent = webContents?.getUserAgent()
    const isHttp = url.startsWith('http://') || url.startsWith('https://')

    const now = Date.now()
    for (const [k, ts] of recentDownloadUrls.entries()) {
      if (now - ts > 10_000) recentDownloadUrls.delete(k)
    }
    if (now - (recentDownloadUrls.get(url) ?? 0) < 1500) {
      item.cancel()
      return
    }
    recentDownloadUrls.set(url, now)

    // Cancel or pause Chromium's DownloadItem immediately BEFORE any async dialog
    if (isHttp) {
      item.cancel()
    } else {
      item.pause()
    }

    let exactSavePath: string | undefined
    if (settings.askSaveLocation && mainWindow && !mainWindow.isDestroyed()) {
      const category = categorizeFile(filename, mimeType)
      const defaultDir = settings.folderRules.enabled
        ? path.join(settings.folderRules.baseDir, settings.folderRules.subfolders[category] || 'Other')
        : settings.folderRules.baseDir

      const runDialog = async (): Promise<string | null> => {
        if (!mainWindow || mainWindow.isDestroyed()) return null
        await fs.promises.mkdir(defaultDir, { recursive: true })
        const picked = await dialog.showSaveDialog(mainWindow, {
          title: 'Save File',
          defaultPath: path.join(defaultDir, filename)
        })
        return picked.canceled ? null : (picked.filePath ?? null)
      }

      const queued = saveDialogQueue.then(runDialog, runDialog)
      saveDialogQueue = queued.catch(() => null)
      const chosen = await queued
      if (!chosen) {
        if (!isHttp) item.cancel()
        return
      }
      exactSavePath = chosen
    }

    if (!isHttp) {
      item.resume()
      await downloadEngine.attachElectronFallback(item, exactSavePath)
      return
    }

    let cookieHeader: string | undefined
    try {
      const cookies = await ses.cookies.get({ url })
      if (cookies.length > 0) {
        cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
      }
    } catch {
      // ignore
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
  ipcMain.handle(IPC_CHANNELS.BROWSER_GET_SNAPSHOT, (e) => {
    const { win } = getWindowManager(e.sender)
    return buildSnapshotForWindow(win ?? mainWindow!, Boolean(win && win !== mainWindow))
  })
  ipcMain.handle(IPC_CHANNELS.TAB_CREATE, (e, url?: string) => {
    getWindowManager(e.sender).tm?.createTab(url || INTERNAL_URLS.NEWTAB, true)
  })
  ipcMain.handle(IPC_CHANNELS.TAB_ACTIVATE, (e, id: string) =>
    getWindowManager(e.sender).tm?.activateTab(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_CLOSE, (e, id: string) =>
    getWindowManager(e.sender).tm?.closeTab(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_NAVIGATE, (e, id: string, q: string) =>
    getWindowManager(e.sender).tm?.navigateTab(id, q)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_BACK, (e, id: string) =>
    getWindowManager(e.sender).tm?.goBack(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_FORWARD, (e, id: string) =>
    getWindowManager(e.sender).tm?.goForward(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_RELOAD, (e, id: string) =>
    getWindowManager(e.sender).tm?.reloadTab(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_STOP, (e, id: string) =>
    getWindowManager(e.sender).tm?.stopTab(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_SUSPEND, (e, id: string) =>
    getWindowManager(e.sender).tm?.suspendTab(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_SUSPEND_INACTIVE, (e) =>
    getWindowManager(e.sender).tm?.suspendInactiveTabs()
  )
  ipcMain.handle(IPC_CHANNELS.TAB_PIN, (e, id: string) => getWindowManager(e.sender).tm?.pinTab(id))
  ipcMain.handle(IPC_CHANNELS.TAB_MUTE, (e, id: string) =>
    getWindowManager(e.sender).tm?.muteTab(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_DUPLICATE, (e, id: string) =>
    getWindowManager(e.sender).tm?.duplicateTab(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_CLOSE_OTHERS, (e, id: string) =>
    getWindowManager(e.sender).tm?.closeOtherTabs(id)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_REOPEN_CLOSED, (e) =>
    getWindowManager(e.sender).tm?.reopenClosedTab()
  )
  ipcMain.handle(IPC_CHANNELS.TAB_SET_ZOOM, (e, id: string, z: number) =>
    getWindowManager(e.sender).tm?.setTabZoom(id, z)
  )
  ipcMain.handle(IPC_CHANNELS.TAB_SHOW_CONTEXT_MENU, (e, id: string) =>
    getWindowManager(e.sender).tm?.showTabContextMenu(id)
  )

  ipcMain.handle(IPC_CHANNELS.PAGE_FIND, (e, id: string, text: string, opts) =>
    getWindowManager(e.sender).tm?.findInPage(id, text, opts)
  )
  ipcMain.handle(IPC_CHANNELS.PAGE_FIND_STOP, (e, id: string) =>
    getWindowManager(e.sender).tm?.stopFindInPage(id)
  )
  ipcMain.handle(IPC_CHANNELS.PAGE_PRINT, (e, id: string) =>
    getWindowManager(e.sender).tm?.printPage(id)
  )
  ipcMain.handle(IPC_CHANNELS.PAGE_SAVE_PDF, async (e, id: string) => {
    const payload = await getWindowManager(e.sender).tm?.savePageAsPdf(id)
    if (!payload) return null
    return downloadEngine.recordLocalArtifact({
      url: payload.url,
      filename: payload.filename,
      buffer: payload.buffer,
      mimeType: 'application/pdf'
    })
  })
  ipcMain.handle(IPC_CHANNELS.PAGE_CAPTURE_SCREENSHOT, async (e, id: string) => {
    const payload = await getWindowManager(e.sender).tm?.capturePageScreenshot(id)
    if (!payload) return null
    return downloadEngine.recordLocalArtifact({
      url: payload.url,
      filename: payload.filename,
      buffer: payload.buffer,
      mimeType: 'image/png'
    })
  })
  ipcMain.handle(IPC_CHANNELS.PAGE_DEVTOOLS, (e, id: string) =>
    getWindowManager(e.sender).tm?.openDevTools(id)
  )

  ipcMain.handle(IPC_CHANNELS.HISTORY_GET, () => store.getState().history)
  ipcMain.handle(IPC_CHANNELS.HISTORY_REMOVE, (_e, id: string) => {
    store.removeHistoryEntry(id)
    return store.getState().history
  })
  ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR, () => {
    store.clearHistory()
  })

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
      broadcastAllWindows()
    }
  )

  ipcMain.handle(
    IPC_CHANNELS.BOOKMARK_UPDATE,
    (_e, id: string, patch: { title?: string; url?: string }) => {
      const list = store.getState().bookmarks.map((b) => (b.id === id ? { ...b, ...patch } : b))
      store.setBookmarks(list)
      broadcastAllWindows()
    }
  )

  ipcMain.handle(IPC_CHANNELS.BOOKMARK_REMOVE, (_e, id: string) => {
    const next = store.getState().bookmarks.filter((b) => b.id !== id)
    store.setBookmarks(next)
    broadcastAllWindows()
  })

  ipcMain.handle(IPC_CHANNELS.BOOKMARKS_EXPORT_HTML, () => {
    const rows = store
      .getState()
      .bookmarks.map(
        (b) =>
          `  <DT><A HREF="${b.url.replace(/"/g, '&quot;')}" ADD_DATE="${Math.floor(b.createdAt / 1000)}">${b.title.replace(/</g, '&lt;')}</A>`
      )
      .join('\n')
    return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Cascade Bookmarks</TITLE>\n<H1>Cascade Bookmarks</H1>\n<DL><p>\n${rows}\n</DL><p>`
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, async (_e, patch: Partial<BrowserSettings>) => {
    const updated = store.updateSettings(patch)
    downloadEngine.refreshEffectiveGlobalLimit()
    if (patch.maxConcurrentDownloads !== undefined) {
      downloadEngine.processQueue()
    }
    if (patch.proxyMode !== undefined || patch.proxyServer !== undefined) {
      await applyProxySettings()
    }
    broadcastAllWindows()
    return updated
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, async () => {
    const reset = store.resetSettings()
    downloadEngine.refreshEffectiveGlobalLimit()
    await applyProxySettings()
    broadcastAllWindows()
    return reset
  })

  ipcMain.handle(IPC_CHANNELS.SETTINGS_EXPORT, () => JSON.stringify(store.getSettings(), null, 2))

  ipcMain.handle(IPC_CHANNELS.SETTINGS_IMPORT, async (_e, rawJson: string) => {
    const parsed = JSON.parse(rawJson) as Partial<BrowserSettings>
    const updated = store.updateSettings(parsed)
    downloadEngine.refreshEffectiveGlobalLimit()
    await applyProxySettings()
    broadcastAllWindows()
    return updated
  })

  ipcMain.handle(
    IPC_CHANNELS.PRIVACY_CLEAR_DATA,
    async (_e, kind: 'cache' | 'cookies' | 'history' | 'all') => {
      if (kind === 'cache' || kind === 'all') {
        await session.defaultSession.clearCache()
      }
      if (kind === 'cookies' || kind === 'all') {
        await session.defaultSession.clearStorageData()
      }
      if (kind === 'history' || kind === 'all') {
        store.clearHistory()
      }
    }
  )

  ipcMain.handle(IPC_CHANNELS.PRIVACY_RESET_BLOCKED, () => {
    blockedCount = 0
    broadcastAllWindows()
  })

  ipcMain.handle(
    IPC_CHANNELS.OVERLAY_INSET,
    (e, inset: { top?: number; right?: number; hideWebView?: boolean }) => {
      const { win, tm } = getWindowManager(e.sender)
      if (win === mainWindow && typeof inset.top === 'number') {
        topBarHeight = inset.top
        positionPopupWindow()
      }
      tm?.setOverlayInset(inset)
    }
  )

  ipcMain.handle(IPC_CHANNELS.OPEN_PATH_DIALOG, async (e, defaultPath?: string) => {
    const { win } = getWindowManager(e.sender)
    if (!win) return null
    const res = await dialog.showOpenDialog(win, {
      defaultPath,
      properties: ['openDirectory', 'createDirectory']
    })
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })

  ipcMain.handle(IPC_CHANNELS.OPEN_FOLDER_PATH, async (_e, folderPath: string) => {
    await fs.promises.mkdir(folderPath, { recursive: true })
    await shell.openPath(folderPath)
  })

  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, (e) => getWindowManager(e.sender).win?.minimize())
  ipcMain.handle(IPC_CHANNELS.WINDOW_MAXIMIZE, (e) => {
    const win = getWindowManager(e.sender).win
    if (!win) return false
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
    return win.isMaximized()
  })
  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, (e) => {
    const { win, tm } = getWindowManager(e.sender)
    if (!win) return
    const tabs = tm?.getTabs() ?? []
    if (
      win === mainWindow &&
      store.getSettings().confirmCloseMultipleTabs &&
      tabs.length > 2
    ) {
      void dialog
        .showMessageBox(win, {
          type: 'question',
          buttons: ['Close Window', 'Cancel'],
          defaultId: 0,
          cancelId: 1,
          title: 'Close Cascade?',
          message: `Close ${tabs.length} open tabs?`
        })
        .then((res) => {
          if (res.response === 0) win.close()
        })
      return
    }
    win.close()
  })
  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, (e) =>
    getWindowManager(e.sender).win?.isMaximized() ?? false
  )
  ipcMain.handle(IPC_CHANNELS.WINDOW_NEW_PRIVATE, () => {
    createBrowserWindow(true)
  })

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
    if (mainWindow) {
      tabManagers.get(mainWindow.id)?.createTab(INTERNAL_URLS.DOWNLOADS, true)
      mainWindow.focus()
    }
  })

  // Download engine IPC
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_GET_SNAPSHOT, () => downloadEngine.getSnapshot())
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_ADD, (_e, opts: AddDownloadOptions) =>
    downloadEngine.addDownload(opts)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_BATCH_ADD, (_e, list: AddDownloadOptions[]) =>
    downloadEngine.addBatch(list)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_PICK_SAVE_PATH, async (e, defaultFilename: string) => {
    const { win } = getWindowManager(e.sender)
    if (!win) return null
    const settings = store.getSettings()
    const category = categorizeFile(defaultFilename)
    const dir = settings.folderRules.enabled
      ? path.join(settings.folderRules.baseDir, settings.folderRules.subfolders[category] || 'Other')
      : settings.folderRules.baseDir
    await fs.promises.mkdir(dir, { recursive: true })
    const res = await dialog.showSaveDialog(win, {
      title: 'Choose Download Location',
      defaultPath: path.join(dir, defaultFilename)
    })
    return res.canceled ? null : (res.filePath ?? null)
  })
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_MOVE_FILE, async (e, id: string) => {
    const { win } = getWindowManager(e.sender)
    const item = downloadEngine.getSnapshot().items.find((d) => d.id === id)
    if (!win || !item || item.status !== 'completed') return false
    const res = await dialog.showSaveDialog(win, {
      title: 'Move / Rename Downloaded File',
      defaultPath: item.savePath
    })
    if (res.canceled || !res.filePath) return false
    return downloadEngine.moveDownloadedFile(id, res.filePath)
  })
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
    if (!fs.existsSync(item.savePath)) {
      downloadEngine.markFileMissing(id)
      return false
    }
    const err = await shell.openPath(item.savePath)
    return err === ''
  })
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_SHOW_IN_FOLDER, (_e, id: string) => {
    const item = downloadEngine.getSnapshot().items.find((d) => d.id === id)
    if (!item) return
    if (!fs.existsSync(item.savePath)) {
      downloadEngine.markFileMissing(id)
      return
    }
    shell.showItemInFolder(item.savePath)
  })
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_COMPUTE_CHECKSUM, (_e, id: string, expected?: string) =>
    downloadEngine.computeChecksum(id, expected)
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_REFRESH_FILES, () =>
    downloadEngine.refreshFilePresence()
  )
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_EXPORT_HISTORY, (_e, format: 'json' | 'csv') =>
    downloadEngine.exportHistory(format)
  )

  // Software Updates IPC
  ipcMain.handle(IPC_CHANNELS.UPDATE_GET_STATE, () => updateManager.getState())
  ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, (_e, manual?: boolean) =>
    updateManager.checkForUpdates(Boolean(manual))
  )
  ipcMain.handle(IPC_CHANNELS.UPDATE_DOWNLOAD, () => updateManager.downloadUpdate())
  ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL, () => updateManager.installUpdate())
  ipcMain.handle(IPC_CHANNELS.UPDATE_SKIP, (_e, version: string | null) => {
    updateManager.skipVersion(version)
    broadcastAllWindows()
  })
}

function createBrowserWindow(isPrivate = false): BrowserWindow {
  const partition = isPrivate ? `incognito-${crypto.randomUUID()}` : undefined
  if (partition) {
    setupSessionInterceptors(session.fromPartition(partition))
  }

  const win = new BrowserWindow({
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

  if (!isPrivate && !mainWindow) {
    mainWindow = win
  }

  const tm = new TabManager(win, {
    partition,
    onTabsChanged: () => {
      if (!isPrivate) {
        store.setLastSessionTabs(tm.getTabs().map((t) => t.url))
      }
      broadcastAllWindows()
    },
    onShortcut: (action) => handleShortcutAction(win, tm, action),
    onFindResult: (res) => {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.PAGE_FIND_RESULT, res)
      }
    },
    onRecordVisit: (url, title, favicon) => {
      if (!isPrivate) {
        store.recordVisit(url, title, favicon)
      }
    },
    onDownloadUrl: (url, referrer) => {
      void downloadEngine.addDownload({ url, referrer })
    },
    getSettings: () => store.getSettings()
  })

  tabManagers.set(win.id, tm)
  tm.init(isPrivate ? undefined : store.getState().lastSessionTabs)

  if (win === mainWindow) {
    win.on('move', () => positionPopupWindow())
    win.on('resize', () => positionPopupWindow())
    win.on('hide', () => popupWindow?.hide())
  }

  win.on('closed', () => {
    tm.dispose()
    tabManagers.delete(win.id)
    if (win === mainWindow) {
      mainWindow = null
    }
  })

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    const mod = process.platform === 'darwin' ? input.meta : input.control
    const key = input.key.toLowerCase()

    if (mod && input.shift && key === 't') {
      event.preventDefault()
      tm.reopenClosedTab()
    } else if (mod && input.shift && key === 'n') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'new-private-window')
    } else if (mod && input.shift && key === 'o') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'bookmarks')
    } else if (mod && input.shift && key === 'b') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'toggle-bookmarks')
    } else if (mod && input.shift && key === 'i') {
      event.preventDefault()
      tm.openDevTools(tm.getActiveTabId())
    } else if (input.key === 'F12') {
      event.preventDefault()
      tm.openDevTools(tm.getActiveTabId())
    } else if (mod && key === 'j') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'downloads')
    } else if (mod && key === 'h') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'history')
    } else if (mod && key === 'f') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'find-in-page')
    } else if (mod && key === 'p') {
      event.preventDefault()
      tm.printPage(tm.getActiveTabId())
    } else if (mod && key === 't') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'new-tab')
    } else if (mod && key === 'w') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'close-tab')
    } else if (mod && key === 'l') {
      event.preventDefault()
      handleShortcutAction(win, tm, 'focus-omnibox')
    } else if ((mod && key === 'r') || input.key === 'F5') {
      event.preventDefault()
      tm.reloadTab(tm.getActiveTabId())
    } else if (input.alt && input.key === 'ArrowLeft') {
      event.preventDefault()
      tm.goBack(tm.getActiveTabId())
    } else if (input.alt && input.key === 'ArrowRight') {
      event.preventDefault()
      tm.goForward(tm.getActiveTabId())
    }
  })

  win.on('ready-to-show', () => {
    win.show()
    if (win === mainWindow && process.env.CASCADE_CAPTURE_DIR) {
      void maybeCaptureDemoScreenshots(win, store, tm, () => {
        const wave = Array.from({ length: 60 }, (_, i) =>
          Math.round(11_500_000 + Math.sin(i * 0.28) * 3_200_000 + Math.cos(i * 0.13) * 2_400_000)
        )
        downloadEngine.reloadFromStore(wave)
        broadcastAllWindows()
      })
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  return win
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.cascade.browser')

  app.on('browser-window-created', (_ev, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  store = new CascadeStore(app.getPath('userData'), app.getPath('downloads'))
  downloadEngine = new DownloadEngine(store, {
    onSnapshot: (snapshot) => {
      updateManager?.syncFromDownloadSnapshot(snapshot)
      for (const winId of tabManagers.keys()) {
        const w = BrowserWindow.fromId(winId)
        if (w && !w.isDestroyed()) {
          w.webContents.send(IPC_CHANNELS.DOWNLOAD_SNAPSHOT_UPDATED, snapshot)
        }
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

  updateManager = new UpdateManager(app.getVersion(), store, downloadEngine, {
    onStateChanged: (updateState) => {
      for (const winId of tabManagers.keys()) {
        const w = BrowserWindow.fromId(winId)
        if (w && !w.isDestroyed()) {
          w.webContents.send(IPC_CHANNELS.UPDATE_STATE_CHANGED, updateState)
        }
      }
    },
    onNotify: (title, body) => {
      if (Notification.isSupported()) {
        const n = new Notification({ title, body })
        n.on('click', () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.show()
            mainWindow.focus()
            tabManagers.get(mainWindow.id)?.createTab(INTERNAL_URLS.SETTINGS, true)
          }
        })
        n.show()
      }
    },
    onOpenInstaller: async (filePath) => {
      const err = await shell.openPath(filePath)
      return err === ''
    },
    onOpenReleasePage: (url) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        tabManagers.get(mainWindow.id)?.createTab(url, true)
      }
    }
  })

  nativeTheme.on('updated', () => {
    broadcastAllWindows()
  })

  setupSessionInterceptors(session.defaultSession)
  await applyProxySettings()
  registerIpcHandlers()
  createBrowserWindow(false)
  if (!process.env.CASCADE_CAPTURE_DIR) {
    updateManager.start()
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createBrowserWindow(false)
    }
  })
})

app.on('before-quit', async () => {
  updateManager?.dispose()
  downloadEngine?.dispose()
  for (const tm of tabManagers.values()) {
    tm.dispose()
  }
  tabManagers.clear()
  popupWindow?.close()
  await store?.flush()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
