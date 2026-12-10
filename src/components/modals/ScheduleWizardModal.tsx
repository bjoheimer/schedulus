import { useState } from 'react';
import { Clock, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { DAYS_OF_WEEK } from '../../constants/colors';
import { orderDaysForWeekStart } from '../../constants/settings';
import { TIME_SLOT_PRESETS } from '../../constants/presets';
import type { DayOfWeek, Schedule, TimeSlot, WeekStartId } from '../../types/schedule';
import { createId } from '../../utils/id';
import { generateTimeSlots, minutesToTime, timeToMinutes } from '../../utils/time';

interface ScheduleWizardModalProps {
  mode: 'create' | 'edit';
  weekStartsOn?: WeekStartId;
  initialSchedule?: Schedule;
  onSubmit: (data: {
    name: string;
    subtitle: string;
    activeDays: DayOfWeek[];
    timeSlots: TimeSlot[];
  }) => void;
  onClose: () => void;
}

export function ScheduleWizardModal({
  mode,
  weekStartsOn = 'monday',
  initialSchedule,
  onSubmit,
  onClose,
}: ScheduleWizardModalProps) {
  const [name, setName] = useState(
    mode === 'edit' && initialSchedule ? initialSchedule.name : ''
  );
  const [subtitle, setSubtitle] = useState(
    mode === 'edit' && initialSchedule ? initialSchedule.subtitle : ''
  );
  const [activeDays, setActiveDays] = useState<DayOfWeek[]>(
    mode === 'edit' && initialSchedule
      ? [...initialSchedule.activeDays]
      : [0, 1, 2, 3, 4]
  );
  const [slots, setSlots] = useState<TimeSlot[]>(
    mode === 'edit' && initialSchedule
      ? initialSchedule.timeSlots.map((s) => ({ ...s }))
      : TIME_SLOT_PRESETS[0].buildSlots()
  );

  // Auto-generator bar state
  const [showGenerator, setShowGenerator] = useState(false);
  const [genStart, setGenStart] = useState('08:15');
  const [genDuration, setGenDuration] = useState(90);
  const [genBreak, setGenBreak] = useState(30);
  const [genCount, setGenCount] = useState(6);
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (day: DayOfWeek) => {
    setActiveDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev; // Keep at least 1 day active
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = TIME_SLOT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSlots(preset.buildSlots());
    setError(null);
  };

  const handleGenerateSlots = () => {
    const startMin = timeToMinutes(genStart);
    const generated = generateTimeSlots(
      startMin,
      genDuration,
      genBreak,
      genCount,
      'Block'
    );
    if (generated.length === 0) {
      setError('Could not generate valid slots within 24 hours.');
      return;
    }
    setSlots(generated);
    setShowGenerator(false);
    setError(null);
  };

  const addEmptySlot = () => {
    const last = slots[slots.length - 1];
    const start = last ? Math.min(22 * 60, last.endMinutes + 15) : 8 * 60;
    const end = Math.min(23 * 60 + 45, start + 90);
    setSlots((prev) => [
      ...prev,
      {
        id: createId('slot'),
        label: `Block ${prev.length + 1}`,
        startMinutes: start,
        endMinutes: end,
      },
    ]);
  };

  const updateSlot = (id: string, patch: Partial<TimeSlot>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setError(null);
  };

  const removeSlot = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a schedule name.');
      return;
    }
    for (const slot of slots) {
      if (slot.endMinutes <= slot.startMinutes) {
        setError(`Time slot "${slot.label || 'Unnamed'}" must end after it starts.`);
        return;
      }
    }
    onSubmit({
      name: trimmedName,
      subtitle: subtitle.trim(),
      activeDays,
      timeSlots: [...slots].sort((a, b) => a.startMinutes - b.startMinutes),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="flex max-h-[92dvh] sm:max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700" />
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {mode === 'create' ? 'Create New Schedule' : 'Schedule & Time Slots'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure your semester name, active weekdays, and reusable university time slots.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Schedule Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. WS 2026/27 — Computer Science"
                autoFocus
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Subtitle / Term (optional)
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. B.Sc. Semester 3"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Active Days
            </label>
            <div className="flex flex-wrap gap-1.5">
              {orderDaysForWeekStart(
                DAYS_OF_WEEK.map((d) => d.index),
                weekStartsOn
              ).map((dayIdx) => {
                const day = DAYS_OF_WEEK.find((d) => d.index === dayIdx)!;
                const active = activeDays.includes(day.index);
                return (
                  <button
                    key={day.index}
                    type="button"
                    onClick={() => toggleDay(day.index)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-500" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  University Time Slots ({slots.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowGenerator((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Auto-generate
              </button>
            </div>

            {/* One-click presets */}
            <div className="mb-3 flex flex-wrap gap-1.5">
              {TIME_SLOT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  title={preset.description}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {preset.name}
                </button>
              ))}
            </div>

            {/* Auto-generator bar */}
            {showGenerator && (
              <div className="mb-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/30 p-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      First Start
                    </label>
                    <input
                      type="time"
                      value={genStart}
                      onChange={(e) => setGenStart(e.target.value)}
                      className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Slot (min)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={240}
                      value={genDuration}
                      onChange={(e) => setGenDuration(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Break (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={genBreak}
                      onChange={(e) => setGenBreak(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Count
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={14}
                      value={genCount}
                      onChange={(e) => setGenCount(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                    />
                  </div>
                </div>
                <div className="mt-2.5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGenerator(false)}
                    className="rounded-md px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-white/60"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateSlots}
                    className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Generate Slots
                  </button>
                </div>
              </div>
            )}

            {/* Editable slot rows */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {slots.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 py-5 text-center text-xs text-slate-400">
                  No regular time slots configured. You can still add custom manual events anytime, or add a slot below.
                </div>
              ) : (
                slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 px-2.5 py-1.5"
                  >
                    <input
                      type="text"
                      value={slot.label}
                      onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                      placeholder="Label"
                      className="w-28 sm:w-32 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-slate-400"
                    />
                    <input
                      type="time"
                      value={minutesToTime(slot.startMinutes)}
                      onChange={(e) =>
                        updateSlot(slot.id, {
                          startMinutes: timeToMinutes(e.target.value),
                        })
                      }
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs tabular-nums text-slate-700 dark:text-slate-200"
                    />
                    <span className="text-xs text-slate-400">to</span>
                    <input
                      type="time"
                      value={minutesToTime(slot.endMinutes)}
                      onChange={(e) =>
                        updateSlot(slot.id, {
                          endMinutes: timeToMinutes(e.target.value),
                        })
                      }
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs tabular-nums text-slate-700 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => removeSlot(slot.id)}
                      className="ml-auto rounded-md p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600"
                      aria-label={`Remove ${slot.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={addEmptySlot}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Time Slot
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
        </form>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={(e) => handleSubmit(e as unknown as React.FormEvent)}
            className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200"
          >
            {mode === 'create' ? 'Create Schedule' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
