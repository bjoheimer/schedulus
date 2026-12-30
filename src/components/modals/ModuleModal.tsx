import { useMemo, useState } from 'react';
import { Check, FileText, GraduationCap, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  DAYS_OF_WEEK,
  EVENT_KIND_MAP,
  MODULE_COLORS,
  MODULE_COLOR_ORDER,
} from '../../constants/colors';
import type {
  AppSettings,
  EventKind,
  ExamEntry,
  ModuleColorId,
  ModuleItem,
  ScheduleEvent,
} from '../../types/schedule';
import {
  getEffectiveSelectedGroups,
  normalizeGroupName,
} from '../../utils/groups';
import { createId } from '../../utils/id';
import { formatTimeRange } from '../../utils/time';

interface ModuleModalProps {
  mode: 'create' | 'edit';
  settings: AppSettings;
  initialModule?: ModuleItem;
  moduleEvents?: ScheduleEvent[];
  onSubmit: (data: {
    name: string;
    shortCode: string;
    color: ModuleColorId;
    credits?: number;
    description?: string;
    exams: ExamEntry[];
  }) => void;
  onEditEvent?: (evt: ScheduleEvent) => void;
  onDeleteEvent?: (eventId: string) => void;
  onSelectModuleGroup?: (moduleId: string, kind: EventKind, group: string) => void;
  onRenameModuleGroup?: (
    moduleId: string,
    kind: EventKind,
    oldGroup: string,
    newGroup: string
  ) => void;
  onDeleteModuleGroup?: (moduleId: string, kind: EventKind, group: string) => void;
  onClose: () => void;
}

export function ModuleModal({
  mode,
  settings,
  initialModule,
  moduleEvents = [],
  onSubmit,
  onEditEvent,
  onDeleteEvent,
  onSelectModuleGroup,
  onRenameModuleGroup,
  onDeleteModuleGroup,
  onClose,
}: ModuleModalProps) {
  const [name, setName] = useState(
    mode === 'edit' && initialModule ? initialModule.name : ''
  );
  const [shortCode, setShortCode] = useState(
    mode === 'edit' && initialModule ? initialModule.shortCode : ''
  );
  const [credits, setCredits] = useState(
    mode === 'edit' && initialModule?.credits !== undefined
      ? String(initialModule.credits)
      : ''
  );
  const [color, setColor] = useState<ModuleColorId>(
    mode === 'edit' && initialModule ? initialModule.color : 'indigo'
  );
  const [description, setDescription] = useState(
    mode === 'edit' && initialModule?.description ? initialModule.description : ''
  );
  const [exams, setExams] = useState<ExamEntry[]>(
    mode === 'edit' && initialModule?.exams
      ? initialModule.exams.map((ex) => ({ ...ex }))
      : []
  );
  const [error, setError] = useState<string | null>(null);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const sessionStructure = useMemo(() => {
    const fixedEvents: ScheduleEvent[] = [];
    const byKind = new Map<EventKind, Map<string, ScheduleEvent[]>>();
    for (const evt of moduleEvents) {
      const grp = normalizeGroupName(evt.group);
      if (!grp) {
        fixedEvents.push(evt);
        continue;
      }
      let grpMap = byKind.get(evt.kind);
      if (!grpMap) {
        grpMap = new Map<string, ScheduleEvent[]>();
        byKind.set(evt.kind, grpMap);
      }
      const list = grpMap.get(grp);
      if (list) list.push(evt);
      else grpMap.set(grp, [evt]);
    }
    return {
      fixedEvents,
      groupedCategories: Array.from(byKind.entries()).map(([kind, grpMap]) => ({
        kind,
        groups: Array.from(grpMap.entries()).map(([name, evts]) => ({
          name,
          events: evts,
        })),
      })),
    };
  }, [moduleEvents]);

  const effectiveGroups = useMemo(
    () =>
      initialModule
        ? getEffectiveSelectedGroups(initialModule, moduleEvents)
        : {},
    [initialModule, moduleEvents]
  );

  const addExamRow = () => {
    setExams((prev) => [
      ...prev,
      {
        id: createId('exam'),
        date: '',
        label: prev.length === 0 ? 'Final Exam' : 'Retake / 2nd Exam',
        startTime: '',
        durationMinutes: undefined,
        location: '',
      },
    ]);
    setError(null);
  };

  const updateExamRow = (id: string, patch: Partial<ExamEntry>) => {
    setExams((prev) => prev.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)));
    setError(null);
  };

  const removeExamRow = (id: string) => {
    setExams((prev) => prev.filter((ex) => ex.id !== id));
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a module name.');
      return;
    }

    for (const ex of exams) {
      if (!ex.date) {
        setError('Please pick a date for every exam entry (or remove empty rows).');
        return;
      }
    }

    const cleanedExams: ExamEntry[] = exams.map((ex) => ({
      id: ex.id,
      date: ex.date,
      label: ex.label.trim() || 'Exam',
      startTime: ex.startTime?.trim() || undefined,
      durationMinutes:
        ex.durationMinutes && !Number.isNaN(ex.durationMinutes)
          ? ex.durationMinutes
          : undefined,
      location: ex.location?.trim() || undefined,
      notes: ex.notes?.trim() || undefined,
    }));

    const parsedCredits = credits.trim() ? Number(credits) : undefined;
    onSubmit({
      name: name.trim(),
      shortCode: shortCode.trim(),
      color,
      credits:
        parsedCredits !== undefined && !Number.isNaN(parsedCredits)
          ? parsedCredits
          : undefined,
      description: description.trim() || undefined,
      exams: cleanedExams,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="flex max-h-[92dvh] sm:max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700" />
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-5 py-3.5 sm:py-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {mode === 'create' ? 'New Module' : 'Edit Module'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Module Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Algorithms & Data Structures"
              autoFocus
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Code (optional)
              </label>
              <input
                type="text"
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value)}
                placeholder="e.g. CS201"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {settings.creditUnit}
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
                placeholder="e.g. 6"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Color
            </label>
            <div className="grid grid-cols-6 gap-2">
              {MODULE_COLOR_ORDER.map((id) => {
                const theme = MODULE_COLORS[id];
                const selected = color === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setColor(id)}
                    title={theme.label}
                    className={`flex h-9 items-center justify-center rounded-lg border transition-all ${
                      selected
                        ? 'border-slate-900 dark:border-white ring-2 ring-slate-900/15 dark:ring-white/25 scale-105'
                        : 'border-slate-200 dark:border-slate-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: theme.bgHex }}
                  >
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: theme.swatchHex }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description & Exam Formalities */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              <span>Description & Exam Formalities (optional)</span>
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Paste course contents, prerequisites, or exam formalities (e.g. oral exam by appointment, portfolio, written 90 min)..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-400 focus:outline-none resize-y"
            />
          </div>

          {/* Exam Dates Section */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Exam Dates ({exams.length})
                </span>
              </div>
              <button
                type="button"
                onClick={addExamRow}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="h-3 w-3" />
                Add Exam Date
              </button>
            </div>

            {exams.length === 0 ? (
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                No exam dates added yet. Add one or more dates (e.g. Midterm, Final, Retake).
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                {exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={ex.date}
                        onChange={(e) =>
                          updateExamRow(ex.id, { date: e.target.value })
                        }
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs tabular-nums text-slate-800 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={ex.label}
                        onChange={(e) =>
                          updateExamRow(ex.id, { label: e.target.value })
                        }
                        placeholder="Final Exam"
                        className="flex-1 min-w-0 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-800 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => removeExamRow(ex.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600"
                        title="Remove exam date"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="time"
                        value={ex.startTime ?? ''}
                        onChange={(e) =>
                          updateExamRow(ex.id, { startTime: e.target.value })
                        }
                        title="Optional start time"
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] tabular-nums text-slate-700 dark:text-slate-200"
                      />
                      <input
                        type="number"
                        min={15}
                        max={480}
                        step={15}
                        value={ex.durationMinutes ?? ''}
                        onChange={(e) =>
                          updateExamRow(ex.id, {
                            durationMinutes: e.target.value
                              ? Number(e.target.value)
                              : undefined,
                          })
                        }
                        placeholder="Min (e.g. 90)"
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] tabular-nums text-slate-700 dark:text-slate-200"
                      />
                      <input
                        type="text"
                        value={ex.location ?? ''}
                        onChange={(e) =>
                          updateExamRow(ex.id, { location: e.target.value })
                        }
                        placeholder="Room (opt.)"
                        className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-200"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {mode === 'edit' && initialModule && moduleEvents.length > 0 && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Scheduled Sessions ({moduleEvents.length})
              </div>

              {sessionStructure.fixedEvents.length > 0 && (
                <div className="space-y-1.5">
                  {sessionStructure.groupedCategories.length > 0 && (
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Fixed Sessions
                    </div>
                  )}
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {sessionStructure.fixedEvents.map((evt) => {
                      const day = DAYS_OF_WEEK.find(
                        (d) => d.index === evt.day
                      )?.short;
                      const kind = EVENT_KIND_MAP[evt.kind]?.label ?? evt.kind;
                      return (
                        <div
                          key={evt.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 px-2.5 py-1.5 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => onEditEvent?.(evt)}
                            className="flex-1 text-left truncate hover:underline"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-100">
                              {kind}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {' '}
                              · {day}{' '}
                              {formatTimeRange(
                                evt.startMinutes,
                                evt.endMinutes,
                                settings.timeFormat
                              )}
                              {evt.location ? ` · ${evt.location}` : ''}
                            </span>
                          </button>
                          {onDeleteEvent && (
                            <button
                              type="button"
                              onClick={() => onDeleteEvent(evt.id)}
                              className="ml-2 rounded p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600"
                              title="Delete session"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {sessionStructure.groupedCategories.map(({ kind, groups }) => {
                const kindLabel = EVENT_KIND_MAP[kind]?.label ?? kind;
                const activeGrp = effectiveGroups[kind];
                return (
                  <div key={kind} className="space-y-1.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {kindLabel} Alternatives ({groups.length} group
                      {groups.length === 1 ? '' : 's'})
                    </div>
                    <div className="space-y-1.5">
                      {groups.map((grp) => {
                        const isActive = activeGrp === grp.name;
                        const rowKey = `${kind}::${grp.name}`;
                        const isRenaming = renamingKey === rowKey;
                        return (
                          <div
                            key={rowKey}
                            className={`rounded-xl border p-2 space-y-1.5 transition-colors ${
                              isActive
                                ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/25'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              {isRenaming ? (
                                <div className="flex flex-1 items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={renameDraft}
                                    onChange={(e) =>
                                      setRenameDraft(e.target.value)
                                    }
                                    placeholder="Group name (empty = Fixed)"
                                    className="flex-1 min-w-0 rounded-md border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        onRenameModuleGroup?.(
                                          initialModule.id,
                                          kind,
                                          grp.name,
                                          renameDraft
                                        );
                                        setRenamingKey(null);
                                      } else if (e.key === 'Escape') {
                                        e.stopPropagation();
                                        setRenamingKey(null);
                                      }
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onRenameModuleGroup?.(
                                        initialModule.id,
                                        kind,
                                        grp.name,
                                        renameDraft
                                      );
                                      setRenamingKey(null);
                                    }}
                                    className="rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingKey(null)}
                                    className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                                      {kindLabel} · {grp.name}
                                    </span>
                                    <span className="shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                                      {grp.events.length} slot
                                      {grp.events.length === 1 ? '' : 's'}/wk
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {onSelectModuleGroup && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onSelectModuleGroup(
                                            initialModule.id,
                                            kind,
                                            grp.name
                                          )
                                        }
                                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                          isActive
                                            ? 'bg-indigo-600 text-white'
                                            : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                                        }`}
                                      >
                                        {isActive && (
                                          <Check className="h-2.5 w-2.5" />
                                        )}
                                        <span>
                                          {isActive ? 'Active' : 'Select'}
                                        </span>
                                      </button>
                                    )}
                                    {onRenameModuleGroup && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRenamingKey(rowKey);
                                          setRenameDraft(grp.name);
                                        }}
                                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200"
                                        title="Rename group (all slots together)"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                    )}
                                    {onDeleteModuleGroup && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onDeleteModuleGroup(
                                            initialModule.id,
                                            kind,
                                            grp.name
                                          )
                                        }
                                        className="rounded p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600"
                                        title="Delete entire group"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>

                            <div className="space-y-1 pl-2 border-l-2 border-slate-200 dark:border-slate-700">
                              {grp.events.map((evt) => {
                                const day = DAYS_OF_WEEK.find(
                                  (d) => d.index === evt.day
                                )?.short;
                                return (
                                  <div
                                    key={evt.id}
                                    className="flex items-center justify-between text-[11px]"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onEditEvent?.(evt)}
                                      className="flex-1 text-left truncate text-slate-600 dark:text-slate-300 hover:underline"
                                    >
                                      {day}{' '}
                                      {formatTimeRange(
                                        evt.startMinutes,
                                        evt.endMinutes,
                                        settings.timeFormat
                                      )}
                                      {evt.location ? ` · ${evt.location}` : ''}
                                    </button>
                                    {onDeleteEvent && (
                                      <button
                                        type="button"
                                        onClick={() => onDeleteEvent(evt.id)}
                                        className="ml-2 rounded p-0.5 text-slate-400 hover:text-rose-600"
                                        title="Remove this slot from group"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-0">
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
              {mode === 'create' ? 'Add Module' : 'Save Module'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
