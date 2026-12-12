import fsp from 'node:fs/promises'
import path from 'node:path'
import type { BrowserWindow } from 'electron'
import { INTERNAL_URLS } from '../shared/format'
import type { CascadeStore } from './store'
import type { TabManager } from './tabManager'

/**
 * Optional automated screenshot capture mode (only runs when CASCADE_CAPTURE_DIR is set).
 * Seeds realistic sample records into an isolated temp userData directory so README screenshots
 * reflect the real rendered Cascade UI.
 */
export async function maybeCaptureDemoScreenshots(
  win: BrowserWindow,
  store: CascadeStore,
  tabManager: TabManager,
  broadcastAll: () => void
): Promise<void> {
  const outDir = process.env.CASCADE_CAPTURE_DIR
  if (!outDir) return

  await fsp.mkdir(outDir, { recursive: true })
  const now = Date.now()
  const baseDir = store.getSettings().folderRules.baseDir

  store.updateSettings({ theme: 'dark' })
  store.setDownloads([
    {
      id: 'demo-1',
      url: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
      finalUrl: 'https://releases.ubuntu.com/24.04/ubuntu-24.04.1-desktop-amd64.iso',
      filename: 'ubuntu-24.04.1-desktop-amd64.iso',
      savePath: path.join(baseDir, 'Installers', 'ubuntu-24.04.1-desktop-amd64.iso'),
      tempPath: path.join(baseDir, 'Installers', 'ubuntu-24.04.1-desktop-amd64.iso.cascade.part'),
      mimeType: 'application/x-iso9660-image',
      category: 'installers',
      totalBytes: 5_900_000_000,
      downloadedBytes: 3_680_000_000,
      speedBps: 5_120_000,
      etaSeconds: 433,
      status: 'downloading',
      priority: 'high',
      speedLimitBps: 5 * 1024 * 1024,
      segmentsRequested: 8,
      segmentsActual: 8,
      segments: Array.from({ length: 8 }, (_, idx) => ({
        index: idx,
        start: idx * 737_500_000,
        end: (idx + 1) * 737_500_000 - 1,
        downloaded: idx < 5 ? 737_500_000 : 250_000_000,
        status: idx < 5 ? 'done' : 'active'
      })),
      supportsRange: true,
      scheduledAt: null,
      postAction: 'notify',
      createdAt: now - 180_000,
      completedAt: null,
      engineMode: 'custom'
    },
    {
      id: 'demo-2',
      url: 'https://cdn.example.org/media/vision-keynote-4k.mp4',
      finalUrl: 'https://cdn.example.org/media/vision-keynote-4k.mp4',
      filename: 'vision-keynote-4k.mp4',
      savePath: path.join(baseDir, 'Videos', 'vision-keynote-4k.mp4'),
      tempPath: path.join(baseDir, 'Videos', 'vision-keynote-4k.mp4.cascade.part'),
      mimeType: 'video/mp4',
      category: 'videos',
      totalBytes: 1_240_000_000,
      downloadedBytes: 910_000_000,
      speedBps: 12_400_000,
      etaSeconds: 26,
      status: 'downloading',
      priority: 'normal',
      speedLimitBps: null,
      segmentsRequested: 4,
      segmentsActual: 4,
      segments: Array.from({ length: 4 }, (_, idx) => ({
        index: idx,
        start: idx * 310_000_000,
        end: (idx + 1) * 310_000_000 - 1,
        downloaded: 227_500_000,
        status: 'active'
      })),
      supportsRange: true,
      scheduledAt: null,
      postAction: 'notify',
      createdAt: now - 90_000,
      completedAt: null,
      engineMode: 'custom'
    },
    {
      id: 'demo-3',
      url: 'https://github.com/SenseGamein1/cascade-browser/archive/refs/tags/v1.0.0.zip',
      finalUrl: 'https://github.com/SenseGamein1/cascade-browser/archive/refs/tags/v1.0.0.zip',
      filename: 'cascade-design-assets-v1.0.zip',
      savePath: path.join(baseDir, 'Archives', 'cascade-design-assets-v1.0.zip'),
      tempPath: path.join(baseDir, 'Archives', 'cascade-design-assets-v1.0.zip.cascade.part'),
      mimeType: 'application/zip',
      category: 'archives',
      totalBytes: 248_500_000,
      downloadedBytes: 248_500_000,
      speedBps: 0,
      etaSeconds: null,
      status: 'completed',
      priority: 'normal',
      speedLimitBps: null,
      segmentsRequested: 4,
      segmentsActual: 4,
      segments: [],
      supportsRange: true,
      scheduledAt: null,
      postAction: 'notify',
      createdAt: now - 420_000,
      completedAt: now - 240_000,
      checksumSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      checksumMd5: 'd41d8cd98f00b204e9800998ecf8427e',
      engineMode: 'custom'
    },
    {
      id: 'demo-4',
      url: 'https://docs.python.org/3/archives/python-3.13-docs-pdf-a4.zip',
      finalUrl: 'https://docs.python.org/3/archives/python-3.13-docs-pdf-a4.zip',
      filename: 'architecture-specification-2026.pdf',
      savePath: path.join(baseDir, 'Documents', 'architecture-specification-2026.pdf'),
      tempPath: path.join(baseDir, 'Documents', 'architecture-specification-2026.pdf.cascade.part'),
      mimeType: 'application/pdf',
      category: 'documents',
      totalBytes: 42_800_000,
      downloadedBytes: 18_400_000,
      speedBps: 0,
      etaSeconds: null,
      status: 'paused',
      priority: 'low',
      speedLimitBps: 500 * 1024,
      segmentsRequested: 1,
      segmentsActual: 1,
      segments: [],
      supportsRange: true,
      scheduledAt: null,
      postAction: 'notify',
      createdAt: now - 300_000,
      completedAt: null,
      engineMode: 'custom'
    }
  ])

  const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  await wait(700)
  broadcastAll()
  await wait(900)

  // 1. Capture Dark Mode New Tab / Browser Shell
  const imgNewTab = await win.webContents.capturePage()
  await fsp.writeFile(path.join(outDir, 'browser-newtab.png'), imgNewTab.toPNG())

  // 2. Open Downloads Studio and capture
  tabManager.createTab(INTERNAL_URLS.DOWNLOADS, true)
  broadcastAll()
  await wait(800)
  const imgStudio = await win.webContents.capturePage()
  await fsp.writeFile(path.join(outDir, 'downloads-studio.png'), imgStudio.toPNG())

  // 3. Click first speed-limit button to showcase inline popover, then capture
  await win.webContents.executeJavaScript(`
    (() => {
      const btn = document.querySelector('button[title="Set live speed cap for this file"]');
      if (btn) btn.click();
    })();
  `)
  await wait(450)
  const imgPopover = await win.webContents.capturePage()
  await fsp.writeFile(path.join(outDir, 'speed-limiter-popover.png'), imgPopover.toPNG())

  // 4. Close popover, switch to Frosted Pearl Light Mode and capture Downloads Studio
  await win.webContents.executeJavaScript(`
    (() => {
      const closeBtn = document.querySelector('button[aria-label="Close speed limiter"]');
      if (closeBtn) closeBtn.click();
    })();
  `)
  store.updateSettings({ theme: 'light' })
  broadcastAll()
  await wait(550)
  const imgLight = await win.webContents.capturePage()
  await fsp.writeFile(path.join(outDir, 'downloads-studio-light.png'), imgLight.toPNG())

  win.close()
}
