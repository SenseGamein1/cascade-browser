# Contributing to Cascade

Thank you for your interest in contributing to **Cascade**! We welcome bug reports, UI polish, download-engine improvements, and documentation updates.

## Development Setup

1. **Prerequisites:** Node.js 20+ (22 LTS recommended) and npm 10+.
2. **Clone & Install:**
   ```bash
   git clone https://github.com/SenseGamein1/cascade-browser.git
   cd cascade-browser
   npm install
   ```
3. **Run in Dev Mode:**
   ```bash
   npm run dev
   ```
4. **Verify Before Opening a PR:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Guidelines

- Keep Cascade lightweight: avoid heavy dependencies, telemetry, or non-essential bloat.
- Match the Apple-inspired frosted-glass aesthetic across both **Frosted Pearl (Light)** and **Deep Obsidian (Dark)** themes.
- Add or update Vitest tests under `tests/` for any changes to the download engine, token-bucket throttling, or URL/category helpers.
