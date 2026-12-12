<div align="center">

<img src="assets/icon.png" alt="Cascade Logo" width="128" height="128" />

# Cascade

### *A lightweight, Apple-inspired browser built for total control over every download.*

[![Latest Release](https://img.shields.io/github/v/release/SenseGamein1/cascade-browser?style=for-the-badge&color=0ea5e9&label=Latest%20Release&cacheSeconds=300)](https://github.com/SenseGamein1/cascade-browser/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/SenseGamein1/cascade-browser/total?style=for-the-badge&color=10b981&label=Downloads&cacheSeconds=300)](https://github.com/SenseGamein1/cascade-browser/releases)
[![Platforms](https://img.shields.io/badge/Platforms-Windows%20%7C%20macOS%20%7C%20Linux-8b5cf6?style=for-the-badge)](https://github.com/SenseGamein1/cascade-browser/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)
[![CI Status](https://img.shields.io/github/actions/workflow/status/SenseGamein1/cascade-browser/ci.yml?style=for-the-badge&label=Build)](https://github.com/SenseGamein1/cascade-browser/actions/workflows/ci.yml)

<br />

<a href="https://github.com/SenseGamein1/cascade-browser/releases/latest">
  <img src="https://img.shields.io/badge/Download%20for%20Windows-.exe%20%2F%20.zip-0284c7?style=for-the-badge&logo=windows&logoColor=white" alt="Download for Windows" />
</a>
&nbsp;
<a href="https://github.com/SenseGamein1/cascade-browser/releases/latest">
  <img src="https://img.shields.io/badge/Download%20for%20macOS-.dmg%20(Apple%20Silicon%20%26%20Intel)-1e293b?style=for-the-badge&logo=apple&logoColor=white" alt="Download for macOS" />
</a>
&nbsp;
<a href="https://github.com/SenseGamein1/cascade-browser/releases/latest">
  <img src="https://img.shields.io/badge/Download%20for%20Linux-.AppImage%20%2F%20.deb-7c3aed?style=for-the-badge&logo=linux&logoColor=white" alt="Download for Linux" />
</a>

<br /><br />

[Visual Showcase](#-visual-showcase) · [Why Cascade?](#-why-cascade) · [Install Guide](#-download--install-no-coding-required) · [Shortcuts](#-keyboard-shortcuts) · [Build from Source](#-build-from-source-for-developers)

</div>

---

## ✨ Visual Showcase

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/browser-newtab.png" alt="Cascade Browser Start Page" />
      <br />
      <strong>Calm Frosted-Glass Browser Shell</strong>
      <br />
      <sub>Minimal top bar, unified omnibox, Tracker Shield, and live Download Pill.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/downloads-studio.png" alt="Cascade Downloads Studio" />
      <br />
      <strong>Downloads Studio (<code>cascade://downloads</code>)</strong>
      <br />
      <sub>Real-time throughput sparkline, global cap, priority queue &amp; category filters.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/speed-limiter-popover.png" alt="Inline Per-File Speed Limiter" />
      <br />
      <strong>Live Per-File Speed Limiter Popover</strong>
      <br />
      <sub>Cap any file (e.g. <code>250 KB/s</code>, <code>5 MB/s</code>, or custom KB/s) live without restarting.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/downloads-studio-light.png" alt="Cascade Frosted Pearl Light Mode" />
      <br />
      <strong>Frosted Pearl Light Mode</strong>
      <br />
      <sub>macOS Sequoia &amp; visionOS-inspired translucency with purposeful color coding.</sub>
    </td>
  </tr>
</table>

---

## 🎯 Why Cascade?

Most minimal browsers strip away download controls—leaving no persistent history, no pause/resume reliability, and no way to keep a large file from saturating your Wi-Fi during a video call. **Cascade** combines a distraction-free, low-RAM browser shell with a built-in **Node HTTP/HTTPS Download Engine** so every file stays under your command.

| Capability | What Cascade Gives You |
| :--- | :--- |
| 🎚️ **Live Per-File Speed Caps** | Throttle individual downloads (`250 KB/s`, `500 KB/s`, `1 MB/s`, `5 MB/s`, or custom KB/s) in real time via token-bucket rate limiting—no restart needed. |
| 🌐 **Global Bandwidth Ceiling** | Cap aggregate download speed across all active files so browsing, gaming, and video calls never lag. |
| ⏸️ **True Pause & HTTP Range Resume** | Pause any transfer cleanly and resume right from the exact byte offset—even across browser restarts. |
| ⚡ **Multi-Segment Acceleration** | Split supported files into 4 or 8 parallel byte-range connections for maximum throughput when uncapped. |
| 🗂️ **Smart Auto-Sorting Folders** | Automatically route files into `Videos`, `Audio`, `Images`, `Documents`, `Archives`, and `Installers` with customizable folder rules. |
| 🔐 **Built-in SHA-256 & MD5 Verifier** | Compute and compare file checksums directly on any completed download card—no terminal tools required. |
| ⏰ **Scheduler & Post-Actions** | Schedule downloads for later, set `High / Normal / Low` queue priorities, and auto-notify or open on completion. |
| 🪶 **Lightweight RAM Footprint** | Auto-suspends inactive tabs after inactivity, blocks ads & trackers natively, and skips crypto/AI/news bloat. |

### Purposeful Color Coding
- **Sapphire / Cyan:** Active downloads & live throughput sparkline
- **Emerald Mint:** Completed files & Tracker Shield
- **Amber Gold:** Paused or speed-throttled downloads
- **Iris Violet:** Archives, software installers & scheduled items
- **Soft Coral:** Video/media files, high-priority badges & error alerts

---

## 📦 Download & Install (No Coding Required)

### 🪟 Windows (Windows 10 / 11)
1. Open the [**Latest Releases**](https://github.com/SenseGamein1/cascade-browser/releases/latest) page.
2. Download **`Cascade-x.x.x-win-x64.exe`** (standard installer) or **`Cascade-x.x.x-win-x64.zip`** (portable).
3. Double-click the `.exe` installer and launch **Cascade** from your Desktop or Start Menu.
> **Note on Windows SmartScreen:** Because Cascade is an independent open-source release without a paid EV certificate, Windows may show *"Windows protected your PC"*. Click **More info** → **Run anyway**.

### 🍎 macOS (Apple Silicon & Intel)
1. Open the [**Latest Releases**](https://github.com/SenseGamein1/cascade-browser/releases/latest) page.
2. Download **`Cascade-x.x.x-mac-arm64.dmg`** (M1/M2/M3/M4) or **`Cascade-x.x.x-mac-x64.dmg`** (Intel).
3. Open the `.dmg` and drag **Cascade** into your **Applications** folder.
> **Note on macOS Gatekeeper:** On first launch, if macOS says the app is from an unidentified developer, **Right-click (Control-click) Cascade.app → Open**, or run `xattr -cr /Applications/Cascade.app` in Terminal.

### 🐧 Linux
1. Open the [**Latest Releases**](https://github.com/SenseGamein1/cascade-browser/releases/latest) page.
2. Download either **`Cascade-x.x.x-linux-x64.AppImage`** (universal) or **`Cascade-x.x.x-linux-x64.deb`** (Ubuntu/Debian).
3. For `.AppImage`: run `chmod +x Cascade-*.AppImage && ./Cascade-*.AppImage`. For `.deb`: run `sudo apt install ./Cascade-*.deb`.

---

## ⌨️ Keyboard Shortcuts

| Action | Windows / Linux | macOS |
| :--- | :--- | :--- |
| **Open Downloads Studio** | `Ctrl + J` | `Cmd + J` |
| **New Tab** | `Ctrl + T` | `Cmd + T` |
| **Close Active Tab** | `Ctrl + W` | `Cmd + W` |
| **Focus Address / Search Bar** | `Ctrl + L` | `Cmd + L` |
| **Reload Page** | `Ctrl + R` / `F5` | `Cmd + R` |
| **Toggle Bookmarks Bar** | `Ctrl + Shift + B` | `Cmd + Shift + B` |
| **Back / Forward** | `Alt + Left` / `Alt + Right` | `Option + Left` / `Option + Right` |

---

## 🛠️ Build from Source (For Developers)

<details>
<summary><strong>Click to expand prerequisites &amp; local build commands</strong></summary>

### Prerequisites
- **Node.js** `20+` (`22 LTS` recommended)
- **npm** `10+`
- **Git**

### Commands
```bash
# 1. Clone the repository
git clone https://github.com/SenseGamein1/cascade-browser.git
cd cascade-browser

# 2. Install dependencies
npm install

# 3. Launch in live development mode
npm run dev

# 4. Run typecheck, linter, unit/integration tests, and production build
npm run typecheck
npm run lint
npm test
npm run build

# 5. Package an installer for your OS
npm run package:win    # Windows .exe + .zip
npm run package:mac    # macOS .dmg
npm run package:linux  # Linux .AppImage + .deb
```

</details>

---

## 🧱 Project Architecture

```text
cascade-browser/
├── assets/                     # App icons (.svg, .png, .ico, .icns)
├── build/                      # electron-builder platform icons
├── docs/screenshots/           # Real UI screenshots for documentation
├── scripts/generate-icons.mjs  # Automated squircle mask & multi-format icon generator
├── src/
│   ├── main/
│   │   ├── index.ts            # Electron window lifecycle, IPC & session interceptors
│   │   ├── tabManager.ts       # WebContentsView lifecycle & auto-tab suspension
│   │   ├── adblocker.ts        # Lightweight domain/pattern tracker blocker
│   │   ├── store.ts            # Atomic JSON persistence (settings, bookmarks, history)
│   │   └── download/
│   │       ├── tokenBucket.ts  # Live-adjustable async token-bucket rate limiter
│   │       └── downloadEngine.ts # Custom HTTP/HTTPS Range, multi-segment & queue engine
│   ├── preload/index.ts        # Context-isolated IPC bridge
│   ├── renderer/src/
│   │   ├── App.tsx             # Shell layout, theme sync & dynamic WebContentsView bounds
│   │   └── components/         # TopBar, MiniHudDrawer, DownloadsStudio, NewTabPage, Settings
│   └── shared/                 # Shared TypeScript models, IPC contracts & formatters
├── tests/                      # Vitest unit & real HTTP server integration tests
└── .github/workflows/          # Automated CI & multi-OS Release workflows
```

## 🗺️ Roadmap

- [x] Custom HTTP/HTTPS download engine with live per-file & global token-bucket throttling
- [x] Multi-segment parallel chunking + HTTP Range pause/resume
- [x] Downloads Studio (`cascade://downloads`), Mini-HUD drawer & live throughput sparkline
- [x] Smart folder auto-sorting, scheduler, priority queue & SHA-256/MD5 checksum verification
- [x] Automatic tab suspension & lightweight ad/tracker blocking
- [ ] Per-site download speed presets & batch link grabber
- [ ] Optional browser-level proxy / SOCKS5 configuration

## 🤝 Contributing & License

Contributions are warmly welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

Released under the [MIT License](LICENSE).
