import https from 'node:https'
import type { DownloadEngineSnapshot, UpdateState } from '../shared/types'
import type { DownloadEngine } from './download/downloadEngine'
import type { CascadeStore } from './store'

export interface GitHubReleaseAsset {
  name: string
  browser_download_url: string
  size: number
}

export interface GitHubReleasePayload {
  tag_name: string
  name?: string
  body?: string
  html_url: string
  published_at?: string
  draft?: boolean
  prerelease?: boolean
  assets?: GitHubReleaseAsset[]
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '')
}

export function compareSemver(aRaw: string, bRaw: string): number {
  const parse = (v: string): [number, number, number] => {
    const clean = normalizeVersion(v).split('-')[0]
    const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0)
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
  }
  const [a0, a1, a2] = parse(aRaw)
  const [b0, b1, b2] = parse(bRaw)
  if (a0 !== b0) return a0 > b0 ? 1 : -1
  if (a1 !== b1) return a1 > b1 ? 1 : -1
  if (a2 !== b2) return a2 > b2 ? 1 : -1
  return 0
}

export function pickInstallerAsset(
  assets: GitHubReleaseAsset[] | undefined,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): GitHubReleaseAsset | undefined {
  if (!assets || assets.length === 0) return undefined

  if (platform === 'win32') {
    return (
      assets.find((a) => a.name.endsWith('.exe')) ??
      assets.find((a) => a.name.endsWith('-win-x64.zip'))
    )
  }

  if (platform === 'darwin') {
    if (arch === 'arm64') {
      return (
        assets.find((a) => a.name.includes('arm64') && a.name.endsWith('.dmg')) ??
        assets.find((a) => a.name.endsWith('.dmg'))
      )
    }
    return (
      assets.find((a) => a.name.includes('x64') && a.name.endsWith('.dmg')) ??
      assets.find((a) => a.name.endsWith('.dmg'))
    )
  }

  if (platform === 'linux') {
    return (
      assets.find((a) => a.name.endsWith('.AppImage')) ??
      assets.find((a) => a.name.endsWith('.deb'))
    )
  }

  return undefined
}

export interface UpdateManagerHooks {
  onStateChanged: (state: UpdateState) => void
  onNotify?: (title: string, body: string) => void
  onOpenInstaller?: (filePath: string) => Promise<boolean>
  onOpenReleasePage?: (url: string) => void
  fetchLatestRelease?: () => Promise<GitHubReleasePayload>
}

const DEFAULT_RELEASE_API =
  'https://api.github.com/repos/SenseGamein1/cascade-browser/releases/latest'

export class UpdateManager {
  private readonly store: CascadeStore
  private readonly downloadEngine: DownloadEngine
  private readonly hooks: UpdateManagerHooks
  private state: UpdateState
  private notifiedVersions = new Set<string>()
  private startupTimer: ReturnType<typeof setTimeout> | null = null
  private periodicTimer: ReturnType<typeof setInterval> | null = null

  constructor(
    currentVersion: string,
    store: CascadeStore,
    downloadEngine: DownloadEngine,
    hooks: UpdateManagerHooks
  ) {
    this.store = store
    this.downloadEngine = downloadEngine
    this.hooks = hooks
    this.state = {
      status: 'idle',
      currentVersion: normalizeVersion(currentVersion)
    }
  }

  start(): void {
    this.startupTimer = setTimeout(() => {
      if (this.store.getSettings().autoCheckUpdates) {
        void this.checkForUpdates(false)
      }
    }, 8000)

    this.periodicTimer = setInterval(() => {
      if (this.store.getSettings().autoCheckUpdates) {
        void this.checkForUpdates(false)
      }
    }, 6 * 60 * 60 * 1000)
  }

  dispose(): void {
    if (this.startupTimer) clearTimeout(this.startupTimer)
    if (this.periodicTimer) clearInterval(this.periodicTimer)
  }

  getState(): UpdateState {
    return { ...this.state }
  }

  private emit(): void {
    this.hooks.onStateChanged(this.getState())
  }

  async checkForUpdates(manual = false): Promise<UpdateState> {
    if (this.state.status === 'checking' || this.state.status === 'downloading') {
      return this.getState()
    }

    this.state = {
      ...this.state,
      status: 'checking',
      errorMessage: undefined
    }
    this.emit()

    try {
      const release = this.hooks.fetchLatestRelease
        ? await this.hooks.fetchLatestRelease()
        : await this.fetchGitHubLatest()

      const latest = normalizeVersion(release.tag_name || this.state.currentVersion)
      const isNewer = !release.draft && compareSemver(latest, this.state.currentVersion) > 0
      const skipped = this.store.getSettings().skippedUpdateVersion

      if (!isNewer || (!manual && skipped && normalizeVersion(skipped) === latest)) {
        this.state = {
          status: 'up-to-date',
          currentVersion: this.state.currentVersion,
          latestVersion: latest,
          releaseUrl: release.html_url,
          lastCheckedAt: Date.now()
        }
        this.emit()
        return this.getState()
      }

      const asset = pickInstallerAsset(release.assets)
      this.state = {
        status: 'available',
        currentVersion: this.state.currentVersion,
        latestVersion: latest,
        releaseUrl: release.html_url,
        releaseNotes: release.body?.trim() || undefined,
        publishedAt: release.published_at,
        assetName: asset?.name,
        assetUrl: asset?.browser_download_url,
        assetSize: asset?.size,
        lastCheckedAt: Date.now()
      }
      this.emit()

      if (this.store.getSettings().notifyOnUpdates && !this.notifiedVersions.has(latest)) {
        this.notifiedVersions.add(latest)
        this.hooks.onNotify?.(
          `Cascade v${latest} Available`,
          asset
            ? `Ready to download ${asset.name}. Open Settings → Updates & About to install.`
            : `A new release (v${latest}) is available on GitHub.`
        )
      }

      return this.getState()
    } catch (err) {
      this.state = {
        ...this.state,
        status: 'error',
        lastCheckedAt: Date.now(),
        errorMessage: err instanceof Error ? err.message : 'Unable to check for updates'
      }
      this.emit()
      return this.getState()
    }
  }

  async downloadUpdate(): Promise<string | null> {
    if (!this.state.assetUrl) {
      if (this.state.releaseUrl) {
        this.hooks.onOpenReleasePage?.(this.state.releaseUrl)
      }
      return null
    }

    const downloadId = await this.downloadEngine.addDownload({
      url: this.state.assetUrl,
      filename: this.state.assetName,
      priority: 'high',
      segments: 4,
      postAction: 'none'
    })

    this.state = {
      ...this.state,
      status: 'downloading',
      downloadId,
      errorMessage: undefined
    }
    this.emit()
    return downloadId
  }

  syncFromDownloadSnapshot(snapshot: DownloadEngineSnapshot): void {
    if (!this.state.downloadId) return
    const item = snapshot.items.find((d) => d.id === this.state.downloadId)
    if (!item) return

    if (item.status === 'completed' && this.state.status !== 'ready') {
      this.state = {
        ...this.state,
        status: 'ready',
        downloadedPath: item.savePath
      }
      this.emit()
      if (this.store.getSettings().notifyOnUpdates) {
        this.hooks.onNotify?.(
          `Cascade v${this.state.latestVersion} Ready`,
          `${item.filename} finished downloading. Click Install to launch the updater.`
        )
      }
    } else if (item.status === 'error' || item.status === 'cancelled') {
      this.state = {
        ...this.state,
        status: 'available',
        downloadId: undefined,
        errorMessage: item.errorMessage || 'Update download stopped'
      }
      this.emit()
    }
  }

  async installUpdate(): Promise<boolean> {
    if (this.state.downloadedPath && this.hooks.onOpenInstaller) {
      return this.hooks.onOpenInstaller(this.state.downloadedPath)
    }
    if (this.state.releaseUrl) {
      this.hooks.onOpenReleasePage?.(this.state.releaseUrl)
      return true
    }
    return false
  }

  skipVersion(version: string | null): void {
    this.store.updateSettings({ skippedUpdateVersion: version })
    if (version && this.state.latestVersion && normalizeVersion(version) === this.state.latestVersion) {
      this.state = {
        ...this.state,
        status: 'up-to-date'
      }
      this.emit()
    }
  }

  private fetchGitHubLatest(): Promise<GitHubReleasePayload> {
    return new Promise((resolve, reject) => {
      const req = https.get(
        DEFAULT_RELEASE_API,
        {
          timeout: 12_000,
          headers: {
            'User-Agent': `Cascade/${this.state.currentVersion}`,
            Accept: 'application/vnd.github+json'
          }
        },
        (res) => {
          let raw = ''
          res.setEncoding('utf-8')
          res.on('data', (chunk) => {
            raw += chunk
          })
          res.on('end', () => {
            if (!res.statusCode || res.statusCode >= 400) {
              reject(new Error(`GitHub API returned HTTP ${res.statusCode ?? 'error'}`))
              return
            }
            try {
              resolve(JSON.parse(raw) as GitHubReleasePayload)
            } catch {
              reject(new Error('Invalid update metadata from GitHub'))
            }
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('Update check timed out')))
      req.on('error', reject)
    })
  }
}
