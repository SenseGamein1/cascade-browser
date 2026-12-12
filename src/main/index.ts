import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, Notification, session, shell } from 'electron'
import { INTERNAL_URLS } from '../shared/format'
import { IPC_CHANNELS } from '../shared/ipc'
import type {
  AddDownloadOptions,
  BookmarkItem,
  BrowserSettings,
  BrowserSnapshot,
  DownloadPriority
} from '../shared/types'
import { isTrackerOrAdUrl } from './adblocker'
import { maybeCaptureDemoScreenshots } from './captureDemo'
import { DownloadEngine } from './download/downloadEngine'
import { CascadeStore } from './store'
import { TabManager } from './tabManager'

let mainWindow: BrowserWindow | null = null
let store: CascadeStore
let downloadEngine: DownloadEngine
let tabManager: TabManager
let blockedCount = 0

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
    resolvedDark: getResolvedDark()
  }
}

function broadcastBrowserSnapshot(): void {
  if (!mainWindow || mainWindow.isDestroyed() || !tabManager) return
  mainWindow.webContents.send(IPC_CHANNELS.BROWSER_STATE_CHANGED, getBrowserSnapshot())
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

function setupSessionInterceptors(): void {
  const defaultSession = session.defaultSession

  // Lightweight Ad & Tracker blocker
  defaultSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    if (
      store.getSettings().adBlockEnabled &&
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

  // Intercept all browser downloads into Cascade's custom download engine
  defaultSession.on('will-download', async (_event, item, webContents) => {
    const url = item.getURL()
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      await downloadEngine.attachElectronFallback(item)
      return
    }

    const filename = item.getFilename()
    const totalBytes = item.getTotalBytes()
    const mimeType = item.getMimeType()
    const referrer = webContents?.getURL()
    const userAgent = webContents?.getUserAgent()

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

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_e, patch: Partial<BrowserSettings>) => {
    const updated = store.updateSettings(patch)
    if (patch.globalSpeedLimitBps !== undefined) {
      downloadEngine.setGlobalSpeedLimit(patch.globalSpeedLimitBps)
    }
    if (patch.maxConcurrentDownloads !== undefined) {
      downloadEngine.processQueue()
    }
    broadcastBrowserSnapshot()
    return updated
  })

  ipcMain.handle(
    IPC_CHANNELS.OVERLAY_INSET,
    (_e, inset: { top?: number; right?: number; hideWebView?: boolean }) => {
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

  // Window controls
  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, () => mainWindow?.minimize())
  ipcMain.handle(IPC_CHANNELS.WINDOW_MAXIMIZE, () => {
    if (!mainWindow) return false
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
    return mainWindow.isMaximized()
  })
  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, () => mainWindow?.close())
  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, () => mainWindow?.isMaximized() ?? false)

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
    onTabsChanged: broadcastBrowserSnapshot,
    onShortcut: handleShortcutAction,
    getSettings: () => store.getSettings()
  })
  tabManager.init()

  // Handle shortcuts when the React shell itself has keyboard focus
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

app.whenReady().then(() => {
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
  await store?.flush()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
