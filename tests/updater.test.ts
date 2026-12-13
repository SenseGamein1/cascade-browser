import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DownloadEngine } from '../src/main/download/downloadEngine'
import { CascadeStore } from '../src/main/store'
import {
  compareSemver,
  pickInstallerAsset,
  UpdateManager,
  type GitHubReleaseAsset
} from '../src/main/updater'
import type { UpdateState } from '../src/shared/types'

describe('Updater helpers & UpdateManager', () => {
  let tmpDir: string
  let store: CascadeStore
  let engine: DownloadEngine

  beforeEach(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cascade-upd-'))
    store = new CascadeStore(path.join(tmpDir, 'userData'), path.join(tmpDir, 'downloads'))
    engine = new DownloadEngine(store, { onSnapshot: () => {} })
  })

  afterEach(async () => {
    engine.dispose()
    await store.flush()
    await fsp.rm(tmpDir, { recursive: true, force: true })
  })

  it('compares semantic versions accurately', () => {
    expect(compareSemver('v1.0.4', '1.0.3')).toBe(1)
    expect(compareSemver('1.0.3', 'v1.0.3')).toBe(0)
    expect(compareSemver('1.0.2', '1.0.3')).toBe(-1)
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1)
  })

  it('selects matching platform installer assets', () => {
    const assets: GitHubReleaseAsset[] = [
      { name: 'Cascade-1.0.4-win-x64.exe', browser_download_url: 'https://x/win.exe', size: 100 },
      { name: 'Cascade-1.0.4-mac-arm64.dmg', browser_download_url: 'https://x/arm64.dmg', size: 100 },
      { name: 'Cascade-1.0.4-mac-x64.dmg', browser_download_url: 'https://x/x64.dmg', size: 100 },
      { name: 'Cascade-1.0.4-linux-x86_64.AppImage', browser_download_url: 'https://x/appimage', size: 100 }
    ]
    expect(pickInstallerAsset(assets, 'win32', 'x64')?.name).toBe('Cascade-1.0.4-win-x64.exe')
    expect(pickInstallerAsset(assets, 'darwin', 'arm64')?.name).toBe('Cascade-1.0.4-mac-arm64.dmg')
    expect(pickInstallerAsset(assets, 'darwin', 'x64')?.name).toBe('Cascade-1.0.4-mac-x64.dmg')
    expect(pickInstallerAsset(assets, 'linux', 'x64')?.name).toBe('Cascade-1.0.4-linux-x86_64.AppImage')
  })

  it('notifies once when newer version is available and respects skipVersion', async () => {
    const notifications: Array<{ title: string; body: string }> = []
    const states: UpdateState[] = []

    const manager = new UpdateManager('1.0.3', store, engine, {
      onStateChanged: (s) => states.push(s),
      onNotify: (title, body) => notifications.push({ title, body }),
      fetchLatestRelease: async () => ({
        tag_name: 'v1.0.4',
        html_url: 'https://github.com/SenseGamein1/cascade-browser/releases/tag/v1.0.4',
        body: 'Bug fixes and speed improvements',
        assets: [
          {
            name: 'Cascade-1.0.4-win-x64.exe',
            browser_download_url: 'https://example.com/Cascade-1.0.4-win-x64.exe',
            size: 85_000_000
          }
        ]
      })
    })

    const res = await manager.checkForUpdates(false)
    expect(res.status).toBe('available')
    expect(res.latestVersion).toBe('1.0.4')
    expect(notifications.length).toBe(1)
    expect(notifications[0].title).toContain('1.0.4')

    // Second check shouldn't re-notify for same version
    await manager.checkForUpdates(false)
    expect(notifications.length).toBe(1)

    // Skipping version suppresses background update prompt
    manager.skipVersion('1.0.4')
    const afterSkip = await manager.checkForUpdates(false)
    expect(afterSkip.status).toBe('up-to-date')

    // Manual check still surfaces skipped version
    const manualRes = await manager.checkForUpdates(true)
    expect(manualRes.status).toBe('available')
    expect(states.length).toBeGreaterThan(0)
    manager.dispose()
  })
})
