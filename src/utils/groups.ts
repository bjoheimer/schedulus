import { EVENT_KINDS } from '../constants/colors';
import type {
  EventKind,
  ModuleItem,
  Schedule,
  ScheduleEvent,
} from '../types/schedule';

export const VALID_EVENT_KINDS = new Set<EventKind>(
  EVENT_KINDS.map((k) => k.id)
);

/**
 * Trims a group label and returns undefined if empty/whitespace.
 */
export function normalizeGroupName(group?: string | null): string | undefined {
  if (typeof group !== 'string') return undefined;
  const trimmed = group.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Collects distinct normalized group names in first-seen order per EventKind
 * for a given module.
 */
export function getModuleGroupsByKind(
  events: ScheduleEvent[],
  moduleId: string
): Partial<Record<EventKind, string[]>> {
  const result: Partial<Record<EventKind, string[]>> = {};
  const seenByKind = new Map<EventKind, Set<string>>();

  for (const evt of events) {
    if (evt.moduleId !== moduleId) continue;
    const grp = normalizeGroupName(evt.group);
    if (!grp) continue;

    let seen = seenByKind.get(evt.kind);
    if (!seen) {
      seen = new Set<string>();
      seenByKind.set(evt.kind, seen);
      result[evt.kind] = [];
    }
    if (!seen.has(grp)) {
      seen.add(grp);
      result[evt.kind]!.push(grp);
    }
  }

  return result;
}

/**
 * Resolves the active group per grouped EventKind for a module.
 * Falls back to the first available group if the stored selection is missing or stale.
 */
export function getEffectiveSelectedGroups(
  mod: ModuleItem,
  events: ScheduleEvent[]
): Partial<Record<EventKind, string>> {
  const groupsByKind = getModuleGroupsByKind(events, mod.id);
  const effective: Partial<Record<EventKind, string>> = {};

  for (const kind of Object.keys(groupsByKind) as EventKind[]) {
    const groups = groupsByKind[kind];
    if (!groups || groups.length === 0) continue;
    const stored = normalizeGroupName(mod.selectedGroups?.[kind]);
    effective[kind] = stored && groups.includes(stored) ? stored : groups[0];
  }

  return effective;
}

/**
 * Returns true if an event belonging to a module is active under that module's
 * effective group selections (fixed events are always active).
 */
export function isEventActiveForModule(
  evt: ScheduleEvent,
  effectiveSelectedGroups: Partial<Record<EventKind, string>>
): boolean {
  const grp = normalizeGroupName(evt.group);
  if (!grp) return true;
  return grp === effectiveSelectedGroups[evt.kind];
}

/**
 * Returns all currently visible events across a schedule:
 * standalone events plus active events (fixed + active group per category) of visible modules.
 */
export function getVisibleEvents(schedule: Schedule): ScheduleEvent[] {
  const moduleMap = new Map(schedule.modules.map((m) => [m.id, m]));
  const effectiveByModule = new Map<string, Partial<Record<EventKind, string>>>();

  for (const mod of schedule.modules) {
    if (mod.visible) {
      effectiveByModule.set(
        mod.id,
        getEffectiveSelectedGroups(mod, schedule.events)
      );
    }
  }

  return schedule.events.filter((evt) => {
    if (evt.moduleId === null) return true;
    const mod = moduleMap.get(evt.moduleId);
    if (!mod || !mod.visible) return false;
    const effective = effectiveByModule.get(mod.id) ?? {};
    return isEventActiveForModule(evt, effective);
  });
}

/**
 * Suggests the next unused group label.
 * Uses numeric style ("Group 1", "Group 2", ...) if existing groups use numbers,
 * otherwise alphabetic style ("Group A" .. "Group Z").
 */
export function suggestNextGroupName(existingGroups: string[]): string {
  const existingSet = new Set(
    existingGroups.map((g) => g.trim()).filter(Boolean)
  );

  const usesNumbers = existingGroups.some((g) =>
    /^(?:group|grp|g)?\s*\d+$/i.test(g.trim())
  );

  if (usesNumbers) {
    for (let n = 1; n <= 999; n++) {
      const candidate = `Group ${n}`;
      if (!existingSet.has(candidate)) return candidate;
    }
  } else {
    for (let i = 0; i < 26; i++) {
      const candidate = `Group ${String.fromCharCode(65 + i)}`;
      if (!existingSet.has(candidate)) return candidate;
    }
    for (let n = 27; n <= 999; n++) {
      const candidate = `Group ${n}`;
      if (!existingSet.has(candidate)) return candidate;
    }
  }

  return `Group ${existingGroups.length + 1}`;
}

/**
 * Cleans a module's selectedGroups against its current events, keeping only
 * EventKinds that have grouped sessions and falling back to the first available
 * group when a stored selection no longer exists.
 * Returns undefined if the module has no grouped categories.
 */
export function reconcileModuleSelectedGroups(
  mod: ModuleItem,
  moduleEvents: ScheduleEvent[]
): Partial<Record<EventKind, string>> | undefined {
  const groupsByKind = getModuleGroupsByKind(moduleEvents, mod.id);
  const kinds = Object.keys(groupsByKind) as EventKind[];
  if (kinds.length === 0) return undefined;

  const next: Partial<Record<EventKind, string>> = {};
  for (const kind of kinds) {
    const groups = groupsByKind[kind];
    if (!groups || groups.length === 0) continue;
    const stored = normalizeGroupName(mod.selectedGroups?.[kind]);
    next[kind] = stored && groups.includes(stored) ? stored : groups[0];
  }

  return Object.keys(next).length > 0 ? next : undefined;
}
