import { describe, expect, it } from 'vitest';
import { createSampleSchedules } from '../../constants/sampleData';
import { mergePersistedStates, parseImportedData } from '../storage';

describe('portable storage and migration helpers', () => {
  it('merges persisted states non-destructively and picks newer updatedAt on shared IDs', () => {
    const [s1, s2] = createSampleSchedules();
    const olderS1 = {
      ...s1,
      name: 'Older Title',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };
    const newerS1 = {
      ...s1,
      name: 'User Edited Title',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };
    const extraS3 = {
      ...s2,
      id: 'sched-extra',
      name: 'Extra USB Schedule',
    };

    const merged = mergePersistedStates(
      { schedules: [newerS1], activeScheduleId: newerS1.id },
      { schedules: [olderS1, extraS3], activeScheduleId: extraS3.id }
    );

    expect(merged.schedules).toHaveLength(2);
    expect(merged.schedules.find((s) => s.id === s1.id)?.name).toBe(
      'User Edited Title'
    );
    expect(merged.schedules.some((s) => s.id === 'sched-extra')).toBe(true);
    expect(merged.activeScheduleId).toBe(newerS1.id);
  });

  it('parses both full workspace schedulus-data.json and single-schedule .schedulus.json', () => {
    const [s1, s2] = createSampleSchedules();
    const workspaceRaw = JSON.stringify({
      version: 1,
      exportedAt: '2026-12-10T00:00:00.000Z',
      activeScheduleId: s2.id,
      schedules: [s1, s2],
    });

    const parsedWs = parseImportedData(workspaceRaw);
    expect(parsedWs.kind).toBe('workspace');
    if (parsedWs.kind === 'workspace') {
      expect(parsedWs.state.schedules).toHaveLength(2);
      expect(parsedWs.state.activeScheduleId).toBe(s2.id);
    }

    const singleRaw = JSON.stringify({
      ...s1,
      modules: s1.modules.map((m, i) =>
        i === 0 ? { ...m, description: 'Oral exam by appointment.' } : m
      ),
    });
    const parsedSingle = parseImportedData(singleRaw);
    expect(parsedSingle.kind).toBe('single');
    if (parsedSingle.kind === 'single') {
      expect(parsedSingle.schedule.name).toContain('(Imported)');
      expect(parsedSingle.schedule.modules[0].description).toBe(
        'Oral exam by appointment.'
      );
    }
  });

  it('normalizes group labels and reconciles selectedGroups on import', () => {
    const [s1] = createSampleSchedules();
    const raw = JSON.stringify({
      ...s1,
      modules: s1.modules.map((m) =>
        m.id === 'mod-algo'
          ? {
              ...m,
              selectedGroups: { exercise: '  Group B  ', tutorial: 'Stale' },
            }
          : m
      ),
      events: s1.events.map((e) =>
        e.id === 'evt-algo-ex' ? { ...e, group: '  Group B  ' } : e
      ),
    });

    const parsed = parseImportedData(raw);
    expect(parsed.kind).toBe('single');
    if (parsed.kind === 'single') {
      const modAlgo = parsed.schedule.modules.find((m) => m.id === 'mod-algo');
      expect(modAlgo?.selectedGroups).toEqual({ exercise: 'Group B' });
      const exB = parsed.schedule.events.find((e) => e.id === 'evt-algo-ex');
      expect(exB?.group).toBe('Group B');
    }
  });
});
