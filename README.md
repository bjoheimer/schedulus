# Schedulus

[![CI](https://github.com/bjoheimer/schedulus/actions/workflows/ci.yml/badge.svg)](https://github.com/bjoheimer/schedulus/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/bjoheimer/schedulus?display_name=tag)](https://github.com/bjoheimer/schedulus/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

A fast, local-first semester schedule planner for school and university students—combining weekly timetable planning, conflict optimization, exam preparation tracking, portable file storage, PDF export, and iCalendar (`.ics`) export in one lightweight app.

- **Live Web App:** [bjoheimer.github.io/schedulus](https://bjoheimer.github.io/schedulus/) *(works offline in your browser with zero account)*
- **Desktop Downloads:** [GitHub Releases](https://github.com/bjoheimer/schedulus/releases/latest) *(standalone portable executables for Windows, macOS, and Linux)*

---

## Key Features

### Weekly Timetable & Modules
- **Multiple Saved Schedules**: Create, duplicate, switch, and manage separate semester schedules.
- **Configurable University Time Slots**: Start each schedule with built-in presets (90-min *c.t.*, 60-min hourly, 75-min US blocks, 45-min school periods), an auto-generator, or custom time slots.
- **1-Click Quick-Place & Drag-and-Drop**: Select a module to enter Quick-Place mode and drop lectures, exercises, tutorials, labs, or seminars into time slots with a single click—or drag modules and events directly onto the grid.
- **Arbitrary Non-Slot Events**: Add manual custom-time events anywhere on the continuous proportional time axis.
- **Toggleable Color-Coded Modules & Descriptions**: Group sessions under modules, store course contents and exam formalities in module notes, and toggle modules on/off with checkboxes to compare plans.
- **Alternative Course Groups (incl. Multi-Slot Groups)**: Define selectable alternatives within any category (e.g., *Lecture*, *Exercise*, *Tutorial*, *Lab*) with one or multiple weekly time slots per group. Switch active groups in 1 click from the sidebar or Quick-Place bar while seeing unselected alternatives as subtle ghost overlays.

### Conflict Detection & Schedule Optimizer
- **Live Overlap Highlighting**: Colliding visible events split side-by-side with rose rings, diagonal stripes, and an overlap inspector in the header.
- **Exact Group-Aware Conflict Resolver / Optimizer**: Uses a unit-level bitmask Branch-and-Bound solver to find the largest conflict-free combination of modules and alternative groups (maximizing module count or credits/ECTS), ensuring exactly one group is chosen per grouped category, with mandatory module pinning, standalone-event avoidance, tied alternatives, and conflict explanations.

### Exam Calendar & Preparation Time
- **Exam Dates per Module**: Attach one or more exam dates (`Midterm`, `Final Exam`, `Oral Exam`, `Retake`) with optional start time, duration, and room.
- **Slide-Switch Exam Overview**: Toggle between **Timetable** and **Exams** to view a monthly exam calendar and chronological **Prep Timeline** showing exact full preparation days between consecutive exams for all active modules.

### Portability, Exports & Regional Settings
- **Zero-Cloud Portable Storage (`schedulus-data.json`)**: Automatically syncs schedules and settings to `schedulus-data.json` beside the executable (with automatic `.backup.json` snapshots and `localStorage` fallback), making USB or file transfer effortless.
- **Vector PDF Export**: Export clean **A4** or **US Letter** landscape PDFs for both your weekly timetable and exam preparation timeline.
- **Calendar (`.ics`) Export**: Generate standard RFC 5545 `.ics` files for Apple Calendar, Google Calendar, Outlook, and Thunderbird—complete with semester start/end dates, **single-day & multi-day holiday exclusions**, and active exam events.
- **Regional & Academic Settings**: One-click **European** (`DD.MM.YYYY`, 24h, Monday, A4, ECTS) and **American (US)** (`MM/DD/YYYY`, 12h, Sunday, US Letter, Credits) presets, plus Light / Dark / System theme and customizable exam prep thresholds.

---

## Using Schedulus (No Coding Required)

### Option 1: Use Directly in Your Browser
Open [bjoheimer.github.io/schedulus](https://bjoheimer.github.io/schedulus/). Your schedules are stored locally in your browser and can be exported/imported anytime via the schedule menu (`Export All (schedulus-data.json)` / `Import / Merge File (.json)`).

### Option 2: Download the Standalone Portable Executable
Download the archive for your operating system from the [Releases page](https://github.com/bjoheimer/schedulus/releases/latest):

- **Windows (`schedulus-windows-x64.zip`)**:
  1. Extract the `.zip` archive to any folder (or USB drive).
  2. Double-click `schedulus.exe`.
  3. *Note:* Because the binary is unsigned, Windows SmartScreen may show a prompt on first launch—click **More info → Run anyway**.
- **macOS (`schedulus-macos-arm64.tar.gz`)**:
  1. Extract the archive and open Terminal in that folder.
  2. Run `chmod +x ./schedulus && ./schedulus` (if blocked by Gatekeeper on first run, run `xattr -d com.apple.quarantine ./schedulus` or Right-click → **Open**).
- **Linux (`schedulus-linux-x64.tar.gz`)**:
  1. Extract the archive and open a terminal in that folder.
  2. Run `chmod +x ./schedulus && ./schedulus`.

When launched, the executable starts a local server (`http://127.0.0.1:5173`), opens your browser, and saves all schedules to `schedulus-data.json` in the same folder.

---

## Development Setup

### Prerequisites
- [Node.js](https://nodejs.org/) **v24+** (required for Single Executable Application packaging via `build:exe`) and `npm`

### Local Setup
```bash
git clone https://github.com/bjoheimer/schedulus.git
cd schedulus
npm install
npm run dev
```

In development mode, `vite.config.ts` mounts `/api/data` backed by [server/fileStore.mjs](server/fileStore.mjs), persisting changes locally to `schedulus-data.json`.

### Available Scripts
| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with local `schedulus-data.json` persistence |
| `npm run typecheck` | Run strict TypeScript checking (`tsc --noEmit`) |
| `npm run test` | Run all Vitest unit tests |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run build` | Typecheck and build static production bundle in `dist/` |
| `npm run preview` | Preview the production bundle locally |
| `npm run build:exe` | Build `dist/` and package a standalone executable in `release/` |

---

## Architecture & Tech Stack
- **Frontend**: React 19, TypeScript (strict), Vite 7, Tailwind CSS v4, Lucide icons
- **Exports**: `jspdf` (vector A4/Letter PDF generation) and a custom zero-dependency RFC 5545 `.ics` generator
- **Algorithms**: Exact Branch-and-Bound Maximum Independent Set optimizer (`src/utils/optimizer.ts`) and sweep-line overlap column layout (`src/utils/overlap.ts`)
- **Testing**: Vitest unit test suite covering time math, overlap layout, exam prep intervals, optimizer correctness, `.ics` generation, PDF generation, and storage merging
- **Packaging**: Node.js Single Executable Applications (SEA) + `postject` (`scripts/build-portable.mjs`)

---

## Publishing a Release (Maintainers)

1. **One-time GitHub Pages setup**: In your repository on GitHub, go to **Settings → Pages** and set **Source** to **GitHub Actions**. Every push to `main` will then automatically deploy the live web app.
2. **Cut a cross-platform release**: Tag a version and push the tag—GitHub Actions will build, smoke-test, and attach Windows, macOS, and Linux archives automatically:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

---

## Roadmap (`v1.2`)
- **Bi-Weekly (A/B Week) Sessions**: Alternating-week support for labs and tutorials in overlap detection, timetable display, and `.ics` export.

*Completed in `v1.1.0`: Alternative course groups (including multi-slot groups per week) & group-aware schedule optimizer.*

## License & Legal
[MIT License](./LICENSE) © 2026 bjoheimer • [Impressum](./IMPRESSUM.md)
