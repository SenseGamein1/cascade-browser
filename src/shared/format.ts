import type { FileCategory, SearchEngine } from './types'

export const INTERNAL_URLS = {
  NEWTAB: 'cascade://newtab',
  DOWNLOADS: 'cascade://downloads',
  SETTINGS: 'cascade://settings'
} as const

export function isInternalUrl(url: string): boolean {
  return url.startsWith('cascade://')
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx++
  }
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`
}

export function formatSpeed(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '0 B/s'
  return `${formatBytes(bps)}/s`
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '—'
  if (seconds < 60) return `${Math.ceil(seconds)}s`
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  if (mins < 60) return `${mins}m ${secs}s`
  const hrs = Math.floor(mins / 60)
  const remMins = mins % 60
  return `${hrs}h ${remMins}m`
}

export function formatCountdown(targetMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000))
  return formatEta(diffSec)
}

export function normalizeUrlInput(
  raw: string,
  searchEngine: SearchEngine = 'google',
  customSearchUrl = 'https://www.google.com/search?q=%s'
): string {
  const trimmed = raw.trim()
  if (!trimmed) return INTERNAL_URLS.NEWTAB
  if (trimmed.startsWith('cascade://')) return trimmed
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)) return trimmed
  if (/^localhost(:\d+)?(\/.*)?$/i.test(trimmed)) return `http://${trimmed}`
  if (!trimmed.includes(' ') && /^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(trimmed)) {
    return `https://${trimmed}`
  }

  const encoded = encodeURIComponent(trimmed)
  switch (searchEngine) {
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${encoded}`
    case 'bing':
      return `https://www.bing.com/search?q=${encoded}`
    case 'brave':
      return `https://search.brave.com/search?q=${encoded}`
    case 'startpage':
      return `https://www.startpage.com/sp/search?query=${encoded}`
    case 'ecosia':
      return `https://www.ecosia.org/search?q=${encoded}`
    case 'custom': {
      const template = customSearchUrl.trim() || 'https://www.google.com/search?q=%s'
      return template.includes('%s')
        ? template.replace(/%s/g, encoded)
        : `${template}${encoded}`
    }
    case 'google':
    default:
      return `https://www.google.com/search?q=${encoded}`
  }
}

export function getDomainLabel(url: string): string {
  if (url.startsWith('cascade://')) {
    return url.replace('cascade://', 'Cascade ')
  }
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

const EXTENSION_MAP: Record<string, FileCategory> = {
  mp4: 'videos',
  mkv: 'videos',
  webm: 'videos',
  mov: 'videos',
  avi: 'videos',
  m4v: 'videos',
  flv: 'videos',
  mp3: 'audio',
  flac: 'audio',
  wav: 'audio',
  aac: 'audio',
  ogg: 'audio',
  m4a: 'audio',
  opus: 'audio',
  png: 'images',
  jpg: 'images',
  jpeg: 'images',
  webp: 'images',
  gif: 'images',
  svg: 'images',
  avif: 'images',
  ico: 'images',
  pdf: 'documents',
  doc: 'documents',
  docx: 'documents',
  xls: 'documents',
  xlsx: 'documents',
  ppt: 'documents',
  pptx: 'documents',
  txt: 'documents',
  md: 'documents',
  csv: 'documents',
  json: 'documents',
  epub: 'documents',
  zip: 'archives',
  rar: 'archives',
  '7z': 'archives',
  tar: 'archives',
  gz: 'archives',
  bz2: 'archives',
  xz: 'archives',
  tgz: 'archives',
  exe: 'installers',
  msi: 'installers',
  dmg: 'installers',
  pkg: 'installers',
  appimage: 'installers',
  deb: 'installers',
  rpm: 'installers',
  apk: 'installers',
  iso: 'installers'
}

export function categorizeFile(filename: string, mimeType = ''): FileCategory {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tar.xz') || lower.endsWith('.tar.bz2')) {
    return 'archives'
  }
  const dotIdx = lower.lastIndexOf('.')
  if (dotIdx >= 0) {
    const ext = lower.slice(dotIdx + 1)
    if (EXTENSION_MAP[ext]) return EXTENSION_MAP[ext]
  }
  const mime = mimeType.toLowerCase()
  if (mime.startsWith('video/')) return 'videos'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime.startsWith('image/')) return 'images'
  if (mime.includes('pdf') || mime.includes('word') || mime.startsWith('text/')) return 'documents'
  if (mime.includes('zip') || mime.includes('compressed') || mime.includes('tar')) return 'archives'
  if (mime.includes('msdownload') || mime.includes('apple-diskimage') || mime.includes('debian')) {
    return 'installers'
  }
  return 'other'
}

export const DEFAULT_SUBFOLDERS: Record<FileCategory, string> = {
  videos: 'Videos',
  audio: 'Audio',
  images: 'Images',
  documents: 'Documents',
  archives: 'Archives',
  installers: 'Installers',
  other: 'Other'
}

export const SPEED_PRESETS_BPS: Array<{ label: string; bps: number | null }> = [
  { label: '250 KB/s', bps: 250 * 1024 },
  { label: '500 KB/s', bps: 500 * 1024 },
  { label: '1 MB/s', bps: 1024 * 1024 },
  { label: '5 MB/s', bps: 5 * 1024 * 1024 },
  { label: '10 MB/s', bps: 10 * 1024 * 1024 },
  { label: 'Unlimited', bps: null }
]
