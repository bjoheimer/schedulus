import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Lock,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { DAYS_OF_WEEK, EVENT_KIND_MAP, MODULE_COLORS } from '../../constants/colors';
import { formatCreditBadge } from '../../constants/settings';
import type { AppSettings, EventKind, Schedule } from '../../types/schedule';
import { getEffectiveSelectedGroups, getModuleGroupsByKind } from '../../utils/groups';
import {
  type OptimizerGoal,
  type OptimizerScope,
  optimizeSchedule,
} from '../../utils/optimizer';
import { formatTimeRange } from '../../utils/time';

interface OptimizerModalProps {
  schedule: Schedule;
  settings: AppSettings;
  initialScope?: OptimizerScope;
  onApply: (
    visibleModuleIds: Set<string>,
    selectedGroupsByModule: Record<string, Partial<Record<EventKind, string>>>
  ) => void;
  onClose: () => void;
}

export function OptimizerModal({
  schedule,
  settings,
  initialScope = 'all',
  onApply,
  onClose,
}: OptimizerModalProps) {
  const [goal, setGoal] = useState<OptimizerGoal>('most-modules');
  const [scope, setScope] = useState<OptimizerScope>(initialScope);
  const [respectStandalone, setRespectStandalone] = useState(true);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const result = useMemo(
    () =>
      optimizeSchedule(schedule, {
        goal,
        scope,
        pinnedModuleIds: pinnedIds,
        respectStandaloneEvents: respectStandalone,
      }),
    [schedule, goal, scope, pinnedIds, respectStandalone]
  );

  const activeIndex = Math.min(selectedIndex, Math.max(0, result.solutions.length - 1));
  const activeSolution = result.solutions[activeIndex] ?? null;

  const moduleMap = useMemo(
    () => new Map(schedule.modules.map((m) => [m.id, m])),
    [schedule.modules]
  );

  const togglePin = (id: string) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setSelectedIndex(0);
  };

  const handleApply = () => {
    if (!activeSolution) return;
    onApply(
      new Set(activeSolution.includedModuleIds),
      activeSolution.selectedGroupsByModule
    );
  };

  const includedSet = new Set(activeSolution?.includedModuleIds ?? []);

  const getExclusionReason = (modId: string): string => {
    const modEvents = schedule.events.filter((e) => e.moduleId === modId);
    const groupsByKind = getModuleGroupsByKind(modEvents, modId);
    const groupedKinds = Object.keys(groupsByKind) as EventKind[];

    if (result.selfConflictingModuleIds.includes(modId)) {
      return groupedKinds.length > 0
        ? 'No internally conflict-free group combination within this module'
        : 'Contains overlapping sessions within the module itself';
    }
    if (respectStandalone && result.standaloneConflictingModuleIds.includes(modId)) {
      const detail = result.conflictReasonsByModule[modId]?.find(
        (d) => d.otherModuleId === null
      );
      if (detail) {
        const day = DAYS_OF_WEEK.find((d) => d.index === detail.day)?.short;
        const prefix =
          groupedKinds.length > 0 && detail.group
            ? 'All group options overlap '
            : 'Overlaps ';
        return `${prefix}${detail.otherName} (${day} ${formatTimeRange(detail.startMinutes, detail.endMinutes, settings.timeFormat)})`;
      }
      return groupedKinds.length > 0
        ? 'All group options overlap standalone events'
        : 'Overlaps a standalone event';
    }

    const details = (result.conflictReasonsByModule[modId] ?? []).filter(
      (d) => d.otherModuleId && includedSet.has(d.otherModuleId)
    );
    if (details.length > 0) {
      if (groupedKinds.length > 0 && details.some((d) => Boolean(d.group))) {
        const multiKinds = groupedKinds.filter(
          (k) => (groupsByKind[k]?.length ?? 0) > 1
        );
        if (multiKinds.length > 0) {
          const catNames = multiKinds
            .map((k) => EVENT_KIND_MAP[k]?.label ?? k)
            .join(', ');
          const otherNames = Array.from(
            new Set(details.map((d) => d.otherName))
          )
            .slice(0, 2)
            .join(', ');
          return `All ${catNames} groups overlap included modules (${otherNames})`;
        }
      }
      const first = details[0];
      const day = DAYS_OF_WEEK.find((d) => d.index === first.day)?.short;
      return `Overlaps ${first.otherName} (${day} ${formatTimeRange(first.startMinutes, first.endMinutes, settings.timeFormat)})`;
    }
    return 'Excluded to avoid conflict';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="flex max-h-[92dvh] sm:max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        <div className="sm:hidden mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-slate-700" />
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Schedule Optimizer & Conflict Resolver
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Finds the largest conflict-free combination of modules and alternative groups.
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
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Consider
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setScope('all');
                      setSelectedIndex(0);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      scope === 'all'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    All Modules
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScope('active-only');
                      setSelectedIndex(0);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      scope === 'active-only'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Active Only
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Maximize
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setGoal('most-modules');
                      setSelectedIndex(0);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      goal === 'most-modules'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Most Modules
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGoal('most-credits');
                      setSelectedIndex(0);
                    }}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      goal === 'most-credits'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Most {settings.creditUnit}
                  </button>
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={respectStandalone}
                onChange={(e) => {
                  setRespectStandalone(e.target.checked);
                  setSelectedIndex(0);
                }}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Avoid standalone events</span>
            </label>
          </div>

          {result.pinnedConflictWarning && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{result.pinnedConflictWarning}</span>
            </div>
          )}

          {/* Alternative optima tabs */}
          {result.solutions.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                Optimal Options:
              </span>
              {result.solutions.map((sol, idx) => (
                <button
                  key={`${sol.includedModuleIds.join(',')}::${idx}`}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    activeIndex === idx
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Option {idx + 1} · {sol.moduleCount} mod
                  {sol.totalCredits > 0
                    ? ` · ${formatCreditBadge(sol.totalCredits, settings.creditUnit)}`
                    : ''}
                </button>
              ))}
            </div>
          )}

          {activeSolution && (
            <div className="space-y-4">
              {/* Summary banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/25 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {activeSolution.moduleCount} conflict-free module
                    {activeSolution.moduleCount === 1 ? '' : 's'} selected
                  </span>
                </div>
                <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {activeSolution.totalCredits > 0 && (
                    <span>
                      {formatCreditBadge(
                        activeSolution.totalCredits,
                        settings.creditUnit
                      )}
                    </span>
                  )}
                  {activeSolution.examSameDayCollisions > 0 && (
                    <span className="text-amber-700 dark:text-amber-300">
                      {activeSolution.examSameDayCollisions} same-day exam
                    </span>
                  )}
                </div>
              </div>

              {/* Included modules */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Included ({activeSolution.includedModuleIds.length})
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Click lock to require a module
                  </span>
                </div>
                {activeSolution.includedModuleIds.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No conflict-free modules found for the current constraints.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {activeSolution.includedModuleIds.map((id) => {
                      const mod = moduleMap.get(id);
                      if (!mod) return null;
                      const theme = MODULE_COLORS[mod.color];
                      const isPinned = pinnedIds.includes(id);
                      const pickedGroups =
                        activeSolution.selectedGroupsByModule[id] ?? {};
                      const pickedKinds = Object.keys(
                        pickedGroups
                      ) as EventKind[];
                      const currentGroups =
                        pickedKinds.length > 0
                          ? getEffectiveSelectedGroups(mod, schedule.events)
                          : {};

                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                                <Check className="h-3 w-3 stroke-[2.5]" />
                              </span>
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: theme.swatchHex }}
                              />
                              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {mod.name}
                              </span>
                              {mod.shortCode && (
                                <span className="text-[11px] text-slate-400">
                                  {mod.shortCode}
                                </span>
                              )}
                              {mod.credits !== undefined && (
                                <span className="text-[11px] text-slate-400 tabular-nums">
                                  ·{' '}
                                  {formatCreditBadge(
                                    mod.credits,
                                    settings.creditUnit
                                  )}
                                </span>
                              )}
                            </div>
                            {pickedKinds.length > 0 && (
                              <div className="mt-1 pl-6 flex flex-wrap gap-1.5">
                                {pickedKinds.map((kind) => {
                                  const chosen = pickedGroups[kind];
                                  const prev = currentGroups[kind];
                                  const switched =
                                    prev && chosen && prev !== chosen;
                                  const kindShort =
                                    EVENT_KIND_MAP[kind]?.shortLabel ?? kind;
                                  return (
                                    <span
                                      key={kind}
                                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                        switched
                                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                      }`}
                                    >
                                      <span>{kindShort}:</span>
                                      {switched ? (
                                        <span>
                                          {prev} → {chosen}
                                        </span>
                                      ) : (
                                        <span>{chosen}</span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePin(id)}
                            title={isPinned ? 'Unpin module' : 'Pin (must include)'}
                            className={`rounded-md p-1 transition-colors shrink-0 ${
                              isPinned
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {isPinned ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Excluded modules */}
              {activeSolution.excludedModuleIds.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Disabled to Avoid Overlaps ({activeSolution.excludedModuleIds.length})
                  </h3>
                  <div className="space-y-1.5">
                    {activeSolution.excludedModuleIds.map((id) => {
                      const mod = moduleMap.get(id);
                      if (!mod) return null;
                      const theme = MODULE_COLORS[mod.color];
                      const isPinned = pinnedIds.includes(id);

                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full opacity-60"
                                style={{ backgroundColor: theme.swatchHex }}
                              />
                              <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                                {mod.name}
                              </span>
                              {mod.credits !== undefined && (
                                <span className="text-[11px] text-slate-400 tabular-nums">
                                  · {formatCreditBadge(mod.credits, settings.creditUnit)}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 pl-4 text-[11px] text-rose-600 dark:text-rose-400 truncate">
                              {getExclusionReason(id)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => togglePin(id)}
                            title={isPinned ? 'Unpin module' : 'Pin (force include)'}
                            className={`rounded-md p-1 transition-colors shrink-0 ${
                              isPinned
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-700'
                            }`}
                          >
                            {isPinned ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3.5">
          <span className="text-[11px] text-slate-400">
            Updates module visibility and selected groups (undoable with Ctrl+Z).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!activeSolution}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Apply Optimal Plan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
