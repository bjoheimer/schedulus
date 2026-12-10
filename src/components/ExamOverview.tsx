import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  MapPin,
  Plus,
  Sparkles,
} from 'lucide-react';
import { MODULE_COLORS } from '../constants/colors';
import type { AppSettings, ExamEntry, ModuleItem, Schedule } from '../types/schedule';
import {
  type ActiveExamItem,
  type ExamGap,
  type PrepSeverity,
  computeExamGaps,
  computeExamSummary,
  formatReadableDate,
  getActiveExams,
  getExamMonths,
  getMonthCalendarCells,
  getMonthTitle,
  getTodayIsoDate,
  getWeekdayHeaders,
  parseIsoDate,
} from '../utils/exams';
import { formatTimeString } from '../utils/time';

interface ExamOverviewProps {
  schedule: Schedule;
  settings: AppSettings;
  darkMode: boolean;
  onAddExam: (defaultDate?: string, moduleId?: string) => void;
  onEditExam: (module: ModuleItem, exam: ExamEntry) => void;
  onEditModule?: (module: ModuleItem) => void;
}

interface PrepDayBadge {
  gap: ExamGap;
  dayIndex: number; // 1-based index inside the prep interval
  totalPrepDays: number;
  isFirstPrepDay: boolean;
}

function getSeverityStyles(severity: PrepSeverity) {
  switch (severity) {
    case 'conflict':
      return {
        pill: 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300',
        bar: 'bg-rose-500/15 dark:bg-rose-500/25 border-rose-400/70 text-rose-700 dark:text-rose-300',
        dot: 'bg-rose-500',
      };
    case 'tight':
      return {
        pill: 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300',
        bar: 'bg-amber-500/15 dark:bg-amber-500/20 border-amber-400/70 text-amber-800 dark:text-amber-300',
        dot: 'bg-amber-500',
      };
    case 'moderate':
      return {
        pill: 'border-indigo-200 dark:border-indigo-900/60 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300',
        bar: 'bg-indigo-500/12 dark:bg-indigo-500/20 border-indigo-400/60 text-indigo-700 dark:text-indigo-300',
        dot: 'bg-indigo-500',
      };
    case 'comfortable':
      return {
        pill: 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
        bar: 'bg-emerald-500/12 dark:bg-emerald-500/20 border-emerald-400/60 text-emerald-700 dark:text-emerald-300',
        dot: 'bg-emerald-500',
      };
  }
}

export function ExamOverview({
  schedule,
  settings,
  darkMode,
  onAddExam,
  onEditExam,
  onEditModule,
}: ExamOverviewProps) {
  const activeExams = useMemo(() => getActiveExams(schedule), [schedule]);
  const activeModulesWithoutExam = useMemo(
    () =>
      schedule.modules.filter(
        (m) => m.visible && (m.exams?.length ?? 0) === 0
      ),
    [schedule.modules]
  );
  const gaps = useMemo(
    () => computeExamGaps(activeExams, settings.prepThresholds),
    [activeExams, settings.prepThresholds]
  );
  const summary = useMemo(
    () => computeExamSummary(schedule, activeExams, gaps),
    [schedule, activeExams, gaps]
  );
  const examMonths = useMemo(() => getExamMonths(activeExams), [activeExams]);
  const weekdayHeaders = useMemo(
    () => getWeekdayHeaders(settings.weekStartsOn),
    [settings.weekStartsOn]
  );

  const initialYearMonth = useMemo(() => {
    if (examMonths.length > 0) {
      return { year: examMonths[0].year, month: examMonths[0].month };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }, [examMonths]);

  const [viewYear, setViewYear] = useState(initialYearMonth.year);
  const [viewMonth, setViewMonth] = useState(initialYearMonth.month);
  const [selectedIsoDate, setSelectedIsoDate] = useState<string | null>(null);

  // Jump cleanly to the first exam month whenever switching schedules or first exam appears
  useEffect(() => {
    setSelectedIsoDate(null);
    if (examMonths.length > 0) {
      setViewYear(examMonths[0].year);
      setViewMonth(examMonths[0].month);
    }
  }, [schedule.id, examMonths.length]);

  const cells = useMemo(
    () =>
      getMonthCalendarCells(
        viewYear,
        viewMonth,
        getTodayIsoDate(),
        settings.weekStartsOn
      ),
    [viewYear, viewMonth, settings.weekStartsOn]
  );

  // Index exams by date
  const examsByDate = useMemo(() => {
    const map = new Map<string, ActiveExamItem[]>();
    for (const item of activeExams) {
      const list = map.get(item.exam.date);
      if (list) {
        list.push(item);
      } else {
        map.set(item.exam.date, [item]);
      }
    }
    return map;
  }, [activeExams]);

  // Index preparation days strictly between consecutive exams
  const prepByDate = useMemo(() => {
    const map = new Map<string, PrepDayBadge>();
    for (const gap of gaps) {
      const total = gap.prepDateStrings.length;
      gap.prepDateStrings.forEach((iso, idx) => {
        // Keep the tighter/first gap if somehow overlapping
        if (!map.has(iso)) {
          map.set(iso, {
            gap,
            dayIndex: idx + 1,
            totalPrepDays: total,
            isFirstPrepDay: idx === 0,
          });
        }
      });
    }
    return map;
  }, [gaps]);

  const stepMonth = (delta: number) => {
    const dt = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth() + 1);
    setSelectedIsoDate(null);
  };

  const formatPrepShort = (days: number | null) => {
    if (days === null) return '—';
    if (days === 0) return '0d (Back-to-back)';
    return `${days} full day${days === 1 ? '' : 's'}`;
  };

  return (
    <div className="p-3 sm:p-5">
      <div className="mx-auto max-w-[1440px] space-y-4">
        {/* Top 4 Summary Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Active Exams
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {summary.totalActiveExams}
              </span>
              {summary.totalHiddenExams > 0 && (
                <span className="text-[11px] text-slate-400">
                  +{summary.totalHiddenExams} hidden
                </span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Exam Period
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {summary.firstDate && summary.lastDate
                ? `${formatReadableDate(summary.firstDate, { dateFormat: settings.dateFormat })} – ${formatReadableDate(summary.lastDate, { dateFormat: settings.dateFormat })}`
                : 'No dates set'}
            </div>
            {summary.totalSpanDays > 0 && (
              <div className="text-[11px] text-slate-400 tabular-nums">
                {summary.totalSpanDays} day span
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Shortest Prep Gap
            </div>
            <div
              className={`mt-1 text-sm font-semibold tabular-nums ${
                summary.sameDayCollisionCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : summary.shortestPrepDays !== null &&
                      summary.shortestPrepDays <= settings.prepThresholds.tightMaxDays
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {summary.sameDayCollisionCount > 0
                ? 'Same-day collision!'
                : formatPrepShort(summary.shortestPrepDays)}
            </div>
            <div className="text-[11px] text-slate-400">
              Between consecutive exams
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xs">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Avg. Prep Time
            </div>
            <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {summary.averagePrepDays !== null ? `${summary.averagePrepDays}d` : '—'}
            </div>
            <div className="text-[11px] text-slate-400">
              Full days per gap
            </div>
          </div>
        </div>

        {/* Empty State Banners */}
        {activeExams.length === 0 ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center shadow-2xs">
              <GraduationCap className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600 mb-3" />
              {summary.totalHiddenExams > 0 ? (
                <>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    All {summary.totalHiddenExams} exam{summary.totalHiddenExams === 1 ? '' : 's'} belong to unchecked modules
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Tick one or more modules in the left sidebar to display their exam dates and preparation intervals here.
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    No Exam Dates Scheduled Yet
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Add exam dates to your modules to visualize your exam calendar and the preparation days between each exam.
                  </p>
                  <button
                    type="button"
                    onClick={() => onAddExam()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add First Exam
                  </button>
                </>
              )}
            </div>

            {activeModulesWithoutExam.length > 0 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-slate-500" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Modules Without Exam Date ({activeModulesWithoutExam.length})
                    </h2>
                  </div>
                </div>
                <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeModulesWithoutExam.map((mod) => {
                    const theme = MODULE_COLORS[mod.color];
                    return (
                      <div
                        key={mod.id}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onEditModule?.(mod)}
                            className="flex items-center gap-2 min-w-0 text-left hover:underline"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: theme.swatchHex }}
                            />
                            <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {mod.name}
                            </span>
                            {mod.shortCode && (
                              <span className="text-[11px] text-slate-400 shrink-0">
                                {mod.shortCode}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddExam(undefined, mod.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                          >
                            <Plus className="h-3 w-3" />
                            Date
                          </button>
                        </div>
                        {mod.description ? (
                          <div
                            onClick={() => onEditModule?.(mod)}
                            className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-4 cursor-pointer"
                          >
                            {mod.description}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            No exam date or formalities noted yet.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        ) : (
          /* Main Split Layout: Month Calendar (Left) + Chronological Prep Timeline (Right) */
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start">
            {/* Left: Interactive Month Calendar */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
              {/* Calendar Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
                    <button
                      type="button"
                      onClick={() => stepMonth(-1)}
                      className="rounded-md p-1 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepMonth(1)}
                      className="rounded-md p-1 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                      aria-label="Next month"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {getMonthTitle(viewYear, viewMonth)}
                  </h2>
                </div>

                {/* Month jump pills + Add Exam */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {examMonths.map((tab) => {
                    const active = tab.year === viewYear && tab.month === viewMonth;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setViewYear(tab.year);
                          setViewMonth(tab.month);
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {tab.label} · {tab.count}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                {weekdayHeaders.map((w) => (
                  <div
                    key={w}
                    className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                  >
                    {w}
                  </div>
                ))}
              </div>

              {/* Calendar Grid Cells */}
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
                {cells.map((cell, idx) => {
                  const dayExams = examsByDate.get(cell.isoDate) ?? [];
                  const prepInfo = prepByDate.get(cell.isoDate);
                  const hasCollision = dayExams.length > 1;
                  const isRowStart = idx % 7 === 0;

                  const prepStyles = prepInfo
                    ? getSeverityStyles(prepInfo.gap.severity)
                    : null;

                  const showPrepLabel =
                    prepInfo && (prepInfo.isFirstPrepDay || isRowStart);

                  return (
                    <div
                      key={cell.isoDate}
                      onClick={() => {
                        if (dayExams.length === 0) {
                          onAddExam(cell.isoDate);
                        } else if (
                          typeof window !== 'undefined' &&
                          window.innerWidth < 640
                        ) {
                          if (dayExams.length === 1) {
                            onEditExam(dayExams[0].module, dayExams[0].exam);
                          } else {
                            setSelectedIsoDate((prev) =>
                              prev === cell.isoDate ? null : cell.isoDate
                            );
                          }
                        }
                      }}
                      className={`group/day relative min-h-[58px] sm:min-h-[112px] p-1 sm:p-1.5 flex flex-col gap-1 transition-colors ${
                        cell.inCurrentMonth
                          ? cell.isWeekend
                            ? 'bg-slate-50/40 dark:bg-slate-900/50'
                            : 'bg-white dark:bg-slate-900'
                          : 'bg-slate-50/70 dark:bg-slate-950/60 opacity-50'
                      } ${
                        dayExams.length === 0
                          ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          : 'cursor-pointer sm:cursor-default'
                      } ${
                        selectedIsoDate === cell.isoDate
                          ? 'ring-2 ring-inset ring-indigo-500 sm:ring-0'
                          : ''
                      }`}
                    >
                      {/* Day number + Add button */}
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums ${
                            cell.isToday
                              ? 'bg-indigo-600 text-white'
                              : cell.inCurrentMonth
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {cell.dayOfMonth}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddExam(cell.isoDate);
                          }}
                          className="hidden sm:inline-flex opacity-0 group-hover/day:opacity-100 focus:opacity-100 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity"
                          title={`Add exam on ${cell.isoDate}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      {/* Preparation time ribbon directly on days between exams */}
                      {prepInfo && prepStyles && dayExams.length === 0 && (
                        <>
                          <div
                            className={`sm:hidden h-1.5 w-full rounded-full ${prepStyles.dot}`}
                            title={`Prep day ${prepInfo.dayIndex} of ${prepInfo.totalPrepDays}`}
                          />
                          <div
                            title={`Prep day ${prepInfo.dayIndex} of ${prepInfo.totalPrepDays} before ${prepInfo.gap.toExam.module.name} (${formatReadableDate(prepInfo.gap.toExam.exam.date, { dateFormat: settings.dateFormat })})`}
                            className={`hidden sm:block rounded-md border-l-2 px-1.5 py-0.5 text-[10px] font-medium leading-tight ${prepStyles.bar}`}
                          >
                            {showPrepLabel ? (
                              <span className="block truncate">
                                → {prepInfo.totalPrepDays}d prep:{' '}
                                {prepInfo.gap.toExam.module.shortCode ||
                                  prepInfo.gap.toExam.module.name}
                              </span>
                            ) : (
                              <span className="block truncate opacity-75 tabular-nums">
                                Prep {prepInfo.dayIndex}/{prepInfo.totalPrepDays}
                              </span>
                            )}
                          </div>
                        </>
                      )}

                      {/* Mobile Compact Exam Indicators */}
                      {dayExams.length > 0 && (
                        <div className="sm:hidden flex flex-col gap-0.5">
                          {dayExams.slice(0, 2).map((item) => {
                            const theme = MODULE_COLORS[item.module.color];
                            return (
                              <div
                                key={item.exam.id}
                                style={{
                                  backgroundColor: darkMode
                                    ? theme.darkBgHex
                                    : theme.bgHex,
                                  color: darkMode ? theme.darkTextHex : theme.textHex,
                                }}
                                className={`flex items-center gap-1 rounded px-1 py-0.5 text-[9px] font-semibold leading-none ${
                                  hasCollision ? 'ring-1 ring-rose-500/80' : ''
                                }`}
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: theme.swatchHex }}
                                />
                                <span className="truncate">
                                  {item.module.shortCode || item.module.name}
                                </span>
                              </div>
                            );
                          })}
                          {dayExams.length > 2 && (
                            <span className="text-[9px] font-semibold text-rose-600 dark:text-rose-400 leading-none px-0.5">
                              +{dayExams.length - 2} more
                            </span>
                          )}
                        </div>
                      )}

                      {/* Desktop Exam Chips */}
                      <div className="hidden sm:block space-y-1">
                        {dayExams.map((item) => {
                          const theme = MODULE_COLORS[item.module.color];
                          return (
                            <button
                              key={item.exam.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditExam(item.module, item.exam);
                              }}
                              style={{
                                backgroundColor: darkMode
                                  ? theme.darkBgHex
                                  : theme.bgHex,
                                borderColor: hasCollision
                                  ? '#F43F5E'
                                  : darkMode
                                    ? 'rgba(148,163,184,0.25)'
                                    : theme.borderHex,
                                color: darkMode ? theme.darkTextHex : theme.textHex,
                              }}
                              className={`relative w-full rounded-md border pl-2 pr-1.5 py-1 text-left shadow-2xs transition-shadow hover:shadow-sm ${
                                hasCollision ? 'ring-1 ring-rose-500/80' : ''
                              }`}
                            >
                              <span
                                className="absolute inset-y-0 left-0 w-1 rounded-l-md"
                                style={{ backgroundColor: theme.swatchHex }}
                              />
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate text-[11px] font-semibold leading-tight">
                                  {item.module.shortCode || item.module.name}
                                </span>
                                {item.exam.startTime && (
                                  <span className="shrink-0 text-[9px] tabular-nums opacity-80">
                                    {formatTimeString(item.exam.startTime, settings.timeFormat)}
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] opacity-80 leading-tight">
                                {item.exam.label}
                              </div>
                            </button>
                          );
                        })}

                        {hasCollision && (
                          <div className="inline-flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Same day
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Mobile Selected Multi-Exam Day Banner */}
              {selectedIsoDate && (examsByDate.get(selectedIsoDate)?.length ?? 0) > 0 && (
                <div className="sm:hidden border-t border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 px-3 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatReadableDate(selectedIsoDate, {
                        dateFormat: settings.dateFormat,
                        weekday: 'short',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddExam(selectedIsoDate)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      <Plus className="h-3 w-3" />
                      Add
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {(examsByDate.get(selectedIsoDate) ?? []).map((item) => {
                      const theme = MODULE_COLORS[item.module.color];
                      return (
                        <button
                          key={item.exam.id}
                          type="button"
                          onClick={() => onEditExam(item.module, item.exam)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-2 text-left text-xs"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: theme.swatchHex }}
                            />
                            <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                              {item.module.name}
                            </span>
                            <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                              · {item.exam.label}
                            </span>
                          </span>
                          {item.exam.startTime && (
                            <span className="shrink-0 tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                              {formatTimeString(item.exam.startTime, settings.timeFormat)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 px-3 sm:px-4 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Prep Time:
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-rose-500" />
                    Same day
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                    Tight (0–{settings.prepThresholds.tightMaxDays}d)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-indigo-500" />
                    Moderate ({settings.prepThresholds.tightMaxDays + 1}–
                    {settings.prepThresholds.comfortableMinDays - 1}d)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Comfortable ({settings.prepThresholds.comfortableMinDays}d+)
                  </span>
                </div>
                <span className="sm:hidden">Tap any day to add or inspect</span>
                <span className="hidden sm:inline">Click any day to add an exam</span>
              </div>
            </section>

            {/* Right: Chronological Exam & Preparation Timeline */}
            <aside className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-slate-500" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Prep Timeline
                  </h2>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {activeExams.length} exam{activeExams.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="p-3.5 space-y-1.5 max-h-[680px] overflow-y-auto">
                {activeExams.map((item, idx) => {
                  const theme = MODULE_COLORS[item.module.color];
                  const parsed = parseIsoDate(item.exam.date);
                  const gap = gaps[idx];
                  const gapStyle = gap ? getSeverityStyles(gap.severity) : null;

                  return (
                    <div key={item.exam.id}>
                      <button
                        type="button"
                        onClick={() => onEditExam(item.module, item.exam)}
                        className="group w-full flex items-start gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-left hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs transition-all"
                      >
                        {/* Date badge */}
                        <div
                          className="flex w-12 shrink-0 flex-col items-center justify-center rounded-lg py-1.5 text-center border"
                          style={{
                            backgroundColor: darkMode
                              ? theme.darkBgHex
                              : theme.bgHex,
                            borderColor: darkMode
                              ? 'rgba(148,163,184,0.2)'
                              : theme.borderHex,
                            color: darkMode ? theme.darkTextHex : theme.textHex,
                          }}
                        >
                          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
                            {formatReadableDate(item.exam.date).split(' ')[0]}
                          </span>
                          <span className="text-base font-bold leading-none tabular-nums mt-0.5">
                            {parsed?.day ?? ''}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: theme.swatchHex }}
                            />
                            <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {item.module.name}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {item.exam.label}
                            </span>
                            {item.module.shortCode && (
                              <span>· {item.module.shortCode}</span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                            {(item.exam.startTime || item.exam.durationMinutes) && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="h-3 w-3" />
                                {[
                                  item.exam.startTime
                                    ? formatTimeString(
                                        item.exam.startTime,
                                        settings.timeFormat
                                      )
                                    : null,
                                  item.exam.durationMinutes
                                    ? `${item.exam.durationMinutes} min`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                            {item.exam.location && (
                              <span className="inline-flex items-center gap-1 truncate">
                                <MapPin className="h-3 w-3" />
                                {item.exam.location}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      {/* Preparation Gap Connector */}
                      {gap && gapStyle && (
                        <div className="flex items-center gap-2 py-1.5 pl-5">
                          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700" />
                          <div
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${gapStyle.pill}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${gapStyle.dot}`}
                            />
                            {gap.calendarDaysDiff === 0 ? (
                              <span>Same day · 0 prep days</span>
                            ) : gap.calendarDaysDiff === 1 ? (
                              <span>Back-to-back · 0 full prep days</span>
                            ) : (
                              <span>
                                <strong className="font-semibold tabular-nums">
                                  {gap.fullPrepDays}
                                </strong>{' '}
                                full prep day{gap.fullPrepDays === 1 ? '' : 's'}{' '}
                                <span className="opacity-75 tabular-nums">
                                  ({gap.calendarDaysDiff}d apart)
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 px-4 py-2.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                <span>
                  Full prep days exclude exam days themselves.
                </span>
              </div>
            </aside>

            {activeModulesWithoutExam.length > 0 && (
              <section className="xl:col-start-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-slate-500" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Without Exam Date ({activeModulesWithoutExam.length})
                    </h2>
                  </div>
                </div>
                <div className="p-3.5 space-y-2.5">
                  {activeModulesWithoutExam.map((mod) => {
                    const theme = MODULE_COLORS[mod.color];
                    return (
                      <div
                        key={mod.id}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onEditModule?.(mod)}
                            className="flex items-center gap-2 min-w-0 text-left hover:underline"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: theme.swatchHex }}
                            />
                            <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {mod.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddExam(undefined, mod.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                          >
                            <Plus className="h-3 w-3" />
                            Date
                          </button>
                        </div>
                        {mod.description ? (
                          <div
                            onClick={() => onEditModule?.(mod)}
                            className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-4 cursor-pointer"
                          >
                            {mod.description}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            No exam date or formalities noted yet.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
