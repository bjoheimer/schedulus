import { describe, expect, it } from 'vitest';
import { createSampleSchedules } from '../../constants/sampleData';
import { DEFAULT_SETTINGS } from '../../constants/settings';
import { buildExamsPdf, buildSchedulePdf, sanitizePdfText } from '../pdfExport';

describe('PDF export', () => {
  it('sanitizes unicode dashes and quotes for Helvetica rendering', () => {
    expect(sanitizePdfText('WS 2026/27 — “CS” • 08:15–09:45')).toBe(
      'WS 2026/27 - "CS" - 08:15-09:45'
    );
  });

  it('generates a valid landscape A4 PDF for the sample schedule with overlaps and custom events', () => {
    const [sample] = createSampleSchedules();
    const doc = buildSchedulePdf(sample);
    const buffer = doc.output('arraybuffer');
    expect(buffer.byteLength).toBeGreaterThan(1000);
  });

  it('generates a valid PDF even for an empty schedule', () => {
    const [sample] = createSampleSchedules();
    const emptySchedule = {
      ...sample,
      timeSlots: [],
      modules: [],
      events: [],
    };
    const doc = buildSchedulePdf(emptySchedule);
    const buffer = doc.output('arraybuffer');
    expect(buffer.byteLength).toBeGreaterThan(1000);
  });

  it('generates a valid exams overview PDF for sample and empty schedules', () => {
    const [sample] = createSampleSchedules();
    const doc = buildExamsPdf(sample);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(1000);

    const emptyDoc = buildExamsPdf({ ...sample, modules: [], events: [] });
    expect(emptyDoc.output('arraybuffer').byteLength).toBeGreaterThan(1000);
  });

  it('supports US Letter, 12h time, and US date format settings', () => {
    const [sample] = createSampleSchedules();
    const usSettings = {
      ...DEFAULT_SETTINGS,
      dateFormat: 'us' as const,
      timeFormat: '12h' as const,
      weekStartsOn: 'sunday' as const,
      creditUnit: 'Credits' as const,
      pdfPaperSize: 'letter' as const,
    };
    const schedDoc = buildSchedulePdf(sample, usSettings);
    expect(schedDoc.output('arraybuffer').byteLength).toBeGreaterThan(1000);
    const examsDoc = buildExamsPdf(sample, usSettings);
    expect(examsDoc.output('arraybuffer').byteLength).toBeGreaterThan(1000);
  });

  it('renders only active alternative groups into the timetable PDF', () => {
    const [sample] = createSampleSchedules();
    const doc = buildSchedulePdf(sample);
    const pdfText = doc.output();
    expect(pdfText).toContain('Group B');
    expect(pdfText).not.toContain('Group A');
  });
});
