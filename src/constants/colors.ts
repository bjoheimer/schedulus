import type { DayOfWeek, EventKind, ModuleColorId } from '../types/schedule';

export interface ModuleColorTheme {
  id: ModuleColorId;
  label: string;
  swatchHex: string;
  bgHex: string;
  borderHex: string;
  textHex: string;
  darkBgHex: string;
  darkTextHex: string;
  accentRgb: [number, number, number];
  fillRgb: [number, number, number];
  textRgb: [number, number, number];
  borderRgb: [number, number, number];
}

export const MODULE_COLOR_ORDER: ModuleColorId[] = [
  'indigo',
  'blue',
  'sky',
  'teal',
  'emerald',
  'lime',
  'amber',
  'orange',
  'rose',
  'pink',
  'purple',
  'slate',
];

export const MODULE_COLORS: Record<ModuleColorId, ModuleColorTheme> = {
  indigo: {
    id: 'indigo',
    label: 'Indigo',
    swatchHex: '#4F46E5',
    bgHex: '#EEF2FF',
    borderHex: '#C7D2FE',
    textHex: '#312E81',
    darkBgHex: 'rgba(79, 70, 229, 0.18)',
    darkTextHex: '#C7D2FE',
    accentRgb: [79, 70, 229],
    fillRgb: [238, 242, 255],
    textRgb: [49, 46, 129],
    borderRgb: [199, 210, 254],
  },
  blue: {
    id: 'blue',
    label: 'Blue',
    swatchHex: '#2563EB',
    bgHex: '#EFF6FF',
    borderHex: '#BFDBFE',
    textHex: '#1E3A8A',
    darkBgHex: 'rgba(37, 99, 235, 0.18)',
    darkTextHex: '#BFDBFE',
    accentRgb: [37, 99, 235],
    fillRgb: [239, 246, 255],
    textRgb: [30, 58, 138],
    borderRgb: [191, 219, 254],
  },
  sky: {
    id: 'sky',
    label: 'Sky',
    swatchHex: '#0284C7',
    bgHex: '#F0F9FF',
    borderHex: '#BAE6FD',
    textHex: '#0C4A6E',
    darkBgHex: 'rgba(2, 132, 199, 0.18)',
    darkTextHex: '#BAE6FD',
    accentRgb: [2, 132, 199],
    fillRgb: [240, 249, 255],
    textRgb: [12, 74, 110],
    borderRgb: [186, 230, 253],
  },
  teal: {
    id: 'teal',
    label: 'Teal',
    swatchHex: '#0D9488',
    bgHex: '#F0FDFA',
    borderHex: '#99F6E4',
    textHex: '#134E4A',
    darkBgHex: 'rgba(13, 148, 136, 0.18)',
    darkTextHex: '#99F6E4',
    accentRgb: [13, 148, 136],
    fillRgb: [240, 253, 250],
    textRgb: [19, 78, 74],
    borderRgb: [153, 246, 228],
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    swatchHex: '#059669',
    bgHex: '#ECFDF5',
    borderHex: '#A7F3D0',
    textHex: '#064E3B',
    darkBgHex: 'rgba(5, 150, 105, 0.18)',
    darkTextHex: '#A7F3D0',
    accentRgb: [5, 150, 105],
    fillRgb: [236, 253, 245],
    textRgb: [6, 78, 59],
    borderRgb: [167, 243, 208],
  },
  lime: {
    id: 'lime',
    label: 'Lime',
    swatchHex: '#65A30D',
    bgHex: '#F7FEE7',
    borderHex: '#D9F99D',
    textHex: '#365314',
    darkBgHex: 'rgba(101, 163, 13, 0.18)',
    darkTextHex: '#D9F99D',
    accentRgb: [101, 163, 13],
    fillRgb: [247, 254, 231],
    textRgb: [54, 83, 20],
    borderRgb: [217, 249, 157],
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    swatchHex: '#D97706',
    bgHex: '#FFFBEB',
    borderHex: '#FDE68A',
    textHex: '#78350F',
    darkBgHex: 'rgba(217, 119, 6, 0.18)',
    darkTextHex: '#FDE68A',
    accentRgb: [217, 119, 6],
    fillRgb: [255, 251, 235],
    textRgb: [120, 53, 15],
    borderRgb: [253, 230, 138],
  },
  orange: {
    id: 'orange',
    label: 'Orange',
    swatchHex: '#EA580C',
    bgHex: '#FFF7ED',
    borderHex: '#FED7AA',
    textHex: '#7C2D12',
    darkBgHex: 'rgba(234, 88, 12, 0.18)',
    darkTextHex: '#FED7AA',
    accentRgb: [234, 88, 12],
    fillRgb: [255, 247, 237],
    textRgb: [124, 45, 18],
    borderRgb: [254, 215, 170],
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    swatchHex: '#E11D48',
    bgHex: '#FFF1F2',
    borderHex: '#FECDD3',
    textHex: '#881337',
    darkBgHex: 'rgba(225, 29, 72, 0.18)',
    darkTextHex: '#FECDD3',
    accentRgb: [225, 29, 72],
    fillRgb: [255, 241, 242],
    textRgb: [136, 19, 55],
    borderRgb: [254, 205, 211],
  },
  pink: {
    id: 'pink',
    label: 'Pink',
    swatchHex: '#DB2777',
    bgHex: '#FDF2F8',
    borderHex: '#FBCFE8',
    textHex: '#831843',
    darkBgHex: 'rgba(219, 39, 119, 0.18)',
    darkTextHex: '#FBCFE8',
    accentRgb: [219, 39, 119],
    fillRgb: [253, 242, 248],
    textRgb: [131, 24, 67],
    borderRgb: [251, 207, 232],
  },
  purple: {
    id: 'purple',
    label: 'Purple',
    swatchHex: '#7C3AED',
    bgHex: '#F5F3FF',
    borderHex: '#DDD6FE',
    textHex: '#4C1D95',
    darkBgHex: 'rgba(124, 58, 237, 0.18)',
    darkTextHex: '#DDD6FE',
    accentRgb: [124, 58, 237],
    fillRgb: [245, 243, 255],
    textRgb: [76, 29, 149],
    borderRgb: [221, 214, 254],
  },
  slate: {
    id: 'slate',
    label: 'Slate',
    swatchHex: '#475569',
    bgHex: '#F8FAFC',
    borderHex: '#CBD5E1',
    textHex: '#1E293B',
    darkBgHex: 'rgba(100, 116, 139, 0.22)',
    darkTextHex: '#E2E8F0',
    accentRgb: [71, 85, 105],
    fillRgb: [248, 250, 252],
    textRgb: [30, 41, 59],
    borderRgb: [203, 213, 225],
  },
};

export interface EventKindMeta {
  id: EventKind;
  label: string;
  shortLabel: string;
}

export const EVENT_KINDS: EventKindMeta[] = [
  { id: 'lecture', label: 'Lecture', shortLabel: 'Lec' },
  { id: 'exercise', label: 'Exercise', shortLabel: 'Ex' },
  { id: 'tutorial', label: 'Tutorial', shortLabel: 'Tut' },
  { id: 'lab', label: 'Lab', shortLabel: 'Lab' },
  { id: 'seminar', label: 'Seminar', shortLabel: 'Sem' },
  { id: 'other', label: 'Other', shortLabel: 'Other' },
];

export const EVENT_KIND_MAP: Record<EventKind, EventKindMeta> = Object.fromEntries(
  EVENT_KINDS.map((k) => [k.id, k])
) as Record<EventKind, EventKindMeta>;

export interface DayMeta {
  index: DayOfWeek;
  short: string;
  full: string;
}

export const DAYS_OF_WEEK: DayMeta[] = [
  { index: 0, short: 'Mon', full: 'Monday' },
  { index: 1, short: 'Tue', full: 'Tuesday' },
  { index: 2, short: 'Wed', full: 'Wednesday' },
  { index: 3, short: 'Thu', full: 'Thursday' },
  { index: 4, short: 'Fri', full: 'Friday' },
  { index: 5, short: 'Sat', full: 'Saturday' },
  { index: 6, short: 'Sun', full: 'Sunday' },
];
