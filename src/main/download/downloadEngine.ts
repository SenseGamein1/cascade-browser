import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { categorizeFile, isWithinQuietHours } from '../../shared/format'
import type {
  AddDownloadOptions,
  ChecksumResult,
  DownloadEngineSnapshot,
  DownloadItemRecord,
  DownloadPriority,
  SegmentState
} from '../../shared/types'
import type { CascadeStore } from '../store'
import { TokenBucket } from './tokenBucket'

const PRIORITY_RANK: Record<DownloadPriority, number> = {
  high: 3,
  normal: 2,
  low: 1
}

const MIN_SEGMENTED_SIZE = 512 * 1024

interface ActiveTask {
  controller: AbortController
  fileBucket: TokenBucket
  bytesSinceLastTick: number
  smoothedSpeedBps: number
  lastTickMs: number
  electronItem?: Electron.DownloadItem
}

interface ProbeInfo {
  finalUrl: string
  totalBytes: number
  supportsRange: boolean
  etag?: string
  lastModified?: string
  mimeType: string
  suggestedFilename?: string
}

export interface DownloadEngineHooks {
  onSnapshot: (snapshot: DownloadEngineSnapshot) => void
  onStarted?: (item: DownloadItemRecord) => void
  onOpenFile?: (filePath: string) => Promise<boolean>
  onShowInFolder?: (filePath: string) => void
  onNotify?: (title: string, body: string) => void
}

export class DownloadEngine {
  private readonly store: CascadeStore
  private readonly hooks: DownloadEngineHooks
  private items: DownloadItemRecord[]
  private readonly activeTasks = new Map<string, ActiveTask>()
  private readonly retryCounts = new Map<string, number>()
  private readonly retryTimers = new Map<string, NodeJS.Timeout>()
  private readonly globalBucket: TokenBucket
  private speedHistory: number[] = Array(60).fill(0)
  private tickTimer: NodeJS.Timeout | null = null
  private schedulerTimer: NodeJS.Timeout | null = null
  private presenceCounter = 0

  constructor(store: CascadeStore, hooks: DownloadEngineHooks) {
    this.store = store
    this.hooks = hooks
    this.items = store.getState().downloads.map((d) => ({ ...d }))
    this.globalBucket = new TokenBucket(this.computeEffectiveGlobalLimit())
    this.startTimers()
    void this.refreshFilePresence()
  }

  private startTimers(): void {
    this.tickTimer = setInterval(() => {
      this.onSpeedTick()
    }, 500)

    this.schedulerTimer = setInterval(() => {
      this.refreshEffectiveGlobalLimit()
      this.checkScheduledDownloads()
      this.presenceCounter++
      if (this.presenceCounter % 4 === 0) {
        void this.refreshFilePresence()
      }
    }, 1000)
  }

  dispose(): void {
    if (this.tickTimer) clearInterval(this.tickTimer)
    if (this.schedulerTimer) clearInterval(this.schedulerTimer)
    for (const timer of this.retryTimers.values()) {
      clearTimeout(timer)
    }
    this.retryTimers.clear()
    for (const task of this.activeTasks.values()) {
      task.controller.abort()
      task.fileBucket.dispose()
    }
    this.activeTasks.clear()
    this.globalBucket.dispose()
  }

  reloadFromStore(demoSpeedHistory?: number[]): void {
    this.items = this.store.getState().downloads.map((d) => ({ ...d }))
    if (demoSpeedHistory && demoSpeedHistory.length > 0) {
      this.speedHistory = [...demoSpeedHistory]
    }
    this.refreshEffectiveGlobalLimit()
    this.hooks.onSnapshot(this.getSnapshot())
  }

  computeEffectiveGlobalLimit(): number | null {
    const settings = this.store.getSettings()
    const candidates: number[] = []
    if (settings.globalSpeedLimitBps && settings.globalSpeedLimitBps > 0) {
      candidates.push(settings.globalSpeedLimitBps)
    }
    if (settings.focusModeEnabled && settings.focusModeLimitBps > 0) {
      candidates.push(settings.focusModeLimitBps)
    }
    if (
      settings.quietHoursEnabled &&
      settings.quietHoursLimitBps > 0 &&
      isWithinQuietHours(settings.quietHoursStart, settings.quietHoursEnd)
    ) {
      candidates.push(settings.quietHoursLimitBps)
    }
    if (candidates.length === 0) return null
    return Math.min(...candidates)
  }

  refreshEffectiveGlobalLimit(): void {
    const next = this.computeEffectiveGlobalLimit()
    if (next !== this.globalBucket.getRate()) {
      this.globalBucket.setRate(next)
      this.hooks.onSnapshot(this.getSnapshot())
    }
  }

  getSnapshot(): DownloadEngineSnapshot {
    let aggregateSpeedBps = 0
    let activeCount = 0
    let queuedCount = 0
    let completedCount = 0
    let totalDownloadedBytes = 0

    for (const item of this.items) {
      totalDownloadedBytes += Math.max(0, item.downloadedBytes)
      if (item.status === 'downloading') {
        activeCount++
        aggregateSpeedBps += item.speedBps
      } else if (item.status === 'queued' || item.status === 'scheduled') {
        queuedCount++
      } else if (item.status === 'completed') {
        completedCount++
      }
    }

    return {
      items: this.items.map((item) => ({ ...item, segments: item.segments.map((s) => ({ ...s })) })),
      globalSpeedLimitBps: this.store.getSettings().globalSpeedLimitBps,
      effectiveGlobalLimitBps: this.globalBucket.getRate(),
      aggregateSpeedBps,
      speedHistory: [...this.speedHistory],
      activeCount,
      queuedCount,
      completedCount,
      totalDownloadedBytes
    }
  }

  private emitSnapshot(): void {
    this.store.setDownloads(this.items)
    this.hooks.onSnapshot(this.getSnapshot())
  }

  private onSpeedTick(): void {
    const now = Date.now()
    let aggregateSpeed = 0
    let changed = false

    for (const [id, task] of this.activeTasks.entries()) {
      const item = this.items.find((d) => d.id === id)
      if (!item || item.status !== 'downloading') continue

      const elapsedSec = Math.max(0.1, (now - task.lastTickMs) / 1000)
      const instantSpeed = task.bytesSinceLastTick / elapsedSec
      task.bytesSinceLastTick = 0
      task.lastTickMs = now

      task.smoothedSpeedBps =
        task.smoothedSpeedBps === 0
          ? instantSpeed
          : task.smoothedSpeedBps * 0.45 + instantSpeed * 0.55

      const roundedSpeed = Math.round(task.smoothedSpeedBps)
      item.speedBps = roundedSpeed
      if (item.totalBytes > 0 && roundedSpeed > 0) {
        item.etaSeconds = Math.max(0, (item.totalBytes - item.downloadedBytes) / roundedSpeed)
      } else {
        item.etaSeconds = null
      }
      aggregateSpeed += roundedSpeed
      changed = true
    }

    const lastHist = this.speedHistory[this.speedHistory.length - 1] ?? 0
    if (aggregateSpeed > 0 || lastHist > 0 || changed) {
      this.speedHistory = [...this.speedHistory.slice(1), aggregateSpeed]
      this.hooks.onSnapshot(this.getSnapshot())
    }
  }

  private checkScheduledDownloads(): void {
    const now = Date.now()
    let promoted = false
    for (const item of this.items) {
      if (item.status === 'scheduled' && item.scheduledAt !== null && now >= item.scheduledAt) {
        item.status = 'queued'
        item.scheduledAt = null
        promoted = true
      }
    }
    if (promoted) {
      this.emitSnapshot()
      this.processQueue()
    }
  }

  async addDownload(options: AddDownloadOptions): Promise<string> {
    const settings = this.store.getSettings()
    const rawName = options.filename || this.deriveFilenameFromUrl(options.url)
    const cleanName = this.sanitizeFilename(rawName)
    const category = categorizeFile(cleanName, options.mimeType)

    let savePath: string
    if (options.exactSavePath) {
      savePath = options.exactSavePath
      await fsp.mkdir(path.dirname(savePath), { recursive: true })
    } else {
      const baseDir = options.saveDir
        ? options.saveDir
        : settings.folderRules.enabled
          ? path.join(settings.folderRules.baseDir, settings.folderRules.subfolders[category] || 'Other')
          : settings.folderRules.baseDir

      await fsp.mkdir(baseDir, { recursive: true })
      savePath =
        settings.duplicatePolicy === 'overwrite'
          ? path.join(baseDir, cleanName)
          : await this.resolveUniquePath(baseDir, cleanName)
    }

    const finalName = path.basename(savePath)
    const tempPath = `${savePath}.cascade.part`

    const id = crypto.randomUUID()
    const now = Date.now()
    const isScheduled = Boolean(options.scheduledAt && options.scheduledAt > now)
    const speedLimitBps =
      options.speedLimitBps !== undefined
        ? options.speedLimitBps
        : settings.defaultFileSpeedLimitBps

    const record: DownloadItemRecord = {
      id,
      url: options.url,
      finalUrl: options.url,
      filename: finalName,
      savePath,
      tempPath,
      mimeType: options.mimeType || 'application/octet-stream',
      category,
      totalBytes: options.totalBytes && options.totalBytes > 0 ? options.totalBytes : 0,
      downloadedBytes: 0,
      speedBps: 0,
      etaSeconds: null,
      status: isScheduled ? 'scheduled' : 'queued',
      priority: options.priority || 'normal',
      speedLimitBps,
      segmentsRequested: options.segments ?? settings.defaultSegments,
      segmentsActual: 1,
      segments: [],
      supportsRange: false,
      scheduledAt: isScheduled ? (options.scheduledAt ?? null) : null,
      postAction: options.postAction ?? settings.defaultPostAction,
      createdAt: now,
      completedAt: null,
      referrer: options.referrer,
      engineMode: 'custom'
    }

    this.items.unshift(record)
    this.emitSnapshot()
    this.hooks.onStarted?.({ ...record, segments: [] })
    this.processQueue({ cookieHeader: options.cookieHeader, userAgent: options.userAgent })
    return id
  }

  async addBatch(list: AddDownloadOptions[]): Promise<string[]> {
    const ids: string[] = []
    for (const item of list) {
      ids.push(await this.addDownload(item))
    }
    return ids
  }

  async moveDownloadedFile(id: string, targetPath: string): Promise<boolean> {
    const item = this.items.find((d) => d.id === id)
    if (!item || item.status !== 'completed') return false
    if (!(await this.fileExists(item.savePath))) {
      item.fileMissing = true
      this.emitSnapshot()
      return false
    }
    await fsp.mkdir(path.dirname(targetPath), { recursive: true })
    try {
      await fsp.rename(item.savePath, targetPath)
    } catch {
      await fsp.copyFile(item.savePath, targetPath)
      await this.safeUnlink(item.savePath)
    }
    item.savePath = targetPath
    item.filename = path.basename(targetPath)
    item.fileMissing = false
    this.emitSnapshot()
    return true
  }

  async refreshFilePresence(): Promise<void> {
    let changed = false
    for (const item of this.items) {
      if (item.status === 'completed') {
        const exists = await this.fileExists(item.savePath)
        const missing = !exists
        if (Boolean(item.fileMissing) !== missing) {
          item.fileMissing = missing
          changed = true
        }
      }
    }
    if (changed) {
      this.emitSnapshot()
    }
  }

  markFileMissing(id: string): void {
    const item = this.items.find((d) => d.id === id)
    if (!item || item.fileMissing) return
    item.fileMissing = true
    this.emitSnapshot()
  }

  async recordLocalArtifact(options: {
    url: string
    filename: string
    buffer: Buffer
    mimeType: string
  }): Promise<string> {
    const settings = this.store.getSettings()
    const cleanName = this.sanitizeFilename(options.filename)
    const category = categorizeFile(cleanName, options.mimeType)
    const dir = settings.folderRules.enabled
      ? path.join(settings.folderRules.baseDir, settings.folderRules.subfolders[category] || 'Other')
      : settings.folderRules.baseDir
    await fsp.mkdir(dir, { recursive: true })
    const savePath = await this.resolveUniquePath(dir, cleanName)
    await fsp.writeFile(savePath, options.buffer)

    const id = crypto.randomUUID()
    const now = Date.now()
    const record: DownloadItemRecord = {
      id,
      url: options.url,
      finalUrl: options.url,
      filename: path.basename(savePath),
      savePath,
      tempPath: savePath,
      mimeType: options.mimeType,
      category,
      totalBytes: options.buffer.length,
      downloadedBytes: options.buffer.length,
      speedBps: 0,
      etaSeconds: null,
      status: 'completed',
      priority: 'normal',
      speedLimitBps: null,
      segmentsRequested: 1,
      segmentsActual: 1,
      segments: [],
      supportsRange: false,
      scheduledAt: null,
      postAction: settings.defaultPostAction,
      createdAt: now,
      completedAt: now,
      fileMissing: false,
      engineMode: 'custom'
    }
    this.items.unshift(record)
    this.emitSnapshot()
    this.hooks.onStarted?.({ ...record, segments: [] })
    void this.onDownloadCompleted(record)
    return savePath
  }

  exportHistory(format: 'json' | 'csv'): string {
    if (format === 'json') {
      return JSON.stringify(this.items, null, 2)
    }
    const header = 'Filename,Status,Category,Bytes,URL,SavePath,CreatedAt,CompletedAt'
    const esc = (v: string): string => `"${v.replace(/"/g, '""')}"`
    const rows = this.items.map((d) =>
      [
        esc(d.filename),
        esc(d.fileMissing ? 'deleted' : d.status),
        esc(d.category),
        String(d.totalBytes || d.downloadedBytes),
        esc(d.url),
        esc(d.savePath),
        new Date(d.createdAt).toISOString(),
        d.completedAt ? new Date(d.completedAt).toISOString() : ''
      ].join(',')
    )
    return [header, ...rows].join('\n')
  }

  async attachElectronFallback(item: Electron.DownloadItem, exactSavePath?: string): Promise<string> {
    const settings = this.store.getSettings()
    const cleanName = this.sanitizeFilename(item.getFilename() || 'download')
    const category = categorizeFile(cleanName, item.getMimeType())
    let savePath: string
    if (exactSavePath) {
      savePath = exactSavePath
      await fsp.mkdir(path.dirname(savePath), { recursive: true })
    } else {
      const baseDir = settings.folderRules.enabled
        ? path.join(settings.folderRules.baseDir, settings.folderRules.subfolders[category] || 'Other')
        : settings.folderRules.baseDir
      await fsp.mkdir(baseDir, { recursive: true })
      savePath =
        settings.duplicatePolicy === 'overwrite'
          ? path.join(baseDir, cleanName)
          : await this.resolveUniquePath(baseDir, cleanName)
    }
    item.setSavePath(savePath)

    const id = crypto.randomUUID()
    const record: DownloadItemRecord = {
      id,
      url: item.getURL(),
      finalUrl: item.getURL(),
      filename: path.basename(savePath),
      savePath,
      tempPath: savePath,
      mimeType: item.getMimeType() || 'application/octet-stream',
      category,
      totalBytes: item.getTotalBytes(),
      downloadedBytes: 0,
      speedBps: 0,
      etaSeconds: null,
      status: 'downloading',
      priority: 'normal',
      speedLimitBps: null,
      segmentsRequested: 1,
      segmentsActual: 1,
      segments: [],
      supportsRange: false,
      scheduledAt: null,
      postAction: settings.defaultPostAction,
      createdAt: Date.now(),
      completedAt: null,
      engineMode: 'electron'
    }

    const controller = new AbortController()
    const task: ActiveTask = {
      controller,
      fileBucket: new TokenBucket(null),
      bytesSinceLastTick: 0,
      smoothedSpeedBps: 0,
      lastTickMs: Date.now(),
      electronItem: item
    }
    this.activeTasks.set(id, task)
    this.items.unshift(record)
    this.emitSnapshot()
    this.hooks.onStarted?.({ ...record, segments: [] })

    let prevBytes = 0
    item.on('updated', (_ev, state) => {
      const received = item.getReceivedBytes()
      task.bytesSinceLastTick += Math.max(0, received - prevBytes)
      prevBytes = received
      record.downloadedBytes = received
      record.totalBytes = item.getTotalBytes()
      if (state === 'interrupted') {
        record.status = 'paused'
        record.speedBps = 0
      } else if (item.isPaused()) {
        record.status = 'paused'
        record.speedBps = 0
      } else {
        record.status = 'downloading'
      }
      this.emitSnapshot()
    })

    item.once('done', (_ev, state) => {
      this.activeTasks.delete(id)
      task.fileBucket.dispose()
      record.speedBps = 0
      record.etaSeconds = null
      if (state === 'completed') {
        record.status = 'completed'
        record.downloadedBytes = record.totalBytes || item.getReceivedBytes()
        record.completedAt = Date.now()
        void this.onDownloadCompleted(record)
      } else if (state === 'cancelled') {
        record.status = 'cancelled'
      } else {
        record.status = 'error'
        record.errorMessage = `Download ${state}`
      }
      this.emitSnapshot()
    })

    return id
  }

  setFileSpeedLimit(id: string, bps: number | null): void {
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    item.speedLimitBps = bps && bps > 0 ? Math.floor(bps) : null
    const task = this.activeTasks.get(id)
    if (task) {
      task.fileBucket.setRate(item.speedLimitBps)
    }
    this.emitSnapshot()
  }

  setGlobalSpeedLimit(bps: number | null): void {
    const normalized = bps && bps > 0 ? Math.floor(bps) : null
    this.store.updateSettings({ globalSpeedLimitBps: normalized })
    this.globalBucket.setRate(this.computeEffectiveGlobalLimit())
    this.emitSnapshot()
  }

  setPriority(id: string, priority: DownloadPriority): void {
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    item.priority = priority
    this.emitSnapshot()
    this.processQueue()
  }

  pause(id: string): void {
    this.clearPendingRetry(id)
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    const task = this.activeTasks.get(id)
    if (task) {
      if (task.electronItem) {
        task.electronItem.pause()
      }
      item.status = 'paused'
      item.speedBps = 0
      item.etaSeconds = null
      task.controller.abort()
      task.fileBucket.dispose()
      this.activeTasks.delete(id)
    } else if (item.status === 'queued' || item.status === 'scheduled') {
      item.status = 'paused'
      item.speedBps = 0
      item.etaSeconds = null
    }
    this.emitSnapshot()
    this.processQueue()
  }

  resume(id: string): void {
    this.clearPendingRetry(id)
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    if (item.engineMode === 'electron') {
      const task = this.activeTasks.get(id)
      if (task?.electronItem?.canResume()) {
        task.electronItem.resume()
        item.status = 'downloading'
        this.emitSnapshot()
      }
      return
    }
    if (item.status === 'paused' || item.status === 'error' || item.status === 'scheduled') {
      item.errorMessage = undefined
      item.scheduledAt = null
      item.status = 'queued'
      this.emitSnapshot()
      this.processQueue()
    }
  }

  async cancel(id: string): Promise<void> {
    this.clearPendingRetry(id)
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    const task = this.activeTasks.get(id)
    if (task) {
      if (task.electronItem) {
        task.electronItem.cancel()
      }
      item.status = 'cancelled'
      item.speedBps = 0
      item.etaSeconds = null
      task.controller.abort()
      task.fileBucket.dispose()
      this.activeTasks.delete(id)
    } else {
      item.status = 'cancelled'
      item.speedBps = 0
      item.etaSeconds = null
    }
    await this.safeUnlink(item.tempPath)
    this.emitSnapshot()
    this.processQueue()
  }

  retry(id: string): void {
    this.clearPendingRetry(id)
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    item.errorMessage = undefined
    item.status = 'queued'
    this.emitSnapshot()
    this.processQueue()
  }

  async restart(id: string): Promise<void> {
    this.clearPendingRetry(id)
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    const task = this.activeTasks.get(id)
    if (task) {
      task.controller.abort()
      task.fileBucket.dispose()
      this.activeTasks.delete(id)
    }
    await this.safeUnlink(item.tempPath)
    item.downloadedBytes = 0
    item.segments = []
    item.segmentsActual = 1
    item.speedBps = 0
    item.etaSeconds = null
    item.completedAt = null
    item.checksumSha256 = undefined
    item.checksumMd5 = undefined
    item.checksumSha1 = undefined
    item.checksumSha512 = undefined
    item.fileMissing = false
    item.errorMessage = undefined
    item.status = 'queued'
    this.retryCounts.delete(id)
    this.emitSnapshot()
    this.processQueue()
  }

  async remove(id: string): Promise<void> {
    this.clearPendingRetry(id)
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    const task = this.activeTasks.get(id)
    if (task) {
      task.controller.abort()
      task.fileBucket.dispose()
      this.activeTasks.delete(id)
    }
    if (item.status !== 'completed') {
      await this.safeUnlink(item.tempPath)
    }
    this.items = this.items.filter((d) => d.id !== id)
    this.emitSnapshot()
    this.processQueue()
  }

  async deleteFromDisk(id: string): Promise<void> {
    const item = this.items.find((d) => d.id === id)
    if (!item) return
    await this.safeUnlink(item.savePath)
    await this.safeUnlink(item.tempPath)
    await this.remove(id)
  }

  pauseAll(): void {
    for (const item of this.items) {
      this.clearPendingRetry(item.id)
      if (item.status === 'downloading' || item.status === 'queued') {
        const task = this.activeTasks.get(item.id)
        if (task) {
          task.electronItem?.pause()
          task.controller.abort()
          task.fileBucket.dispose()
          this.activeTasks.delete(item.id)
        }
        item.status = 'paused'
        item.speedBps = 0
        item.etaSeconds = null
      }
    }
    this.emitSnapshot()
  }

  resumeAll(): void {
    for (const item of this.items) {
      if (item.status === 'paused') {
        item.status = 'queued'
        item.errorMessage = undefined
      }
    }
    this.emitSnapshot()
    this.processQueue()
  }

  clearCompleted(): void {
    this.items = this.items.filter(
      (d) => d.status !== 'completed' && d.status !== 'cancelled'
    )
    this.emitSnapshot()
  }

  async computeChecksum(id: string, expectedHash?: string): Promise<ChecksumResult> {
    const item = this.items.find((d) => d.id === id)
    if (!item) throw new Error('Download item not found')
    const targetPath = item.status === 'completed' ? item.savePath : item.tempPath

    const hashes = await new Promise<{ sha256: string; md5: string; sha1: string; sha512: string }>(
      (resolve, reject) => {
        const hash256 = crypto.createHash('sha256')
        const hashMd5 = crypto.createHash('md5')
        const hashSha1 = crypto.createHash('sha1')
        const hashSha512 = crypto.createHash('sha512')
        const stream = fs.createReadStream(targetPath)
        stream.on('data', (chunk) => {
          hash256.update(chunk)
          hashMd5.update(chunk)
          hashSha1.update(chunk)
          hashSha512.update(chunk)
        })
        stream.on('error', reject)
        stream.on('end', () => {
          resolve({
            sha256: hash256.digest('hex'),
            md5: hashMd5.digest('hex'),
            sha1: hashSha1.digest('hex'),
            sha512: hashSha512.digest('hex')
          })
        })
      }
    )

    item.checksumSha256 = hashes.sha256
    item.checksumMd5 = hashes.md5
    item.checksumSha1 = hashes.sha1
    item.checksumSha512 = hashes.sha512
    this.emitSnapshot()

    const cleanExpected = expectedHash?.trim().toLowerCase()
    const matches = cleanExpected
      ? [hashes.sha256, hashes.md5, hashes.sha1, hashes.sha512].some(
          (h) => h.toLowerCase() === cleanExpected
        )
      : undefined

    return { ...hashes, matches }
  }

  processQueue(requestHints?: { cookieHeader?: string; userAgent?: string }): void {
    const maxConcurrent = Math.max(1, this.store.getSettings().maxConcurrentDownloads)
    const activeCustomCount = this.items.filter(
      (d) => d.status === 'downloading' && d.engineMode === 'custom'
    ).length

    let slots = maxConcurrent - activeCustomCount
    if (slots <= 0) return

    const queued = this.items
      .filter((d) => d.status === 'queued' && d.engineMode === 'custom')
      .sort((a, b) => {
        const diff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]
        if (diff !== 0) return diff
        return a.createdAt - b.createdAt
      })

    for (const item of queued) {
      if (slots <= 0) break
      slots--
      void this.startCustomDownload(item, requestHints)
    }
  }

  private clearPendingRetry(id: string): void {
    const timer = this.retryTimers.get(id)
    if (timer) {
      clearTimeout(timer)
      this.retryTimers.delete(id)
    }
  }

  private async startCustomDownload(
    item: DownloadItemRecord,
    requestHints?: { cookieHeader?: string; userAgent?: string }
  ): Promise<void> {
    if (this.activeTasks.has(item.id)) return

    const settings = this.store.getSettings()
    const controller = new AbortController()
    const task: ActiveTask = {
      controller,
      fileBucket: new TokenBucket(item.speedLimitBps),
      bytesSinceLastTick: 0,
      smoothedSpeedBps: 0,
      lastTickMs: Date.now()
    }
    this.activeTasks.set(item.id, task)
    item.status = 'downloading'
    item.errorMessage = undefined
    this.emitSnapshot()

    try {
      await fsp.mkdir(path.dirname(item.savePath), { recursive: true })

      const isResuming = item.downloadedBytes > 0 && (await this.fileExists(item.tempPath))
      const probe = await this.probeUrl(item.finalUrl || item.url, controller.signal, requestHints)

      item.finalUrl = probe.finalUrl
      if (probe.mimeType) item.mimeType = probe.mimeType
      if (probe.etag) item.etag = probe.etag
      if (probe.lastModified) item.lastModified = probe.lastModified
      if (probe.totalBytes > 0) item.totalBytes = probe.totalBytes
      item.supportsRange = probe.supportsRange

      if (!isResuming && probe.suggestedFilename && item.downloadedBytes === 0) {
        const sanitized = this.sanitizeFilename(probe.suggestedFilename)
        if (sanitized && sanitized !== item.filename) {
          const dir = path.dirname(item.savePath)
          const newSavePath =
            settings.duplicatePolicy === 'overwrite'
              ? path.join(dir, sanitized)
              : await this.resolveUniquePath(dir, sanitized)
          item.filename = path.basename(newSavePath)
          item.savePath = newSavePath
          item.tempPath = `${newSavePath}.cascade.part`
          item.category = categorizeFile(item.filename, item.mimeType)
        }
      }

      const canSegmented =
        item.supportsRange &&
        item.totalBytes >= MIN_SEGMENTED_SIZE &&
        item.segmentsRequested > 1

      if (isResuming && item.segments.length > 1 && item.supportsRange) {
        await this.runSegmentedDownload(item, task, requestHints)
      } else if (!isResuming && canSegmented) {
        item.segmentsActual = Math.min(16, Math.max(2, item.segmentsRequested))
        item.segments = this.buildSegments(item.totalBytes, item.segmentsActual)
        await this.runSegmentedDownload(item, task, requestHints)
      } else {
        item.segmentsActual = 1
        item.segments = []
        await this.runSingleStreamDownload(item, task, isResuming, requestHints)
      }

      if (controller.signal.aborted) return

      await this.finalizeTempFile(item)
      item.status = 'completed'
      item.fileMissing = false
      item.speedBps = 0
      item.etaSeconds = null
      item.completedAt = Date.now()
      if (item.totalBytes <= 0) {
        item.totalBytes = item.downloadedBytes
      }

      this.retryCounts.delete(item.id)
      this.activeTasks.delete(item.id)
      task.fileBucket.dispose()
      this.emitSnapshot()
      this.processQueue()
      void this.onDownloadCompleted(item)
    } catch (err) {
      this.activeTasks.delete(item.id)
      task.fileBucket.dispose()

      if (controller.signal.aborted) {
        this.emitSnapshot()
        this.processQueue()
        return
      }

      const message = err instanceof Error ? err.message : 'Download failed'
      const attempts = this.retryCounts.get(item.id) ?? 0
      if (attempts < settings.autoRetryCount) {
        this.retryCounts.set(item.id, attempts + 1)
        item.status = 'paused'
        item.speedBps = 0
        item.etaSeconds = null
        item.errorMessage = `${message} (retrying ${attempts + 1}/${settings.autoRetryCount}...)`
        this.emitSnapshot()

        const delayMs = Math.max(1000, settings.autoRetryDelaySec * 1000)
        const timer = setTimeout(() => {
          this.retryTimers.delete(item.id)
          if (item.status === 'paused') {
            item.status = 'queued'
            item.errorMessage = undefined
            this.emitSnapshot()
            this.processQueue(requestHints)
          }
        }, delayMs)
        this.retryTimers.set(item.id, timer)
        return
      }

      item.status = 'error'
      item.speedBps = 0
      item.etaSeconds = null
      item.errorMessage = message
      this.emitSnapshot()
      this.processQueue()
    }
  }

  private async onDownloadCompleted(item: DownloadItemRecord): Promise<void> {
    const settings = this.store.getSettings()
    if (settings.autoVerifyChecksum) {
      try {
        await this.computeChecksum(item.id)
      } catch {
        // ignore
      }
    }

    if (item.postAction === 'notify' && settings.notifyOnComplete) {
      this.hooks.onNotify?.('Download Complete', item.filename)
    } else if (item.postAction === 'open') {
      await this.hooks.onOpenFile?.(item.savePath)
    } else if (item.postAction === 'show_in_folder') {
      this.hooks.onShowInFolder?.(item.savePath)
    }
  }

  private buildSegments(totalBytes: number, count: number): SegmentState[] {
    const segments: SegmentState[] = []
    const chunkSize = Math.floor(totalBytes / count)
    let start = 0
    for (let i = 0; i < count; i++) {
      const end = i === count - 1 ? totalBytes - 1 : start + chunkSize - 1
      segments.push({
        index: i,
        start,
        end,
        downloaded: 0,
        status: 'pending'
      })
      start = end + 1
    }
    return segments
  }

  private async runSegmentedDownload(
    item: DownloadItemRecord,
    task: ActiveTask,
    requestHints?: { cookieHeader?: string; userAgent?: string }
  ): Promise<void> {
    const settings = this.store.getSettings()
    const fileExists = await this.fileExists(item.tempPath)
    const handle = await fsp.open(item.tempPath, fileExists ? 'r+' : 'w+')
    try {
      if (!fileExists && settings.preallocateSegments && item.totalBytes > 0) {
        await handle.truncate(item.totalBytes)
      }

      await Promise.all(
        item.segments.map((seg) => this.downloadSegment(item, seg, handle, task, requestHints))
      )
    } finally {
      await handle.close()
    }
  }

  private async downloadSegment(
    item: DownloadItemRecord,
    seg: SegmentState,
    handle: fsp.FileHandle,
    task: ActiveTask,
    requestHints?: { cookieHeader?: string; userAgent?: string }
  ): Promise<void> {
    const segTotal = seg.end - seg.start + 1
    if (seg.downloaded >= segTotal) {
      seg.status = 'done'
      return
    }

    seg.status = 'active'
    const rangeStart = seg.start + seg.downloaded
    const headers: Record<string, string> = {
      Range: `bytes=${rangeStart}-${seg.end}`
    }
    if (requestHints?.cookieHeader) headers.Cookie = requestHints.cookieHeader
    if (requestHints?.userAgent) headers['User-Agent'] = requestHints.userAgent
    if (item.referrer) headers.Referer = item.referrer

    const { res } = await this.openHttpStream(item.finalUrl, headers, task.controller.signal)
    if (res.statusCode !== 206 && res.statusCode !== 200) {
      res.resume()
      throw new Error(`HTTP ${res.statusCode} on segment ${seg.index + 1}`)
    }

    let writePos = rangeStart
    await this.consumeStream(res, task, async (chunk) => {
      await handle.write(chunk, 0, chunk.length, writePos)
      writePos += chunk.length
      seg.downloaded += chunk.length
      item.downloadedBytes += chunk.length
      task.bytesSinceLastTick += chunk.length
    })

    if (!task.controller.signal.aborted) {
      seg.status = 'done'
    }
  }

  private async runSingleStreamDownload(
    item: DownloadItemRecord,
    task: ActiveTask,
    isResuming: boolean,
    requestHints?: { cookieHeader?: string; userAgent?: string }
  ): Promise<void> {
    let offset = 0
    if (isResuming && item.supportsRange) {
      try {
        const stat = await fsp.stat(item.tempPath)
        offset = stat.size
        item.downloadedBytes = offset
      } catch {
        offset = 0
        item.downloadedBytes = 0
      }
    } else {
      item.downloadedBytes = 0
    }

    const headers: Record<string, string> = {}
    if (offset > 0) {
      headers.Range = `bytes=${offset}-`
      if (item.etag) headers['If-Range'] = item.etag
    }
    if (requestHints?.cookieHeader) headers.Cookie = requestHints.cookieHeader
    if (requestHints?.userAgent) headers['User-Agent'] = requestHints.userAgent
    if (item.referrer) headers.Referer = item.referrer

    const { res, finalUrl } = await this.openHttpStream(
      item.finalUrl,
      headers,
      task.controller.signal
    )
    item.finalUrl = finalUrl

    if (!res.statusCode || res.statusCode >= 400) {
      res.resume()
      throw new Error(`HTTP ${res.statusCode ?? 'error'}`)
    }

    const append = offset > 0 && res.statusCode === 206
    if (!append) {
      offset = 0
      item.downloadedBytes = 0
    }

    if (res.headers['content-length'] && !append) {
      const len = Number(res.headers['content-length'])
      if (Number.isFinite(len) && len > 0) {
        item.totalBytes = len
      }
    }

    const writeStream = fs.createWriteStream(item.tempPath, {
      flags: append ? 'a' : 'w'
    })

    try {
      await this.consumeStream(res, task, async (chunk) => {
        await new Promise<void>((resolve, reject) => {
          const ok = writeStream.write(chunk, (err) => {
            if (err) reject(err)
          })
          if (ok) resolve()
          else writeStream.once('drain', resolve)
        })
        item.downloadedBytes += chunk.length
        task.bytesSinceLastTick += chunk.length
      })
    } finally {
      await new Promise<void>((resolve) => {
        writeStream.end(() => resolve())
      })
    }
  }

  private async consumeStream(
    res: http.IncomingMessage,
    task: ActiveTask,
    onChunk: (chunk: Buffer) => Promise<void>
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let settled = false
      let processing = false
      const pendingChunks: Buffer[] = []
      let ended = false

      const finish = (err?: unknown): void => {
        if (settled) return
        settled = true
        task.controller.signal.removeEventListener('abort', onAbort)
        if (err) {
          res.destroy()
          reject(err instanceof Error ? err : new Error(String(err)))
        } else {
          resolve()
        }
      }

      const onAbort = (): void => {
        finish(new Error('Aborted'))
      }

      if (task.controller.signal.aborted) {
        onAbort()
        return
      }
      task.controller.signal.addEventListener('abort', onAbort, { once: true })

      const pump = async (): Promise<void> => {
        if (processing || settled) return
        processing = true
        try {
          while (pendingChunks.length > 0 && !settled) {
            const chunk = pendingChunks.shift()!
            await task.fileBucket.consume(chunk.length, task.controller.signal)
            await this.globalBucket.consume(chunk.length, task.controller.signal)
            await onChunk(chunk)
          }
          if (!settled) {
            if (ended) {
              finish()
            } else {
              res.resume()
            }
          }
        } catch (err) {
          finish(err)
        } finally {
          processing = false
        }
      }

      res.on('data', (chunk: Buffer) => {
        if (settled) return
        res.pause()
        pendingChunks.push(chunk)
        void pump()
      })

      res.on('end', () => {
        ended = true
        if (!processing && pendingChunks.length === 0) {
          finish()
        }
      })

      res.on('error', (err) => finish(err))
    })
  }

  private async probeUrl(
    url: string,
    signal: AbortSignal,
    requestHints?: { cookieHeader?: string; userAgent?: string }
  ): Promise<ProbeInfo> {
    const baseHeaders: Record<string, string> = {}
    if (requestHints?.cookieHeader) baseHeaders.Cookie = requestHints.cookieHeader
    if (requestHints?.userAgent) baseHeaders['User-Agent'] = requestHints.userAgent
    const maxRedirects = Math.max(1, this.store.getSettings().maxRedirects || 10)

    try {
      const head = await this.requestOnce(url, 'HEAD', baseHeaders, signal, maxRedirects)
      head.res.resume()
      if (head.res.statusCode && head.res.statusCode < 400) {
        const len = Number(head.res.headers['content-length'] || 0)
        const acceptRanges = String(head.res.headers['accept-ranges'] || '').toLowerCase()
        const suggestedFilename = this.parseContentDisposition(
          head.res.headers['content-disposition']
        )
        return {
          finalUrl: head.finalUrl,
          totalBytes: Number.isFinite(len) ? len : 0,
          supportsRange: acceptRanges.includes('bytes'),
          etag: typeof head.res.headers.etag === 'string' ? head.res.headers.etag : undefined,
          lastModified:
            typeof head.res.headers['last-modified'] === 'string'
              ? head.res.headers['last-modified']
              : undefined,
          mimeType: String(head.res.headers['content-type'] || 'application/octet-stream').split(';')[0],
          suggestedFilename
        }
      }
    } catch {
      // Fall back to byte-0 range GET below
    }

    const getProbe = await this.requestOnce(
      url,
      'GET',
      { ...baseHeaders, Range: 'bytes=0-0' },
      signal,
      maxRedirects
    )
    getProbe.res.resume()
    const contentRange = String(getProbe.res.headers['content-range'] || '')
    const rangeMatch = contentRange.match(/bytes\s+\d+-\d+\/(\d+)/i)
    const totalFromRange = rangeMatch ? Number(rangeMatch[1]) : 0
    const len = Number(getProbe.res.headers['content-length'] || 0)
    const supportsRange =
      getProbe.res.statusCode === 206 ||
      String(getProbe.res.headers['accept-ranges'] || '').toLowerCase().includes('bytes')

    return {
      finalUrl: getProbe.finalUrl,
      totalBytes: totalFromRange || (getProbe.res.statusCode === 200 && Number.isFinite(len) ? len : 0),
      supportsRange,
      etag: typeof getProbe.res.headers.etag === 'string' ? getProbe.res.headers.etag : undefined,
      lastModified:
        typeof getProbe.res.headers['last-modified'] === 'string'
          ? getProbe.res.headers['last-modified']
          : undefined,
      mimeType: String(getProbe.res.headers['content-type'] || 'application/octet-stream').split(';')[0],
      suggestedFilename: this.parseContentDisposition(getProbe.res.headers['content-disposition'])
    }
  }

  private async openHttpStream(
    url: string,
    headers: Record<string, string>,
    signal: AbortSignal
  ): Promise<{ res: http.IncomingMessage; finalUrl: string }> {
    const maxRedirects = Math.max(1, this.store.getSettings().maxRedirects || 10)
    return this.requestOnce(url, 'GET', headers, signal, maxRedirects)
  }

  private async requestOnce(
    url: string,
    method: 'HEAD' | 'GET',
    headers: Record<string, string>,
    signal: AbortSignal,
    redirectsLeft: number
  ): Promise<{ res: http.IncomingMessage; finalUrl: string }> {
    const parsed = new URL(url)
    const transport = parsed.protocol === 'https:' ? https : http
    const timeoutMs = Math.max(5000, this.store.getSettings().requestTimeoutSec * 1000)

    const result = await new Promise<{ res: http.IncomingMessage; finalUrl: string }>(
      (resolve, reject) => {
        if (signal.aborted) {
          reject(new Error('Aborted'))
          return
        }

        const req = transport.request(
          parsed,
          {
            method,
            timeout: timeoutMs,
            headers: {
              'User-Agent': headers['User-Agent'] || 'Cascade/1.0',
              ...headers
            }
          },
          (res) => {
            signal.removeEventListener('abort', onAbort)
            resolve({ res, finalUrl: url })
          }
        )

        req.on('timeout', () => {
          req.destroy(new Error('Request timed out'))
        })

        const onAbort = (): void => {
          req.destroy(new Error('Aborted'))
        }
        signal.addEventListener('abort', onAbort, { once: true })

        req.on('error', (err) => {
          signal.removeEventListener('abort', onAbort)
          reject(err)
        })
        req.end()
      }
    )

    const status = result.res.statusCode ?? 0
    if ([301, 302, 303, 307, 308].includes(status) && result.res.headers.location && redirectsLeft > 0) {
      result.res.resume()
      const nextUrl = new URL(result.res.headers.location, url).toString()
      return this.requestOnce(nextUrl, method, headers, signal, redirectsLeft - 1)
    }

    return result
  }

  private async finalizeTempFile(item: DownloadItemRecord): Promise<void> {
    const settings = this.store.getSettings()
    const dir = path.dirname(item.savePath)
    const target =
      settings.duplicatePolicy === 'overwrite'
        ? item.savePath
        : await this.resolveUniquePath(dir, path.basename(item.savePath))
    item.savePath = target
    item.filename = path.basename(target)
    if (settings.duplicatePolicy === 'overwrite') {
      await this.safeUnlink(item.savePath)
    }
    await fsp.rename(item.tempPath, item.savePath)
  }

  private deriveFilenameFromUrl(rawUrl: string): string {
    try {
      const parsed = new URL(rawUrl)
      const base = path.basename(decodeURIComponent(parsed.pathname))
      if (base && base !== '/') return base
    } catch {
      // ignore
    }
    return `download-${Date.now()}`
  }

  private parseContentDisposition(header?: string | string[]): string | undefined {
    if (!header) return undefined
    const raw = Array.isArray(header) ? header[0] : header
    const utf8Match = raw.match(/filename\*=UTF-8''([^;\r\n]+)/i)
    if (utf8Match) {
      try {
        return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''))
      } catch {
        return utf8Match[1].trim()
      }
    }
    const plainMatch = raw.match(/filename="?([^";\r\n]+)"?/i)
    return plainMatch ? plainMatch[1].trim() : undefined
  }

  private sanitizeFilename(name: string): string {
    const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim()
    return cleaned || `download-${Date.now()}`
  }

  private async resolveUniquePath(dir: string, filename: string): Promise<string> {
    const ext = path.extname(filename)
    const stem = ext ? filename.slice(0, -ext.length) : filename
    let candidate = path.join(dir, filename)
    let counter = 1
    while (await this.fileExists(candidate)) {
      candidate = path.join(dir, `${stem} (${counter})${ext}`)
      counter++
    }
    return candidate
  }

  private async fileExists(target: string): Promise<boolean> {
    try {
      await fsp.access(target)
      return true
    } catch {
      return false
    }
  }

  private async safeUnlink(target: string): Promise<void> {
    try {
      await fsp.unlink(target)
    } catch {
      // ignore
    }
  }
}
