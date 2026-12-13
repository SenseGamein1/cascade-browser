import crypto from 'node:crypto'
import fsp from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DownloadEngine } from '../src/main/download/downloadEngine'
import { TokenBucket } from '../src/main/download/tokenBucket'
import { CascadeStore } from '../src/main/store'
import type { DownloadEngineSnapshot, DownloadItemRecord } from '../src/shared/types'

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 15000,
  intervalMs = 40
): Promise<void> {
  const start = Date.now()
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Timed out waiting for condition')
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
}

describe('TokenBucket', () => {
  it('throttles consumption and supports live rate updates', async () => {
    const bucket = new TokenBucket(64 * 1024)
    const t0 = Date.now()
    await bucket.consume(16 * 1024)
    await bucket.consume(16 * 1024)
    const elapsed = Date.now() - t0
    expect(elapsed).toBeGreaterThanOrEqual(180)

    bucket.setRate(null)
    const t1 = Date.now()
    await bucket.consume(512 * 1024)
    expect(Date.now() - t1).toBeLessThan(50)
    bucket.dispose()
  })
})

describe('DownloadEngine integration', () => {
  let tmpDir: string
  let server: http.Server
  let baseUrl: string
  let payload: Buffer
  let expectedSha256: string
  let expectedSha512: string
  let store: CascadeStore
  let engine: DownloadEngine
  let latestSnapshot: DownloadEngineSnapshot
  let startedItems: DownloadItemRecord[]

  beforeEach(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cascade-test-'))
    payload = crypto.randomBytes(1200 * 1024)
    expectedSha256 = crypto.createHash('sha256').update(payload).digest('hex')
    expectedSha512 = crypto.createHash('sha512').update(payload).digest('hex')
    startedItems = []

    server = http.createServer((req, res) => {
      if (req.url === '/archive.zip') {
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Type', 'application/zip')
        res.setHeader('ETag', '"cascade-v1"')

        if (req.method === 'HEAD') {
          res.setHeader('Content-Length', payload.length)
          res.writeHead(200)
          res.end()
          return
        }

        const rangeHeader = req.headers.range
        if (rangeHeader) {
          const match = rangeHeader.match(/bytes=(\d+)-(\d*)/)
          if (match) {
            const start = Number(match[1])
            const end = match[2] ? Math.min(payload.length - 1, Number(match[2])) : payload.length - 1
            const slice = payload.subarray(start, end + 1)
            res.writeHead(206, {
              'Content-Range': `bytes ${start}-${end}/${payload.length}`,
              'Content-Length': slice.length
            })
            let cursor = 0
            const pushChunk = (): void => {
              if (res.destroyed) return
              if (cursor >= slice.length) {
                res.end()
                return
              }
              const nextEnd = Math.min(slice.length, cursor + 32 * 1024)
              res.write(slice.subarray(cursor, nextEnd))
              cursor = nextEnd
              setTimeout(pushChunk, 8)
            }
            pushChunk()
            return
          }
        }

        res.writeHead(200, { 'Content-Length': payload.length })
        let cursor = 0
        const pushFull = (): void => {
          if (res.destroyed) return
          if (cursor >= payload.length) {
            res.end()
            return
          }
          const nextEnd = Math.min(payload.length, cursor + 32 * 1024)
          res.write(payload.subarray(cursor, nextEnd))
          cursor = nextEnd
          setTimeout(pushFull, 8)
        }
        pushFull()
        return
      }

      res.writeHead(404)
      res.end()
    })

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve())
    })
    const addr = server.address() as { port: number }
    baseUrl = `http://127.0.0.1:${addr.port}`

    const userDataDir = path.join(tmpDir, 'userData')
    const downloadsDir = path.join(tmpDir, 'downloads')
    store = new CascadeStore(userDataDir, downloadsDir)
    engine = new DownloadEngine(store, {
      onSnapshot: (snap) => {
        latestSnapshot = snap
      },
      onStarted: (item) => {
        startedItems.push(item)
      }
    })
    latestSnapshot = engine.getSnapshot()
  })

  afterEach(async () => {
    engine.dispose()
    await store.flush()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await fsp.rm(tmpDir, { recursive: true, force: true })
  })

  it('defaults to Google search, tracks history, and enforces focus mode effective cap', () => {
    const s = store.getSettings()
    expect(s.searchEngine).toBe('google')
    expect(s.showDownloadStartedPopup).toBe(true)

    store.recordVisit('https://example.com', 'Example Site')
    store.recordVisit('cascade://downloads', 'Downloads')
    expect(store.getState().history.length).toBe(1)
    expect(store.getState().history[0].title).toBe('Example Site')

    store.updateSettings({ focusModeEnabled: true, focusModeLimitBps: 500 * 1024 })
    engine.refreshEffectiveGlobalLimit()
    expect(engine.getSnapshot().effectiveGlobalLimitBps).toBe(500 * 1024)
  })

  it('fires onStarted, downloads 4 segments, auto-sorts, computes SHA-256/SHA-512, and moves file', async () => {
    store.updateSettings({ autoVerifyChecksum: true })
    const id = await engine.addDownload({
      url: `${baseUrl}/archive.zip`,
      segments: 4
    })

    expect(startedItems.some((item) => item.id === id)).toBe(true)

    await waitForCondition(() => {
      const item = latestSnapshot.items.find((i) => i.id === id)
      return Boolean(item && item.status === 'completed' && item.checksumSha512)
    })

    const item = latestSnapshot.items.find((i) => i.id === id)!
    expect(item.segmentsActual).toBe(4)
    expect(item.category).toBe('archives')
    expect(item.savePath).toContain(`${path.sep}Archives${path.sep}`)
    expect(item.checksumSha256).toBe(expectedSha256)
    expect(item.checksumSha512).toBe(expectedSha512)

    const movedPath = path.join(tmpDir, 'relocated', 'renamed.zip')
    const moved = await engine.moveDownloadedFile(id, movedPath)
    expect(moved).toBe(true)
    const stat = await fsp.stat(movedPath)
    expect(stat.size).toBe(payload.length)

    // Deleting file on disk marks fileMissing = true on refresh
    await fsp.unlink(movedPath)
    await engine.refreshFilePresence()
    const missingItem = engine.getSnapshot().items.find((i) => i.id === id)!
    expect(missingItem.fileMissing).toBe(true)

    // CSV export reflects deleted state
    const csv = engine.exportHistory('csv')
    expect(csv).toContain('"deleted"')
  })

  it('supports exactSavePath, duplicatePolicy overwrite, pause/resume, and persistence', async () => {
    const customTarget = path.join(tmpDir, 'custom-dir', 'my-bundle.zip')
    store.updateSettings({ duplicatePolicy: 'overwrite' })

    const id1 = await engine.addDownload({
      url: `${baseUrl}/archive.zip`,
      exactSavePath: customTarget,
      segments: 1,
      speedLimitBps: 120 * 1024
    })

    await waitForCondition(() => {
      const item = latestSnapshot.items.find((i) => i.id === id1)
      return Boolean(item && item.status === 'downloading' && item.downloadedBytes >= 64 * 1024)
    })

    engine.pause(id1)
    const pausedItem = engine.getSnapshot().items.find((i) => i.id === id1)!
    expect(pausedItem.status).toBe('paused')
    expect(pausedItem.downloadedBytes).toBeGreaterThan(0)
    expect(pausedItem.downloadedBytes).toBeLessThan(payload.length)

    engine.setFileSpeedLimit(id1, null)
    engine.resume(id1)

    await waitForCondition(
      () => latestSnapshot.items.find((i) => i.id === id1)?.status === 'completed'
    )

    const completedItem = latestSnapshot.items.find((i) => i.id === id1)!
    expect(completedItem.savePath).toBe(customTarget)
    expect(completedItem.downloadedBytes).toBe(payload.length)

    const checksum = await engine.computeChecksum(id1, expectedSha512)
    expect(checksum.matches).toBe(true)

    await store.flush()
    const reloadedStore = new CascadeStore(
      path.join(tmpDir, 'userData'),
      path.join(tmpDir, 'downloads')
    )
    const reloaded = reloadedStore.getState().downloads.find((d) => d.id === id1)
    expect(reloaded?.status).toBe('completed')
    expect(reloaded?.checksumSha512).toBe(expectedSha512)
  })
})
