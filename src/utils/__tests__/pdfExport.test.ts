import { describe, expect, it } from 'vitest';
import { createSampleSchedules } from '../../constants/sampleData';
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
});
