import { jsPDF } from 'jspdf';
import { DAYS_OF_WEEK, EVENT_KIND_MAP, MODULE_COLORS } from '../constants/colors';
import {
  DEFAULT_SETTINGS,
  formatCreditBadge,
  orderDaysForWeekStart,
} from '../constants/settings';
import type { AppSettings, Schedule } from '../types/schedule';
import {
  computeExamGaps,
  computeExamSummary,
  formatReadableDate,
  getActiveExams,
} from './exams';
import { computeScheduleLayout } from './overlap';
import {
  computeGridBounds,
  formatDisplayTime,
  formatDurationHours,
  formatTimeString,
} from './time';

/**
 * Normalizes punctuation and strips unsupported Unicode characters so jsPDF's
 * built-in Helvetica font renders cleanly without garbled glyphs.
 */
export function sanitizePdfText(text: string): string {
  return text
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export function buildSchedulePdf(
  schedule: Schedule,
  settings: AppSettings = DEFAULT_SETTINGS
): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: settings.pdfPaperSize,
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  const moduleMap = new Map(schedule.modules.map((m) => [m.id, m]));
  const visibleEvents = schedule.events.filter((evt) => {
    if (!evt.moduleId) return true;
    const mod = moduleMap.get(evt.moduleId);
    return mod ? mod.visible : false;
  });

  const layout = computeScheduleLayout(visibleEvents);
  const { startMinutes: gridStart, endMinutes: gridEnd } = computeGridBounds(
    schedule.timeSlots,
    visibleEvents
  );
  const totalMinutes = Math.max(60, gridEnd - gridStart);

  // Weekly hours & active module count
  const totalEventMinutes = visibleEvents.reduce(
    (sum, evt) => sum + (evt.endMinutes - evt.startMinutes),
    0
  );
  const visibleModules = schedule.modules.filter((m) => m.visible);
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayFormatted = formatReadableDate(todayIso, {
    includeYear: true,
    dateFormat: settings.dateFormat,
  });

  // 1. Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(schedule.name || 'Semester Schedule'), marginX, 14);

  if (schedule.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(schedule.subtitle), marginX, 19.5);
  }

  // Right-aligned summary stats
  const summaryParts = [
    `${visibleModules.length} module${visibleModules.length === 1 ? '' : 's'}`,
    formatDurationHours(totalEventMinutes),
    `Exported ${todayFormatted}`,
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const summaryText = sanitizePdfText(summaryParts.join('  |  '));
  doc.text(summaryText, pageWidth - marginX, 14, { align: 'right' });

  if (layout.conflicts.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(225, 29, 72);
    doc.text(
      `${layout.conflicts.length} overlap${layout.conflicts.length === 1 ? '' : 's'} detected`,
      pageWidth - marginX,
      19.5,
      { align: 'right' }
    );
  }

  // Header divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX, 22.5, pageWidth - marginX, 22.5);

  // 2. Timetable Grid
  const rawDays =
    schedule.activeDays.length > 0 ? schedule.activeDays : ([0, 1, 2, 3, 4] as const);
  const activeDays = orderDaysForWeekStart([...rawDays], settings.weekStartsOn);
  const gutterWidth = settings.timeFormat === '12h' ? 28 : 25;
  const gridLeft = marginX + gutterWidth;
  const gridRight = pageWidth - marginX;
  const gridWidth = gridRight - gridLeft;
  const dayColWidth = gridWidth / activeDays.length;

  const headerTop = 25;
  const headerHeight = 8;
  const gridTop = headerTop + headerHeight;
  const gridBottom = pageHeight - 33;
  const gridHeight = gridBottom - gridTop;

  const minToY = (minutes: number): number =>
    gridTop + ((minutes - gridStart) / totalMinutes) * gridHeight;

  // Background frame
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.rect(gridLeft, gridTop, gridWidth, gridHeight);

  // Configured university time slot bands (background)
  for (const slot of schedule.timeSlots) {
    if (slot.endMinutes <= gridStart || slot.startMinutes >= gridEnd) continue;
    const y1 = minToY(Math.max(gridStart, slot.startMinutes));
    const y2 = minToY(Math.min(gridEnd, slot.endMinutes));
    const h = y2 - y1;
    if (h <= 0) continue;

    doc.setFillColor(248, 250, 252);
    doc.rect(gridLeft, y1, gridWidth, h, 'F');

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(gridLeft, y1, gridRight, y1);
    doc.line(gridLeft, y2, gridRight, y2);

    // Gutter slot label
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    const labelY = Math.min(y2 - 1.5, y1 + 3.8);
    doc.text(sanitizePdfText(slot.label), marginX + gutterWidth - 2, labelY, {
      align: 'right',
    });

    if (h >= 7) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.7);
      doc.setTextColor(148, 163, 184);
      doc.text(
        sanitizePdfText(
          `${formatDisplayTime(slot.startMinutes, settings.timeFormat)}-${formatDisplayTime(slot.endMinutes, settings.timeFormat)}`
        ),
        marginX + gutterWidth - 2,
        Math.min(y2 - 1, labelY + 3.2),
        { align: 'right' }
      );
    }
  }

  // Faint hour lines when no slots or to orient custom events
  const firstHour = Math.ceil(gridStart / 60) * 60;
  for (let m = firstHour; m <= gridEnd; m += 60) {
    const y = minToY(m);
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.15);
    doc.line(gridLeft, y, gridRight, y);

    // Show hour ticks in gutter if no slots are configured
    if (schedule.timeSlots.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        sanitizePdfText(formatDisplayTime(m, settings.timeFormat)),
        marginX + gutterWidth - 2,
        y + 2.2,
        { align: 'right' }
      );
    }
  }

  // Day headers & vertical dividers
  doc.setFillColor(241, 245, 249);
  doc.rect(gridLeft, headerTop, gridWidth, headerHeight, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.rect(gridLeft, headerTop, gridWidth, headerHeight);

  activeDays.forEach((dayIdx, colIdx) => {
    const x = gridLeft + colIdx * dayColWidth;
    const dayMeta = DAYS_OF_WEEK.find((d) => d.index === dayIdx);

    if (colIdx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(x, headerTop, x, gridBottom);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(dayMeta ? dayMeta.full : `Day ${dayIdx}`, x + dayColWidth / 2, headerTop + 5.3, {
      align: 'center',
    });

    // Events in this day column
    const dayEvents = layout.byDay.get(dayIdx) ?? [];
    for (const item of dayEvents) {
      const evt = item.event;
      const mod = evt.moduleId ? moduleMap.get(evt.moduleId) : undefined;
      const colorId = mod?.color ?? evt.customColor ?? 'slate';
      const theme = MODULE_COLORS[colorId];

      const cardTop = minToY(evt.startMinutes) + 0.5;
      const cardBottom = minToY(evt.endMinutes) - 0.5;
      const cardHeight = Math.max(4, cardBottom - cardTop);

      const innerPad = 0.8;
      const subColW = (dayColWidth - innerPad * 2) / item.columnCount;
      const cardX = x + innerPad + item.columnIndex * subColW + 0.3;
      const cardW = Math.max(8, subColW - 0.6);

      // Card fill
      doc.setFillColor(...theme.fillRgb);
      if (item.isConflicting) {
        doc.setDrawColor(225, 29, 72);
        doc.setLineWidth(0.45);
      } else {
        doc.setDrawColor(...theme.borderRgb);
        doc.setLineWidth(0.2);
      }
      doc.roundedRect(cardX, cardTop, cardW, cardHeight, 1.2, 1.2, 'FD');

      // Left color accent bar
      doc.setFillColor(...theme.accentRgb);
      doc.rect(cardX, cardTop + 0.4, 1.1, Math.max(2, cardHeight - 0.8), 'F');

      // Conflict indicator pill
      if (item.isConflicting && cardW > 14) {
        doc.setFillColor(225, 29, 72);
        doc.roundedRect(cardX + cardW - 4.2, cardTop + 0.8, 3.4, 3, 0.7, 0.7, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.5);
        doc.setTextColor(255, 255, 255);
        doc.text('!', cardX + cardW - 2.5, cardTop + 3.0, { align: 'center' });
      }

      // Card text
      const textX = cardX + 2.1;
      const textMaxW = Math.max(4, cardW - (item.isConflicting ? 6.5 : 3));
      const title = sanitizePdfText(evt.title || mod?.name || 'Untitled');
      const kindLabel = EVENT_KIND_MAP[evt.kind]?.shortLabel ?? evt.kind;
      const timeStr = `${formatDisplayTime(evt.startMinutes, settings.timeFormat)}-${formatDisplayTime(evt.endMinutes, settings.timeFormat)}`;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(cardW < 24 ? 6.2 : 7.2);
      doc.setTextColor(...theme.textRgb);

      const titleLines = doc.splitTextToSize(title, textMaxW) as string[];
      const maxTitleLines = cardHeight >= 14 ? 2 : 1;
      const shownTitle = titleLines.slice(0, maxTitleLines);
      let cursorY = cardTop + 3.3;

      for (const line of shownTitle) {
        if (cursorY > cardTop + cardHeight - 1) break;
        doc.text(line, textX, cursorY);
        cursorY += 2.9;
      }

      if (cardHeight >= 9.5 && cursorY <= cardTop + cardHeight - 1.2) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.8);
        doc.setTextColor(71, 85, 105);
        const metaLine = sanitizePdfText(
          evt.slotId === null ? `${kindLabel} - ${timeStr}` : `${kindLabel} - ${timeStr}`
        );
        const metaLines = doc.splitTextToSize(metaLine, textMaxW) as string[];
        if (metaLines[0]) {
          doc.text(metaLines[0], textX, cursorY);
          cursorY += 2.6;
        }
      }

      if (evt.location && cardHeight >= 13 && cursorY <= cardTop + cardHeight - 1) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.8);
        doc.setTextColor(100, 116, 139);
        const locLines = doc.splitTextToSize(sanitizePdfText(evt.location), textMaxW) as string[];
        if (locLines[0]) {
          doc.text(locLines[0], textX, cursorY);
        }
      }
    }
  });

  // 3. Footer Module Legend
  const legendTop = gridBottom + 4;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.line(marginX, legendTop - 2, pageWidth - marginX, legendTop - 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('ACTIVE MODULES', marginX, legendTop + 2.5);

  let chipX = marginX;
  let chipY = legendTop + 5;
  const chipMaxX = pageWidth - marginX - 32;

  for (const mod of visibleModules) {
    const theme = MODULE_COLORS[mod.color];
    const labelText = sanitizePdfText(
      [
        mod.shortCode ? `[${mod.shortCode}]` : '',
        mod.name,
        mod.credits ? `(${formatCreditBadge(mod.credits, settings.creditUnit)})` : '',
      ]
        .filter(Boolean)
        .join(' ')
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    const textW = doc.getTextWidth(labelText);
    const chipW = textW + 8;

    if (chipX + chipW > chipMaxX && chipX > marginX) {
      chipX = marginX;
      chipY += 6.2;
    }
    if (chipY > pageHeight - 8) break;

    doc.setFillColor(...theme.fillRgb);
    doc.setDrawColor(...theme.borderRgb);
    doc.setLineWidth(0.2);
    doc.roundedRect(chipX, chipY, chipW, 5, 1.2, 1.2, 'FD');

    doc.setFillColor(...theme.accentRgb);
    doc.circle(chipX + 2.6, chipY + 2.5, 1.0, 'F');

    doc.setTextColor(...theme.textRgb);
    doc.text(labelText, chipX + 4.8, chipY + 3.4);

    chipX += chipW + 2.5;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('Schedulus', pageWidth - marginX, pageHeight - 8, { align: 'right' });

  return doc;
}

export function exportScheduleToPdf(
  schedule: Schedule,
  settings: AppSettings = DEFAULT_SETTINGS
): void {
  const doc = buildSchedulePdf(schedule, settings);
  const slug = schedule.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  doc.save(`${slug || 'semester-schedule'}.pdf`);
}

export function buildExamsPdf(
  schedule: Schedule,
  settings: AppSettings = DEFAULT_SETTINGS
): jsPDF {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: settings.pdfPaperSize,
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;

  const activeExams = getActiveExams(schedule);
  const gaps = computeExamGaps(activeExams, settings.prepThresholds);
  const summary = computeExamSummary(schedule, activeExams, gaps);
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayFormatted = formatReadableDate(todayIso, {
    includeYear: true,
    dateFormat: settings.dateFormat,
  });

  const drawHeader = (pageNumber: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text(
      sanitizePdfText(`${schedule.name || 'Semester Schedule'} - Exam Overview`),
      marginX,
      14
    );

    if (schedule.subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizePdfText(schedule.subtitle), marginX, 19.5);
    }

    const statsParts = [
      `${summary.totalActiveExams} active exam${summary.totalActiveExams === 1 ? '' : 's'}`,
      summary.firstDate && summary.lastDate
        ? `${formatReadableDate(summary.firstDate, { dateFormat: settings.dateFormat })} - ${formatReadableDate(summary.lastDate, { dateFormat: settings.dateFormat })}`
        : 'No dates',
      summary.shortestPrepDays !== null
        ? `Min prep: ${summary.shortestPrepDays}d`
        : '',
      `Exported ${todayFormatted}`,
      pageNumber > 1 ? `Page ${pageNumber}` : '',
    ].filter(Boolean);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdfText(statsParts.join('  |  ')), pageWidth - marginX, 14, {
      align: 'right',
    });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, 22.5, pageWidth - marginX, 22.5);
  };

  let pageNumber = 1;
  drawHeader(pageNumber);

  // Summary strip
  let cursorY = 28;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, cursorY, pageWidth - marginX * 2, 12, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const summaryLine = sanitizePdfText(
    [
      `Active Exams: ${summary.totalActiveExams}`,
      summary.totalSpanDays > 0 ? `Exam Span: ${summary.totalSpanDays} days` : '',
      summary.shortestPrepDays !== null
        ? `Shortest Prep Time: ${summary.shortestPrepDays} full day${summary.shortestPrepDays === 1 ? '' : 's'}`
        : '',
      summary.averagePrepDays !== null
        ? `Average Prep Time: ${summary.averagePrepDays} days`
        : '',
      summary.sameDayCollisionCount > 0
        ? `Same-day Collisions: ${summary.sameDayCollisionCount}`
        : '',
    ]
      .filter(Boolean)
      .join('    |    ')
  );
  doc.text(summaryLine, marginX + 4, cursorY + 7.2);
  cursorY += 17;

  if (activeExams.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'No exam dates found for currently active modules.',
      marginX,
      cursorY + 10
    );
    return doc;
  }

  for (let i = 0; i < activeExams.length; i++) {
    const item = activeExams[i];
    const theme = MODULE_COLORS[item.module.color];
    const rowHeight = 12;

    if (cursorY + rowHeight + 12 > pageHeight - 12) {
      doc.addPage();
      pageNumber += 1;
      drawHeader(pageNumber);
      cursorY = 28;
    }

    // Exam row card
    doc.setFillColor(...theme.fillRgb);
    doc.setDrawColor(...theme.borderRgb);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, cursorY, pageWidth - marginX * 2, rowHeight, 1.5, 1.5, 'FD');

    doc.setFillColor(...theme.accentRgb);
    doc.rect(marginX, cursorY + 0.5, 1.4, rowHeight - 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      sanitizePdfText(
        formatReadableDate(item.exam.date, {
          includeYear: true,
          weekday: 'short',
          dateFormat: settings.dateFormat,
        })
      ),
      marginX + 4.5,
      cursorY + 5
    );

    const timeParts = [
      item.exam.startTime
        ? formatTimeString(item.exam.startTime, settings.timeFormat)
        : '',
      item.exam.durationMinutes ? `${item.exam.durationMinutes} min` : '',
    ].filter(Boolean);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      sanitizePdfText(timeParts.join(' - ') || 'Time TBD'),
      marginX + 4.5,
      cursorY + 9.3
    );

    // Module title + label
    const modTitle = sanitizePdfText(
      [
        item.module.shortCode ? `[${item.module.shortCode}]` : '',
        item.module.name,
      ]
        .filter(Boolean)
        .join(' ')
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...theme.textRgb);
    doc.text(modTitle, marginX + 54, cursorY + 5.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdfText(item.exam.label), marginX + 54, cursorY + 9.4);

    if (item.exam.location) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(
        sanitizePdfText(`Room: ${item.exam.location}`),
        pageWidth - marginX - 4,
        cursorY + 6.8,
        { align: 'right' }
      );
    }

    cursorY += rowHeight + 2;

    // Preparation time gap row between consecutive exams
    const gap = gaps[i];
    if (gap) {
      const gapText =
        gap.calendarDaysDiff === 0
          ? 'Same day as next exam (0 prep days - collision)'
          : gap.calendarDaysDiff === 1
            ? 'Back-to-back next day (0 full prep days)'
            : `${gap.fullPrepDays} full prep day${gap.fullPrepDays === 1 ? '' : 's'} (${gap.calendarDaysDiff} days until next exam)`;

      const gapColor: [number, number, number] =
        gap.severity === 'conflict'
          ? [225, 29, 72]
          : gap.severity === 'tight'
            ? [217, 119, 6]
            : gap.severity === 'moderate'
              ? [79, 70, 229]
              : [5, 150, 105];

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...gapColor);
      doc.text(sanitizePdfText(`-> ${gapText}`), marginX + 8, cursorY + 3.2);
      cursorY += 6.2;
    }
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('Schedulus', pageWidth - marginX, pageHeight - 7, { align: 'right' });

  return doc;
}

export function exportExamsToPdf(
  schedule: Schedule,
  settings: AppSettings = DEFAULT_SETTINGS
): void {
  const doc = buildExamsPdf(schedule, settings);
  const slug = schedule.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  doc.save(`${slug || 'semester'}-exams.pdf`);
}
