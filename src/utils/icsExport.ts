import { EVENT_KIND_MAP } from '../constants/colors';
import type { DayOfWeek, Schedule } from '../types/schedule';
import { addDaysToIsoDate, getActiveExams, parseIsoDate } from './exams';
import { minutesToTime, timeToMinutes } from './time';

export interface HolidayExclusion {
  id: string;
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD" (equals startDate for single-day holidays)
  label?: string;
}

export interface IcsExportOptions {
  includeClasses: boolean;
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD"
  exclusions: HolidayExclusion[];
  includeExams: boolean;
  includeDescriptions: boolean;
  timeZone?: string;
}

export interface IcsPreviewStats {
  classSeriesCount: number;
  totalClassOccurrences: number;
  skippedHolidayOccurrences: number;
  examEventCount: number;
}

/**
 * Escapes text fields per RFC 5545 section 3.3.11.
 */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Folds an iCalendar line at 75 UTF-8 octets using CRLF + single space continuation,
 * never splitting in the middle of a multi-byte UTF-8 character.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      limit = 75;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n');
}

function toCompactDate(iso: string): string {
  return iso.replace(/-/g, '');
}

function toCompactDateTime(iso: string, minutesFromMidnight: number): string {
  const hhmm = minutesToTime(minutesFromMidnight).replace(':', '');
  return `${toCompactDate(iso)}T${hhmm}00`;
}

function toUtcTimestamp(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/**
 * Expands both single-day and multi-day holiday exclusions into a Set of "YYYY-MM-DD" strings.
 */
export function expandExcludedDates(exclusions: HolidayExclusion[]): Set<string> {
  const excluded = new Set<string>();
  for (const item of exclusions) {
    const start = parseIsoDate(item.startDate);
    if (!start) continue;
    const end = parseIsoDate(item.endDate || item.startDate);
    if (!end) {
      excluded.add(item.startDate);
      continue;
    }

    const from = item.startDate <= item.endDate ? item.startDate : item.endDate;
    const to = item.startDate <= item.endDate ? item.endDate : item.startDate;

    let cursor = from;
    // Guard against accidentally huge ranges (> 400 days)
    for (let i = 0; i < 400 && cursor <= to; i++) {
      excluded.add(cursor);
      cursor = addDaysToIsoDate(cursor, 1);
    }
  }
  return excluded;
}

/**
 * Computes all weekly occurrence dates for a weekday within [startDate, endDate],
 * partitioned into validDates and excludedOccurrences.
 */
export function computeWeeklyEventDates(
  day: DayOfWeek,
  startDate: string,
  endDate: string,
  excludedDates: Set<string>
): { validDates: string[]; excludedOccurrences: string[] } {
  const parsedStart = parseIsoDate(startDate);
  const parsedEnd = parseIsoDate(endDate);
  if (!parsedStart || !parsedEnd || startDate > endDate) {
    return { validDates: [], excludedOccurrences: [] };
  }

  const startUtc = new Date(
    Date.UTC(parsedStart.year, parsedStart.month - 1, parsedStart.day)
  );
  // Monday = 0 ... Sunday = 6
  const startWeekday = (startUtc.getUTCDay() + 6) % 7;
  const delta = (day - startWeekday + 7) % 7;
  let cursor = addDaysToIsoDate(startDate, delta);

  const validDates: string[] = [];
  const excludedOccurrences: string[] = [];

  for (let i = 0; i < 100 && cursor <= endDate; i++) {
    if (excludedDates.has(cursor)) {
      excludedOccurrences.push(cursor);
    } else {
      validDates.push(cursor);
    }
    cursor = addDaysToIsoDate(cursor, 7);
  }

  return { validDates, excludedOccurrences };
}

function getVisibleWeeklyEvents(schedule: Schedule) {
  const moduleMap = new Map(schedule.modules.map((m) => [m.id, m]));
  return schedule.events.filter((evt) => {
    if (!evt.moduleId) return true;
    return moduleMap.get(evt.moduleId)?.visible ?? false;
  });
}

export function previewIcsExport(
  schedule: Schedule,
  options: IcsExportOptions
): IcsPreviewStats {
  const excludedDates = expandExcludedDates(options.exclusions);
  let classSeriesCount = 0;
  let totalClassOccurrences = 0;
  let skippedHolidayOccurrences = 0;

  if (options.includeClasses && options.startDate && options.endDate) {
    const visibleEvents = getVisibleWeeklyEvents(schedule);
    for (const evt of visibleEvents) {
      const { validDates, excludedOccurrences } = computeWeeklyEventDates(
        evt.day,
        options.startDate,
        options.endDate,
        excludedDates
      );
      if (validDates.length > 0) {
        classSeriesCount += 1;
        totalClassOccurrences += validDates.length;
      }
      skippedHolidayOccurrences += excludedOccurrences.length;
    }
  }

  const examEventCount = options.includeExams
    ? getActiveExams(schedule).length
    : 0;

  return {
    classSeriesCount,
    totalClassOccurrences,
    skippedHolidayOccurrences,
    examEventCount,
  };
}

export function buildScheduleIcs(
  schedule: Schedule,
  options: IcsExportOptions
): string {
  const timeZone =
    options.timeZone ||
    (typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : 'UTC') ||
    'UTC';

  const dtStamp = toUtcTimestamp();
  const excludedDates = expandExcludedDates(options.exclusions);
  const moduleMap = new Map(schedule.modules.map((m) => [m.id, m]));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Schedulus//Semester Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(schedule.name || 'Semester Schedule')}`,
    `X-WR-TIMEZONE:${escapeIcsText(timeZone)}`,
  ];

  // 1. Recurring weekly class events
  if (options.includeClasses && options.startDate && options.endDate) {
    const visibleEvents = getVisibleWeeklyEvents(schedule);

    for (const evt of visibleEvents) {
      const { validDates, excludedOccurrences } = computeWeeklyEventDates(
        evt.day,
        options.startDate,
        options.endDate,
        excludedDates
      );
      if (validDates.length === 0) continue;

      const firstDate = validDates[0];
      const lastDate = validDates[validDates.length - 1];
      const mod = evt.moduleId ? moduleMap.get(evt.moduleId) : undefined;
      const kindLabel = EVENT_KIND_MAP[evt.kind]?.label ?? evt.kind;
      const codePrefix = mod?.shortCode ? `[${mod.shortCode}] ` : '';
      const summary = `${codePrefix}${evt.title || mod?.name || 'Event'} (${kindLabel})`;

      const descParts: string[] = [];
      if (evt.notes) descParts.push(evt.notes);
      if (options.includeDescriptions && mod?.description) {
        descParts.push(mod.description);
      }

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${evt.id}@schedulus.local`);
      lines.push(`DTSTAMP:${dtStamp}`);
      lines.push(`DTSTART:${toCompactDateTime(firstDate, evt.startMinutes)}`);
      lines.push(`DTEND:${toCompactDateTime(firstDate, evt.endMinutes)}`);

      if (validDates.length > 1) {
        lines.push(`RRULE:FREQ=WEEKLY;UNTIL=${toCompactDate(lastDate)}T235959`);

        const innerExcluded = excludedOccurrences.filter(
          (d) => d > firstDate && d < lastDate
        );
        if (innerExcluded.length > 0) {
          const exDates = innerExcluded
            .map((d) => toCompactDateTime(d, evt.startMinutes))
            .join(',');
          lines.push(`EXDATE:${exDates}`);
        }
      }

      lines.push(`SUMMARY:${escapeIcsText(summary)}`);
      if (evt.location) {
        lines.push(`LOCATION:${escapeIcsText(evt.location)}`);
      }
      if (descParts.length > 0) {
        lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n\n'))}`);
      }
      lines.push('END:VEVENT');
    }
  }

  // 2. Active exam events
  if (options.includeExams) {
    const activeExams = getActiveExams(schedule);

    for (const { exam, module } of activeExams) {
      const codePrefix = module.shortCode ? `[${module.shortCode}] ` : '';
      const summary = `Exam: ${codePrefix}${module.name} (${exam.label})`;

      const descParts: string[] = [];
      if (exam.notes) descParts.push(exam.notes);
      if (options.includeDescriptions && module.description) {
        descParts.push(module.description);
      }

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${exam.id}@schedulus.local`);
      lines.push(`DTSTAMP:${dtStamp}`);

      if (exam.startTime) {
        const startMin = timeToMinutes(exam.startTime);
        const duration = exam.durationMinutes ?? 90;
        const endTotal = startMin + duration;
        const endDate =
          endTotal >= 1440 ? addDaysToIsoDate(exam.date, 1) : exam.date;
        const endMin = endTotal >= 1440 ? endTotal - 1440 : endTotal;

        lines.push(`DTSTART:${toCompactDateTime(exam.date, startMin)}`);
        lines.push(`DTEND:${toCompactDateTime(endDate, endMin)}`);
      } else {
        const nextDay = addDaysToIsoDate(exam.date, 1);
        lines.push(`DTSTART;VALUE=DATE:${toCompactDate(exam.date)}`);
        lines.push(`DTEND;VALUE=DATE:${toCompactDate(nextDay)}`);
      }

      lines.push(`SUMMARY:${escapeIcsText(summary)}`);
      if (exam.location) {
        lines.push(`LOCATION:${escapeIcsText(exam.location)}`);
      }
      if (descParts.length > 0) {
        lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n\n'))}`);
      }
      lines.push('END:VEVENT');
    }
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

export function exportScheduleToIcs(
  schedule: Schedule,
  options: IcsExportOptions
): void {
  const content = buildScheduleIcs(schedule, options);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const slug = schedule.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  anchor.href = url;
  anchor.download = `${slug || 'semester-schedule'}.ics`;
  anchor.click();
  URL.revokeObjectURL(url);
}
