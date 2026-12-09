import type { Schedule } from '../types/schedule';
import { createId } from './id';

export const STORAGE_KEY = 'schedulus_state_v1';
export const THEME_STORAGE_KEY = 'schedulus_theme_v1';

export interface PersistedAppState {
  schedules: Schedule[];
  activeScheduleId: string;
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

function normalizeSchedule(schedule: Schedule): Schedule {
  return {
    ...schedule,
    modules: schedule.modules.map((m) => ({
      ...m,
      exams: Array.isArray(m.exams) ? m.exams : [],
    })),
  };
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
      activeScheduleId: hasActive ? (parsed.activeScheduleId as string) : validSchedules[0].id,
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
