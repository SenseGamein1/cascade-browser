import type {
  AddDownloadOptions,
  BookmarkItem,
  BrowserSettings,
  BrowserSnapshot,
  ChecksumResult,
  DownloadEngineSnapshot,
  DownloadPriority,
  DownloadStartedEvent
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
  BOOKMARK_TOGGLE: 'browser:bookmark-toggle',
  BOOKMARK_REMOVE: 'browser:bookmark-remove',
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
  POPUP_DISMISS: 'popup:dismiss',
  POPUP_HOVER: 'popup:hover',
  POPUP_OPEN_STUDIO: 'popup:open-studio',

  // Download engine
  DOWNLOAD_GET_SNAPSHOT: 'download:get-snapshot',
  DOWNLOAD_SNAPSHOT_UPDATED: 'download:snapshot-updated',
  DOWNLOAD_STARTED: 'download:started',
  DOWNLOAD_ADD: 'download:add',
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
  DOWNLOAD_COMPUTE_CHECKSUM: 'download:compute-checksum'
} as const

export interface CascadeApi {
  platform: string
  getBrowserSnapshot: () => Promise<BrowserSnapshot>
  onBrowserStateChanged: (cb: (snapshot: BrowserSnapshot) => void) => () => void
  onShortcutTriggered: (cb: (action: string) => void) => () => void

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

  toggleBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => Promise<void>
  removeBookmark: (id: string) => Promise<void>
  updateSettings: (patch: Partial<BrowserSettings>) => Promise<BrowserSettings>
  resetSettings: () => Promise<BrowserSettings>
  exportSettings: () => Promise<string>
  importSettings: (json: string) => Promise<BrowserSettings>
  clearBrowsingData: (kind: 'cache' | 'cookies' | 'all') => Promise<void>
  resetBlockedCount: () => Promise<void>
  setOverlayInset: (inset: { top?: number; right?: number; hideWebView?: boolean }) => Promise<void>
  chooseDirectory: (defaultPath?: string) => Promise<string | null>
  openFolderPath: (folderPath: string) => Promise<void>

  minimizeWindow: () => Promise<void>
  maximizeWindow: () => Promise<boolean>
  closeWindow: () => Promise<void>
  isWindowMaximized: () => Promise<boolean>
  dismissDownloadPopup: () => Promise<void>
  setDownloadPopupHover: (hovering: boolean) => Promise<void>
  openStudioFromPopup: () => Promise<void>

  getDownloadSnapshot: () => Promise<DownloadEngineSnapshot>
  onDownloadSnapshotUpdated: (cb: (snapshot: DownloadEngineSnapshot) => void) => () => void
  onDownloadStarted: (cb: (event: DownloadStartedEvent) => void) => () => void
  addDownload: (options: AddDownloadOptions) => Promise<string>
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
}
