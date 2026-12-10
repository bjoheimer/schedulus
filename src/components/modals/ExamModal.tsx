import { useState } from 'react';
import { GraduationCap, Trash2, X } from 'lucide-react';
import { MODULE_COLORS } from '../../constants/colors';
import type { ExamEntry, Schedule } from '../../types/schedule';

export interface ExamModalDraft {
  moduleId?: string;
  exam?: ExamEntry;
  defaultDate?: string;
}

interface ExamModalProps {
  schedule: Schedule;
  draft: ExamModalDraft;
  onSave: (
    moduleId: string,
    data: Omit<ExamEntry, 'id'>,
    originalModuleId?: string,
    examId?: string
  ) => void;
  onDelete?: (moduleId: string, examId: string) => void;
  onClose: () => void;
}

const LABEL_PRESETS = ['Final Exam', 'Midterm', 'Written Exam', 'Oral Exam', 'Retake'];

export function ExamModal({
  schedule,
  draft,
  onSave,
  onDelete,
  onClose,
}: ExamModalProps) {
  const isEditing = Boolean(draft.exam);
  const initialModuleId =
    draft.moduleId ??
    schedule.modules.find((m) => m.visible)?.id ??
    schedule.modules[0]?.id ??
    '';

  const [moduleId, setModuleId] = useState(initialModuleId);
  const [date, setDate] = useState(draft.exam?.date ?? draft.defaultDate ?? '');
  const [label, setLabel] = useState(draft.exam?.label ?? 'Final Exam');
  const [startTime, setStartTime] = useState(draft.exam?.startTime ?? '');
  const [durationMinutes, setDurationMinutes] = useState(
    draft.exam?.durationMinutes !== undefined
      ? String(draft.exam.durationMinutes)
      : ''
  );
  const [location, setLocation] = useState(draft.exam?.location ?? '');
  const [notes, setNotes] = useState(draft.exam?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const selectedMod = schedule.modules.find((m) => m.id === moduleId);
  const theme = selectedMod ? MODULE_COLORS[selectedMod.color] : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleId) {
      setError('Please select a module (create a module first if none exist).');
      return;
    }
    if (!date) {
      setError('Please pick an exam date.');
      return;
    }

    const parsedDuration = durationMinutes.trim()
      ? Number(durationMinutes)
      : undefined;

    onSave(
      moduleId,
      {
        date,
        label: label.trim() || 'Exam',
        startTime: startTime.trim() || undefined,
        durationMinutes:
          parsedDuration !== undefined && !Number.isNaN(parsedDuration)
            ? parsedDuration
            : undefined,
        location: location.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      draft.moduleId,
      draft.exam?.id
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="flex max-h-[92dvh] sm:max-h-[88vh] w-full max-w-md flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700" />
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isEditing ? 'Edit Exam Date' : 'Add Exam Date'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          {/* Module selector */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Module / Lecture *
            </label>
            <div className="flex items-center gap-2">
              {theme && (
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: theme.swatchHex }}
                />
              )}
              <select
                value={moduleId}
                onChange={(e) => {
                  setModuleId(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              >
                {schedule.modules.length === 0 && (
                  <option value="">No modules available</option>
                )}
                {schedule.modules.map((mod) => (
                  <option key={mod.id} value={mod.id}>
                    {mod.shortCode ? `[${mod.shortCode}] ` : ''}
                    {mod.name}
                    {!mod.visible ? ' (hidden)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date & Start time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Exam Date *
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setError(null);
                }}
                autoFocus
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Start Time (optional)
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Label presets + text input */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Exam Type / Label
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {LABEL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLabel(preset)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    label === preset
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Final Exam"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
            />
          </div>

          {/* Duration & Location */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Duration (minutes)
              </label>
              <input
                type="number"
                min={15}
                max={480}
                step={15}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder="e.g. 90"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Room / Hall
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Audimax H1"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Cheat sheet allowed, bring student ID"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-0">
            <div>
              {isEditing && draft.moduleId && draft.exam && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(draft.moduleId!, draft.exam!.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200"
              >
                {isEditing ? 'Save Exam' : 'Add Exam'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
