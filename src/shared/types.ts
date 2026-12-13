export type DownloadStatus =
  | 'queued'
  | 'scheduled'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'error'
  | 'cancelled'

export type DownloadPriority = 'high' | 'normal' | 'low'

export type FileCategory =
  | 'videos'
  | 'audio'
  | 'images'
  | 'documents'
  | 'archives'
  | 'installers'
  | 'other'

export type PostAction = 'none' | 'notify' | 'open' | 'show_in_folder'

export type DuplicatePolicy = 'rename' | 'overwrite'

export type StartupBehavior = 'newtab' | 'restore' | 'downloads' | 'homepage'

export type AccentTheme = 'sapphire' | 'violet' | 'emerald' | 'amber' | 'coral'

export type UiDensity = 'comfortable' | 'compact'

export type SurfaceStyle = 'frosted' | 'solid' | 'vivid'

export type FontScale = 'small' | 'default' | 'large'

export type DownloadSortMode = 'newest' | 'oldest' | 'largest' | 'name'

export type UserAgentMode = 'default' | 'chrome' | 'custom'

export type ProxyMode = 'system' | 'direct' | 'custom'

export type SitePermissionPolicy = 'ask' | 'allow' | 'block'

export interface SegmentState {
  index: number
  start: number
  end: number
  downloaded: number
  status: 'pending' | 'active' | 'done' | 'error'
}

export interface DownloadItemRecord {
  id: string
  url: string
  finalUrl: string
  filename: string
  savePath: string
  tempPath: string
  mimeType: string
  category: FileCategory
  totalBytes: number
  downloadedBytes: number
  speedBps: number
  etaSeconds: number | null
  status: DownloadStatus
  priority: DownloadPriority
  speedLimitBps: number | null
  segmentsRequested: number
  segmentsActual: number
  segments: SegmentState[]
  supportsRange: boolean
  etag?: string
  lastModified?: string
  scheduledAt: number | null
  postAction: PostAction
  createdAt: number
  completedAt: number | null
  errorMessage?: string
  checksumSha256?: string
  checksumMd5?: string
  checksumSha1?: string
  checksumSha512?: string
  fileMissing?: boolean
  referrer?: string
  engineMode: 'custom' | 'electron'
}

export interface FolderRules {
  enabled: boolean
  baseDir: string
  subfolders: Record<FileCategory, string>
}

export type ThemeMode = 'light' | 'dark' | 'system'
export type SearchEngine =
  | 'google'
  | 'duckduckgo'
  | 'brave'
  | 'bing'
  | 'startpage'
  | 'ecosia'
  | 'custom'

export interface BrowserSettings {
  // General & Startup
  searchEngine: SearchEngine
  customSearchUrl: string
  startupBehavior: StartupBehavior
  homepageUrl: string
  spellcheckEnabled: boolean
  defaultZoomPercent: number
  confirmCloseMultipleTabs: boolean

  // Appearance & Toolbar
  theme: ThemeMode
  accentTheme: AccentTheme
  surfaceStyle: SurfaceStyle
  fontScale: FontScale
  uiDensity: UiDensity
  showBookmarksBar: boolean
  showHomeButton: boolean
  showSleepTabsButton: boolean
  showBlockedBadge: boolean
  showDownloadPillSpeed: boolean

  // Privacy, Security & Permissions
  adBlockEnabled: boolean
  sendDntHeader: boolean
  httpsOnlyMode: boolean
  blockThirdPartyCookies: boolean
  saveBrowsingHistory: boolean
  sitePermissionDefault: SitePermissionPolicy
  userAgentMode: UserAgentMode
  customUserAgent: string

  // Performance & Memory
  tabSuspendMinutes: number
  muteBackgroundTabs: boolean
  hardwareAcceleration: boolean
  preallocateSegments: boolean

  // Downloads & Notifications
  askSaveLocation: boolean
  duplicatePolicy: DuplicatePolicy
  showDownloadStartedPopup: boolean
  downloadPopupDurationSec: number
  autoOpenDownloadsTab: boolean
  notifyOnComplete: boolean

  // Software Updates
  autoCheckUpdates: boolean
  notifyOnUpdates: boolean
  skippedUpdateVersion: string | null

  // Speed, Engine, Scheduler & Network
  globalSpeedLimitBps: number | null
  defaultFileSpeedLimitBps: number | null
  focusModeEnabled: boolean
  focusModeLimitBps: number
  quietHoursEnabled: boolean
  quietHoursStart: string
  quietHoursEnd: string
  quietHoursLimitBps: number
  maxConcurrentDownloads: number
  defaultSegments: number
  autoRetryCount: number
  autoRetryDelaySec: number
  requestTimeoutSec: number
  maxRedirects: number
  autoVerifyChecksum: boolean
  defaultPostAction: PostAction
  proxyMode: ProxyMode
  proxyServer: string
  folderRules: FolderRules
}

export interface TabInfo {
  id: string
  url: string
  title: string
  favicon?: string
  isLoading: boolean
  canGoBack: boolean
  canGoForward: boolean
  suspended: boolean
  pinned: boolean
  muted: boolean
  audible: boolean
  zoomFactor: number
  lastActiveAt: number
}

export interface BookmarkItem {
  id: string
  title: string
  url: string
  favicon?: string
  createdAt: number
}

export interface HistoryEntry {
  id: string
  url: string
  title: string
  favicon?: string
  visitedAt: number
  visitCount: number
}

export interface FindResult {
  activeMatchOrdinal: number
  matches: number
  requestId: number
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'ready'
  | 'error'

export interface UpdateState {
  status: UpdateStatus
  currentVersion: string
  latestVersion?: string
  releaseUrl?: string
  releaseNotes?: string
  publishedAt?: string
  assetName?: string
  assetUrl?: string
  assetSize?: number
  downloadId?: string
  downloadedPath?: string
  lastCheckedAt?: number
  errorMessage?: string
}

export interface DownloadEngineSnapshot {
  items: DownloadItemRecord[]
  globalSpeedLimitBps: number | null
  effectiveGlobalLimitBps: number | null
  aggregateSpeedBps: number
  speedHistory: number[]
  activeCount: number
  queuedCount: number
  completedCount: number
  totalDownloadedBytes: number
}

export interface DownloadStartedEvent {
  item: DownloadItemRecord
  timestamp: number
}

export interface AddDownloadOptions {
  url: string
  filename?: string
  saveDir?: string
  exactSavePath?: string
  priority?: DownloadPriority
  speedLimitBps?: number | null
  segments?: number
  scheduledAt?: number | null
  postAction?: PostAction
  referrer?: string
  mimeType?: string
  totalBytes?: number
  cookieHeader?: string
  userAgent?: string
}

export interface ChecksumResult {
  sha256: string
  md5: string
  sha1: string
  sha512: string
  matches?: boolean
}

export interface BrowserSnapshot {
  tabs: TabInfo[]
  activeTabId: string
  bookmarks: BookmarkItem[]
  blockedCount: number
  canReopenClosedTab: boolean
  isPrivate: boolean
  settings: BrowserSettings
  resolvedDark: boolean
  versions: {
    app: string
    electron: string
    chrome: string
    node: string
  }
}
