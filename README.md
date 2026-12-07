# MangoStep

Local-first time tracker and personal workspace on a Markdown vault. Electron + React.

![MangoStep](docs/screenshots/overview.png)

## Features

- **Time tracking** — timer with quick start, manual entries, daily/weekly/monthly summaries
- **Tasks & projects** — board, quick add, deadlines, tags
- **Calendar** — month/week views, events, iCal sync
- **Habits & goals** — streaks, daily goals
- **Notes** — Markdown notes with graph view
- **Sections** — personal collections (books, films, places…) with covers, statuses, templates
- **Pomodoro** — focus timer with cycles
- **Reports** — charts and exports
- **GitHub backup** — optional auto-backup of the vault to a private repo
- **Themes** — light/dark

All data lives in a local Markdown folder (vault). No account required.

## Install

### macOS (Apple Silicon)

1. Download `MangoStep-<version>-arm64.dmg` from [Releases](../../releases)
2. Open the DMG and drag **MangoStep** to Applications
3. First launch: right-click → Open (unsigned build), or run:
   ```bash
   xattr -cr /Applications/MangoStep.app
   ```

### Windows

1. Download `MangoStep-<version>-x64.exe` (NSIS installer) or `MangoStep-<version>-x64.exe` portable from [Releases](../../releases)
2. Run the installer and follow the wizard, or run the portable build directly

### Linux

1. Download from [Releases](../../releases):
   - `MangoStep-<version>-x64.AppImage` — `chmod +x MangoStep-*.AppImage && ./MangoStep-*.AppImage`
   - `MangoStep-<version>-amd64.deb` — `sudo dpkg -i MangoStep-*.deb`

## Build from source

Requires [Node.js](https://nodejs.org) 20+ and npm.

```bash
git clone https://github.com/STAMBOLIDI-CERTIFIED/MangoStep.git
cd MangoStep
npm install

# development
npm run dev

# production build (current platform)
npm run build
npm run dist:mac    # macOS
npm run dist:dir    # unpacked .app without installer

# checks
npm run typecheck
npm run smoke       # headless main-process smoke
npm run smoke:ui    # renderer UI smoke
```

Cross-platform targets are configured in `electron-builder.yml` (macOS arm64, Windows x64, Linux x64). To build Windows/Linux artifacts run `npx electron-builder --win` / `--linux` on the corresponding OS (or CI).

## Data location

The vault is a plain Markdown folder you choose on first launch. Everything (tasks, notes, sections, time entries) is stored as readable files you can sync, back up, or edit in any editor.

## License

MIT — see [LICENSE](LICENSE).
