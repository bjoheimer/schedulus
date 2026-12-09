import { describe, expect, it } from 'vitest';
import {
  computeGridBounds,
  formatTimeRange,
  generateTimeSlots,
  minutesToTime,
  timeToMinutes,
} from '../time';
import type { ScheduleEvent, TimeSlot } from '../../types/schedule';

describe('time utilities', () => {
  it('converts between HH:MM strings and minutes', () => {
    expect(timeToMinutes('08:15')).toBe(495);
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('23:59')).toBe(1439);

    expect(minutesToTime(495)).toBe('08:15');
    expect(minutesToTime(0)).toBe('00:00');
    expect(minutesToTime(1440)).toBe('24:00');
  });

  it('formats time ranges cleanly', () => {
    expect(formatTimeRange(495, 585)).toBe('08:15 – 09:45');
  });

  it('generates sequential university time slots', () => {
    const slots = generateTimeSlots(8 * 60 + 15, 90, 30, 3, 'Block');
    expect(slots).toHaveLength(3);
    expect(slots[0]).toMatchObject({
      label: 'Block 1',
      startMinutes: 495,
      endMinutes: 585,
    });
    expect(slots[1]).toMatchObject({
      label: 'Block 2',
      startMinutes: 615,
      endMinutes: 705,
    });
    expect(slots[2]).toMatchObject({
      label: 'Block 3',
      startMinutes: 735,
      endMinutes: 825,
    });
  });

  it('computes grid bounds across empty, slot-only, and custom off-slot events', () => {
    expect(computeGridBounds([], [])).toEqual({
      startMinutes: 480,
      endMinutes: 1080,
    });

    const slots: TimeSlot[] = [
      { id: 's1', label: 'B1', startMinutes: 8 * 60 + 15, endMinutes: 9 * 60 + 45 },
      { id: 's2', label: 'B2', startMinutes: 14 * 60 + 15, endMinutes: 15 * 60 + 45 },
    ];
    expect(computeGridBounds(slots, [])).toEqual({
      startMinutes: 8 * 60,
      endMinutes: 16 * 60,
    });

    const lateEvent: ScheduleEvent = {
      id: 'e1',
      moduleId: null,
      title: 'Late Lab',
      kind: 'lab',
      day: 2,
      startMinutes: 19 * 60,
      endMinutes: 21 * 60 + 10,
      slotId: null,
      location: 'Lab',
      notes: '',
    };
    const bounds = computeGridBounds(slots, [lateEvent]);
    expect(bounds.startMinutes).toBe(8 * 60);
    expect(bounds.endMinutes).toBe(22 * 60);
  });
});
