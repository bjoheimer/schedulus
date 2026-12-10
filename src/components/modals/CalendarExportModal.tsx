import { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus, Trash2, X } from 'lucide-react';
import type { AppSettings, AppView, Schedule } from '../../types/schedule';
import { formatReadableDate, getActiveExams, getTodayIsoDate } from '../../utils/exams';
import {
  type HolidayExclusion,
  type IcsExportOptions,
  previewIcsExport,
} from '../../utils/icsExport';
import { createId } from '../../utils/id';

const ICS_PREFS_STORAGE_KEY = 'schedulus_ics_prefs_v1';

interface StoredScheduleIcsPrefs {
  startDate: string;
  endDate: string;
  exclusions: HolidayExclusion[];
  includeDescriptions: boolean;
}

interface CalendarExportModalProps {
  schedule: Schedule;
  settings: AppSettings;
  activeView: AppView;
  onExport: (options: IcsExportOptions) => void;
  onClose: () => void;
}

function loadPrefs(scheduleId: string): StoredScheduleIcsPrefs | null {
  try {
    const raw = localStorage.getItem(ICS_PREFS_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, StoredScheduleIcsPrefs>;
    return map[scheduleId] ?? null;
  } catch {
    return null;
  }
}

function savePrefs(scheduleId: string, prefs: StoredScheduleIcsPrefs): void {
  try {
    const raw = localStorage.getItem(ICS_PREFS_STORAGE_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, StoredScheduleIcsPrefs>)
      : {};
    map[scheduleId] = prefs;
    localStorage.setItem(ICS_PREFS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function CalendarExportModal({
  schedule,
  settings,
  activeView,
  onExport,
  onClose,
}: CalendarExportModalProps) {
  const activeExams = useMemo(() => getActiveExams(schedule), [schedule]);
  const saved = useMemo(() => loadPrefs(schedule.id), [schedule.id]);
  const today = getTodayIsoDate();

  const [includeClasses, setIncludeClasses] = useState<boolean>(
    activeView === 'timetable' ? true : schedule.events.length > 0
  );
  const [startDate, setStartDate] = useState<string>(saved?.startDate ?? today);
  const [endDate, setEndDate] = useState<string>(saved?.endDate ?? '');
  const [exclusions, setExclusions] = useState<HolidayExclusion[]>(
    saved?.exclusions ?? []
  );
  const [includeExams, setIncludeExams] = useState<boolean>(
    activeExams.length > 0
  );
  const [includeDescriptions, setIncludeDescriptions] = useState<boolean>(
    saved?.includeDescriptions ?? true
  );

  // Holiday adder micro-state
  const [holidayMode, setHolidayMode] = useState<'single' | 'range'>('single');
  const [holidayStart, setHolidayStart] = useState('');
  const [holidayEnd, setHolidayEnd] = useState('');
  const [holidayLabel, setHolidayLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    savePrefs(schedule.id, {
      startDate,
      endDate,
      exclusions,
      includeDescriptions,
    });
  }, [schedule.id, startDate, endDate, exclusions, includeDescriptions]);

  const options: IcsExportOptions = useMemo(
    () => ({
      includeClasses,
      startDate,
      endDate,
      exclusions,
      includeExams,
      includeDescriptions,
    }),
    [
      includeClasses,
      startDate,
      endDate,
      exclusions,
      includeExams,
      includeDescriptions,
    ]
  );

  const preview = useMemo(
    () => previewIcsExport(schedule, options),
    [schedule, options]
  );

  const handleAddHoliday = () => {
    if (!holidayStart) return;
    const effectiveEnd =
      holidayMode === 'single' ? holidayStart : holidayEnd || holidayStart;
    const from = holidayStart <= effectiveEnd ? holidayStart : effectiveEnd;
    const to = holidayStart <= effectiveEnd ? effectiveEnd : holidayStart;

    setExclusions((prev) => [
      ...prev,
      {
        id: createId('hol'),
        startDate: from,
        endDate: to,
        label: holidayLabel.trim() || undefined,
      },
    ]);
    setHolidayStart('');
    setHolidayEnd('');
    setHolidayLabel('');
    setError(null);
  };

  const removeHoliday = (id: string) => {
    setExclusions((prev) => prev.filter((h) => h.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (includeClasses) {
      if (!startDate || !endDate) {
        setError('Please enter both a semester start date and end date.');
        return;
      }
      if (endDate < startDate) {
        setError('Semester end date must be on or after the start date.');
        return;
      }
    }
    if (!includeClasses && !includeExams) {
      setError('Select at least weekly classes or exam dates to export.');
      return;
    }
    if (preview.totalClassOccurrences === 0 && preview.examEventCount === 0) {
      setError('No events would be exported with the current settings.');
      return;
    }

    onExport(options);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="flex max-h-[92dvh] sm:max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700" />
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Export Calendar (.ics)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Import active modules into Apple, Google, Outlook, or Thunderbird.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {/* Include Weekly Classes */}
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeClasses}
              onChange={(e) => {
                setIncludeClasses(e.target.checked);
                setError(null);
              }}
              className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
            />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Include Weekly Classes
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Generates recurring weekly events for all currently enabled modules.
              </div>
            </div>
          </label>

          {includeClasses && (
            <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5">
              {/* Semester Start & End Dates */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Semester Start Date *
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Semester End Date *
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Holiday & Break Exclusions */}
              <div className="border-t border-slate-200/80 dark:border-slate-700/70 pt-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    Holidays & Lecture-Free Breaks (optional)
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setHolidayMode('single')}
                      className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                        holidayMode === 'single'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Single Day
                    </button>
                    <button
                      type="button"
                      onClick={() => setHolidayMode('range')}
                      className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                        holidayMode === 'range'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Date Range
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="date"
                    value={holidayStart}
                    onChange={(e) => setHolidayStart(e.target.value)}
                    aria-label="Holiday date"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  {holidayMode === 'range' && (
                    <>
                      <span className="text-[11px] text-slate-400">to</span>
                      <input
                        type="date"
                        value={holidayEnd}
                        onChange={(e) => setHolidayEnd(e.target.value)}
                        aria-label="Holiday end date"
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </>
                  )}
                  <input
                    type="text"
                    value={holidayLabel}
                    onChange={(e) => setHolidayLabel(e.target.value)}
                    placeholder={
                      holidayMode === 'single' ? 'Label (e.g. May 17)' : 'Label (e.g. Easter Break)'
                    }
                    className="flex-1 min-w-[110px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    disabled={!holidayStart}
                    onClick={handleAddHoliday}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 px-2.5 py-1 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                </div>

                {exclusions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {exclusions.map((h) => (
                      <span
                        key={h.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200"
                      >
                        <span className="font-medium tabular-nums">
                          {h.startDate === h.endDate
                            ? formatReadableDate(h.startDate, {
                                includeYear: true,
                                dateFormat: settings.dateFormat,
                              })
                            : `${formatReadableDate(h.startDate, { dateFormat: settings.dateFormat })} – ${formatReadableDate(h.endDate, { includeYear: true, dateFormat: settings.dateFormat })}`}
                        </span>
                        {h.label && (
                          <span className="text-slate-400">· {h.label}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeHoliday(h.id)}
                          className="text-slate-400 hover:text-rose-600"
                          title="Remove holiday exclusion"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Include Exam Dates */}
          <label
            className={`flex items-start gap-2.5 select-none ${
              activeExams.length === 0 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              checked={includeExams && activeExams.length > 0}
              disabled={activeExams.length === 0}
              onChange={(e) => {
                setIncludeExams(e.target.checked);
                setError(null);
              }}
              className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
            />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Include Exam Dates ({activeExams.length})
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Exports timed or all-day exam events for active modules, even after lecture end date.
              </div>
            </div>
          </label>

          {/* Include Descriptions */}
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeDescriptions}
              onChange={(e) => setIncludeDescriptions(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
            />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Include module descriptions in event notes
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Attaches course notes and exam formalities to the calendar description field.
              </div>
            </div>
          </label>

          {/* Live Export Preview Banner */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="font-semibold text-slate-800 dark:text-slate-100">Preview: </span>
            {includeClasses ? (
              <span>
                {preview.classSeriesCount} class series ({preview.totalClassOccurrences}{' '}
                sessions)
                {preview.skippedHolidayOccurrences > 0 &&
                  ` · ${preview.skippedHolidayOccurrences} skipped on holidays`}
              </span>
            ) : (
              <span>No weekly classes</span>
            )}
            {' · '}
            <span>
              {preview.examEventCount} exam event
              {preview.examEventCount === 1 ? '' : 's'}
            </span>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200"
            >
              <Calendar className="h-3.5 w-3.5" />
              Download .ics
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
