import React from 'react'
import { FolderOpen, Gauge, Moon, Shield, Sun, Monitor, Zap } from 'lucide-react'
import type {
  BrowserSettings,
  FileCategory,
  PostAction,
  SearchEngine,
  ThemeMode
} from '../../../shared/types'

interface SettingsViewProps {
  settings: BrowserSettings
}

const CATEGORY_LABELS: Array<{ key: FileCategory; label: string }> = [
  { key: 'videos', label: 'Videos' },
  { key: 'audio', label: 'Audio' },
  { key: 'images', label: 'Images' },
  { key: 'documents', label: 'Documents' },
  { key: 'archives', label: 'Archives' },
  { key: 'installers', label: 'Installers & Apps' },
  { key: 'other', label: 'Other Files' }
]

export const SettingsView: React.FC<SettingsViewProps> = ({ settings }) => {
  const handleChooseFolder = async (): Promise<void> => {
    const picked = await window.cascade.chooseDirectory(settings.folderRules.baseDir)
    if (picked) {
      await window.cascade.updateSettings({
        folderRules: { ...settings.folderRules, baseDir: picked }
      })
    }
  }

  return (
    <div className="h-full overflow-y-auto cascade-ambient-bg px-6 py-7">
      <div className="max-w-3xl mx-auto space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Cascade Settings</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure appearance, memory optimization, download acceleration, and smart folder rules.
          </p>
        </div>

        {/* Appearance */}
        <section className="glass-panel rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Appearance</h2>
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
                  onClick={() => void window.cascade.updateSettings({ theme: id as ThemeMode })}
                  className={`p-3 rounded-2xl flex items-center gap-2 text-xs font-medium transition ${
                    active
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'bg-slate-900/5 dark:bg-white/5 hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Lightweight Browsing & RAM */}
        <section className="glass-panel rounded-3xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-500" />
            Lightweight Browsing &amp; Memory
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Search Engine
              </label>
              <select
                value={settings.searchEngine}
                onChange={(e) =>
                  void window.cascade.updateSettings({
                    searchEngine: e.target.value as SearchEngine
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
              >
                <option value="duckduckgo">DuckDuckGo</option>
                <option value="google">Google</option>
                <option value="brave">Brave Search</option>
                <option value="bing">Bing</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Auto-Suspend Inactive Tabs
              </label>
              <select
                value={settings.tabSuspendMinutes}
                onChange={(e) =>
                  void window.cascade.updateSettings({
                    tabSuspendMinutes: Number(e.target.value)
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
              >
                <option value={5}>After 5 minutes</option>
                <option value={10}>After 10 minutes</option>
                <option value={30}>After 30 minutes</option>
                <option value={0}>Never</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <Shield className="w-4 h-4 text-emerald-500" />
              <span>Built-in Lightweight Ad &amp; Tracker Shield</span>
            </div>
            <button
              onClick={() =>
                void window.cascade.updateSettings({ adBlockEnabled: !settings.adBlockEnabled })
              }
              className={`px-3 py-1.5 rounded-xl font-semibold transition ${
                settings.adBlockEnabled
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-900/10 dark:bg-white/10 text-slate-500'
              }`}
            >
              {settings.adBlockEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </section>

        {/* Download Engine Defaults */}
        <section className="glass-panel rounded-3xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Gauge className="w-4 h-4 text-sky-500" />
            Download Engine Defaults
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Max Concurrent Downloads
              </label>
              <select
                value={settings.maxConcurrentDownloads}
                onChange={(e) =>
                  void window.cascade.updateSettings({
                    maxConcurrentDownloads: Number(e.target.value)
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} parallel files
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Segment Threads
              </label>
              <select
                value={settings.defaultSegments}
                onChange={(e) =>
                  void window.cascade.updateSettings({
                    defaultSegments: Number(e.target.value)
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
              >
                <option value={1}>1 stream (Single)</option>
                <option value={4}>4 segments (Balanced)</option>
                <option value={8}>8 segments (Max Speed)</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Post-Action
              </label>
              <select
                value={settings.defaultPostAction}
                onChange={(e) =>
                  void window.cascade.updateSettings({
                    defaultPostAction: e.target.value as PostAction
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 ring-1 ring-slate-900/10 dark:ring-white/10 outline-none"
              >
                <option value="notify">Desktop Notification</option>
                <option value="open">Open File</option>
                <option value="show_in_folder">Show in Folder</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>
        </section>

        {/* Smart Auto-Sorting Folder Rules */}
        <section className="glass-panel rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Smart Auto-Sorting Folder Rules
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Automatically organize incoming downloads into clean category subfolders.
              </p>
            </div>
            <button
              onClick={() =>
                void window.cascade.updateSettings({
                  folderRules: {
                    ...settings.folderRules,
                    enabled: !settings.folderRules.enabled
                  }
                })
              }
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                settings.folderRules.enabled
                  ? 'bg-sky-500 text-white'
                  : 'bg-slate-900/10 dark:bg-white/10 text-slate-500'
              }`}
            >
              {settings.folderRules.enabled ? 'Auto-Sort ON' : 'Auto-Sort OFF'}
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <input
              readOnly
              value={settings.folderRules.baseDir}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.05] font-mono text-[11px] text-slate-700 dark:text-slate-200 outline-none"
            />
            <button
              onClick={() => void handleChooseFolder()}
              className="px-3 py-2 rounded-xl bg-slate-900/5 dark:bg-white/10 hover:bg-slate-900/10 dark:hover:bg-white/15 font-medium flex items-center gap-1.5 text-slate-700 dark:text-slate-200"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Change Folder</span>
            </button>
          </div>

          {settings.folderRules.enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {CATEGORY_LABELS.map(({ key, label }) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 bg-slate-900/[0.03] dark:bg-white/[0.04] rounded-xl px-3 py-2"
                >
                  <span className="text-slate-600 dark:text-slate-300 font-medium">{label}</span>
                  <input
                    type="text"
                    value={settings.folderRules.subfolders[key]}
                    onChange={(e) =>
                      void window.cascade.updateSettings({
                        folderRules: {
                          ...settings.folderRules,
                          subfolders: {
                            ...settings.folderRules.subfolders,
                            [key]: e.target.value
                          }
                        }
                      })
                    }
                    className="w-32 px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-900/70 text-right font-mono text-[11px] outline-none ring-1 ring-slate-900/10 dark:ring-white/10"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
