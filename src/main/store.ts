import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_SUBFOLDERS, isInternalUrl } from '../shared/format'
import type { BookmarkItem, BrowserSettings, DownloadItemRecord, HistoryEntry } from '../shared/types'

export interface PersistedState {
  settings: BrowserSettings
  bookmarks: BookmarkItem[]
  downloads: DownloadItemRecord[]
  history: HistoryEntry[]
  lastSessionTabs?: string[]
}

const MAX_HISTORY_ENTRIES = 2000

export function createDefaultSettings(defaultDownloadsDir: string): BrowserSettings {
  return {
    // General & Startup
    searchEngine: 'google',
    customSearchUrl: 'https://www.google.com/search?q=%s',
    startupBehavior: 'newtab',
    homepageUrl: 'https://www.google.com',
    spellcheckEnabled: true,
    defaultZoomPercent: 100,
    confirmCloseMultipleTabs: true,

    // Appearance & Toolbar
    theme: 'system',
    accentTheme: 'sapphire',
    surfaceStyle: 'frosted',
    fontScale: 'default',
    uiDensity: 'comfortable',
    showBookmarksBar: true,
    showHomeButton: true,
    showSleepTabsButton: true,
    showBlockedBadge: true,
    showDownloadPillSpeed: true,

    // Privacy, Security & Permissions
    adBlockEnabled: true,
    sendDntHeader: true,
    httpsOnlyMode: false,
    blockThirdPartyCookies: false,
    saveBrowsingHistory: true,
    sitePermissionDefault: 'ask',
    userAgentMode: 'default',
    customUserAgent: '',

    // Performance & Memory
    tabSuspendMinutes: 10,
    muteBackgroundTabs: false,
    hardwareAcceleration: true,
    preallocateSegments: true,

    // Downloads & Notifications
    askSaveLocation: false,
    duplicatePolicy: 'rename',
    showDownloadStartedPopup: true,
    downloadPopupDurationSec: 6,
    autoOpenDownloadsTab: false,
    notifyOnComplete: true,

    // Software Updates
    autoCheckUpdates: true,
    notifyOnUpdates: true,
    skippedUpdateVersion: null,

    // Speed, Engine, Scheduler & Network
    globalSpeedLimitBps: null,
    defaultFileSpeedLimitBps: null,
    focusModeEnabled: false,
    focusModeLimitBps: 500 * 1024,
    quietHoursEnabled: false,
    quietHoursStart: '09:00',
    quietHoursEnd: '18:00',
    quietHoursLimitBps: 1024 * 1024,
    maxConcurrentDownloads: 3,
    defaultSegments: 4,
    autoRetryCount: 2,
    autoRetryDelaySec: 5,
    requestTimeoutSec: 30,
    maxRedirects: 10,
    autoVerifyChecksum: false,
    defaultPostAction: 'notify',
    proxyMode: 'system',
    proxyServer: '',
    folderRules: {
      enabled: true,
      baseDir: path.join(defaultDownloadsDir, 'Cascade'),
      subfolders: { ...DEFAULT_SUBFOLDERS }
    }
  }
}

function defaultBookmarks(): BookmarkItem[] {
  const now = Date.now()
  return [
    {
      id: 'bm-downloads',
      title: 'Downloads',
      url: 'cascade://downloads',
      createdAt: now
    },
    {
      id: 'bm-history',
      title: 'History',
      url: 'cascade://history',
      createdAt: now
    },
    {
      id: 'bm-bookmarks',
      title: 'Bookmarks',
      url: 'cascade://bookmarks',
      createdAt: now
    }
  ]
}

export class CascadeStore {
  private readonly filePath: string
  private readonly defaultDownloadsDir: string
  private state: PersistedState
  private writeTimer: NodeJS.Timeout | null = null
  private writing = false
  private pendingWrite = false

  constructor(userDataDir: string, defaultDownloadsDir: string) {
    this.filePath = path.join(userDataDir, 'cascade-state.json')
    this.defaultDownloadsDir = defaultDownloadsDir
    this.state = this.loadSync(defaultDownloadsDir)
  }

  private loadSync(defaultDownloadsDir: string): PersistedState {
    const defaults = createDefaultSettings(defaultDownloadsDir)
    try {
      const raw = fs.readFileSync(this.filePath, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<PersistedState>
      const mergedSettings: BrowserSettings = {
        ...defaults,
        ...(parsed.settings ?? {}),
        folderRules: {
          ...defaults.folderRules,
          ...(parsed.settings?.folderRules ?? {}),
          subfolders: {
            ...defaults.folderRules.subfolders,
            ...(parsed.settings?.folderRules?.subfolders ?? {})
          }
        }
      }

      const downloads = Array.isArray(parsed.downloads)
        ? parsed.downloads.map((d) => {
            if (d.status === 'downloading') {
              return {
                ...d,
                status: d.engineMode === 'custom' ? ('paused' as const) : ('error' as const),
                speedBps: 0,
                etaSeconds: null,
                errorMessage:
                  d.engineMode === 'custom' ? undefined : 'Interrupted before completion'
              }
            }
            return { ...d, speedBps: 0, etaSeconds: null }
          })
        : []

      const bookmarks = Array.isArray(parsed.bookmarks) ? parsed.bookmarks : defaultBookmarks()
      const history = Array.isArray(parsed.history) ? parsed.history : []

      return {
        settings: mergedSettings,
        bookmarks,
        downloads,
        history,
        lastSessionTabs: Array.isArray(parsed.lastSessionTabs) ? parsed.lastSessionTabs : undefined
      }
    } catch {
      return {
        settings: defaults,
        bookmarks: defaultBookmarks(),
        downloads: [],
        history: []
      }
    }
  }

  getState(): PersistedState {
    return this.state
  }

  getSettings(): BrowserSettings {
    return this.state.settings
  }

  updateSettings(patch: Partial<BrowserSettings>): BrowserSettings {
    this.state.settings = {
      ...this.state.settings,
      ...patch,
      folderRules: patch.folderRules
        ? {
            ...this.state.settings.folderRules,
            ...patch.folderRules,
            subfolders: {
              ...this.state.settings.folderRules.subfolders,
              ...(patch.folderRules.subfolders ?? {})
            }
          }
        : this.state.settings.folderRules
    }
    this.scheduleSave()
    return this.state.settings
  }

  resetSettings(): BrowserSettings {
    this.state.settings = createDefaultSettings(this.defaultDownloadsDir)
    this.scheduleSave()
    return this.state.settings
  }

  setBookmarks(bookmarks: BookmarkItem[]): void {
    this.state.bookmarks = bookmarks
    this.scheduleSave()
  }

  setDownloads(downloads: DownloadItemRecord[]): void {
    this.state.downloads = downloads
    this.scheduleSave()
  }

  recordVisit(url: string, title?: string, favicon?: string): void {
    if (!this.state.settings.saveBrowsingHistory || isInternalUrl(url) || !/^https?:\/\//i.test(url)) {
      return
    }
    const now = Date.now()
    const cleanTitle = (title || url).trim()
    const existingIdx = this.state.history.findIndex((h) => h.url === url)
    if (existingIdx >= 0) {
      const existing = this.state.history[existingIdx]
      const updated: HistoryEntry = {
        ...existing,
        title: cleanTitle || existing.title,
        favicon: favicon || existing.favicon,
        visitedAt: now,
        visitCount: existing.visitCount + 1
      }
      this.state.history.splice(existingIdx, 1)
      this.state.history.unshift(updated)
    } else {
      this.state.history.unshift({
        id: crypto.randomUUID(),
        url,
        title: cleanTitle,
        favicon,
        visitedAt: now,
        visitCount: 1
      })
      if (this.state.history.length > MAX_HISTORY_ENTRIES) {
        this.state.history.length = MAX_HISTORY_ENTRIES
      }
    }
    this.scheduleSave()
  }

  removeHistoryEntry(id: string): void {
    this.state.history = this.state.history.filter((h) => h.id !== id)
    this.scheduleSave()
  }

  clearHistory(): void {
    this.state.history = []
    this.scheduleSave()
  }

  setLastSessionTabs(urls: string[]): void {
    this.state.lastSessionTabs = urls
    this.scheduleSave()
  }

  scheduleSave(): void {
    if (this.writeTimer) return
    this.writeTimer = setTimeout(() => {
      this.writeTimer = null
      void this.flush()
    }, 250)
  }

  async flush(): Promise<void> {
    if (this.writeTimer) {
      clearTimeout(this.writeTimer)
      this.writeTimer = null
    }
    if (this.writing) {
      this.pendingWrite = true
      return
    }
    this.writing = true
    try {
      await fsp.mkdir(path.dirname(this.filePath), { recursive: true })
      const tmpPath = `${this.filePath}.tmp`
      await fsp.writeFile(tmpPath, JSON.stringify(this.state, null, 2), 'utf-8')
      await fsp.rename(tmpPath, this.filePath)
    } catch {
      // Ignore transient disk write errors
    } finally {
      this.writing = false
      if (this.pendingWrite) {
        this.pendingWrite = false
        void this.flush()
      }
    }
  }
}
