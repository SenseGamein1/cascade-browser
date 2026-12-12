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
  referrer?: string
  engineMode: 'custom' | 'electron'
}

export interface FolderRules {
  enabled: boolean
  baseDir: string
  subfolders: Record<FileCategory, string>
}

export type ThemeMode = 'light' | 'dark' | 'system'
export type SearchEngine = 'duckduckgo' | 'google' | 'bing' | 'brave'

export interface BrowserSettings {
  theme: ThemeMode
  searchEngine: SearchEngine
  adBlockEnabled: boolean
  showBookmarksBar: boolean
  tabSuspendMinutes: number
  globalSpeedLimitBps: number | null
  maxConcurrentDownloads: number
  defaultSegments: number
  defaultPostAction: PostAction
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
  lastActiveAt: number
}

export interface BookmarkItem {
  id: string
  title: string
  url: string
  favicon?: string
  createdAt: number
}

export interface DownloadEngineSnapshot {
  items: DownloadItemRecord[]
  globalSpeedLimitBps: number | null
  aggregateSpeedBps: number
  speedHistory: number[]
  activeCount: number
  queuedCount: number
  completedCount: number
}

export interface AddDownloadOptions {
  url: string
  filename?: string
  saveDir?: string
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
  matches?: boolean
}

export interface BrowserSnapshot {
  tabs: TabInfo[]
  activeTabId: string
  bookmarks: BookmarkItem[]
  blockedCount: number
  settings: BrowserSettings
  resolvedDark: boolean
}
