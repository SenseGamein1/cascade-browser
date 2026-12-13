import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type CascadeApi } from '../shared/ipc'
import type {
  AddDownloadOptions,
  BookmarkItem,
  BrowserSettings,
  BrowserSnapshot,
  DownloadEngineSnapshot,
  DownloadPriority,
  DownloadStartedEvent,
  FindResult,
  UpdateState
} from '../shared/types'

const api: CascadeApi = {
  platform: process.platform,
  getBrowserSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.BROWSER_GET_SNAPSHOT),
  onBrowserStateChanged: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, snapshot: BrowserSnapshot): void => cb(snapshot)
    ipcRenderer.on(IPC_CHANNELS.BROWSER_STATE_CHANGED, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.BROWSER_STATE_CHANGED, listener)
  },
  onShortcutTriggered: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, action: string): void => cb(action)
    ipcRenderer.on(IPC_CHANNELS.SHORTCUT_TRIGGERED, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.SHORTCUT_TRIGGERED, listener)
  },
  onFindResult: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, res: FindResult): void => cb(res)
    ipcRenderer.on(IPC_CHANNELS.PAGE_FIND_RESULT, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.PAGE_FIND_RESULT, listener)
  },

  createTab: (url) => ipcRenderer.invoke(IPC_CHANNELS.TAB_CREATE, url),
  activateTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_ACTIVATE, tabId),
  closeTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_CLOSE, tabId),
  navigateTab: (tabId, urlOrQuery) => ipcRenderer.invoke(IPC_CHANNELS.TAB_NAVIGATE, tabId, urlOrQuery),
  goBack: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_BACK, tabId),
  goForward: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_FORWARD, tabId),
  reloadTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_RELOAD, tabId),
  stopTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_STOP, tabId),
  suspendTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_SUSPEND, tabId),
  suspendInactiveTabs: () => ipcRenderer.invoke(IPC_CHANNELS.TAB_SUSPEND_INACTIVE),
  pinTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_PIN, tabId),
  muteTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_MUTE, tabId),
  duplicateTab: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_DUPLICATE, tabId),
  closeOtherTabs: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_CLOSE_OTHERS, tabId),
  reopenClosedTab: () => ipcRenderer.invoke(IPC_CHANNELS.TAB_REOPEN_CLOSED),
  setTabZoom: (tabId, zoomFactor) => ipcRenderer.invoke(IPC_CHANNELS.TAB_SET_ZOOM, tabId, zoomFactor),
  showTabContextMenu: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.TAB_SHOW_CONTEXT_MENU, tabId),

  findInPage: (tabId, text, options) =>
    ipcRenderer.invoke(IPC_CHANNELS.PAGE_FIND, tabId, text, options),
  stopFindInPage: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.PAGE_FIND_STOP, tabId),
  printPage: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.PAGE_PRINT, tabId),
  savePageAsPdf: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.PAGE_SAVE_PDF, tabId),
  capturePageScreenshot: (tabId) =>
    ipcRenderer.invoke(IPC_CHANNELS.PAGE_CAPTURE_SCREENSHOT, tabId),
  openDevTools: (tabId) => ipcRenderer.invoke(IPC_CHANNELS.PAGE_DEVTOOLS, tabId),

  getHistory: () => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_GET),
  removeHistoryEntry: (id) => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_REMOVE, id),
  clearHistory: () => ipcRenderer.invoke(IPC_CHANNELS.HISTORY_CLEAR),

  toggleBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) =>
    ipcRenderer.invoke(IPC_CHANNELS.BOOKMARK_TOGGLE, item),
  updateBookmark: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.BOOKMARK_UPDATE, id, patch),
  removeBookmark: (id) => ipcRenderer.invoke(IPC_CHANNELS.BOOKMARK_REMOVE, id),
  exportBookmarksHtml: () => ipcRenderer.invoke(IPC_CHANNELS.BOOKMARKS_EXPORT_HTML),

  updateSettings: (patch: Partial<BrowserSettings>) =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
  resetSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_RESET),
  exportSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_EXPORT),
  importSettings: (json: string) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_IMPORT, json),
  clearBrowsingData: (kind) => ipcRenderer.invoke(IPC_CHANNELS.PRIVACY_CLEAR_DATA, kind),
  resetBlockedCount: () => ipcRenderer.invoke(IPC_CHANNELS.PRIVACY_RESET_BLOCKED),
  setOverlayInset: (inset) => ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_INSET, inset),
  chooseDirectory: (defaultPath) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_PATH_DIALOG, defaultPath),
  openFolderPath: (folderPath) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_FOLDER_PATH, folderPath),

  minimizeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE),
  maximizeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MAXIMIZE),
  closeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),
  isWindowMaximized: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_IS_MAXIMIZED),
  openPrivateWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_NEW_PRIVATE),
  dismissDownloadPopup: () => ipcRenderer.invoke(IPC_CHANNELS.POPUP_DISMISS),
  setDownloadPopupHover: (hovering) => ipcRenderer.invoke(IPC_CHANNELS.POPUP_HOVER, hovering),
  openStudioFromPopup: () => ipcRenderer.invoke(IPC_CHANNELS.POPUP_OPEN_STUDIO),

  getDownloadSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_GET_SNAPSHOT),
  onDownloadSnapshotUpdated: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, snapshot: DownloadEngineSnapshot): void =>
      cb(snapshot)
    ipcRenderer.on(IPC_CHANNELS.DOWNLOAD_SNAPSHOT_UPDATED, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.DOWNLOAD_SNAPSHOT_UPDATED, listener)
  },
  onDownloadStarted: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, ev: DownloadStartedEvent): void => cb(ev)
    ipcRenderer.on(IPC_CHANNELS.DOWNLOAD_STARTED, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.DOWNLOAD_STARTED, listener)
  },
  addDownload: (options: AddDownloadOptions) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_ADD, options),
  addBatchDownloads: (items: AddDownloadOptions[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_BATCH_ADD, items),
  pickSavePath: (defaultFilename: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_PICK_SAVE_PATH, defaultFilename),
  moveDownloadedFile: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_MOVE_FILE, id),
  pauseDownload: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_PAUSE, id),
  resumeDownload: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_RESUME, id),
  cancelDownload: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_CANCEL, id),
  retryDownload: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_RETRY, id),
  restartDownload: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_RESTART, id),
  removeDownload: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_REMOVE, id),
  deleteFromDisk: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_DELETE_DISK, id),
  pauseAllDownloads: () => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_PAUSE_ALL),
  resumeAllDownloads: () => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_RESUME_ALL),
  clearCompletedDownloads: () => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_CLEAR_COMPLETED),
  setFileSpeedLimit: (id, bps) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_SET_FILE_LIMIT, id, bps),
  setGlobalSpeedLimit: (bps) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_SET_GLOBAL_LIMIT, bps),
  setDownloadPriority: (id, priority: DownloadPriority) =>
    ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_SET_PRIORITY, id, priority),
  openDownloadedFile: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_OPEN_FILE, id),
  showDownloadedInFolder: (id) => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_SHOW_IN_FOLDER, id),
  computeChecksum: (id, expectedHash) =>
    ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_COMPUTE_CHECKSUM, id, expectedHash),
  refreshFilePresence: () => ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_REFRESH_FILES),
  exportDownloadHistory: (format) =>
    ipcRenderer.invoke(IPC_CHANNELS.DOWNLOAD_EXPORT_HISTORY, format),

  getUpdateState: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_STATE),
  onUpdateStateChanged: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, state: UpdateState): void => cb(state)
    ipcRenderer.on(IPC_CHANNELS.UPDATE_STATE_CHANGED, listener)
    return () => ipcRenderer.removeListener(IPC_CHANNELS.UPDATE_STATE_CHANGED, listener)
  },
  checkForUpdates: (manual) => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK, manual),
  downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DOWNLOAD),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL),
  skipUpdateVersion: (version) => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SKIP, version)
}

contextBridge.exposeInMainWorld('cascade', api)
