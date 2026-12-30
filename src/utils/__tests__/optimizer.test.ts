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

  it('handles fixed lectures plus alternative exercise groups to avoid conflicts', () => {
    const now = '2026-12-10T00:00:00.000Z';
    const sched: Schedule = {
      id: 's-groups',
      name: 'Groups Test',
      subtitle: '',
      activeDays: [0, 1, 2, 3, 4],
      timeSlots: [],
      modules: [
        {
          id: 'cs',
          name: 'CS 101',
          shortCode: 'CS101',
          color: 'indigo',
          visible: true,
          credits: 6,
          selectedGroups: { exercise: 'Group A' }, // overlaps with Physics
        },
        {
          id: 'phys',
          name: 'Physics',
          shortCode: 'PH101',
          color: 'teal',
          visible: true,
          credits: 6,
        },
      ],
      events: [
        // Fixed CS lecture on Mon 08:15-09:45
        { id: 'cs-l', moduleId: 'cs', title: 'CS 101', kind: 'lecture', day: 0, startMinutes: 495, endMinutes: 585, slotId: null, location: '', notes: '' },
        // CS Exercise Group A overlaps Physics on Tue 10:15-11:45
        { id: 'cs-ea', moduleId: 'cs', title: 'CS 101', kind: 'exercise', group: 'Group A', day: 1, startMinutes: 615, endMinutes: 705, slotId: null, location: '', notes: '' },
        // CS Exercise Group B is free on Thu 14:15-15:45
        { id: 'cs-eb', moduleId: 'cs', title: 'CS 101', kind: 'exercise', group: 'Group B', day: 3, startMinutes: 855, endMinutes: 945, slotId: null, location: '', notes: '' },
        // Fixed Physics lecture on Tue 10:15-11:45
        { id: 'ph-l', moduleId: 'phys', title: 'Physics', kind: 'lecture', day: 1, startMinutes: 615, endMinutes: 705, slotId: null, location: '', notes: '' },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const res = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'active-only',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });

    expect(res.solutions[0].moduleCount).toBe(2);
    expect(res.solutions[0].selectedGroupsByModule.cs).toEqual({
      exercise: 'Group B',
    });
  });

  it('requires picking exactly one group from every grouped category in a module', () => {
    const now = '2026-12-10T00:00:00.000Z';
    const sched: Schedule = {
      id: 's-multi-cat',
      name: 'Multi Category',
      subtitle: '',
      activeDays: [0, 1, 2, 3, 4],
      timeSlots: [],
      modules: [
        { id: 'm1', name: 'Full Course', shortCode: 'FC1', color: 'indigo', visible: true, credits: 9 },
        { id: 'm2', name: 'Blocker', shortCode: 'BL1', color: 'amber', visible: true, credits: 3 },
      ],
      events: [
        // Category 1: Lecture (G1 or G2)
        { id: 'l1', moduleId: 'm1', title: 'FC', kind: 'lecture', group: 'G1', day: 0, startMinutes: 480, endMinutes: 540, slotId: null, location: '', notes: '' },
        { id: 'l2', moduleId: 'm1', title: 'FC', kind: 'lecture', group: 'G2', day: 0, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        // Category 2: Tutorial (T1 or T2)
        { id: 't1', moduleId: 'm1', title: 'FC', kind: 'tutorial', group: 'T1', day: 1, startMinutes: 480, endMinutes: 540, slotId: null, location: '', notes: '' },
        { id: 't2', moduleId: 'm1', title: 'FC', kind: 'tutorial', group: 'T2', day: 1, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        // Category 3: Lab (only L1, overlaps Blocker)
        { id: 'lab1', moduleId: 'm1', title: 'FC', kind: 'lab', group: 'L1', day: 2, startMinutes: 480, endMinutes: 540, slotId: null, location: '', notes: '' },
        // Blocker overlaps both T1 and T2 (so m1 cannot drop tutorial!) AND L1
        { id: 'b1', moduleId: 'm2', title: 'Blocker', kind: 'lecture', day: 2, startMinutes: 480, endMinutes: 540, slotId: null, location: '', notes: '' },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const res = optimizeSchedule(sched, {
      goal: 'most-credits',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });

    // Must pick m1 (9 cr) over m2 (3 cr) because m1's lab L1 collides with m2
    expect(res.solutions[0].includedModuleIds).toEqual(['m1']);
    expect(res.solutions[0].selectedGroupsByModule.m1?.lecture).toBeTruthy();
    expect(res.solutions[0].selectedGroupsByModule.m1?.tutorial).toBeTruthy();
    expect(res.solutions[0].selectedGroupsByModule.m1?.lab).toBe('L1');
  });

  it('treats two weekly time slots in the same group as an atomic bundle', () => {
    const now = '2026-12-10T00:00:00.000Z';
    const sched: Schedule = {
      id: 's-multi-slot',
      name: 'Two Slots Per Group',
      subtitle: '',
      activeDays: [0, 1, 2, 3, 4],
      timeSlots: [],
      modules: [
        {
          id: 'algo',
          name: 'Algorithms',
          shortCode: 'AL',
          color: 'blue',
          visible: true,
          credits: 6,
          selectedGroups: { lecture: 'Track 1' },
        },
        { id: 'net', name: 'Networks', shortCode: 'NW', color: 'rose', visible: true, credits: 5 },
      ],
      events: [
        // Track 1: Mon 08:15 + Wed 08:15 (Wed overlaps Networks!)
        { id: 't1-mon', moduleId: 'algo', title: 'Algo', kind: 'lecture', group: 'Track 1', day: 0, startMinutes: 495, endMinutes: 585, slotId: null, location: '', notes: '' },
        { id: 't1-wed', moduleId: 'algo', title: 'Algo', kind: 'lecture', group: 'Track 1', day: 2, startMinutes: 495, endMinutes: 585, slotId: null, location: '', notes: '' },
        // Track 2: Tue 10:15 + Thu 10:15 (conflict-free!)
        { id: 't2-tue', moduleId: 'algo', title: 'Algo', kind: 'lecture', group: 'Track 2', day: 1, startMinutes: 615, endMinutes: 705, slotId: null, location: '', notes: '' },
        { id: 't2-thu', moduleId: 'algo', title: 'Algo', kind: 'lecture', group: 'Track 2', day: 3, startMinutes: 615, endMinutes: 705, slotId: null, location: '', notes: '' },
        // Networks collides with Track 1's SECOND slot (Wed 08:15)
        { id: 'nw-wed', moduleId: 'net', title: 'Networks', kind: 'lecture', day: 2, startMinutes: 495, endMinutes: 585, slotId: null, location: '', notes: '' },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const res = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });

    expect(res.solutions[0].moduleCount).toBe(2);
    expect(res.solutions[0].selectedGroupsByModule.algo).toEqual({
      lecture: 'Track 2',
    });
  });

  it('detects intra-module conflicts between categories and within a group', () => {
    const now = '2026-12-10T00:00:00.000Z';
    const sched: Schedule = {
      id: 's-intra',
      name: 'Intra Conflict',
      subtitle: '',
      activeDays: [0, 1, 2, 3, 4],
      timeSlots: [],
      modules: [
        { id: 'm1', name: 'Valid With Switch', shortCode: 'V1', color: 'emerald', visible: true },
        { id: 'bad', name: 'Broken Group', shortCode: 'B1', color: 'rose', visible: true },
      ],
      events: [
        // m1: Lecture L2 overlaps Exercise EB, so valid combinations cannot pick (L2, EB)
        { id: 'm1-l1', moduleId: 'm1', title: 'V1', kind: 'lecture', group: 'L1', day: 0, startMinutes: 480, endMinutes: 540, slotId: null, location: '', notes: '' },
        { id: 'm1-l2', moduleId: 'm1', title: 'V1', kind: 'lecture', group: 'L2', day: 1, startMinutes: 480, endMinutes: 540, slotId: null, location: '', notes: '' },
        { id: 'm1-eb', moduleId: 'm1', title: 'V1', kind: 'exercise', group: 'EB', day: 1, startMinutes: 480, endMinutes: 540, slotId: null, location: '', notes: '' },
        // bad: single group whose two weekly slots overlap each other
        { id: 'bad-1', moduleId: 'bad', title: 'B1', kind: 'exercise', group: 'G1', day: 2, startMinutes: 600, endMinutes: 690, slotId: null, location: '', notes: '' },
        { id: 'bad-2', moduleId: 'bad', title: 'B1', kind: 'exercise', group: 'G1', day: 2, startMinutes: 660, endMinutes: 750, slotId: null, location: '', notes: '' },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const res = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });

    expect(res.selfConflictingModuleIds).toEqual(['bad']);
    expect(res.solutions[0].includedModuleIds).toEqual(['m1']);
    expect(res.solutions[0].selectedGroupsByModule.m1).toEqual({
      lecture: 'L1',
      exercise: 'EB',
    });
  });

  it('switches a pinned module group so additional modules fit, and avoids standalone events', () => {
    const now = '2026-12-10T00:00:00.000Z';
    const sched: Schedule = {
      id: 's-pin-grp',
      name: 'Pin & Standalone',
      subtitle: '',
      activeDays: [0, 1, 2, 3, 4],
      timeSlots: [],
      modules: [
        {
          id: 'pinned',
          name: 'Pinned Course',
          shortCode: 'PC',
          color: 'purple',
          visible: true,
          selectedGroups: { exercise: 'Ex 1' },
        },
        { id: 'opt', name: 'Optional Course', shortCode: 'OC', color: 'sky', visible: true },
        { id: 'blocked', name: 'All Blocked', shortCode: 'AB', color: 'slate', visible: true },
      ],
      events: [
        // Standalone job on Wed 10:00-12:00
        { id: 'job', moduleId: null, title: 'Job', kind: 'other', day: 2, startMinutes: 600, endMinutes: 720, slotId: null, location: '', notes: '' },
        // Pinned: Ex 1 collides with Job, Ex 2 collides with Optional, Ex 3 is free
        { id: 'p-e1', moduleId: 'pinned', title: 'PC', kind: 'exercise', group: 'Ex 1', day: 2, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        { id: 'p-e2', moduleId: 'pinned', title: 'PC', kind: 'exercise', group: 'Ex 2', day: 3, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        { id: 'p-e3', moduleId: 'pinned', title: 'PC', kind: 'exercise', group: 'Ex 3', day: 4, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        // Optional on Thu 10:00-11:00
        { id: 'opt-l', moduleId: 'opt', title: 'OC', kind: 'lecture', day: 3, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        // Blocked module whose every group overlaps Job
        { id: 'ab-1', moduleId: 'blocked', title: 'AB', kind: 'lab', group: 'G1', day: 2, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        { id: 'ab-2', moduleId: 'blocked', title: 'AB', kind: 'lab', group: 'G2', day: 2, startMinutes: 660, endMinutes: 720, slotId: null, location: '', notes: '' },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const res = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: ['pinned'],
      respectStandaloneEvents: true,
    });

    expect(res.pinnedConflictWarning).toBeNull();
    expect(res.standaloneConflictingModuleIds).toEqual(['blocked']);
    expect(res.solutions[0].includedModuleIds.sort()).toEqual(['opt', 'pinned']);
    expect(res.solutions[0].selectedGroupsByModule.pinned).toEqual({
      exercise: 'Ex 3',
    });
  });

  it('prefers keeping currently selected groups on ties and returns distinct group variants when module set is unique', () => {
    const now = '2026-12-10T00:00:00.000Z';
    const sched: Schedule = {
      id: 's-tie-groups',
      name: 'Group Tie Break',
      subtitle: '',
      activeDays: [0, 1, 2, 3, 4],
      timeSlots: [],
      modules: [
        {
          id: 'm1',
          name: 'Course 1',
          shortCode: 'C1',
          color: 'indigo',
          visible: true,
          selectedGroups: { tutorial: 'Group B' },
        },
      ],
      events: [
        { id: 't-a', moduleId: 'm1', title: 'C1', kind: 'tutorial', group: 'Group A', day: 0, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        { id: 't-b', moduleId: 'm1', title: 'C1', kind: 'tutorial', group: 'Group B', day: 1, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
        { id: 't-c', moduleId: 'm1', title: 'C1', kind: 'tutorial', group: 'Group C', day: 2, startMinutes: 600, endMinutes: 660, slotId: null, location: '', notes: '' },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const res = optimizeSchedule(sched, {
      goal: 'most-modules',
      scope: 'all',
      pinnedModuleIds: [],
      respectStandaloneEvents: true,
    });

    expect(res.solutions).toHaveLength(3);
    expect(res.solutions[0].selectedGroupsByModule.m1).toEqual({
      tutorial: 'Group B',
    });
    expect(res.solutions[0].keptGroupChoices).toBe(1);
  });
});
