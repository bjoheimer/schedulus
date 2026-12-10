import { describe, expect, it } from 'vitest';
import { createSampleSchedules } from '../../constants/sampleData';
import {
  computeExamGaps,
  computeExamSummary,
  diffCalendarDays,
  formatReadableDate,
  getActiveExams,
  getExamMonths,
  getMonthCalendarCells,
} from '../exams';

describe('exam calendar and preparation time utilities', () => {
  it('formats dates in EU, US, and ISO formats', () => {
    expect(
      formatReadableDate('2027-02-18', { includeYear: true, dateFormat: 'eu' })
    ).toBe('18.02.2027');
    expect(formatReadableDate('2027-02-18', { dateFormat: 'eu' })).toBe('18 Feb');
    expect(
      formatReadableDate('2027-02-18', { includeYear: true, dateFormat: 'us' })
    ).toBe('02/18/2027');
    expect(formatReadableDate('2027-02-18', { dateFormat: 'us' })).toBe('Feb 18');
    expect(
      formatReadableDate('2027-02-18', { includeYear: true, dateFormat: 'iso' })
    ).toBe('2027-02-18');
  });

  it('computes exact calendar day differences across month, year, and leap boundaries', () => {
    expect(diffCalendarDays('2027-01-30', '2027-02-02')).toBe(3);
    expect(diffCalendarDays('2026-12-30', '2027-01-02')).toBe(3);
    expect(diffCalendarDays('2028-02-28', '2028-03-01')).toBe(2); // 2028 is leap year
    expect(diffCalendarDays('2027-02-15', '2027-02-15')).toBe(0);
  });

  it('collects only visible modules exams and sorts chronologically', () => {
    const [sample] = createSampleSchedules();
    const activeAll = getActiveExams(sample);
    expect(activeAll.map((i) => i.exam.date)).toEqual([
      '2027-01-18',
      '2027-02-08',
      '2027-02-15',
      '2027-02-18',
      '2027-02-19',
    ]);

    // Toggle Machine Learning off
    const modified = {
      ...sample,
      modules: sample.modules.map((m) =>
        m.id === 'mod-ml' ? { ...m, visible: false } : m
      ),
    };
    const filtered = getActiveExams(modified);
    expect(filtered).toHaveLength(4);
    expect(filtered.some((i) => i.module.id === 'mod-ml')).toBe(false);

    const gaps = computeExamGaps(filtered);
    const summary = computeExamSummary(modified, filtered, gaps);
    expect(summary.totalActiveExams).toBe(4);
    expect(summary.totalHiddenExams).toBe(1);
  });

  it('computes preparation gaps and severities accurately', () => {
    const [sample] = createSampleSchedules();
    const baseMod = sample.modules[0];

    const exams = [
      {
        module: baseMod,
        exam: { id: 'e1', date: '2027-02-01', label: 'E1', startTime: '09:00' },
      },
      {
        module: baseMod,
        exam: { id: 'e2', date: '2027-02-01', label: 'E2', startTime: '14:00' },
      },
      {
        module: baseMod,
        exam: { id: 'e3', date: '2027-02-02', label: 'E3', startTime: '10:00' },
      },
      {
        module: baseMod,
        exam: { id: 'e4', date: '2027-02-05', label: 'E4', startTime: '10:00' },
      },
      {
        module: baseMod,
        exam: { id: 'e5', date: '2027-02-12', label: 'E5', startTime: '10:00' },
      },
    ];

    const gaps = computeExamGaps(exams);
    expect(gaps).toHaveLength(4);

    // Same day (Feb 1 -> Feb 1)
    expect(gaps[0]).toMatchObject({
      calendarDaysDiff: 0,
      fullPrepDays: 0,
      severity: 'conflict',
      prepDateStrings: [],
    });

    // Back-to-back consecutive days (Feb 1 -> Feb 2)
    expect(gaps[1]).toMatchObject({
      calendarDaysDiff: 1,
      fullPrepDays: 0,
      severity: 'tight',
      prepDateStrings: [],
    });

    // 3 days apart -> 2 full prep days (Feb 3, Feb 4)
    expect(gaps[2]).toMatchObject({
      calendarDaysDiff: 3,
      fullPrepDays: 2,
      severity: 'tight',
      prepDateStrings: ['2027-02-03', '2027-02-04'],
    });

    // 7 days apart -> 6 full prep days
    expect(gaps[3]).toMatchObject({
      calendarDaysDiff: 7,
      fullPrepDays: 6,
      severity: 'comfortable',
    });
    expect(gaps[3].prepDateStrings).toHaveLength(6);
  });

  it('builds Monday-first and Sunday-first month calendar grids and month jump tabs', () => {
    const cells = getMonthCalendarCells(2027, 2, '2027-02-10', 'monday');
    // Feb 1, 2027 is a Monday -> starts directly on 2027-02-01, 28 days -> 35 cells
    expect(cells[0].isoDate).toBe('2027-02-01');
    expect(cells[0].inCurrentMonth).toBe(true);
    expect(cells.find((c) => c.isoDate === '2027-02-10')?.isToday).toBe(true);
    expect(cells.length).toBe(35);

    const sunCells = getMonthCalendarCells(2027, 2, '2027-02-10', 'sunday');
    // Feb 1, 2027 is a Monday -> Sunday-first starts on Jan 31, 2027
    expect(sunCells[0].isoDate).toBe('2027-01-31');
    expect(sunCells[0].inCurrentMonth).toBe(false);
    expect(sunCells[1].isoDate).toBe('2027-02-01');

    const [sample] = createSampleSchedules();
    const months = getExamMonths(getActiveExams(sample));
    expect(months).toEqual([
      { year: 2027, month: 1, key: '2027-01', label: 'Jan 2027', count: 1 },
      { year: 2027, month: 2, key: '2027-02', label: 'Feb 2027', count: 4 },
    ]);
  });

  it('respects custom preparation thresholds', () => {
    const [sample] = createSampleSchedules();
    const baseMod = sample.modules[0];
    const exams = [
      { module: baseMod, exam: { id: 'e1', date: '2027-02-01', label: 'E1' } },
      { module: baseMod, exam: { id: 'e2', date: '2027-02-05', label: 'E2' } }, // 3 full prep days
    ];
    const defaultGaps = computeExamGaps(exams);
    expect(defaultGaps[0].severity).toBe('moderate');

    const strictGaps = computeExamGaps(exams, {
      tightMaxDays: 4,
      comfortableMinDays: 10,
    });
    expect(strictGaps[0].severity).toBe('tight');
  });
});
