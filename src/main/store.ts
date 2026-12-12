import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_SUBFOLDERS } from '../shared/format'
import type { BookmarkItem, BrowserSettings, DownloadItemRecord } from '../shared/types'

export interface PersistedState {
  settings: BrowserSettings
  bookmarks: BookmarkItem[]
  downloads: DownloadItemRecord[]
}

export function createDefaultSettings(defaultDownloadsDir: string): BrowserSettings {
  return {
    theme: 'system',
    searchEngine: 'duckduckgo',
    adBlockEnabled: true,
    showBookmarksBar: true,
    tabSuspendMinutes: 10,
    globalSpeedLimitBps: null,
    maxConcurrentDownloads: 3,
    defaultSegments: 4,
    defaultPostAction: 'notify',
    folderRules: {
      enabled: true,
      baseDir: path.join(defaultDownloadsDir, 'Cascade'),
      subfolders: { ...DEFAULT_SUBFOLDERS }
    }
  }
}

export class CascadeStore {
  private readonly filePath: string
  private state: PersistedState
  private writeTimer: NodeJS.Timeout | null = null
  private writing = false
  private pendingWrite = false

  constructor(userDataDir: string, defaultDownloadsDir: string) {
    this.filePath = path.join(userDataDir, 'cascade-state.json')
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

      const bookmarks = Array.isArray(parsed.bookmarks)
        ? parsed.bookmarks
        : [
            {
              id: 'bm-downloads',
              title: 'Downloads Studio',
              url: 'cascade://downloads',
              createdAt: Date.now()
            }
          ]

      return {
        settings: mergedSettings,
        bookmarks,
        downloads
      }
    } catch {
      return {
        settings: defaults,
        bookmarks: [
          {
            id: 'bm-downloads',
            title: 'Downloads Studio',
            url: 'cascade://downloads',
            createdAt: Date.now()
          }
        ],
        downloads: []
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

  setBookmarks(bookmarks: BookmarkItem[]): void {
    this.state.bookmarks = bookmarks
    this.scheduleSave()
  }

  setDownloads(downloads: DownloadItemRecord[]): void {
    this.state.downloads = downloads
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
