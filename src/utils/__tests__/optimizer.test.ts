import { describe, expect, it } from 'vitest';
import { createSampleSchedules } from '../../constants/sampleData';
import type { Schedule } from '../../types/schedule';
import { optimizeSchedule } from '../optimizer';

function buildCustomSchedule(): Schedule {
  const now = '2026-12-10T00:00:00.000Z';
  return {
    id: 's-opt',
    name: 'Optimizer Test',
    subtitle: '',
    activeDays: [0, 1, 2, 3, 4],
    timeSlots: [],
    modules: [
      { id: 'wide', name: 'Wide Block', shortCode: 'W1', color: 'indigo', visible: true, credits: 10 },
      { id: 'a', name: 'Morning A', shortCode: 'A1', color: 'teal', visible: true, credits: 4 },
      { id: 'b', name: 'Afternoon B', shortCode: 'B1', color: 'amber', visible: true, credits: 4 },
    ],
    events: [
      // Wide overlaps both A and B on Monday
      {
        id: 'ew',
        moduleId: 'wide',
        title: 'Wide Block',
        kind: 'lecture',
        day: 0,
        startMinutes: 9 * 60,
        endMinutes: 15 * 60,
        slotId: null,
        location: '',
        notes: '',
      },
      {
        id: 'ea',
        moduleId: 'a',
        title: 'Morning A',
        kind: 'lecture',
        day: 0,
        startMinutes: 9 * 60,
        endMinutes: 11 * 60,
        slotId: null,
        location: '',
        notes: '',
      },
      {
        id: 'eb',
        moduleId: 'b',
        title: 'Afternoon B',
        kind: 'lecture',
        day: 0,
        startMinutes: 13 * 60,
        endMinutes: 15 * 60,
        slotId: null,
        location: '',
        notes: '',
      },
      // Standalone event on Tuesday 10:00-11:00
      {
        id: 'es',
        moduleId: null,
        title: 'Part-time Job',
        kind: 'other',
        day: 1,
        startMinutes: 10 * 60,
        endMinutes: 11 * 60,
        slotId: null,
        location: '',
        notes: '',
      },
      // Morning A also has a Tuesday 10:15-11:45 session colliding with Part-time Job
      {
        id: 'ea2',
        moduleId: 'a',
        title: 'Morning A Exercise',
        kind: 'exercise',
        day: 1,
        startMinutes: 10 * 60 + 15,
        endMinutes: 11 * 60 + 45,
        slotId: null,
        location: '',
        notes: '',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

describe('schedule optimizer / conflict resolver', () => {
  it('resolves the sample schedule overlap to 3 modules and prefers higher credits on tie', () => {
    const [sample] = createSampleSchedules();
    const res = optimizeSchedule(sample, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });

    expect(res.solutions[0].moduleCount).toBe(3);
    expect(res.solutions[0].excludedModuleIds).toEqual(['mod-ml']);
    // Linear Algebra II (6 cr) beats ML Seminar (4 cr) on secondary credit tie-break -> 17 cr
    expect(res.solutions[0].totalCredits).toBe(17);
    expect(res.solutions[0].includedModuleIds).toContain('mod-linalg');
  });

  it('collects multiple tied optimal alternatives when credits also tie', () => {
    const [sample] = createSampleSchedules();
    const tiedSample: Schedule = {
      ...sample,
      modules: sample.modules.map((m) =>
        m.id === 'mod-ml' ? { ...m, credits: 6 } : m
      ),
    };
    const res = optimizeSchedule(tiedSample, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });

    expect(res.solutions).toHaveLength(2);
    expect(res.solutions[0].moduleCount).toBe(3);
    expect(res.solutions[1].moduleCount).toBe(3);
  });

  it('picks 2 smaller non-overlapping modules over 1 wide overlapping module', () => {
    const sched = buildCustomSchedule();
    const res = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: false,
    });

    expect(res.solutions[0].moduleCount).toBe(2);
    expect(res.solutions[0].includedModuleIds.sort()).toEqual(['a', 'b']);
  });

  it('maximizes credits when goal is most-credits', () => {
    const sched = buildCustomSchedule();
    const res = optimizeSchedule(sched, {
      goal: 'most-credits',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: false,
    });

    // Wide Block (10 cr) > Morning A + Afternoon B (4 + 4 = 8 cr)
    expect(res.solutions[0].totalCredits).toBe(10);
    expect(res.solutions[0].includedModuleIds).toEqual(['wide']);
  });

  it('respects pinned modules and standalone event avoidance', () => {
    const sched = buildCustomSchedule();

    // Pin Wide Block under most-modules -> forces Wide Block (1 module)
    const pinnedRes = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: ['wide'],
      respectStandaloneEvents: false,
    });
    expect(pinnedRes.solutions[0].includedModuleIds).toEqual(['wide']);

    // Avoid standalone event -> Morning A collides with Part-time Job; between Wide (10cr) and B (4cr), Wide wins
    const standaloneRes = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });
    expect(standaloneRes.standaloneConflictingModuleIds).toEqual(['a']);
    expect(standaloneRes.solutions[0].includedModuleIds).toEqual(['wide']);
  });
});
