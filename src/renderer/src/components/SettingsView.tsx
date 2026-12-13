import React, { useMemo, useRef, useState } from 'react'
import {
  Bookmark,
  Clock,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  Gauge,
  Globe,
  Info,
  Keyboard,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Sun,
  Trash2,
  Upload,
  Zap
} from 'lucide-react'
import { DEFAULT_SUBFOLDERS, formatSpeed, SPEED_PRESETS_BPS } from '../../../shared/format'
import type {
  AccentTheme,
  BrowserSettings,
  BrowserSnapshot,
  DuplicatePolicy,
  FileCategory,
  FontScale,
  PostAction,
  ProxyMode,
  SearchEngine,
  SitePermissionPolicy,
  StartupBehavior,
  SurfaceStyle,
  ThemeMode,
  UiDensity,
  UpdateState,
  UserAgentMode
} from '../../../shared/types'

interface SettingsViewProps {
  browser: BrowserSnapshot
  updateState: UpdateState | null
}

type SettingsSection =
  | 'general'
  | 'appearance'
  | 'privacy'
  | 'performance'
  | 'downloads'
  | 'engine'
  | 'shortcuts'
  | 'about'

const SECTIONS: Array<{
  id: SettingsSection
  label: string
  keywords: string
  icon: React.FC<{ className?: string }>
}> = [
  {
    id: 'general',
    label: 'General & Search',
    keywords: 'google duckduckgo search startup homepage zoom spellcheck close tabs',
    icon: Globe
  },
  {
    id: 'appearance',
    label: 'Appearance',
    keywords: 'theme dark light accent density bookmarks home button sleep pill speed',
    icon: Palette
  },
  {
    id: 'privacy',
    label: 'Privacy & Permissions',
    keywords: 'adblock tracker shield dnt gpc https cookies history permissions user agent cache',
    icon: Shield
  },
  {
    id: 'performance',
    label: 'Performance & RAM',
    keywords: 'suspend sleep ram memory mute background gpu hardware acceleration preallocate',
    icon: Zap
  },
  {
    id: 'downloads',
    label: 'Downloads & Folders',
    keywords: 'location path folder ask save duplicate rename overwrite popup toast auto sort',
    icon: Download
  },
  {
    id: 'engine',
    label: 'Speed, Scheduler & Proxy',
    keywords: 'throttle cap bandwidth focus mode quiet hours concurrent threads retry timeout checksum sha256 proxy socks5',
    icon: Gauge
  },
  {
    id: 'shortcuts',
    label: 'Keyboard Shortcuts',
    keywords: 'hotkeys shortcuts ctrl cmd find print devtools zoom history bookmarks',
    icon: Keyboard
  },
  {
    id: 'about',
    label: 'Updates & About',
    keywords: 'update upgrade check version notify release export import reset json html electron chromium node',
    icon: Info
  }
]

const CATEGORY_LABELS: Array<{ key: FileCategory; label: string }> = [
  { key: 'videos', label: 'Videos' },
  { key: 'audio', label: 'Audio' },
  { key: 'images', label: 'Images' },
  { key: 'documents', label: 'Documents' },
  { key: 'archives', label: 'Archives' },
  { key: 'installers', label: 'Installers & Apps' },
  { key: 'other', label: 'Other Files' }
]

const ACCENT_OPTIONS: Array<{ id: AccentTheme; label: string; swatch: string }> = [
  { id: 'sapphire', label: 'Sapphire & Cyan', swatch: 'from-blue-600 to-cyan-400' },
  { id: 'violet', label: 'Iris Violet', swatch: 'from-violet-600 to-indigo-400' },
  { id: 'emerald', label: 'Emerald Mint', swatch: 'from-emerald-500 to-teal-400' },
  { id: 'amber', label: 'Amber Gold', swatch: 'from-amber-500 to-orange-400' },
  { id: 'coral', label: 'Soft Coral', swatch: 'from-rose-500 to-pink-400' }
]

const ToggleRow: React.FC<{
  title: string
  description: string
  checked: boolean
  onChange: (next: boolean) => void
}> = ({ title, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-2.5">
    <div>
      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{title}</div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400">{description}</div>
    </div>
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`w-10 h-5 rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
        checked ? 'accent-bg' : 'bg-slate-900/15 dark:bg-white/15'
      }`}
      aria-pressed={checked}
    >
      <div
        className={`w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
)

export const SettingsView: React.FC<SettingsViewProps> = ({ browser, updateState }) => {
  const settings = browser.settings
  const [activeSection, setActiveSection] = useState<SettingsSection>('general')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusNotice, setStatusNotice] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const showNotice = (msg: string): void => {
    setStatusNotice(msg)
    setTimeout(() => setStatusNotice((curr) => (curr === msg ? null : curr)), 3000)
  }

  const update = (patch: Partial<BrowserSettings>): void => {
    void window.cascade.updateSettings(patch)
  }

  const handleChooseFolder = async (): Promise<void> => {
    const picked = await window.cascade.chooseDirectory(settings.folderRules.baseDir)
    if (picked) {
      update({ folderRules: { ...settings.folderRules, baseDir: picked } })
      showNotice(`Download folder updated to ${picked}`)
    }
  }

  const handleExportSettings = async (): Promise<void> => {
    const json = await window.cascade.exportSettings()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'cascade-settings.json'
    a.click()
    URL.revokeObjectURL(url)
    showNotice('Exported cascade-settings.json')
  }

  const handleExportBookmarks = async (): Promise<void> => {
    const html = await window.cascade.exportBookmarksHtml()
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'cascade-bookmarks.html'
    a.click()
    URL.revokeObjectURL(url)
    showNotice('Exported cascade-bookmarks.html')
  }

  const handleImportSettings = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    try {
      await window.cascade.importSettings(text)
      showNotice('Settings imported successfully')
    } catch {
      showNotice('Invalid settings JSON file')
    } finally {
      e.target.value = ''
    }
  }

  const visibleSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return SECTIONS
    return SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q)
    )
  }, [searchQuery])

  const previewPath = useMemo(() => {
    const sep = window.cascade.platform === 'win32' ? '\\' : '/'
    const sub = settings.folderRules.enabled
      ? `${sep}${settings.folderRules.subfolders.archives || 'Archives'}`
      : ''
    return `${settings.folderRules.baseDir}${sub}${sep}archive.zip`
  }, [settings.folderRules])

  return (
    <div className="h-full overflow-hidden surface-main flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r surface-sidebar p-4 flex flex-col gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <span>Settings</span>
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Browser, privacy &amp; download engine
          </p>
        </div>

        <div className="flex items-center gap-2 px-2.5 h-8 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.06]">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value
              setSearchQuery(val)
              const q = val.trim().toLowerCase()
              if (q) {
                const first = SECTIONS.find(
                  (s) => s.label.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q)
                )
                if (first) setActiveSection(first.id)
              }
            }}
            placeholder="Search settings..."
            className="w-full bg-transparent text-xs outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {visibleSections.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id
            return (
              <button
                key={id}
                onClick={() => setActiveSection(id)}
                className={`w-full px-3 py-2 rounded-lg flex items-center gap-2.5 text-xs font-medium transition ${
                  active
                    ? 'accent-soft font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            )
          })}
        </nav>

        {statusNotice && (
          <div className="px-3 py-2 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
            {statusNotice}
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-8 py-7">
        <div className="max-w-3xl space-y-5">
          {activeSection === 'general' && (
            <>
              <section className="rounded-xl border surface-card p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Search Engine
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Default Search Engine
                    </label>
                    <select
                      value={settings.searchEngine}
                      onChange={(e) => update({ searchEngine: e.target.value as SearchEngine })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="google">Google (Default)</option>
                      <option value="duckduckgo">DuckDuckGo</option>
                      <option value="brave">Brave Search</option>
                      <option value="bing">Bing</option>
                      <option value="startpage">Startpage</option>
                      <option value="ecosia">Ecosia</option>
                      <option value="custom">Custom Search URL (%s)</option>
                    </select>
                  </div>

                  {settings.searchEngine === 'custom' && (
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Custom Search Template
                      </label>
                      <input
                        type="url"
                        value={settings.customSearchUrl}
                        onChange={(e) => update({ customSearchUrl: e.target.value })}
                        placeholder="https://kagi.com/search?q=%s"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none font-mono text-[11px]"
                      />
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Startup, Homepage &amp; Page Defaults
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      On Launch
                    </label>
                    <select
                      value={settings.startupBehavior}
                      onChange={(e) =>
                        update({ startupBehavior: e.target.value as StartupBehavior })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="newtab">New Tab Page</option>
                      <option value="restore">Restore Last Session</option>
                      <option value="downloads">Downloads Page</option>
                      <option value="homepage">Homepage URL</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Homepage URL
                    </label>
                    <input
                      type="text"
                      value={settings.homepageUrl}
                      onChange={(e) => update({ homepageUrl: e.target.value })}
                      placeholder="https://www.google.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Default Page Zoom
                    </label>
                    <select
                      value={settings.defaultZoomPercent}
                      onChange={(e) => update({ defaultZoomPercent: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      {[75, 80, 90, 100, 110, 125, 150].map((pct) => (
                        <option key={pct} value={pct}>
                          {pct}%
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  <ToggleRow
                    title="Built-in Spellchecker"
                    description="Check spelling in web forms and text fields inside newly opened tabs."
                    checked={settings.spellcheckEnabled}
                    onChange={(v) => update({ spellcheckEnabled: v })}
                  />
                  <ToggleRow
                    title="Confirm Before Closing Multiple Tabs"
                    description="Ask for confirmation when closing the main window with more than 2 open tabs."
                    checked={settings.confirmCloseMultipleTabs}
                    onChange={(v) => update({ confirmCloseMultipleTabs: v })}
                  />
                </div>
              </section>
            </>
          )}

          {activeSection === 'appearance' && (
            <>
              <section className="rounded-xl border surface-card p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Theme, Surface &amp; Accent Palette
                </h2>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'light', label: 'Frosted Pearl', icon: Sun },
                      { id: 'dark', label: 'Deep Obsidian', icon: Moon },
                      { id: 'system', label: 'Match System', icon: Monitor }
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const active = settings.theme === id
                    return (
                      <button
                        key={id}
                        onClick={() => update({ theme: id as ThemeMode })}
                        className={`p-3 rounded-xl flex items-center gap-2 text-xs font-medium transition ${
                          active
                            ? 'accent-bg shadow-sm'
                            : 'bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="space-y-2 pt-1">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Accent Color (Applies Across Buttons, Toggles, Progress &amp; Navigation)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {ACCENT_OPTIONS.map((opt) => {
                      const active = settings.accentTheme === opt.id
                      return (
                        <button
                          key={opt.id}
                          onClick={() => update({ accentTheme: opt.id })}
                          className={`p-2.5 rounded-xl text-[11px] font-medium flex flex-col items-center gap-1.5 transition ${
                            active
                              ? 'accent-soft ring-2 ring-current'
                              : 'bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <span className={`w-6 h-6 rounded-full bg-gradient-to-r ${opt.swatch}`} />
                          <span>{opt.label.split(' ')[0]}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Surface Style
                    </label>
                    <select
                      value={settings.surfaceStyle}
                      onChange={(e) => update({ surfaceStyle: e.target.value as SurfaceStyle })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="frosted">Frosted Glass (Default)</option>
                      <option value="vivid">Vivid Ambient Glow</option>
                      <option value="solid">Crisp Matte Solid</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Interface Text Size
                    </label>
                    <select
                      value={settings.fontScale}
                      onChange={(e) => update({ fontScale: e.target.value as FontScale })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="small">Compact (90%)</option>
                      <option value="default">Default (100%)</option>
                      <option value="large">Large (110%)</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-2 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                <div className="pb-2 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      Toolbar Density
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Switch between comfortable spacing and compact vertical height.
                    </div>
                  </div>
                  <select
                    value={settings.uiDensity}
                    onChange={(e) => update({ uiDensity: e.target.value as UiDensity })}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </div>

                <ToggleRow
                  title="Show Bookmarks Bar"
                  description="Display quick bookmarks right below the address bar (Ctrl/Cmd + Shift + B)."
                  checked={settings.showBookmarksBar}
                  onChange={(v) => update({ showBookmarksBar: v })}
                />
                <ToggleRow
                  title="Show Home Button"
                  description="Add a one-click Home button next to Back / Forward / Reload."
                  checked={settings.showHomeButton}
                  onChange={(v) => update({ showHomeButton: v })}
                />
                <ToggleRow
                  title="Show Sleep Tabs Button"
                  description="Show the RAM-saving Sleep Tabs pill in the tab bar when multiple tabs are open."
                  checked={settings.showSleepTabsButton}
                  onChange={(v) => update({ showSleepTabsButton: v })}
                />
                <ToggleRow
                  title="Show Blocked Tracker Count Badge"
                  description="Display the blocked tracker count on the Shield icon."
                  checked={settings.showBlockedBadge}
                  onChange={(v) => update({ showBlockedBadge: v })}
                />
                <ToggleRow
                  title="Show Live Speed in Download Pill"
                  description="Display real-time aggregate download speed inside the top-bar pill."
                  checked={settings.showDownloadPillSpeed}
                  onChange={(v) => update({ showDownloadPillSpeed: v })}
                />
              </section>
            </>
          )}

          {activeSection === 'privacy' && (
            <>
              <section className="rounded-xl border surface-card p-5 space-y-2 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                <div className="flex items-center justify-between pb-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Tracker Shield &amp; Network Privacy
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Blocked {browser.blockedCount} ad/tracker requests this session.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      void window.cascade.resetBlockedCount()
                      showNotice('Blocked counter reset')
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium"
                  >
                    Reset Counter
                  </button>
                </div>

                <ToggleRow
                  title="Built-in Ad &amp; Tracker Shield"
                  description="Block common analytics, ad scripts, and tracking pixels with zero extension bloat."
                  checked={settings.adBlockEnabled}
                  onChange={(v) => update({ adBlockEnabled: v })}
                />
                <ToggleRow
                  title="Save Browsing History"
                  description="Record visited pages locally for cascade://history (Private Windows never save history)."
                  checked={settings.saveBrowsingHistory}
                  onChange={(v) => update({ saveBrowsingHistory: v })}
                />
                <ToggleRow
                  title="Send Do Not Track (DNT) &amp; Global Privacy Control (Sec-GPC)"
                  description="Signal websites not to sell or share your browsing activity."
                  checked={settings.sendDntHeader}
                  onChange={(v) => update({ sendDntHeader: v })}
                />
                <ToggleRow
                  title="HTTPS-Only Mode"
                  description="Automatically upgrade insecure http:// navigations to https:// (excluding localhost/LAN)."
                  checked={settings.httpsOnlyMode}
                  onChange={(v) => update({ httpsOnlyMode: v })}
                />
                <ToggleRow
                  title="Block Third-Party Cookies"
                  description="Strip cookies from cross-site subresource requests."
                  checked={settings.blockThirdPartyCookies}
                  onChange={(v) => update({ blockThirdPartyCookies: v })}
                />
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-4 text-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Site Permissions &amp; User-Agent
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Website Permission Requests (Mic, Camera, Location)
                    </label>
                    <select
                      value={settings.sitePermissionDefault}
                      onChange={(e) =>
                        update({ sitePermissionDefault: e.target.value as SitePermissionPolicy })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="ask">Ask every time (Recommended)</option>
                      <option value="block">Block all automatically</option>
                      <option value="allow">Allow automatically</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      User-Agent Identity
                    </label>
                    <select
                      value={settings.userAgentMode}
                      onChange={(e) => update({ userAgentMode: e.target.value as UserAgentMode })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="default">Default (Cascade / Chromium)</option>
                      <option value="chrome">Standard Google Chrome Compatibility</option>
                      <option value="custom">Custom User-Agent String</option>
                    </select>
                  </div>
                </div>

                {settings.userAgentMode === 'custom' && (
                  <input
                    type="text"
                    value={settings.customUserAgent}
                    onChange={(e) => update({ customUserAgent: e.target.value })}
                    placeholder="Mozilla/5.0 ..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none font-mono text-[11px]"
                  />
                )}
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Clear Browsing Data
                </h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    onClick={() => {
                      void window.cascade.clearBrowsingData('history')
                      showNotice('Browsing history cleared')
                    }}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 font-medium flex items-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5 text-sky-500" />
                    <span>Clear History</span>
                  </button>
                  <button
                    onClick={() => {
                      void window.cascade.clearBrowsingData('cache')
                      showNotice('Browser cache cleared')
                    }}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 font-medium flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-amber-500" />
                    <span>Clear Cache</span>
                  </button>
                  <button
                    onClick={() => {
                      void window.cascade.clearBrowsingData('cookies')
                      showNotice('Cookies & site storage cleared')
                    }}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 font-medium flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    <span>Clear Cookies &amp; Site Data</span>
                  </button>
                  <button
                    onClick={() => {
                      void window.cascade.clearBrowsingData('all')
                      showNotice('All history, cache & site data cleared')
                    }}
                    className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 font-semibold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Everything</span>
                  </button>
                </div>
              </section>
            </>
          )}

          {activeSection === 'performance' && (
            <section className="rounded-xl border surface-card p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-sky-500" />
                Memory, Audio &amp; Tab Suspension
              </h2>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    Auto-Suspend Inactive Tabs
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Frees 100% of background tab renderer RAM (pinned tabs stay awake).
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={settings.tabSuspendMinutes}
                    onChange={(e) => update({ tabSuspendMinutes: Number(e.target.value) })}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                  >
                    <option value={1}>After 1 minute</option>
                    <option value={3}>After 3 minutes</option>
                    <option value={5}>After 5 minutes</option>
                    <option value={10}>After 10 minutes</option>
                    <option value={15}>After 15 minutes</option>
                    <option value={30}>After 30 minutes</option>
                    <option value={60}>After 1 hour</option>
                    <option value={0}>Never</option>
                  </select>
                  <button
                    onClick={() => {
                      void window.cascade.suspendInactiveTabs()
                      showNotice('Inactive tabs suspended')
                    }}
                    className="px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-semibold"
                  >
                    Sleep Now
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                <ToggleRow
                  title="Mute Inactive Background Tabs"
                  description="Automatically mute audio in tabs that are not currently focused."
                  checked={settings.muteBackgroundTabs}
                  onChange={(v) => update({ muteBackgroundTabs: v })}
                />
                <ToggleRow
                  title="Pre-allocate Disk Space for Multi-Segment Downloads"
                  description="Reserves full file size upfront on disk to minimize fragmentation."
                  checked={settings.preallocateSegments}
                  onChange={(v) => update({ preallocateSegments: v })}
                />
                <ToggleRow
                  title="Hardware Acceleration (GPU)"
                  description="Use GPU compositing for smoother animations (takes effect on next restart)."
                  checked={settings.hardwareAcceleration}
                  onChange={(v) => {
                    update({ hardwareAcceleration: v })
                    showNotice('Restart Cascade to apply GPU acceleration change')
                  }}
                />
              </div>
            </section>
          )}

          {activeSection === 'downloads' && (
            <>
              <section className="rounded-xl border surface-card p-5 space-y-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Download Location &amp; Save Behavior
                </h2>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    readOnly
                    value={settings.folderRules.baseDir}
                    className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] font-mono text-[11px] outline-none"
                  />
                  <button
                    onClick={() => void handleChooseFolder()}
                    className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Change Folder</span>
                  </button>
                  <button
                    onClick={() => void window.cascade.openFolderPath(settings.folderRules.baseDir)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 font-medium flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open</span>
                  </button>
                </div>

                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono bg-slate-100 dark:bg-white/[0.03] px-3 py-2 rounded-lg">
                  Resolved path preview: {previewPath}
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  <ToggleRow
                    title="Ask Where to Save Each File Before Downloading"
                    description="Always show a Save As folder/filename dialog before starting any download."
                    checked={settings.askSaveLocation}
                    onChange={(v) => update({ askSaveLocation: v })}
                  />

                  <div className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        Duplicate Filename Handling
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Choose what happens if a file with the same name already exists.
                      </div>
                    </div>
                    <select
                      value={settings.duplicatePolicy}
                      onChange={(e) =>
                        update({ duplicatePolicy: e.target.value as DuplicatePolicy })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="rename">Auto-rename (file (1).zip)</option>
                      <option value="overwrite">Overwrite existing file</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-2 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white pb-1">
                  Chrome-Style Download Popups &amp; Alerts
                </h2>

                <ToggleRow
                  title="Show Chrome-Style &ldquo;Download Started&rdquo; Popup"
                  description="Display a floating toast card below the Download Pill whenever any download begins."
                  checked={settings.showDownloadStartedPopup}
                  onChange={(v) => update({ showDownloadStartedPopup: v })}
                />

                {settings.showDownloadStartedPopup && (
                  <div className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        Popup Auto-Dismiss Timer
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pauses automatically while hovering over the popup.
                      </div>
                    </div>
                    <select
                      value={settings.downloadPopupDurationSec}
                      onChange={(e) =>
                        update({ downloadPopupDurationSec: Number(e.target.value) })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={3}>3 seconds</option>
                      <option value={6}>6 seconds (Default)</option>
                      <option value={10}>10 seconds</option>
                      <option value={15}>15 seconds</option>
                      <option value={0}>Stay until dismissed</option>
                    </select>
                  </div>
                )}

                <ToggleRow
                  title="Auto-Open Downloads Tab on Start"
                  description="Automatically switch to cascade://downloads whenever a new download begins."
                  checked={settings.autoOpenDownloadsTab}
                  onChange={(v) => update({ autoOpenDownloadsTab: v })}
                />
                <ToggleRow
                  title="Desktop Notification on Completion"
                  description="Show a native OS notification when a download completes."
                  checked={settings.notifyOnComplete}
                  onChange={(v) => update({ notifyOnComplete: v })}
                />
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Smart Auto-Sorting Subfolders
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Automatically organize files into category folders.
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      update({
                        folderRules: {
                          ...settings.folderRules,
                          enabled: !settings.folderRules.enabled
                        }
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      settings.folderRules.enabled
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                    }`}
                  >
                    {settings.folderRules.enabled ? 'Auto-Sort ON' : 'Auto-Sort OFF'}
                  </button>
                </div>

                {settings.folderRules.enabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {CATEGORY_LABELS.map(({ key, label }) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-white/[0.04] rounded-lg px-3 py-2"
                      >
                        <span className="text-slate-600 dark:text-slate-300 font-medium">{label}</span>
                        <input
                          type="text"
                          value={settings.folderRules.subfolders[key]}
                          onChange={(e) =>
                            update({
                              folderRules: {
                                ...settings.folderRules,
                                subfolders: {
                                  ...settings.folderRules.subfolders,
                                  [key]: e.target.value
                                }
                              }
                            })
                          }
                          className="w-32 px-2 py-1 rounded border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/70 text-right font-mono text-[11px] outline-none"
                        />
                      </div>
                    ))}
                    <button
                      onClick={() =>
                        update({
                          folderRules: {
                            ...settings.folderRules,
                            subfolders: { ...DEFAULT_SUBFOLDERS }
                          }
                        })
                      }
                      className="sm:col-span-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                    >
                      Reset Subfolder Names to Defaults
                    </button>
                  </div>
                )}
              </section>
            </>
          )}

          {activeSection === 'engine' && (
            <>
              <section className="rounded-xl border surface-card p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Bandwidth Throttling &amp; Focus Mode
                  </h2>
                  <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                    Global: {settings.globalSpeedLimitBps ? formatSpeed(settings.globalSpeedLimitBps) : 'Unlimited'}
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={20480}
                    step={128}
                    value={
                      settings.globalSpeedLimitBps
                        ? Math.min(20480, Math.round(settings.globalSpeedLimitBps / 1024))
                        : 0
                    }
                    onChange={(e) => {
                      const kb = Number(e.target.value)
                      void window.cascade.setGlobalSpeedLimit(kb <= 0 ? null : kb * 1024)
                    }}
                    className="w-full accent-sky-500 cursor-pointer h-1.5"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {SPEED_PRESETS_BPS.map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() => void window.cascade.setGlobalSpeedLimit(preset.bps)}
                        className={`px-2.5 py-1 rounded-lg font-medium ${
                          settings.globalSpeedLimitBps === preset.bps
                            ? 'bg-sky-500 text-white'
                            : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Default Per-File Speed Cap
                    </label>
                    <select
                      value={settings.defaultFileSpeedLimitBps ?? 0}
                      onChange={(e) => {
                        const v = Number(e.target.value)
                        update({ defaultFileSpeedLimitBps: v > 0 ? v : null })
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={0}>Unlimited (Default)</option>
                      <option value={250 * 1024}>250 KB/s</option>
                      <option value={500 * 1024}>500 KB/s</option>
                      <option value={1024 * 1024}>1 MB/s</option>
                      <option value={5 * 1024 * 1024}>5 MB/s</option>
                      <option value={10 * 1024 * 1024}>10 MB/s</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Focus / Call Mode Cap Speed
                    </label>
                    <select
                      value={settings.focusModeLimitBps}
                      onChange={(e) => update({ focusModeLimitBps: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={250 * 1024}>250 KB/s</option>
                      <option value={500 * 1024}>500 KB/s</option>
                      <option value={1024 * 1024}>1 MB/s</option>
                      <option value={2 * 1024 * 1024}>2 MB/s</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-3 text-xs">
                <ToggleRow
                  title="Scheduled Quiet Hours Bandwidth Cap"
                  description="Automatically cap total download speed during work/gaming hours, then unlock afterward."
                  checked={settings.quietHoursEnabled}
                  onChange={(v) => update({ quietHoursEnabled: v })}
                />
                {settings.quietHoursEnabled && (
                  <div className="grid grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={settings.quietHoursStart}
                        onChange={(e) => update({ quietHoursStart: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={settings.quietHoursEnd}
                        onChange={(e) => update({ quietHoursEnd: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Speed Cap
                      </label>
                      <select
                        value={settings.quietHoursLimitBps}
                        onChange={(e) => update({ quietHoursLimitBps: Number(e.target.value) })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236]"
                      >
                        <option value={250 * 1024}>250 KB/s</option>
                        <option value={500 * 1024}>500 KB/s</option>
                        <option value={1024 * 1024}>1 MB/s</option>
                        <option value={5 * 1024 * 1024}>5 MB/s</option>
                      </select>
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-4 text-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Concurrency, Retries &amp; Verification
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Max Concurrent
                    </label>
                    <select
                      value={settings.maxConcurrentDownloads}
                      onChange={(e) =>
                        update({ maxConcurrentDownloads: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                        <option key={n} value={n}>
                          {n} simultaneous
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Default Connections
                    </label>
                    <select
                      value={settings.defaultSegments}
                      onChange={(e) => update({ defaultSegments: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={1}>1 stream</option>
                      <option value={2}>2 segments</option>
                      <option value={4}>4 segments (Balanced)</option>
                      <option value={8}>8 segments</option>
                      <option value={16}>16 segments (Max)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Max Redirects
                    </label>
                    <select
                      value={settings.maxRedirects}
                      onChange={(e) => update({ maxRedirects: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={5}>5 redirects</option>
                      <option value={10}>10 redirects (Default)</option>
                      <option value={20}>20 redirects</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Timeout
                    </label>
                    <select
                      value={settings.requestTimeoutSec}
                      onChange={(e) => update({ requestTimeoutSec: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={15}>15s</option>
                      <option value={30}>30s</option>
                      <option value={60}>60s</option>
                      <option value={120}>120s</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Auto-Retries
                    </label>
                    <select
                      value={settings.autoRetryCount}
                      onChange={(e) => update({ autoRetryCount: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={0}>0</option>
                      <option value={1}>1</option>
                      <option value={2}>2</option>
                      <option value={3}>3</option>
                      <option value={5}>5</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Retry Delay
                    </label>
                    <select
                      value={settings.autoRetryDelaySec}
                      onChange={(e) => update({ autoRetryDelaySec: Number(e.target.value) })}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value={2}>2s</option>
                      <option value={5}>5s</option>
                      <option value={10}>10s</option>
                      <option value={30}>30s</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      When Done
                    </label>
                    <select
                      value={settings.defaultPostAction}
                      onChange={(e) => update({ defaultPostAction: e.target.value as PostAction })}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                    >
                      <option value="notify">Notify</option>
                      <option value="open">Open File</option>
                      <option value="show_in_folder">Show Folder</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                </div>

                <ToggleRow
                  title="Auto-Compute SHA-256, MD5, SHA-1 &amp; SHA-512 on Completion"
                  description="Automatically generate integrity hashes for every finished file."
                  checked={settings.autoVerifyChecksum}
                  onChange={(v) => update({ autoVerifyChecksum: v })}
                />
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-3 text-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Network Proxy
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={settings.proxyMode}
                    onChange={(e) => update({ proxyMode: e.target.value as ProxyMode })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none"
                  >
                    <option value="system">Use System Proxy (Default)</option>
                    <option value="direct">Direct Connection (No Proxy)</option>
                    <option value="custom">Custom HTTP / SOCKS5 Proxy</option>
                  </select>

                  {settings.proxyMode === 'custom' && (
                    <input
                      type="text"
                      value={settings.proxyServer}
                      onChange={(e) => update({ proxyServer: e.target.value })}
                      placeholder="socks5://127.0.0.1:1080 or http://127.0.0.1:8080"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1a2236] outline-none font-mono text-[11px]"
                    />
                  )}
                </div>
              </section>
            </>
          )}

          {activeSection === 'shortcuts' && (
            <section className="rounded-xl border surface-card p-5 space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-sky-500" />
                Complete Keyboard Shortcuts
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  ['Open Downloads', 'Ctrl / Cmd + J'],
                  ['Open History', 'Ctrl / Cmd + H'],
                  ['Open Bookmarks Manager', 'Ctrl / Cmd + Shift + O'],
                  ['New Tab', 'Ctrl / Cmd + T'],
                  ['Reopen Closed Tab', 'Ctrl / Cmd + Shift + T'],
                  ['New Private Window', 'Ctrl / Cmd + Shift + N'],
                  ['Close Active Tab', 'Ctrl / Cmd + W'],
                  ['Focus Address / Search Bar', 'Ctrl / Cmd + L'],
                  ['Find in Page', 'Ctrl / Cmd + F'],
                  ['Print Page', 'Ctrl / Cmd + P'],
                  ['Reload Page', 'Ctrl / Cmd + R / F5'],
                  ['Toggle Bookmarks Bar', 'Ctrl / Cmd + Shift + B'],
                  ['Zoom In / Out / Reset', 'Ctrl/Cmd + +, -, 0'],
                  ['Developer Tools', 'F12 / Ctrl+Shift+I'],
                  ['Back / Forward', 'Alt + Left / Right']
                ].map(([action, keys]) => (
                  <div
                    key={action}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-white/[0.04]"
                  >
                    <span className="text-slate-700 dark:text-slate-200">{action}</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-200/70 dark:bg-white/10">
                      {keys}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeSection === 'about' && (
            <>
              <section className="rounded-xl border surface-card p-5 space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Software Updates
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Current version: v{browser.versions.app}
                      {updateState?.lastCheckedAt
                        ? ` · Last checked ${new Date(updateState.lastCheckedAt).toLocaleTimeString()}`
                        : ''}
                    </p>
                  </div>
                  <button
                    disabled={updateState?.status === 'checking' || updateState?.status === 'downloading'}
                    onClick={() => void window.cascade.checkForUpdates(true)}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${updateState?.status === 'checking' ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {updateState?.status === 'checking' ? 'Checking...' : 'Check for Updates'}
                    </span>
                  </button>
                </div>

                {updateState && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.06] space-y-2.5">
                    {updateState.status === 'up-to-date' && (
                      <div className="text-emerald-600 dark:text-emerald-400 font-medium">
                        ✓ Cascade v{updateState.currentVersion} is up to date.
                      </div>
                    )}
                    {updateState.status === 'idle' && (
                      <div className="text-slate-500">
                        Click &ldquo;Check for Updates&rdquo; to check GitHub Releases.
                      </div>
                    )}
                    {updateState.status === 'error' && (
                      <div className="text-rose-500">
                        Update check failed: {updateState.errorMessage}
                      </div>
                    )}
                    {updateState.status === 'downloading' && (
                      <div className="text-sky-600 dark:text-sky-400 font-medium">
                        Downloading Cascade v{updateState.latestVersion}... Check Downloads for live progress.
                      </div>
                    )}
                    {(updateState.status === 'available' || updateState.status === 'ready') && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                            Cascade v{updateState.latestVersion} is{' '}
                            {updateState.status === 'ready' ? 'ready to install' : 'available'}
                          </div>
                          {updateState.assetName && (
                            <span className="font-mono text-[10px] text-slate-400">
                              {updateState.assetName}
                            </span>
                          )}
                        </div>
                        {updateState.releaseNotes && (
                          <div className="max-h-24 overflow-y-auto text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap bg-white/60 dark:bg-black/20 p-2.5 rounded-lg">
                            {updateState.releaseNotes}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {updateState.status === 'ready' ? (
                            <button
                              onClick={() => void window.cascade.installUpdate()}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                            >
                              Install Now
                            </button>
                          ) : (
                            <button
                              onClick={() => void window.cascade.downloadUpdate()}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                            >
                              Download Update
                            </button>
                          )}
                          {updateState.releaseUrl && (
                            <button
                              onClick={() => void window.cascade.createTab(updateState.releaseUrl)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 font-medium"
                            >
                              View on GitHub
                            </button>
                          )}
                          {updateState.latestVersion && updateState.status === 'available' && (
                            <button
                              onClick={() =>
                                void window.cascade.skipUpdateVersion(updateState.latestVersion ?? null)
                              }
                              className="px-3 py-1.5 rounded-lg text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
                            >
                              Skip This Version
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  <ToggleRow
                    title="Automatically Check for Updates"
                    description="Check GitHub Releases quietly on startup and every 6 hours."
                    checked={settings.autoCheckUpdates}
                    onChange={(v) => update({ autoCheckUpdates: v })}
                  />
                  <ToggleRow
                    title="Notify When an Update Is Available"
                    description="Show a desktop notification and top banner when a newer Cascade release is published."
                    checked={settings.notifyOnUpdates}
                    onChange={(v) => update({ notifyOnUpdates: v })}
                  />
                </div>
              </section>

              <section className="rounded-xl border surface-card p-5 space-y-4 text-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Backup, Export &amp; Runtime Info
                </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04]">
                  <div className="text-slate-400">Cascade</div>
                  <div className="font-semibold">v{browser.versions.app}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04]">
                  <div className="text-slate-400">Electron</div>
                  <div className="font-semibold">{browser.versions.electron}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04]">
                  <div className="text-slate-400">Chromium</div>
                  <div className="font-semibold">{browser.versions.chrome}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-white/[0.04]">
                  <div className="text-slate-400">Node.js</div>
                  <div className="font-semibold">{browser.versions.node}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => void handleExportBookmarks()}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 font-medium flex items-center gap-1.5"
                >
                  <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                  <span>Export Bookmarks HTML</span>
                </button>
                <button
                  onClick={() => void handleExportSettings()}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 font-medium flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-sky-500" />
                  <span>Export Settings JSON</span>
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 font-medium flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Import Settings JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={(e) => void handleImportSettings(e)}
                  className="hidden"
                />
                <button
                  onClick={() => {
                    void window.cascade.resetSettings()
                    showNotice('All settings restored to defaults')
                  }}
                  className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 font-semibold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All Settings</span>
                </button>
              </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
