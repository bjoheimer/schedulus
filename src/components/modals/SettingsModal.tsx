import { Monitor, Moon, RotateCcw, Settings, Sun, X } from 'lucide-react';
import type {
  AppSettings,
  CreditUnitId,
  DateFormatId,
  PdfPaperSizeId,
  ThemePreference,
  TimeFormatId,
  WeekStartId,
} from '../../types/schedule';

interface SettingsModalProps {
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onReset: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdate,
  onReset,
  onClose,
}: SettingsModalProps) {
  const applyEuropeanPreset = () => {
    onUpdate({
      dateFormat: 'eu',
      timeFormat: '24h',
      weekStartsOn: 'monday',
      creditUnit: 'ECTS',
      pdfPaperSize: 'a4',
    });
  };

  const applyUsPreset = () => {
    onUpdate({
      dateFormat: 'us',
      timeFormat: '12h',
      weekStartsOn: 'sunday',
      creditUnit: 'Credits',
      pdfPaperSize: 'letter',
    });
  };

  const isEuPreset =
    settings.dateFormat === 'eu' &&
    settings.timeFormat === '24h' &&
    settings.weekStartsOn === 'monday' &&
    settings.pdfPaperSize === 'a4';

  const isUsPreset =
    settings.dateFormat === 'us' &&
    settings.timeFormat === '12h' &&
    settings.weekStartsOn === 'sunday' &&
    settings.pdfPaperSize === 'letter';

  const pillBtn = (active: boolean) =>
    `flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors text-center ${
      active
        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="flex max-h-[92dvh] sm:max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700" />
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Preferences are saved alongside your portable schedules.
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {/* Quick Regional Presets */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Quick Regional Presets
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={applyEuropeanPreset}
                className={`rounded-xl border p-2.5 text-left transition-all ${
                  isEuPreset
                    ? 'border-slate-900 dark:border-slate-200 bg-slate-50 dark:bg-slate-800/80 ring-1 ring-slate-900/10'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  European
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  DD.MM.YYYY · 24h · Mon · A4 · ECTS
                </div>
              </button>
              <button
                type="button"
                onClick={applyUsPreset}
                className={`rounded-xl border p-2.5 text-left transition-all ${
                  isUsPreset
                    ? 'border-slate-900 dark:border-slate-200 bg-slate-50 dark:bg-slate-800/80 ring-1 ring-slate-900/10'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  American (US)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  MM/DD/YYYY · 12h · Sun · Letter · cr
                </div>
              </button>
            </div>
          </div>

          {/* Appearance */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
              Appearance
            </label>
            <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-1">
              {(
                [
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon },
                  { id: 'system', label: 'System', Icon: Monitor },
                ] as Array<{ id: ThemePreference; label: string; Icon: typeof Sun }>
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdate({ theme: id })}
                  className={`${pillBtn(settings.theme === id)} inline-flex items-center justify-center gap-1.5`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Date, Time & Calendar */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Date, Time & Calendar
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Date Format
              </label>
              <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-1">
                {(
                  [
                    { id: 'eu', label: 'European (18.02.2027)' },
                    { id: 'us', label: 'US (02/18/2027)' },
                    { id: 'iso', label: 'ISO (2027-02-18)' },
                  ] as Array<{ id: DateFormatId; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdate({ dateFormat: opt.id })}
                    className={pillBtn(settings.dateFormat === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Time Format
                </label>
                <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-1">
                  {(
                    [
                      { id: '24h', label: '24h (14:15)' },
                      { id: '12h', label: '12h (2:15 PM)' },
                    ] as Array<{ id: TimeFormatId; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdate({ timeFormat: opt.id })}
                      className={pillBtn(settings.timeFormat === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Start of Week
                </label>
                <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-1">
                  {(
                    [
                      { id: 'monday', label: 'Monday' },
                      { id: 'sunday', label: 'Sunday' },
                    ] as Array<{ id: WeekStartId; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdate({ weekStartsOn: opt.id })}
                      className={pillBtn(settings.weekStartsOn === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Academic & PDF Export */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Academic & PDF Export
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Credit Unit Label
                </label>
                <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-1">
                  {(['ECTS', 'Credits', 'CP', 'LP'] as CreditUnitId[]).map(
                    (unit) => (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => onUpdate({ creditUnit: unit })}
                        className={pillBtn(settings.creditUnit === unit)}
                      >
                        {unit}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  PDF Paper Size
                </label>
                <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-1">
                  {(
                    [
                      { id: 'a4', label: 'A4' },
                      { id: 'letter', label: 'US Letter' },
                    ] as Array<{ id: PdfPaperSizeId; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdate({ pdfPaperSize: opt.id })}
                      className={pillBtn(settings.pdfPaperSize === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Exam Prep-Time Thresholds */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Exam Preparation Thresholds
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tight up to (full prep days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={settings.prepThresholds.tightMaxDays}
                  onChange={(e) =>
                    onUpdate({
                      prepThresholds: {
                        ...settings.prepThresholds,
                        tightMaxDays: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Comfortable from (full days)
                </label>
                <input
                  type="number"
                  min={settings.prepThresholds.tightMaxDays + 1}
                  max={30}
                  value={settings.prepThresholds.comfortableMinDays}
                  onChange={(e) =>
                    onUpdate({
                      prepThresholds: {
                        ...settings.prepThresholds,
                        comfortableMinDays: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Tight: 0–{settings.prepThresholds.tightMaxDays}d
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />
                Moderate: {settings.prepThresholds.tightMaxDays + 1}–
                {settings.prepThresholds.comfortableMinDays - 1}d
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Comfortable: {settings.prepThresholds.comfortableMinDays}d+
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-4 sm:px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3.5">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
