import type {
  DayOfWeek,
  EventKind,
  ModuleItem,
  Schedule,
  ScheduleEvent,
} from '../types/schedule';
import { getEffectiveSelectedGroups, normalizeGroupName } from './groups';
import { eventsOverlap } from './overlap';

export type OptimizerGoal = 'most-modules' | 'most-credits';
export type OptimizerScope = 'all' | 'active-only';

export interface OptimizerOptions {
  goal: OptimizerGoal;
  scope: OptimizerScope;
  pinnedModuleIds: string[];
  respectStandaloneEvents: boolean;
  maxAlternatives?: number;
}

export interface ModuleConflictDetail {
  otherModuleId: string | null;
  otherName: string;
  day: DayOfWeek;
  startMinutes: number;
  endMinutes: number;
  kind?: EventKind;
  group?: string;
}

export interface OptimizerSolution {
  includedModuleIds: string[];
  excludedModuleIds: string[];
  selectedGroupsByModule: Record<string, Partial<Record<EventKind, string>>>;
  moduleCount: number;
  totalCredits: number;
  examSameDayCollisions: number;
  keptCurrentlyVisible: number;
  keptGroupChoices: number;
}

export interface OptimizerResult {
  solutions: OptimizerSolution[];
  pinnedConflictWarning: string | null;
  selfConflictingModuleIds: string[];
  standaloneConflictingModuleIds: string[];
  conflictReasonsByModule: Record<string, ModuleConflictDetail[]>;
}

const MAX_BRANCH_NODES = 200_000;

interface AtomicUnit {
  id: number;
  moduleId: string;
  kind: EventKind | 'fixed';
  group?: string;
  events: ScheduleEvent[];
  selfOverlap: boolean;
  standaloneOverlap: boolean;
  isCurrentGroup: boolean;
  conflictMask: bigint;
  externalConflictCount: number;
}

interface GroupCategory {
  kind: EventKind;
  optionUnitIds: number[];
}

interface ModuleSpec {
  module: ModuleItem;
  fixedUnitId: number | null;
  categories: GroupCategory[];
  allUnitMask: bigint;
  currentGroups: Partial<Record<EventKind, string>>;
  primaryWeight: number;
  secondaryWeight: number;
  externalDegree: number;
  estimatedCombos: number;
}

function countSameDayExamCollisions(modules: ModuleItem[]): number {
  const counts = new Map<string, number>();
  for (const mod of modules) {
    for (const ex of mod.exams ?? []) {
      if (!ex.date) continue;
      counts.set(ex.date, (counts.get(ex.date) ?? 0) + 1);
    }
  }
  let collisions = 0;
  for (const c of counts.values()) {
    if (c > 1) collisions += c - 1;
  }
  return collisions;
}

function eventsListsOverlap(
  aList: ScheduleEvent[],
  bList: ScheduleEvent[]
): {
  day: DayOfWeek;
  startMinutes: number;
  endMinutes: number;
} | null {
  for (const a of aList) {
    for (const b of bList) {
      if (eventsOverlap(a, b)) {
        return {
          day: a.day,
          startMinutes: Math.max(a.startMinutes, b.startMinutes),
          endMinutes: Math.min(a.endMinutes, b.endMinutes),
        };
      }
    }
  }
  return null;
}

function hasInternalSelfOverlap(events: ScheduleEvent[]): boolean {
  for (let i = 0; i < events.length; i++) {
    for (let j = i + 1; j < events.length; j++) {
      if (eventsOverlap(events[i], events[j])) {
        return true;
      }
    }
  }
  return false;
}

function buildCanonicalGroupKey(
  groups: Partial<Record<EventKind, string>> | undefined
): string {
  if (!groups) return '';
  return (Object.keys(groups) as EventKind[])
    .sort()
    .map((k) => `${k}=${groups[k] ?? ''}`)
    .join(';');
}

/**
 * Exact unit-level bitmask Branch-and-Bound optimizer that picks the largest
 * conflict-free set of modules (by count or credits), automatically choosing
 * one alternative group for every grouped category in each included module.
 */
export function optimizeSchedule(
  schedule: Schedule,
  options: OptimizerOptions
): OptimizerResult {
  const maxAlternatives = options.maxAlternatives ?? 5;
  const candidateModules =
    options.scope === 'active-only'
      ? schedule.modules.filter((m) => m.visible)
      : [...schedule.modules];

  const candidateIds = new Set(candidateModules.map((m) => m.id));
  const moduleById = new Map(candidateModules.map((m) => [m.id, m]));

  // Partition events by module and collect standalone events
  const eventsByModule = new Map<string, ScheduleEvent[]>();
  for (const m of candidateModules) {
    eventsByModule.set(m.id, []);
  }
  const standaloneEvents: ScheduleEvent[] = [];

  for (const evt of schedule.events) {
    if (evt.moduleId === null) {
      standaloneEvents.push(evt);
    } else if (candidateIds.has(evt.moduleId)) {
      eventsByModule.get(evt.moduleId)!.push(evt);
    }
  }

  // Build atomic units: one optional fixed unit per module + one unit per (module, kind, group)
  const units: AtomicUnit[] = [];
  const rawSpecsByModule = new Map<string, ModuleSpec>();
  const conflictReasonsByModule: Record<string, ModuleConflictDetail[]> = {};

  for (const mod of candidateModules) {
    conflictReasonsByModule[mod.id] = [];
    const evts = eventsByModule.get(mod.id) ?? [];
    const currentGroups = getEffectiveSelectedGroups(mod, evts);

    const fixedEvents: ScheduleEvent[] = [];
    const groupedMap = new Map<EventKind, Map<string, ScheduleEvent[]>>();

    for (const evt of evts) {
      const grp = normalizeGroupName(evt.group);
      if (!grp) {
        fixedEvents.push(evt);
      } else {
        let byGroup = groupedMap.get(evt.kind);
        if (!byGroup) {
          byGroup = new Map<string, ScheduleEvent[]>();
          groupedMap.set(evt.kind, byGroup);
        }
        const list = byGroup.get(grp);
        if (list) {
          list.push(evt);
        } else {
          byGroup.set(grp, [evt]);
        }
      }
    }

    let fixedUnitId: number | null = null;
    if (fixedEvents.length > 0) {
      const id = units.length;
      const selfOverlap = hasInternalSelfOverlap(fixedEvents);
      const standaloneOverlap =
        options.respectStandaloneEvents &&
        Boolean(eventsListsOverlap(fixedEvents, standaloneEvents));
      units.push({
        id,
        moduleId: mod.id,
        kind: 'fixed',
        events: fixedEvents,
        selfOverlap,
        standaloneOverlap,
        isCurrentGroup: true,
        conflictMask: 0n,
        externalConflictCount: 0,
      });
      fixedUnitId = id;
    }

    const categories: GroupCategory[] = [];
    let estimatedCombos = 1;
    for (const [kind, byGroup] of groupedMap.entries()) {
      const optionUnitIds: number[] = [];
      for (const [groupName, groupEvents] of byGroup.entries()) {
        const id = units.length;
        const selfOverlap = hasInternalSelfOverlap(groupEvents);
        const standaloneOverlap =
          options.respectStandaloneEvents &&
          Boolean(eventsListsOverlap(groupEvents, standaloneEvents));
        units.push({
          id,
          moduleId: mod.id,
          kind,
          group: groupName,
          events: groupEvents,
          selfOverlap,
          standaloneOverlap,
          isCurrentGroup: currentGroups[kind] === groupName,
          conflictMask: 0n,
          externalConflictCount: 0,
        });
        optionUnitIds.push(id);
      }
      if (optionUnitIds.length > 0) {
        categories.push({ kind, optionUnitIds });
        estimatedCombos *= optionUnitIds.length;
      }
    }

    let allUnitMask = 0n;
    if (fixedUnitId !== null) allUnitMask |= 1n << BigInt(fixedUnitId);
    for (const cat of categories) {
      for (const uId of cat.optionUnitIds) {
        allUnitMask |= 1n << BigInt(uId);
      }
    }

    const pW = options.goal === 'most-credits' ? mod.credits ?? 0 : 1;
    const sW = options.goal === 'most-credits' ? 1 : mod.credits ?? 0;

    rawSpecsByModule.set(mod.id, {
      module: mod,
      fixedUnitId,
      categories,
      allUnitMask,
      currentGroups,
      primaryWeight: pW,
      secondaryWeight: sW,
      externalDegree: 0,
      estimatedCombos,
    });
  }

  // Record self-overlaps and standalone-overlaps in conflictReasonsByModule
  for (const u of units) {
    if (u.selfOverlap) {
      for (let i = 0; i < u.events.length; i++) {
        for (let j = i + 1; j < u.events.length; j++) {
          if (eventsOverlap(u.events[i], u.events[j])) {
            conflictReasonsByModule[u.moduleId].push({
              otherModuleId: null,
              otherName: u.group
                ? `Self-overlap within ${u.group}`
                : 'Self-overlap within module',
              day: u.events[i].day,
              startMinutes: Math.max(
                u.events[i].startMinutes,
                u.events[j].startMinutes
              ),
              endMinutes: Math.min(
                u.events[i].endMinutes,
                u.events[j].endMinutes
              ),
              kind: u.kind === 'fixed' ? undefined : u.kind,
              group: u.group,
            });
          }
        }
      }
    }

    if (options.respectStandaloneEvents && u.standaloneOverlap) {
      for (const ev of u.events) {
        for (const se of standaloneEvents) {
          if (eventsOverlap(ev, se)) {
            conflictReasonsByModule[u.moduleId].push({
              otherModuleId: null,
              otherName: se.title || 'Standalone Event',
              day: ev.day,
              startMinutes: Math.max(ev.startMinutes, se.startMinutes),
              endMinutes: Math.min(ev.endMinutes, se.endMinutes),
              kind: u.kind === 'fixed' ? undefined : u.kind,
              group: u.group,
            });
            break;
          }
        }
      }
    }
  }

  // Build unit conflict bitmasks (both intra-module and inter-module)
  // Also populate module-level conflictReasonsByModule for clear explanations
  const seenModPair = new Set<string>();
  const moduleExternalNeighbors = new Map<string, Set<string>>();
  for (const mod of candidateModules) {
    moduleExternalNeighbors.set(mod.id, new Set());
  }

  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const uA = units[i];
      const uB = units[j];
      const col = eventsListsOverlap(uA.events, uB.events);
      if (!col) continue;

      uA.conflictMask |= 1n << BigInt(j);
      uB.conflictMask |= 1n << BigInt(i);

      if (uA.moduleId !== uB.moduleId) {
        uA.externalConflictCount += 1;
        uB.externalConflictCount += 1;
        moduleExternalNeighbors.get(uA.moduleId)!.add(uB.moduleId);
        moduleExternalNeighbors.get(uB.moduleId)!.add(uA.moduleId);

        const modPairKey =
          uA.moduleId < uB.moduleId
            ? `${uA.moduleId}::${uB.moduleId}`
            : `${uB.moduleId}::${uA.moduleId}`;
        if (!seenModPair.has(modPairKey)) {
          seenModPair.add(modPairKey);
          const mA = moduleById.get(uA.moduleId)!;
          const mB = moduleById.get(uB.moduleId)!;
          conflictReasonsByModule[mA.id].push({
            otherModuleId: mB.id,
            otherName: mB.name,
            ...col,
            kind: uA.kind === 'fixed' ? undefined : uA.kind,
            group: uA.group,
          });
          conflictReasonsByModule[mB.id].push({
            otherModuleId: mA.id,
            otherName: mA.name,
            ...col,
            kind: uB.kind === 'fixed' ? undefined : uB.kind,
            group: uB.group,
          });
        }
      }
    }
  }

  for (const mod of candidateModules) {
    const spec = rawSpecsByModule.get(mod.id)!;
    spec.externalDegree = moduleExternalNeighbors.get(mod.id)?.size ?? 0;
  }

  // Helper: test whether a single unit is individually usable under the given mode
  const isUnitUsable = (unitId: number, ignoreStandalone: boolean): boolean => {
    const u = units[unitId];
    if (u.selfOverlap) return false;
    if (!ignoreStandalone && options.respectStandaloneEvents && u.standaloneOverlap) {
      return false;
    }
    return true;
  };

  // Helper: test whether a single module has at least one feasible assignment
  const isModuleFeasible = (
    spec: ModuleSpec,
    blockedMask: bigint,
    ignoreStandalone: boolean
  ): boolean => {
    let baseBlocked = blockedMask;
    if (spec.fixedUnitId !== null) {
      const bit = 1n << BigInt(spec.fixedUnitId);
      if (
        !isUnitUsable(spec.fixedUnitId, ignoreStandalone) ||
        (baseBlocked & bit) !== 0n
      ) {
        return false;
      }
      baseBlocked |= units[spec.fixedUnitId].conflictMask;
    }

    const cats = spec.categories;
    function assignCat(catIdx: number, curBlocked: bigint): boolean {
      if (catIdx === cats.length) return true;
      for (const uId of cats[catIdx].optionUnitIds) {
        const bit = 1n << BigInt(uId);
        if (!isUnitUsable(uId, ignoreStandalone)) continue;
        if ((curBlocked & bit) !== 0n) continue;
        if (assignCat(catIdx + 1, curBlocked | units[uId].conflictMask)) {
          return true;
        }
      }
      return false;
    }
    return assignCat(0, baseBlocked);
  };

  // Exact joint feasibility check for a list of pinned modules
  const areModulesJointlyFeasible = (specs: ModuleSpec[]): boolean => {
    function assignMod(modIdx: number, blocked: bigint): boolean {
      if (modIdx === specs.length) return true;
      const spec = specs[modIdx];
      let nextBlocked = blocked;
      if (spec.fixedUnitId !== null) {
        const bit = 1n << BigInt(spec.fixedUnitId);
        if (!isUnitUsable(spec.fixedUnitId, false) || (nextBlocked & bit) !== 0n) {
          return false;
        }
        nextBlocked |= units[spec.fixedUnitId].conflictMask;
      }

      const cats = spec.categories;
      function assignCat(catIdx: number, curBlocked: bigint): boolean {
        if (catIdx === cats.length) {
          return assignMod(modIdx + 1, curBlocked);
        }
        for (const uId of cats[catIdx].optionUnitIds) {
          const bit = 1n << BigInt(uId);
          if (!isUnitUsable(uId, false)) continue;
          if ((curBlocked & bit) !== 0n) continue;
          if (assignCat(catIdx + 1, curBlocked | units[uId].conflictMask)) {
            return true;
          }
        }
        return false;
      }
      return assignCat(0, nextBlocked);
    }
    return assignMod(0, 0n);
  };

  // Classify self-conflicting vs standalone-conflicting modules
  const selfConflictingSet = new Set<string>();
  const standaloneConflictingSet = new Set<string>();

  for (const mod of candidateModules) {
    const spec = rawSpecsByModule.get(mod.id)!;
    if (!isModuleFeasible(spec, 0n, true)) {
      selfConflictingSet.add(mod.id);
    } else if (
      options.respectStandaloneEvents &&
      !isModuleFeasible(spec, 0n, false)
    ) {
      standaloneConflictingSet.add(mod.id);
    }
  }

  // Filter pinned modules without greedy group lock-in
  const validPinnedIds = options.pinnedModuleIds.filter((id) =>
    candidateIds.has(id)
  );
  const acceptedPinSpecs: ModuleSpec[] = [];
  const acceptedPinSet = new Set<string>();
  let pinnedConflictWarning: string | null = null;

  for (const pinId of validPinnedIds) {
    if (acceptedPinSet.has(pinId)) continue;
    const pinSpec = rawSpecsByModule.get(pinId)!;
    if (selfConflictingSet.has(pinId)) {
      if (!pinnedConflictWarning) {
        pinnedConflictWarning = `Pinned module "${pinSpec.module.name}" has no internally conflict-free group combination and could not be included.`;
      }
      continue;
    }
    if (options.respectStandaloneEvents && standaloneConflictingSet.has(pinId)) {
      if (!pinnedConflictWarning) {
        pinnedConflictWarning = `Pinned module "${pinSpec.module.name}" overlaps a standalone event in all group options and could not be included.`;
      }
      continue;
    }
    if (areModulesJointlyFeasible([...acceptedPinSpecs, pinSpec])) {
      acceptedPinSpecs.push(pinSpec);
      acceptedPinSet.add(pinId);
    } else if (!pinnedConflictWarning) {
      const prevNames = acceptedPinSpecs.map((s) => `"${s.module.name}"`).join(', ');
      pinnedConflictWarning = `Pinned module "${pinSpec.module.name}" cannot be scheduled together with ${prevNames || 'other pinned modules'} across any group combination.`;
    }
  }

  // Build ordered search list: mandatory pins first, then eligible optional modules
  acceptedPinSpecs.sort((a, b) => a.estimatedCombos - b.estimatedCombos);

  const optionalSpecs = candidateModules
    .filter(
      (m) =>
        !acceptedPinSet.has(m.id) &&
        !selfConflictingSet.has(m.id) &&
        !(options.respectStandaloneEvents && standaloneConflictingSet.has(m.id))
    )
    .map((m) => rawSpecsByModule.get(m.id)!);

  optionalSpecs.sort((a, b) => {
    if (options.goal === 'most-credits') {
      const cDiff = (b.module.credits ?? 0) - (a.module.credits ?? 0);
      if (cDiff !== 0) return cDiff;
    }
    if (a.externalDegree !== b.externalDegree) {
      return a.externalDegree - b.externalDegree;
    }
    return (b.module.credits ?? 0) - (a.module.credits ?? 0);
  });

  const orderedSpecs: ModuleSpec[] = [...acceptedPinSpecs, ...optionalSpecs];
  const mandatoryCount = acceptedPinSpecs.length;
  const numModules = orderedSpecs.length;

  // Precompute mask of all units belonging strictly to future modules (k > idx)
  const futureUnitMask = new Array<bigint>(numModules + 1).fill(0n);
  for (let i = numModules - 1; i >= 0; i--) {
    futureUnitMask[i] = futureUnitMask[i + 1] | orderedSpecs[i].allUnitMask;
  }

  // Precompute static unusable mask (self overlaps + standalone overlaps)
  let staticBlockedMask = 0n;
  for (const u of units) {
    if (!isUnitUsable(u.id, false)) {
      staticBlockedMask |= 1n << BigInt(u.id);
    }
  }

  interface RawSolutionRecord {
    includedIds: string[];
    selectedGroupsByModule: Record<string, Partial<Record<EventKind, string>>>;
    keptGroupChoices: number;
  }

  let bestPrimary = -1;
  let bestSecondary = -1;
  let bestRecords: RawSolutionRecord[] = [];
  let nodesVisited = 0;

  const MAX_RAW_RECORDS = Math.max(maxAlternatives * 12, 60);

  const chosenModuleIds: string[] = [];
  const chosenGroups: Record<string, Partial<Record<EventKind, string>>> = {};

  function canModuleStillFitQuick(spec: ModuleSpec, blocked: bigint): boolean {
    if (spec.fixedUnitId !== null) {
      if ((blocked & (1n << BigInt(spec.fixedUnitId))) !== 0n) return false;
    }
    for (const cat of spec.categories) {
      let anyAvailable = false;
      for (const uId of cat.optionUnitIds) {
        if ((blocked & (1n << BigInt(uId))) === 0n) {
          anyAvailable = true;
          break;
        }
      }
      if (!anyAvailable) return false;
    }
    return true;
  }

  function snapshotGroups(): Record<string, Partial<Record<EventKind, string>>> {
    const out: Record<string, Partial<Record<EventKind, string>>> = {};
    for (const modId of chosenModuleIds) {
      const grp = chosenGroups[modId];
      if (grp && Object.keys(grp).length > 0) {
        out[modId] = { ...grp };
      }
    }
    return out;
  }

  function recordSolution(
    curPrimary: number,
    curSecondary: number,
    curKeptGroups: number
  ) {
    if (
      curPrimary > bestPrimary ||
      (curPrimary === bestPrimary && curSecondary > bestSecondary)
    ) {
      bestPrimary = curPrimary;
      bestSecondary = curSecondary;
      bestRecords = [
        {
          includedIds: [...chosenModuleIds],
          selectedGroupsByModule: snapshotGroups(),
          keptGroupChoices: curKeptGroups,
        },
      ];
    } else if (
      curPrimary === bestPrimary &&
      curSecondary === bestSecondary &&
      bestRecords.length < MAX_RAW_RECORDS
    ) {
      bestRecords.push({
        includedIds: [...chosenModuleIds],
        selectedGroupsByModule: snapshotGroups(),
        keptGroupChoices: curKeptGroups,
      });
    }
  }

  function searchModules(
    idx: number,
    blockedMask: bigint,
    curPrimary: number,
    curSecondary: number,
    curKeptGroups: number
  ) {
    if (nodesVisited >= MAX_BRANCH_NODES) return;
    nodesVisited += 1;

    // Dynamic upper bound pruning
    let remPrimary = 0;
    let remSecondary = 0;
    for (let k = idx; k < numModules; k++) {
      const sp = orderedSpecs[k];
      if (canModuleStillFitQuick(sp, blockedMask)) {
        remPrimary += sp.primaryWeight;
        remSecondary += sp.secondaryWeight;
      } else if (k < mandatoryCount) {
        // A mandatory pinned module can no longer fit
        return;
      }
    }

    if (
      curPrimary + remPrimary < bestPrimary ||
      (curPrimary + remPrimary === bestPrimary &&
        curSecondary + remSecondary < bestSecondary)
    ) {
      return;
    }

    if (idx === numModules) {
      recordSolution(curPrimary, curSecondary, curKeptGroups);
      return;
    }

    const spec = orderedSpecs[idx];
    const isMandatory = idx < mandatoryCount;
    let foundZeroFutureImpactInclude = false;

    // Branch 1: Include module (must include fixed unit + exactly 1 group from every category)
    const fixedOk =
      spec.fixedUnitId === null ||
      (blockedMask & (1n << BigInt(spec.fixedUnitId))) === 0n;

    if (fixedOk) {
      const baseBlocked =
        spec.fixedUnitId !== null
          ? blockedMask | units[spec.fixedUnitId].conflictMask
          : blockedMask;

      const modGroupPick: Partial<Record<EventKind, string>> = {};
      chosenModuleIds.push(spec.module.id);
      chosenGroups[spec.module.id] = modGroupPick;

      // Order categories by fewest currently unblocked options (MRV)
      const orderedCats = [...spec.categories].sort((a, b) => {
        const countA = a.optionUnitIds.filter(
          (id) => (baseBlocked & (1n << BigInt(id))) === 0n
        ).length;
        const countB = b.optionUnitIds.filter(
          (id) => (baseBlocked & (1n << BigInt(id))) === 0n
        ).length;
        return countA - countB;
      });

      const assignCategory = (
        catIdx: number,
        catBlocked: bigint,
        keptAdded: number
      ) => {
        if (nodesVisited >= MAX_BRANCH_NODES) return;

        if (catIdx === orderedCats.length) {
          if (
            !isMandatory &&
            spec.primaryWeight > 0 &&
            ((catBlocked & ~blockedMask) & futureUnitMask[idx + 1]) === 0n
          ) {
            foundZeroFutureImpactInclude = true;
          }
          searchModules(
            idx + 1,
            catBlocked,
            curPrimary + spec.primaryWeight,
            curSecondary + spec.secondaryWeight,
            curKeptGroups + keptAdded
          );
          return;
        }

        const cat = orderedCats[catIdx];
        const availableOptions = cat.optionUnitIds
          .filter((uId) => (catBlocked & (1n << BigInt(uId))) === 0n)
          .sort((a, b) => {
            const uA = units[a];
            const uB = units[b];
            if (uA.isCurrentGroup !== uB.isCurrentGroup) {
              return uA.isCurrentGroup ? -1 : 1;
            }
            return uA.externalConflictCount - uB.externalConflictCount;
          });

        for (const uId of availableOptions) {
          const u = units[uId];
          if (u.group) {
            modGroupPick[cat.kind] = u.group;
          }
          assignCategory(
            catIdx + 1,
            catBlocked | u.conflictMask,
            keptAdded + (u.isCurrentGroup ? 1 : 0)
          );
        }
        delete modGroupPick[cat.kind];
      };

      assignCategory(0, baseBlocked, 0);

      chosenModuleIds.pop();
      delete chosenGroups[spec.module.id];
    }

    // Branch 2: Exclude module (only if not mandatory and not strictly dominated by a zero-impact include)
    if (!isMandatory && !foundZeroFutureImpactInclude) {
      searchModules(idx + 1, blockedMask, curPrimary, curSecondary, curKeptGroups);
    }
  }

  searchModules(0, staticBlockedMask, 0, 0, 0);

  if (bestRecords.length === 0) {
    bestRecords = [
      {
        includedIds: [],
        selectedGroupsByModule: {},
        keptGroupChoices: 0,
      },
    ];
  }

  // Bucket optimal solutions by module set, deduplicating group variants inside each bucket
  interface Bucket {
    moduleSetKey: string;
    examSameDayCollisions: number;
    keptCurrentlyVisible: number;
    totalCredits: number;
    variants: OptimizerSolution[];
    seenVariantKeys: Set<string>;
  }

  const bucketsByKey = new Map<string, Bucket>();

  for (const rec of bestRecords) {
    const includedSet = new Set(rec.includedIds);
    const moduleSetKey = [...rec.includedIds].sort().join(',');

    let bucket = bucketsByKey.get(moduleSetKey);
    if (!bucket) {
      const includedMods = candidateModules.filter((m) => includedSet.has(m.id));
      bucket = {
        moduleSetKey,
        examSameDayCollisions: countSameDayExamCollisions(includedMods),
        keptCurrentlyVisible: includedMods.filter((m) => m.visible).length,
        totalCredits: includedMods.reduce((sum, m) => sum + (m.credits ?? 0), 0),
        variants: [],
        seenVariantKeys: new Set(),
      };
      bucketsByKey.set(moduleSetKey, bucket);
    }

    const variantKey = [...rec.includedIds]
      .sort()
      .map(
        (mId) =>
          `${mId}:${buildCanonicalGroupKey(rec.selectedGroupsByModule[mId])}`
      )
      .join('|');

    if (bucket.seenVariantKeys.has(variantKey)) continue;
    bucket.seenVariantKeys.add(variantKey);

    const includedMods = candidateModules.filter((m) => includedSet.has(m.id));
    const excludedIds = candidateModules
      .filter((m) => !includedSet.has(m.id))
      .map((m) => m.id);

    bucket.variants.push({
      includedModuleIds: includedMods.map((m) => m.id),
      excludedModuleIds: excludedIds,
      selectedGroupsByModule: rec.selectedGroupsByModule,
      moduleCount: includedMods.length,
      totalCredits: bucket.totalCredits,
      examSameDayCollisions: bucket.examSameDayCollisions,
      keptCurrentlyVisible: bucket.keptCurrentlyVisible,
      keptGroupChoices: rec.keptGroupChoices,
    });
  }

  // Sort variants within each bucket to prefer keeping user's current groups
  const buckets = Array.from(bucketsByKey.values());
  for (const bucket of buckets) {
    bucket.variants.sort((a, b) => b.keptGroupChoices - a.keptGroupChoices);
  }

  // Rank distinct module-set buckets
  buckets.sort((a, b) => {
    if (a.examSameDayCollisions !== b.examSameDayCollisions) {
      return a.examSameDayCollisions - b.examSameDayCollisions;
    }
    if (a.keptCurrentlyVisible !== b.keptCurrentlyVisible) {
      return b.keptCurrentlyVisible - a.keptCurrentlyVisible;
    }
    const bestGroupA = a.variants[0]?.keptGroupChoices ?? 0;
    const bestGroupB = b.variants[0]?.keptGroupChoices ?? 0;
    if (bestGroupA !== bestGroupB) {
      return bestGroupB - bestGroupA;
    }
    return b.totalCredits - a.totalCredits;
  });

  // If multiple distinct module sets tie, return the best group assignment for each set.
  // If only one optimal module set exists, return up to maxAlternatives distinct group variants.
  const solutions: OptimizerSolution[] =
    buckets.length > 1
      ? buckets.slice(0, maxAlternatives).map((b) => b.variants[0])
      : (buckets[0]?.variants ?? []).slice(0, maxAlternatives);

  return {
    solutions,
    pinnedConflictWarning,
    selfConflictingModuleIds: Array.from(selfConflictingSet),
    standaloneConflictingModuleIds: Array.from(standaloneConflictingSet),
    conflictReasonsByModule,
  };
}
