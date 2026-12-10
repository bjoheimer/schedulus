# Schedulus

A fast, local-first, minimal semester schedule planner for school and university timetables.

## Features
- **Multiple Saved Schedules**: Create, duplicate, switch, backup (`.json`), and manage multiple semester schedules stored locally in `localStorage`.
- **Configurable University Time Slots**: Initialize each schedule with built-in presets (90-min c.t., 60-min hourly, 75-min US blocks, 45-min school periods), an auto-generator, or custom slots.
- **Single-Click Quick-Place & Drag-and-Drop**: Select any module and drop lectures, exercises, tutorials, labs, or seminars into time slots with a single click—or drag modules and events directly onto the grid.
- **Manual / Custom-Time Events**: Add events at arbitrary start/end times outside regular university slots.
- **Color-Coded Toggleable Modules**: Group sessions under modules with distinct colors and toggle each module on or off with a checkbox.
- **Overlap Detection & Highlighting**: Automatically splits colliding events side-by-side, highlights them with a conflict badge and stripe pattern, and lists overlaps in the header popover.
- **Schedule Optimizer / Conflict Resolver**: Uses an exact Branch-and-Bound solver to pick the maximum conflict-free set of modules (maximizing module count or ECTS credits), supports pinning mandatory modules, and shows exact conflict reasons for excluded modules.
- **Exam Dates & Calendar Overview**: Add one or more exam dates per module (Midterm, Final, Oral, Retake), switch between **Timetable** and **Exams** via the header slide switch, and view a monthly exam calendar + chronological prep timeline showing exact preparation days between exams for active modules.
- **Portable File Storage (`schedulus-data.json`)**: Automatically syncs all schedules to `schedulus-data.json` on disk (while preserving and migrating existing `localStorage` schedules) so you can copy your schedules via USB or file transfer, plus manual workspace export/import.
- **Portable Single-File Executable**: Build a standalone executable (`release/schedulus`) with embedded frontend + local server that requires no Node installation on colleagues' machines.
- **Vector PDF & Calendar (`.ics`) Export**: Export a crisp A4 or US Letter landscape PDF (Timetable or Exam Overview) or download a standard `.ics` file (with semester date range, single-day & multi-day holiday exclusions, and active exam dates) for Apple, Google, Outlook, or Thunderbird.
- **Regional & Academic Settings**: Switch between European (`DD.MM.YYYY`, 24h, Monday, A4, ECTS) and American (`MM/DD/YYYY`, 12h, Sunday, US Letter, Credits) presets or customize date/time formats, week start, credit label, PDF paper size, Light/Dark/System theme, and exam preparation thresholds.

## Development

```bash
npm install
npm run dev
```

## Scripts
- `npm run dev` — Start local development server (with `schedulus-data.json` file persistence)
- `npm run typecheck` — Run TypeScript type checking
- `npm run test` — Run unit tests (Vitest)
- `npm run build` — Build production bundle
- `npm run build:exe` — Build standalone portable executable in `release/`

---
[MIT License](./LICENSE) • [Impressum](./IMPRESSUM.md)
