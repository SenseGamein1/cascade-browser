import { describe, expect, it } from 'vitest'
import { categorizeFile, formatBytes, formatEta, normalizeUrlInput } from '../src/shared/format'
import { isTrackerOrAdUrl } from '../src/main/adblocker'

describe('Cascade shared format & utilities', () => {
  it('categorizes extensions into smart auto-sort buckets', () => {
    expect(categorizeFile('ubuntu-24.04.iso')).toBe('installers')
    expect(categorizeFile('Cascade-1.0.0.dmg')).toBe('installers')
    expect(categorizeFile('demo-clip.mp4')).toBe('videos')
    expect(categorizeFile('archive.tar.gz')).toBe('archives')
    expect(categorizeFile('report.pdf')).toBe('documents')
    expect(categorizeFile('track.flac')).toBe('audio')
    expect(categorizeFile('banner.webp')).toBe('images')
  })

  it('uses Google as default search engine and supports all search engines + custom template', () => {
    expect(normalizeUrlInput('cascade://downloads')).toBe('cascade://downloads')
    expect(normalizeUrlInput('github.com/SenseGamein1')).toBe('https://github.com/SenseGamein1')
    expect(normalizeUrlInput('localhost:3000')).toBe('http://localhost:3000')
    expect(normalizeUrlInput('electron browser')).toBe(
      'https://www.google.com/search?q=electron%20browser'
    )
    expect(normalizeUrlInput('electron browser', 'duckduckgo')).toBe(
      'https://duckduckgo.com/?q=electron%20browser'
    )
    expect(normalizeUrlInput('electron browser', 'custom', 'https://kagi.com/search?q=%s')).toBe(
      'https://kagi.com/search?q=electron%20browser'
    )
  })

  it('formats sizes and ETAs accurately', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatEta(65)).toBe('1m 5s')
    expect(formatEta(null)).toBe('—')
  })

  it('identifies known tracker/ad domains while preserving normal sites', () => {
    expect(isTrackerOrAdUrl('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js')).toBe(
      true
    )
    expect(isTrackerOrAdUrl('https://github.com/SenseGamein1/cascade-browser')).toBe(false)
  })
})
