import type {
  AddDownloadOptions,
  BookmarkItem,
  BrowserSettings,
  BrowserSnapshot,
  ChecksumResult,
  DownloadEngineSnapshot,
  DownloadPriority,
  DownloadStartedEvent,
  FindResult,
  HistoryEntry,
  UpdateState
} from './types'

export const IPC_CHANNELS = {
  // Browser tabs & navigation
  BROWSER_GET_SNAPSHOT: 'browser:get-snapshot',
  BROWSER_STATE_CHANGED: 'browser:state-changed',
  TAB_CREATE: 'browser:tab-create',
  TAB_ACTIVATE: 'browser:tab-activate',
  TAB_CLOSE: 'browser:tab-close',
  TAB_NAVIGATE: 'browser:tab-navigate',
  TAB_BACK: 'browser:tab-back',
  TAB_FORWARD: 'browser:tab-forward',
  TAB_RELOAD: 'browser:tab-reload',
  TAB_STOP: 'browser:tab-stop',
  TAB_SUSPEND: 'browser:tab-suspend',
  TAB_SUSPEND_INACTIVE: 'browser:tab-suspend-inactive',
  TAB_PIN: 'browser:tab-pin',
  TAB_MUTE: 'browser:tab-mute',
  TAB_DUPLICATE: 'browser:tab-duplicate',
  TAB_CLOSE_OTHERS: 'browser:tab-close-others',
  TAB_REOPEN_CLOSED: 'browser:tab-reopen-closed',
  TAB_SET_ZOOM: 'browser:tab-set-zoom',
  TAB_SHOW_CONTEXT_MENU: 'browser:tab-show-context-menu',

  // Page tools (Find in Page, Print, DevTools, Capture)
  PAGE_FIND: 'browser:page-find',
  PAGE_FIND_STOP: 'browser:page-find-stop',
  PAGE_FIND_RESULT: 'browser:page-find-result',
  PAGE_PRINT: 'browser:page-print',
  PAGE_SAVE_PDF: 'browser:page-save-pdf',
  PAGE_CAPTURE_SCREENSHOT: 'browser:page-capture-screenshot',
  PAGE_DEVTOOLS: 'browser:page-devtools',

  // History & Bookmarks
  HISTORY_GET: 'browser:history-get',
  HISTORY_REMOVE: 'browser:history-remove',
  HISTORY_CLEAR: 'browser:history-clear',
  BOOKMARK_TOGGLE: 'browser:bookmark-toggle',
  BOOKMARK_UPDATE: 'browser:bookmark-update',
  BOOKMARK_REMOVE: 'browser:bookmark-remove',
  BOOKMARKS_EXPORT_HTML: 'browser:bookmarks-export-html',

  // Settings & Privacy
  SETTINGS_UPDATE: 'browser:settings-update',
  SETTINGS_RESET: 'browser:settings-reset',
  SETTINGS_EXPORT: 'browser:settings-export',
  SETTINGS_IMPORT: 'browser:settings-import',
  PRIVACY_CLEAR_DATA: 'browser:privacy-clear-data',
  PRIVACY_RESET_BLOCKED: 'browser:privacy-reset-blocked',
  OVERLAY_INSET: 'browser:overlay-inset',
  OPEN_PATH_DIALOG: 'browser:open-path-dialog',
  OPEN_FOLDER_PATH: 'browser:open-folder-path',
  SHORTCUT_TRIGGERED: 'browser:shortcut-triggered',

  // Window & popup controls
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  WINDOW_NEW_PRIVATE: 'window:new-private',
  POPUP_DISMISS: 'popup:dismiss',
  POPUP_HOVER: 'popup:hover',
  POPUP_OPEN_STUDIO: 'popup:open-studio',

  // Download engine
  DOWNLOAD_GET_SNAPSHOT: 'download:get-snapshot',
  DOWNLOAD_SNAPSHOT_UPDATED: 'download:snapshot-updated',
  DOWNLOAD_STARTED: 'download:started',
  DOWNLOAD_ADD: 'download:add',
  DOWNLOAD_BATCH_ADD: 'download:batch-add',
  DOWNLOAD_PICK_SAVE_PATH: 'download:pick-save-path',
  DOWNLOAD_MOVE_FILE: 'download:move-file',
  DOWNLOAD_PAUSE: 'download:pause',
  DOWNLOAD_RESUME: 'download:resume',
  DOWNLOAD_CANCEL: 'download:cancel',
  DOWNLOAD_RETRY: 'download:retry',
  DOWNLOAD_RESTART: 'download:restart',
  DOWNLOAD_REMOVE: 'download:remove',
  DOWNLOAD_DELETE_DISK: 'download:delete-disk',
  DOWNLOAD_PAUSE_ALL: 'download:pause-all',
  DOWNLOAD_RESUME_ALL: 'download:resume-all',
  DOWNLOAD_CLEAR_COMPLETED: 'download:clear-completed',
  DOWNLOAD_SET_FILE_LIMIT: 'download:set-file-limit',
  DOWNLOAD_SET_GLOBAL_LIMIT: 'download:set-global-limit',
  DOWNLOAD_SET_PRIORITY: 'download:set-priority',
  DOWNLOAD_OPEN_FILE: 'download:open-file',
  DOWNLOAD_SHOW_IN_FOLDER: 'download:show-in-folder',
  DOWNLOAD_COMPUTE_CHECKSUM: 'download:compute-checksum',
  DOWNLOAD_REFRESH_FILES: 'download:refresh-files',
  DOWNLOAD_EXPORT_HISTORY: 'download:export-history',

  // Software Updates
  UPDATE_GET_STATE: 'update:get-state',
  UPDATE_STATE_CHANGED: 'update:state-changed',
  UPDATE_CHECK: 'update:check',
  UPDATE_DOWNLOAD: 'update:download',
  UPDATE_INSTALL: 'update:install',
  UPDATE_SKIP: 'update:skip'
} as const

export interface CascadeApi {
  platform: string
  getBrowserSnapshot: () => Promise<BrowserSnapshot>
  onBrowserStateChanged: (cb: (snapshot: BrowserSnapshot) => void) => () => void
  onShortcutTriggered: (cb: (action: string) => void) => () => void
  onFindResult: (cb: (result: FindResult) => void) => () => void

  createTab: (url?: string) => Promise<void>
  activateTab: (tabId: string) => Promise<void>
  closeTab: (tabId: string) => Promise<void>
  navigateTab: (tabId: string, urlOrQuery: string) => Promise<void>
  goBack: (tabId: string) => Promise<void>
  goForward: (tabId: string) => Promise<void>
  reloadTab: (tabId: string) => Promise<void>
  stopTab: (tabId: string) => Promise<void>
  suspendTab: (tabId: string) => Promise<void>
  suspendInactiveTabs: () => Promise<void>
  pinTab: (tabId: string) => Promise<void>
  muteTab: (tabId: string) => Promise<void>
  duplicateTab: (tabId: string) => Promise<void>
  closeOtherTabs: (tabId: string) => Promise<void>
  reopenClosedTab: () => Promise<void>
  setTabZoom: (tabId: string, zoomFactor: number) => Promise<void>
  showTabContextMenu: (tabId: string) => Promise<void>

  findInPage: (tabId: string, text: string, options?: { forward?: boolean; findNext?: boolean }) => Promise<void>
  stopFindInPage: (tabId: string) => Promise<void>
  printPage: (tabId: string) => Promise<void>
  savePageAsPdf: (tabId: string) => Promise<string | null>
  capturePageScreenshot: (tabId: string) => Promise<string | null>
  openDevTools: (tabId: string) => Promise<void>

  getHistory: () => Promise<HistoryEntry[]>
  removeHistoryEntry: (id: string) => Promise<void>
  clearHistory: () => Promise<void>

  toggleBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => Promise<void>
  updateBookmark: (id: string, patch: { title?: string; url?: string }) => Promise<void>
  removeBookmark: (id: string) => Promise<void>
  exportBookmarksHtml: () => Promise<string>

  updateSettings: (patch: Partial<BrowserSettings>) => Promise<BrowserSettings>
  resetSettings: () => Promise<BrowserSettings>
  exportSettings: () => Promise<string>
  importSettings: (json: string) => Promise<BrowserSettings>
  clearBrowsingData: (kind: 'cache' | 'cookies' | 'history' | 'all') => Promise<void>
  resetBlockedCount: () => Promise<void>
  setOverlayInset: (inset: { top?: number; right?: number; hideWebView?: boolean }) => Promise<void>
  chooseDirectory: (defaultPath?: string) => Promise<string | null>
  openFolderPath: (folderPath: string) => Promise<void>

  minimizeWindow: () => Promise<void>
  maximizeWindow: () => Promise<boolean>
  closeWindow: () => Promise<void>
  isWindowMaximized: () => Promise<boolean>
  openPrivateWindow: () => Promise<void>
  dismissDownloadPopup: () => Promise<void>
  setDownloadPopupHover: (hovering: boolean) => Promise<void>
  openStudioFromPopup: () => Promise<void>

  getDownloadSnapshot: () => Promise<DownloadEngineSnapshot>
  onDownloadSnapshotUpdated: (cb: (snapshot: DownloadEngineSnapshot) => void) => () => void
  onDownloadStarted: (cb: (event: DownloadStartedEvent) => void) => () => void
  addDownload: (options: AddDownloadOptions) => Promise<string>
  addBatchDownloads: (items: AddDownloadOptions[]) => Promise<string[]>
  pickSavePath: (defaultFilename: string) => Promise<string | null>
  moveDownloadedFile: (id: string) => Promise<boolean>
  pauseDownload: (id: string) => Promise<void>
  resumeDownload: (id: string) => Promise<void>
  cancelDownload: (id: string) => Promise<void>
  retryDownload: (id: string) => Promise<void>
  restartDownload: (id: string) => Promise<void>
  removeDownload: (id: string) => Promise<void>
  deleteFromDisk: (id: string) => Promise<void>
  pauseAllDownloads: () => Promise<void>
  resumeAllDownloads: () => Promise<void>
  clearCompletedDownloads: () => Promise<void>
  setFileSpeedLimit: (id: string, bps: number | null) => Promise<void>
  setGlobalSpeedLimit: (bps: number | null) => Promise<void>
  setDownloadPriority: (id: string, priority: DownloadPriority) => Promise<void>
  openDownloadedFile: (id: string) => Promise<boolean>
  showDownloadedInFolder: (id: string) => Promise<void>
  computeChecksum: (id: string, expectedHash?: string) => Promise<ChecksumResult>
  refreshFilePresence: () => Promise<void>
  exportDownloadHistory: (format: 'json' | 'csv') => Promise<string>

  getUpdateState: () => Promise<UpdateState>
  onUpdateStateChanged: (cb: (state: UpdateState) => void) => () => void
  checkForUpdates: (manual?: boolean) => Promise<UpdateState>
  downloadUpdate: () => Promise<string | null>
  installUpdate: () => Promise<boolean>
  skipUpdateVersion: (version: string | null) => Promise<void>
}
