import type { DayOfWeek, ScheduleEvent } from '../types/schedule';

export interface PositionedEvent {
  event: ScheduleEvent;
  columnIndex: number;
  columnCount: number;
  isConflicting: boolean;
  conflictingEventIds: string[];
}

export interface ConflictPair {
  id: string;
  day: DayOfWeek;
  eventA: ScheduleEvent;
  eventB: ScheduleEvent;
  overlapStart: number;
  overlapEnd: number;
}

export interface ScheduleLayoutResult {
  byDay: Map<DayOfWeek, PositionedEvent[]>;
  conflicts: ConflictPair[];
  conflictingEventIds: Set<string>;
}

/**
 * Returns true if two events occupy overlapping time ranges on the same day.
 * Touching boundaries (e.g., 09:45 and 09:45) do NOT count as overlapping.
 */
export function eventsOverlap(a: ScheduleEvent, b: ScheduleEvent): boolean {
  if (a.id === b.id || a.day !== b.day) return false;
  return a.startMinutes < b.endMinutes && b.startMinutes < a.endMinutes;
}

/**
 * Computes side-by-side column positioning and overlap flags for all events on a single day.
 */
export function layoutDayEvents(dayEvents: ScheduleEvent[]): PositionedEvent[] {
  if (dayEvents.length === 0) return [];

  const sorted = [...dayEvents].sort((a, b) => {
    if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes;
    const durA = a.endMinutes - a.startMinutes;
    const durB = b.endMinutes - b.startMinutes;
    if (durA !== durB) return durB - durA;
    return a.id.localeCompare(b.id);
  });

  // Partition into connected overlapping clusters via sweep-line
  const clusters: ScheduleEvent[][] = [];
  let currentCluster: ScheduleEvent[] = [];
  let clusterMaxEnd = -1;

  for (const evt of sorted) {
    if (currentCluster.length === 0 || evt.startMinutes < clusterMaxEnd) {
      currentCluster.push(evt);
      if (evt.endMinutes > clusterMaxEnd) {
        clusterMaxEnd = evt.endMinutes;
      }
    } else {
      clusters.push(currentCluster);
      currentCluster = [evt];
      clusterMaxEnd = evt.endMinutes;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedEvent[] = [];

  for (const cluster of clusters) {
    const columnEndTimes: number[] = [];
    const assignedCols = new Map<string, number>();

    for (const evt of cluster) {
      let placedCol = -1;
      for (let col = 0; col < columnEndTimes.length; col++) {
        if (columnEndTimes[col] <= evt.startMinutes) {
          placedCol = col;
          columnEndTimes[col] = evt.endMinutes;
          break;
        }
      }
      if (placedCol === -1) {
        placedCol = columnEndTimes.length;
        columnEndTimes.push(evt.endMinutes);
      }
      assignedCols.set(evt.id, placedCol);
    }

    const columnCount = Math.max(1, columnEndTimes.length);

    for (const evt of cluster) {
      const conflictingEventIds = cluster
        .filter((other) => eventsOverlap(evt, other))
        .map((other) => other.id);

      positioned.push({
        event: evt,
        columnIndex: assignedCols.get(evt.id) ?? 0,
        columnCount,
        isConflicting: conflictingEventIds.length > 0,
        conflictingEventIds,
      });
    }
  }

  return positioned;
}

/**
 * Computes full weekly layout and deduplicated conflict pairs across all visible events.
 */
export function computeScheduleLayout(
  visibleEvents: ScheduleEvent[]
): ScheduleLayoutResult {
  const byDayGrouped = new Map<DayOfWeek, ScheduleEvent[]>();
  for (const evt of visibleEvents) {
    const list = byDayGrouped.get(evt.day);
    if (list) {
      list.push(evt);
    } else {
      byDayGrouped.set(evt.day, [evt]);
    }
  }

  const byDay = new Map<DayOfWeek, PositionedEvent[]>();
  const conflicts: ConflictPair[] = [];
  const conflictingEventIds = new Set<string>();
  const seenPairs = new Set<string>();

  for (const [day, events] of byDayGrouped.entries()) {
    const laidOut = layoutDayEvents(events);
    byDay.set(day, laidOut);

    const eventById = new Map(events.map((e) => [e.id, e]));
    for (const item of laidOut) {
      if (item.isConflicting) {
        conflictingEventIds.add(item.event.id);
      }
      for (const otherId of item.conflictingEventIds) {
        const pairKey =
          item.event.id < otherId
            ? `${item.event.id}::${otherId}`
            : `${otherId}::${item.event.id}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        const other = eventById.get(otherId);
        if (!other) continue;
        conflicts.push({
          id: pairKey,
          day,
          eventA: item.event,
          eventB: other,
          overlapStart: Math.max(item.event.startMinutes, other.startMinutes),
          overlapEnd: Math.min(item.event.endMinutes, other.endMinutes),
        });
      }
    }
  }

  conflicts.sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    return a.overlapStart - b.overlapStart;
  });

  return { byDay, conflicts, conflictingEventIds };
}
