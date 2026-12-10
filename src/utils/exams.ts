import { DEFAULT_SETTINGS } from '../constants/settings';
import type {
  DateFormatId,
  ExamEntry,
  ModuleItem,
  PrepThresholds,
  Schedule,
  WeekStartId,
} from '../types/schedule';

const MS_PER_DAY = 86_400_000;

export interface ParsedIsoDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface ActiveExamItem {
  exam: ExamEntry;
  module: ModuleItem;
}

export type PrepSeverity = 'conflict' | 'tight' | 'moderate' | 'comfortable';

export interface ExamGap {
  fromExam: ActiveExamItem;
  toExam: ActiveExamItem;
  calendarDaysDiff: number; // 0 = same day, 1 = next day, 6 = 6 days apart
  fullPrepDays: number; // max(0, calendarDaysDiff - 1)
  severity: PrepSeverity;
  prepDateStrings: string[]; // all YYYY-MM-DD dates strictly between fromExam.date and toExam.date
}

export interface ExamSummary {
  totalActiveExams: number;
  totalHiddenExams: number;
  firstDate: string | null;
  lastDate: string | null;
  totalSpanDays: number;
  sameDayCollisionCount: number;
  shortestPrepDays: number | null;
  averagePrepDays: number | null;
}

export interface CalendarDayCell {
  isoDate: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export interface ExamMonthTab {
  year: number;
  month: number;
  key: string;
  label: string;
  count: number;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function parseIsoDate(iso: string): ParsedIsoDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatIsoDate(year: number, month: number, day: number): string {
  const dt = new Date(Date.UTC(year, month - 1, day));
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDaysToIsoDate(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const utc = Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays);
  const dt = new Date(utc);
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffCalendarDays(isoStart: string, isoEnd: string): number {
  const a = parseIsoDate(isoStart);
  const b = parseIsoDate(isoEnd);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / MS_PER_DAY);
}

export function formatReadableDate(
  iso: string,
  opts?: {
    includeYear?: boolean;
    weekday?: 'short' | 'long';
    dateFormat?: DateFormatId;
  }
): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  const fmt = opts?.dateFormat ?? 'us';
  const mStr = MONTH_SHORT[parsed.month - 1];
  const mm = String(parsed.month).padStart(2, '0');
  const dd = String(parsed.day).padStart(2, '0');

  let base: string;
  if (fmt === 'eu') {
    base = opts?.includeYear
      ? `${dd}.${mm}.${parsed.year}`
      : `${parsed.day} ${mStr}`;
  } else if (fmt === 'iso') {
    base = opts?.includeYear ? `${parsed.year}-${mm}-${dd}` : `${mm}-${dd}`;
  } else {
    base = opts?.includeYear
      ? `${mm}/${dd}/${parsed.year}`
      : `${mStr} ${parsed.day}`;
  }

  if (!opts?.weekday) return base;
  const wIdx = dt.getUTCDay();
  const wStr = opts.weekday === 'long' ? WEEKDAY_LONG[wIdx] : WEEKDAY_SHORT[wIdx];
  return `${wStr}, ${base}`;
}

export function getMonthTitle(year: number, month: number): string {
  return `${MONTH_LONG[month - 1] ?? ''} ${year}`.trim();
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function getActiveExams(schedule: Schedule): ActiveExamItem[] {
  const items: ActiveExamItem[] = [];
  for (const mod of schedule.modules) {
    if (!mod.visible) continue;
    for (const exam of mod.exams ?? []) {
      if (!parseIsoDate(exam.date)) continue;
      items.push({ exam, module: mod });
    }
  }

  items.sort((a, b) => {
    if (a.exam.date !== b.exam.date) return a.exam.date.localeCompare(b.exam.date);
    const timeA = a.exam.startTime || '99:99';
    const timeB = b.exam.startTime || '99:99';
    if (timeA !== timeB) return timeA.localeCompare(timeB);
    const nameCmp = a.module.name.localeCompare(b.module.name);
    if (nameCmp !== 0) return nameCmp;
    return a.exam.id.localeCompare(b.exam.id);
  });

  return items;
}

export function classifyPrepSeverity(
  calendarDaysDiff: number,
  fullPrepDays: number,
  thresholds: PrepThresholds = DEFAULT_SETTINGS.prepThresholds
): PrepSeverity {
  if (calendarDaysDiff <= 0) return 'conflict';
  if (fullPrepDays <= thresholds.tightMaxDays) return 'tight';
  if (fullPrepDays < thresholds.comfortableMinDays) return 'moderate';
  return 'comfortable';
}

export function computeExamGaps(
  sortedExams: ActiveExamItem[],
  thresholds: PrepThresholds = DEFAULT_SETTINGS.prepThresholds
): ExamGap[] {
  if (sortedExams.length < 2) return [];
  const gaps: ExamGap[] = [];

  for (let i = 0; i < sortedExams.length - 1; i++) {
    const fromExam = sortedExams[i];
    const toExam = sortedExams[i + 1];
    const calendarDaysDiff = Math.max(
      0,
      diffCalendarDays(fromExam.exam.date, toExam.exam.date)
    );
    const fullPrepDays = Math.max(0, calendarDaysDiff - 1);
    const severity = classifyPrepSeverity(calendarDaysDiff, fullPrepDays, thresholds);

    const prepDateStrings: string[] = [];
    for (let d = 1; d < calendarDaysDiff; d++) {
      prepDateStrings.push(addDaysToIsoDate(fromExam.exam.date, d));
    }

    gaps.push({
      fromExam,
      toExam,
      calendarDaysDiff,
      fullPrepDays,
      severity,
      prepDateStrings,
    });
  }

  return gaps;
}

export function computeExamSummary(
  schedule: Schedule,
  sortedExams: ActiveExamItem[],
  gaps: ExamGap[]
): ExamSummary {
  let totalHiddenExams = 0;
  for (const mod of schedule.modules) {
    if (mod.visible) continue;
    for (const exam of mod.exams ?? []) {
      if (parseIsoDate(exam.date)) totalHiddenExams++;
    }
  }

  if (sortedExams.length === 0) {
    return {
      totalActiveExams: 0,
      totalHiddenExams,
      firstDate: null,
      lastDate: null,
      totalSpanDays: 0,
      sameDayCollisionCount: 0,
      shortestPrepDays: null,
      averagePrepDays: null,
    };
  }

  const firstDate = sortedExams[0].exam.date;
  const lastDate = sortedExams[sortedExams.length - 1].exam.date;
  const totalSpanDays = diffCalendarDays(firstDate, lastDate) + 1;

  const dateCounts = new Map<string, number>();
  for (const item of sortedExams) {
    dateCounts.set(item.exam.date, (dateCounts.get(item.exam.date) ?? 0) + 1);
  }
  let sameDayCollisionCount = 0;
  for (const count of dateCounts.values()) {
    if (count > 1) sameDayCollisionCount++;
  }

  if (gaps.length === 0) {
    return {
      totalActiveExams: sortedExams.length,
      totalHiddenExams,
      firstDate,
      lastDate,
      totalSpanDays,
      sameDayCollisionCount,
      shortestPrepDays: null,
      averagePrepDays: null,
    };
  }

  let shortestPrepDays = Infinity;
  let sumPrepDays = 0;
  for (const gap of gaps) {
    if (gap.fullPrepDays < shortestPrepDays) {
      shortestPrepDays = gap.fullPrepDays;
    }
    sumPrepDays += gap.fullPrepDays;
  }

  return {
    totalActiveExams: sortedExams.length,
    totalHiddenExams,
    firstDate,
    lastDate,
    totalSpanDays,
    sameDayCollisionCount,
    shortestPrepDays,
    averagePrepDays: Math.round((sumPrepDays / gaps.length) * 10) / 10,
  };
}

export function getWeekdayHeaders(weekStartsOn: WeekStartId = 'monday'): string[] {
  return weekStartsOn === 'sunday'
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
}

/**
 * Generates a Monday-first or Sunday-first calendar grid (35 or 42 cells)
 * for the given year & 1-based month.
 */
export function getMonthCalendarCells(
  year: number,
  month: number,
  todayIso = getTodayIsoDate(),
  weekStartsOn: WeekStartId = 'monday'
): CalendarDayCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const utcDay = firstOfMonth.getUTCDay(); // 0 = Sun ... 6 = Sat
  const startOffset = weekStartsOn === 'sunday' ? utcDay : (utcDay + 6) % 7;
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(Date.UTC(year, month - 1, 1 - startOffset + i));
    const cYear = dt.getUTCFullYear();
    const cMonth = dt.getUTCMonth() + 1;
    const cDay = dt.getUTCDate();
    const isoDate = formatIsoDate(cYear, cMonth, cDay);
    const weekday = dt.getUTCDay();

    cells.push({
      isoDate,
      dayOfMonth: cDay,
      inCurrentMonth: cYear === year && cMonth === month,
      isToday: isoDate === todayIso,
      isWeekend: weekday === 0 || weekday === 6,
    });
  }

  return cells;
}

export function getExamMonths(sortedExams: ActiveExamItem[]): ExamMonthTab[] {
  const map = new Map<string, ExamMonthTab>();

  for (const item of sortedExams) {
    const parsed = parseIsoDate(item.exam.date);
    if (!parsed) continue;
    const key = `${parsed.year}-${String(parsed.month).padStart(2, '0')}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        year: parsed.year,
        month: parsed.month,
        key,
        label: `${MONTH_SHORT[parsed.month - 1]} ${parsed.year}`,
        count: 1,
      });
    }
  }

  return Array.from(map.values());
}
