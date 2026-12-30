import { normalizeSettings } from '../constants/settings';
import type { AppSettings, EventKind, Schedule } from '../types/schedule';
import {
  VALID_EVENT_KINDS,
  normalizeGroupName,
  reconcileModuleSelectedGroups,
} from './groups';
import { createId } from './id';

export const STORAGE_KEY = 'schedulus_state_v1';
export const FILE_SYNCED_KEY = 'schedulus_file_synced_v1';
export const THEME_STORAGE_KEY = 'schedulus_theme_v1';
export const PORTABLE_FILE_VERSION = 1;

export interface PersistedAppState {
  schedules: Schedule[];
  activeScheduleId: string;
  settings?: AppSettings;
}

export interface PortableDataFile {
  version: 1;
  exportedAt: string;
  activeScheduleId: string;
  schedules: Schedule[];
  settings?: AppSettings;
}

export interface PortableFetchResult {
  connected: boolean;
  exists: boolean;
  filePath: string | null;
  data: PersistedAppState | null;
}

function isValidSchedule(value: unknown): value is Schedule {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<Schedule>;
  return (
    typeof s.id === 'string' &&
    typeof s.name === 'string' &&
    Array.isArray(s.activeDays) &&
    Array.isArray(s.timeSlots) &&
    Array.isArray(s.modules) &&
    Array.isArray(s.events)
  );
}

export function normalizeSchedule(schedule: Schedule): Schedule {
  const events = schedule.events.map((evt) => {
    const normalizedGroup =
      evt.moduleId !== null ? normalizeGroupName(evt.group) : undefined;
    if (normalizedGroup) {
      return { ...evt, group: normalizedGroup };
    }
    if ('group' in evt) {
      const { group: _unused, ...rest } = evt;
      return rest;
    }
    return evt;
  });

  const modules = schedule.modules.map((m) => {
    let rawSelected: Partial<Record<EventKind, string>> | undefined;
    if (m.selectedGroups && typeof m.selectedGroups === 'object') {
      const cleaned: Partial<Record<EventKind, string>> = {};
      for (const [k, v] of Object.entries(m.selectedGroups)) {
        if (!VALID_EVENT_KINDS.has(k as EventKind)) continue;
        const norm = normalizeGroupName(v);
        if (norm) {
          cleaned[k as EventKind] = norm;
        }
      }
      rawSelected = Object.keys(cleaned).length > 0 ? cleaned : undefined;
    }

    const modEvents = events.filter((e) => e.moduleId === m.id);
    const reconciledGroups = reconcileModuleSelectedGroups(
      { ...m, selectedGroups: rawSelected },
      modEvents
    );

    const base = {
      ...m,
      description: typeof m.description === 'string' ? m.description : undefined,
      exams: Array.isArray(m.exams) ? m.exams : [],
    };

    if (reconciledGroups) {
      return { ...base, selectedGroups: reconciledGroups };
    }
    if ('selectedGroups' in base) {
      const { selectedGroups: _unused, ...rest } = base;
      return rest;
    }
    return base;
  });

  return {
    ...schedule,
    modules,
    events,
  };
}

function readLegacyTheme(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function loadAppState(): PersistedAppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    if (!parsed || !Array.isArray(parsed.schedules)) return null;
    const validSchedules = parsed.schedules
      .filter(isValidSchedule)
      .map(normalizeSchedule);
    if (validSchedules.length === 0) return null;

    const hasActive = validSchedules.some((s) => s.id === parsed.activeScheduleId);
    return {
      schedules: validSchedules,
      activeScheduleId: hasActive
        ? (parsed.activeScheduleId as string)
        : validSchedules[0].id,
      settings: normalizeSettings(parsed.settings, readLegacyTheme()),
    };
  } catch {
    return null;
  }
}

export function saveAppState(state: PersistedAppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or storage restriction errors silently
  }
}

/**
 * Non-destructively merges two PersistedAppState objects by schedule id.
 * When both contain the same schedule id, keeps whichever has the newer updatedAt timestamp.
 */
export function mergePersistedStates(
  primary: PersistedAppState,
  secondary: PersistedAppState
): PersistedAppState {
  const byId = new Map<string, Schedule>();

  for (const s of secondary.schedules) {
    if (isValidSchedule(s)) {
      byId.set(s.id, normalizeSchedule(s));
    }
  }

  for (const s of primary.schedules) {
    if (!isValidSchedule(s)) continue;
    const normalized = normalizeSchedule(s);
    const existing = byId.get(s.id);
    if (!existing) {
      byId.set(s.id, normalized);
    } else {
      const primaryTime = Date.parse(normalized.updatedAt || '') || 0;
      const existingTime = Date.parse(existing.updatedAt || '') || 0;
      if (primaryTime >= existingTime) {
        byId.set(s.id, normalized);
      }
    }
  }

  const schedules = Array.from(byId.values());
  const activeScheduleId = schedules.some((s) => s.id === primary.activeScheduleId)
    ? primary.activeScheduleId
    : schedules.some((s) => s.id === secondary.activeScheduleId)
      ? secondary.activeScheduleId
      : schedules[0]?.id ?? '';

  const settings = primary.settings
    ? normalizeSettings(primary.settings)
    : secondary.settings
      ? normalizeSettings(secondary.settings)
      : normalizeSettings(null, readLegacyTheme());

  return { schedules, activeScheduleId, settings };
}

export async function fetchPortableFile(): Promise<PortableFetchResult> {
  try {
    const res = await fetch('/api/data', { cache: 'no-store' });
    if (!res.ok) {
      return { connected: false, exists: false, filePath: null, data: null };
    }
    const payload = (await res.json()) as {
      exists?: boolean;
      filePath?: string;
      data?: Partial<PersistedAppState> | null;
    };

    if (!payload.exists || !payload.data || !Array.isArray(payload.data.schedules)) {
      return {
        connected: true,
        exists: false,
        filePath: payload.filePath ?? null,
        data: null,
      };
    }

    const validSchedules = payload.data.schedules
      .filter(isValidSchedule)
      .map(normalizeSchedule);
    if (validSchedules.length === 0) {
      return {
        connected: true,
        exists: false,
        filePath: payload.filePath ?? null,
        data: null,
      };
    }

    const activeScheduleId = validSchedules.some(
      (s) => s.id === payload.data?.activeScheduleId
    )
      ? (payload.data.activeScheduleId as string)
      : validSchedules[0].id;

    return {
      connected: true,
      exists: true,
      filePath: payload.filePath ?? null,
      data: {
        schedules: validSchedules,
        activeScheduleId,
        settings: normalizeSettings(payload.data.settings, readLegacyTheme()),
      },
    };
  } catch {
    return { connected: false, exists: false, filePath: null, data: null };
  }
}

export async function savePortableFile(
  state: PersistedAppState,
  keepalive = false
): Promise<{ ok: boolean; filePath: string | null }> {
  try {
    const body: PortableDataFile = {
      version: PORTABLE_FILE_VERSION,
      exportedAt: new Date().toISOString(),
      activeScheduleId: state.activeScheduleId,
      schedules: state.schedules,
      settings: state.settings,
    };
    const res = await fetch('/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive,
    });
    if (!res.ok) return { ok: false, filePath: null };
    const json = (await res.json()) as { ok?: boolean; filePath?: string };
    return { ok: Boolean(json.ok), filePath: json.filePath ?? null };
  } catch {
    return { ok: false, filePath: null };
  }
}

export function exportScheduleJson(schedule: Schedule): void {
  const blob = new Blob([JSON.stringify(schedule, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const slug = schedule.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  anchor.href = url;
  anchor.download = `${slug || 'schedule'}.schedulus.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function exportWorkspaceJson(state: PersistedAppState): void {
  const payload: PortableDataFile = {
    version: PORTABLE_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    activeScheduleId: state.activeScheduleId,
    schedules: state.schedules,
    settings: state.settings,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'schedulus-data.json';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function parseImportedSchedule(raw: string): Schedule {
  const parsed = JSON.parse(raw) as unknown;
  if (!isValidSchedule(parsed)) {
    throw new Error('Invalid schedule file format.');
  }
  const now = new Date().toISOString();
  return normalizeSchedule({
    ...parsed,
    id: createId('sched'),
    name: `${parsed.name} (Imported)`,
    createdAt: now,
    updatedAt: now,
  });
}

export function parseImportedData(
  raw: string
):
  | { kind: 'workspace'; state: PersistedAppState }
  | { kind: 'single'; schedule: Schedule } {
  const parsed = JSON.parse(raw) as unknown;
  if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as Partial<PersistedAppState>).schedules)
  ) {
    const obj = parsed as Partial<PersistedAppState>;
    const valid = (obj.schedules ?? [])
      .filter(isValidSchedule)
      .map(normalizeSchedule);
    if (valid.length === 0) {
      throw new Error('No valid schedules found in workspace file.');
    }
    const activeScheduleId = valid.some((s) => s.id === obj.activeScheduleId)
      ? (obj.activeScheduleId as string)
      : valid[0].id;
    return {
      kind: 'workspace',
      state: {
        schedules: valid,
        activeScheduleId,
        settings: obj.settings ? normalizeSettings(obj.settings) : undefined,
      },
    };
  }

  return {
    kind: 'single',
    schedule: parseImportedSchedule(raw),
  };
}
