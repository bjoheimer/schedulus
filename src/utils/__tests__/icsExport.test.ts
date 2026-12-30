import { describe, expect, it } from 'vitest';
import { createSampleSchedules } from '../../constants/sampleData';
import {
  buildScheduleIcs,
  computeWeeklyEventDates,
  expandExcludedDates,
  foldIcsLine,
  previewIcsExport,
} from '../icsExport';

describe('iCalendar (.ics) export', () => {
  it('folds long lines cleanly to <= 75 octets and emits CRLF endings', () => {
    const longLine = `DESCRIPTION:${'A'.repeat(180)}`;
    const folded = foldIcsLine(longLine);
    const segments = folded.split('\r\n');
    expect(segments.length).toBeGreaterThan(2);
    for (const seg of segments) {
      expect(new TextEncoder().encode(seg).length).toBeLessThanOrEqual(75);
    }
    expect(segments[1].startsWith(' ')).toBe(true);
  });

  it('expands single-day and multi-day holiday exclusions accurately', () => {
    const excluded = expandExcludedDates([
      { id: 'h1', startDate: '2026-10-26', endDate: '2026-10-26', label: 'National Holiday' },
      { id: 'h2', startDate: '2026-12-21', endDate: '2026-12-25', label: 'Winter Break' },
    ]);

    expect(excluded.has('2026-10-26')).toBe(true);
    expect(excluded.has('2026-12-21')).toBe(true);
    expect(excluded.has('2026-12-25')).toBe(true);
    expect(excluded.has('2026-12-26')).toBe(false);

    // Mondays (day=0) between Oct 12 and Nov 2 skipping Oct 26
    const { validDates, excludedOccurrences } = computeWeeklyEventDates(
      0,
      '2026-10-12',
      '2026-11-02',
      excluded
    );
    expect(validDates).toEqual(['2026-10-12', '2026-10-19', '2026-11-02']);
    expect(excludedOccurrences).toEqual(['2026-10-26']);
  });

  it('omits hidden modules, shifts DTSTART if first day is a holiday, and emits EXDATEs', () => {
    const [sample] = createSampleSchedules();
    // Hide Machine Learning Seminar (mod-ml)
    const modified = {
      ...sample,
      modules: sample.modules.map((m) =>
        m.id === 'mod-ml' ? { ...m, visible: false } : m
      ),
    };

    const options = {
      includeClasses: true,
      startDate: '2026-10-12', // Monday (Algorithms has Mon + Wed)
      endDate: '2026-11-04',   // Includes Wed Nov 4 so Wed Oct 28 is an inner EXDATE
      exclusions: [
        // Single-day holiday on the very first Monday (Oct 12) + single-day holiday on Oct 28 (Wed)
        { id: 'h-mon1', startDate: '2026-10-12', endDate: '2026-10-12' },
        { id: 'h-wed3', startDate: '2026-10-28', endDate: '2026-10-28' },
      ],
      includeExams: true,
      includeDescriptions: true,
      timeZone: 'Europe/Berlin',
    };

    const stats = previewIcsExport(modified, options);
    // 8 visible classes (9 total minus 1 ML Seminar), 4 visible exams (5 minus 1 ML Oral)
    expect(stats.classSeriesCount).toBe(8);
    expect(stats.examEventCount).toBe(4);
    // Oct 12 skips 2 Monday events (Algo + OS) + Oct 28 skips 2 Wednesday events (Algo + LinAlg Tut) = 4
    expect(stats.skippedHolidayOccurrences).toBe(4);

    const ics = buildScheduleIcs(modified, options);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);

    // Hidden module must not appear
    expect(ics).not.toContain('Machine Learning Seminar');

    // First Monday Algo lecture skipped Oct 12 -> starts Oct 19
    expect(ics).toContain('DTSTART:20261019T081500');
    // Wednesday Algo lecture starts Oct 14, skips Oct 28 -> EXDATE:20261028T081500
    expect(ics).toContain('EXDATE:20261028T081500');

    // Timed exam included
    expect(ics).toContain('Exam: [CS201] Algorithms & Data Structures (Midterm)');
    expect(ics).toContain('DTSTART:20270118T100000');
  });

  it('exports date-only exams as all-day events with exclusive next-day DTEND', () => {
    const [sample] = createSampleSchedules();
    const dateOnlySchedule = {
      ...sample,
      modules: [
        {
          ...sample.modules[0],
          description: 'Oral exam details',
          exams: [{ id: 'ex-all', date: '2027-02-28', label: 'Oral Exam' }],
        },
      ],
      events: [],
    };

    const ics = buildScheduleIcs(dateOnlySchedule, {
      includeClasses: false,
      startDate: '',
      endDate: '',
      exclusions: [],
      includeExams: true,
      includeDescriptions: true,
      timeZone: 'Europe/Oslo',
    });

    expect(ics).toContain('DTSTART;VALUE=DATE:20270228');
    expect(ics).toContain('DTEND;VALUE=DATE:20270301');
    expect(ics).toContain('DESCRIPTION:Oral exam details');
  });

  it('excludes unselected alternative groups and includes active group label in summary', () => {
    const [sample] = createSampleSchedules();
    const ics = buildScheduleIcs(sample, {
      includeClasses: true,
      startDate: '2026-10-12',
      endDate: '2026-10-23',
      exclusions: [],
      includeExams: false,
      includeDescriptions: false,
      timeZone: 'Europe/Berlin',
    });

    expect(ics).toContain('Exercise · Group B');
    expect(ics).not.toContain('Exercise · Group A');
    expect(ics).not.toContain('MI 02.07.014');
  });
});
