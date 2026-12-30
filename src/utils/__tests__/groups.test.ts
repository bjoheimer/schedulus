import { describe, expect, it } from 'vitest';
import type { ModuleItem, Schedule, ScheduleEvent } from '../../types/schedule';
import {
  getEffectiveSelectedGroups,
  getModuleGroupsByKind,
  getVisibleEvents,
  isEventActiveForModule,
  normalizeGroupName,
  reconcileModuleSelectedGroups,
  suggestNextGroupName,
} from '../groups';

function makeEvent(overrides: Partial<ScheduleEvent>): ScheduleEvent {
  return {
    id: overrides.id ?? 'e1',
    moduleId: overrides.moduleId === undefined ? 'm1' : overrides.moduleId,
    title: overrides.title ?? 'Course',
    kind: overrides.kind ?? 'exercise',
    group: overrides.group,
    day: overrides.day ?? 0,
    startMinutes: overrides.startMinutes ?? 600,
    endMinutes: overrides.endMinutes ?? 690,
    slotId: overrides.slotId ?? null,
    location: overrides.location ?? '',
    notes: overrides.notes ?? '',
  };
}

function makeModule(overrides: Partial<ModuleItem>): ModuleItem {
  return {
    id: overrides.id ?? 'm1',
    name: overrides.name ?? 'Math',
    shortCode: overrides.shortCode ?? 'M1',
    color: overrides.color ?? 'indigo',
    visible: overrides.visible ?? true,
    selectedGroups: overrides.selectedGroups,
  };
}

describe('group utilities', () => {
  it('normalizes group names by trimming and turning empty strings into undefined', () => {
    expect(normalizeGroupName('  Group A  ')).toBe('Group A');
    expect(normalizeGroupName('')).toBeUndefined();
    expect(normalizeGroupName('   ')).toBeUndefined();
    expect(normalizeGroupName(undefined)).toBeUndefined();
    expect(normalizeGroupName(null)).toBeUndefined();
  });

  it('collects distinct group names per kind in first-seen order', () => {
    const events: ScheduleEvent[] = [
      makeEvent({ id: 'l1', kind: 'lecture' }), // fixed
      makeEvent({ id: 'e1', kind: 'exercise', group: 'Group A' }),
      makeEvent({ id: 'e2', kind: 'exercise', group: 'Group A' }), // 2nd weekly slot
      makeEvent({ id: 'e3', kind: 'exercise', group: 'Group B' }),
      makeEvent({ id: 't1', kind: 'tutorial', group: 'Group 2' }),
      makeEvent({ id: 't2', kind: 'tutorial', group: 'Group 1' }),
      makeEvent({ id: 'other', moduleId: 'm2', kind: 'exercise', group: 'Group X' }),
    ];

    expect(getModuleGroupsByKind(events, 'm1')).toEqual({
      exercise: ['Group A', 'Group B'],
      tutorial: ['Group 2', 'Group 1'],
    });
  });

  it('resolves effective selected groups with safe fallback to first group', () => {
    const events: ScheduleEvent[] = [
      makeEvent({ id: 'e1', kind: 'exercise', group: 'Group A' }),
      makeEvent({ id: 'e2', kind: 'exercise', group: 'Group B' }),
      makeEvent({ id: 't1', kind: 'tutorial', group: 'Tue' }),
      makeEvent({ id: 't2', kind: 'tutorial', group: 'Thu' }),
    ];
    const mod = makeModule({
      selectedGroups: {
        exercise: 'Group Z', // stale
        tutorial: 'Thu', // valid
        lab: 'Lab 1', // no longer exists
      },
    });

    const effective = getEffectiveSelectedGroups(mod, events);
    expect(effective).toEqual({
      exercise: 'Group A',
      tutorial: 'Thu',
    });
  });

  it('filters visible events to fixed + active group of visible modules + standalone events', () => {
    const schedule: Schedule = {
      id: 's1',
      name: 'Test',
      subtitle: '',
      activeDays: [0, 1, 2, 3, 4],
      timeSlots: [],
      modules: [
        makeModule({ id: 'm1', visible: true, selectedGroups: { exercise: 'Group B' } }),
        makeModule({ id: 'm2', visible: false }),
      ],
      events: [
        makeEvent({ id: 'm1-lec', moduleId: 'm1', kind: 'lecture' }),
        makeEvent({ id: 'm1-ex-a', moduleId: 'm1', kind: 'exercise', group: 'Group A' }),
        makeEvent({ id: 'm1-ex-b1', moduleId: 'm1', kind: 'exercise', group: 'Group B', day: 1 }),
        makeEvent({ id: 'm1-ex-b2', moduleId: 'm1', kind: 'exercise', group: 'Group B', day: 3 }),
        makeEvent({ id: 'm2-lec', moduleId: 'm2', kind: 'lecture' }),
        makeEvent({ id: 'solo', moduleId: null, kind: 'other' }),
      ],
      createdAt: '',
      updatedAt: '',
    };

    const visibleIds = getVisibleEvents(schedule).map((e) => e.id);
    expect(visibleIds).toEqual(['m1-lec', 'm1-ex-b1', 'm1-ex-b2', 'solo']);
    expect(isEventActiveForModule(schedule.events[0], { exercise: 'Group B' })).toBe(true);
    expect(isEventActiveForModule(schedule.events[1], { exercise: 'Group B' })).toBe(false);
    expect(isEventActiveForModule(schedule.events[2], { exercise: 'Group B' })).toBe(true);
  });

  it('suggests next alphabetic or numeric group names', () => {
    expect(suggestNextGroupName([])).toBe('Group A');
    expect(suggestNextGroupName(['Group A'])).toBe('Group B');
    expect(suggestNextGroupName(['Group A', 'Group C'])).toBe('Group B');
    expect(suggestNextGroupName(['Group 1', 'Group 2'])).toBe('Group 3');
    expect(suggestNextGroupName(['Group 1', 'Group 3'])).toBe('Group 2');
  });

  it('reconciles selectedGroups and returns undefined when no grouped events remain', () => {
    const mod = makeModule({
      selectedGroups: { exercise: 'Group B', tutorial: 'T1' },
    });
    expect(
      reconcileModuleSelectedGroups(mod, [makeEvent({ id: 'e1', kind: 'lecture' })])
    ).toBeUndefined();

    expect(
      reconcileModuleSelectedGroups(mod, [
        makeEvent({ id: 'e1', kind: 'exercise', group: 'Group A' }),
        makeEvent({ id: 'e2', kind: 'exercise', group: 'Group C' }),
      ])
    ).toEqual({ exercise: 'Group A' });
  });
});
