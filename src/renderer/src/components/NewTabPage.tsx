import React, { useState } from 'react'
import { ArrowRight, Download, Gauge, Search, Settings, Shield, Sparkles } from 'lucide-react'
import { formatSpeed, INTERNAL_URLS } from '../../../shared/format'
import type { BrowserSnapshot, DownloadEngineSnapshot } from '../../../shared/types'
import { CascadeLogo } from './CascadeLogo'

interface NewTabPageProps {
  browser: BrowserSnapshot
  downloads: DownloadEngineSnapshot
}

export const NewTabPage: React.FC<NewTabPageProps> = ({ browser, downloads }) => {
  const [query, setQuery] = useState('')

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!query.trim()) return
    void window.cascade.navigateTab(browser.activeTabId, query)
  }

  return (
    <div className="h-full overflow-y-auto cascade-ambient-bg flex flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-2xl space-y-7">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <CascadeLogo className="w-16 h-16 mx-auto drop-shadow-xl" />
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Cascade
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            A lightweight, Apple-inspired browser built for total control over every download.
          </p>
        </div>

        {/* Search / URL Bar */}
        <form onSubmit={handleSubmit}>
          <div className="glass-elevated rounded-3xl h-14 px-5 flex items-center gap-3 shadow-glass dark:shadow-glass-dark focus-within:ring-2 focus-within:ring-sky-500/70 transition">
            <Search className="w-5 h-5 text-slate-400 shrink-0" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search with ${browser.settings.searchEngine} or type a URL...`}
              className="flex-1 bg-transparent text-base text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
            />
            <button
              type="submit"
              className="w-9 h-9 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white flex items-center justify-center hover:brightness-110 transition shrink-0"
              aria-label="Go"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Feature Glance Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            onClick={() => void window.cascade.navigateTab(browser.activeTabId, INTERNAL_URLS.DOWNLOADS)}
            className="glass-panel rounded-3xl p-4 text-left hover:scale-[1.01] transition-all duration-200 space-y-2 group"
          >
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition">
                Downloads Studio
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {downloads.activeCount > 0
                  ? `${downloads.activeCount} active · ${formatSpeed(downloads.aggregateSpeedBps)}`
                  : `${downloads.completedCount} completed files`}
              </div>
            </div>
          </button>

          <button
            onClick={() => void window.cascade.navigateTab(browser.activeTabId, INTERNAL_URLS.SETTINGS)}
            className="glass-panel rounded-3xl p-4 text-left hover:scale-[1.01] transition-all duration-200 space-y-2 group"
          >
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Gauge className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition">
                Bandwidth &amp; Rules
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {downloads.globalSpeedLimitBps
                  ? `Capped at ${formatSpeed(downloads.globalSpeedLimitBps)}`
                  : 'Unlimited speed · Auto-sort on'}
              </div>
            </div>
          </button>

          <div className="glass-panel rounded-3xl p-4 text-left space-y-2">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Tracker Shield
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {browser.settings.adBlockEnabled
                  ? `${browser.blockedCount} trackers blocked`
                  : 'Shield paused'}
              </div>
            </div>
          </div>
        </div>

        {/* Keyboard Shortcuts Tip */}
        <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-sky-500" />
            Shortcuts:
          </span>
          <span className="px-2 py-0.5 rounded-lg glass-panel font-mono">Ctrl/Cmd + J</span>
          <span>Downloads</span>
          <span className="px-2 py-0.5 rounded-lg glass-panel font-mono">Ctrl/Cmd + L</span>
          <span>Address Bar</span>
          <span className="px-2 py-0.5 rounded-lg glass-panel font-mono">Ctrl/Cmd + T</span>
          <span>New Tab</span>
          <button
            onClick={() => void window.cascade.navigateTab(browser.activeTabId, INTERNAL_URLS.SETTINGS)}
            className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline"
          >
            <Settings className="w-3 h-3" />
            Preferences
          </button>
        </div>
      </div>
    </div>
  )
}
