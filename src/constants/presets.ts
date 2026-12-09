import type { TimeSlot } from '../types/schedule';

export interface TimeSlotPreset {
  id: string;
  name: string;
  description: string;
  buildSlots: () => TimeSlot[];
}

export const TIME_SLOT_PRESETS: TimeSlotPreset[] = [
  {
    id: 'german-90',
    name: 'University 90 min (c.t.)',
    description: '08:15–19:45 · 6 × 90 min',
    buildSlots: () => [
      { id: 'slot-1', label: 'Block 1', startMinutes: 8 * 60 + 15, endMinutes: 9 * 60 + 45 },
      { id: 'slot-2', label: 'Block 2', startMinutes: 10 * 60 + 15, endMinutes: 11 * 60 + 45 },
      { id: 'slot-3', label: 'Block 3', startMinutes: 12 * 60 + 15, endMinutes: 13 * 60 + 45 },
      { id: 'slot-4', label: 'Block 4', startMinutes: 14 * 60 + 15, endMinutes: 15 * 60 + 45 },
      { id: 'slot-5', label: 'Block 5', startMinutes: 16 * 60 + 15, endMinutes: 17 * 60 + 45 },
      { id: 'slot-6', label: 'Block 6', startMinutes: 18 * 60 + 15, endMinutes: 19 * 60 + 45 },
    ],
  },
  {
    id: 'hourly-60',
    name: 'Standard Hourly (60 min)',
    description: '08:00–18:00 · 10 × 60 min',
    buildSlots: () =>
      Array.from({ length: 10 }, (_, idx) => {
        const start = (8 + idx) * 60;
        return {
          id: `slot-h-${idx + 1}`,
          label: `${String(8 + idx).padStart(2, '0')}:00`,
          startMinutes: start,
          endMinutes: start + 60,
        };
      }),
  },
  {
    id: 'us-75',
    name: 'US Block (75 min)',
    description: '08:00–17:15 · 6 × 75 min',
    buildSlots: () => [
      { id: 'slot-us-1', label: 'Period 1', startMinutes: 8 * 60, endMinutes: 9 * 60 + 15 },
      { id: 'slot-us-2', label: 'Period 2', startMinutes: 9 * 60 + 30, endMinutes: 10 * 60 + 45 },
      { id: 'slot-us-3', label: 'Period 3', startMinutes: 11 * 60, endMinutes: 12 * 60 + 15 },
      { id: 'slot-us-4', label: 'Period 4', startMinutes: 13 * 60, endMinutes: 14 * 60 + 15 },
      { id: 'slot-us-5', label: 'Period 5', startMinutes: 14 * 60 + 30, endMinutes: 15 * 60 + 45 },
      { id: 'slot-us-6', label: 'Period 6', startMinutes: 16 * 60, endMinutes: 17 * 60 + 15 },
    ],
  },
  {
    id: 'school-45',
    name: 'School Periods (45 min)',
    description: '08:00–14:15 · 7 × 45 min',
    buildSlots: () => [
      { id: 'slot-sc-1', label: '1st Period', startMinutes: 8 * 60, endMinutes: 8 * 60 + 45 },
      { id: 'slot-sc-2', label: '2nd Period', startMinutes: 8 * 60 + 50, endMinutes: 9 * 60 + 35 },
      { id: 'slot-sc-3', label: '3rd Period', startMinutes: 9 * 60 + 55, endMinutes: 10 * 60 + 40 },
      { id: 'slot-sc-4', label: '4th Period', startMinutes: 10 * 60 + 45, endMinutes: 11 * 60 + 30 },
      { id: 'slot-sc-5', label: '5th Period', startMinutes: 11 * 60 + 50, endMinutes: 12 * 60 + 35 },
      { id: 'slot-sc-6', label: '6th Period', startMinutes: 12 * 60 + 40, endMinutes: 13 * 60 + 25 },
      { id: 'slot-sc-7', label: '7th Period', startMinutes: 13 * 60 + 30, endMinutes: 14 * 60 + 15 },
    ],
  },
  {
    id: 'empty',
    name: 'Custom (start blank)',
    description: 'No preset slots — build your own',
    buildSlots: () => [],
  },
];
