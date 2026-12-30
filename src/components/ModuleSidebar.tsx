import { useState } from 'react';
import {
  Check,
  FileText,
  GraduationCap,
  GripVertical,
  MousePointerClick,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { DAYS_OF_WEEK, EVENT_KIND_MAP, MODULE_COLORS } from '../constants/colors';
import { formatCreditBadge } from '../constants/settings';
import type {
  AppSettings,
  AppView,
  EventKind,
  ModuleItem,
  QuickPlaceState,
  Schedule,
  ScheduleEvent,
} from '../types/schedule';
import { formatReadableDate } from '../utils/exams';
import {
  getEffectiveSelectedGroups,
  getModuleGroupsByKind,
  getVisibleEvents,
  normalizeGroupName,
} from '../utils/groups';
import { formatDurationHours, formatTimeRange } from '../utils/time';

interface ModuleSidebarProps {
  schedule: Schedule;
  settings: AppSettings;
  activeView: AppView;
  quickPlace: QuickPlaceState;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSetQuickPlace: (next: QuickPlaceState) => void;
  onToggleModule: (moduleId: string) => void;
  onToggleAllModules: (visible: boolean) => void;
  onSelectModuleGroup: (moduleId: string, kind: EventKind, group: string) => void;
  onAddModule: () => void;
  onEditModule: (mod: ModuleItem) => void;
  onDeleteModule: (moduleId: string) => void;
  onEditEvent: (evt: ScheduleEvent) => void;
}

export function ModuleSidebar({
  schedule,
  settings,
  activeView,
  quickPlace,
  isOpenMobile,
  onCloseMobile,
  onSetQuickPlace,
  onToggleModule,
  onToggleAllModules,
  onSelectModuleGroup,
  onAddModule,
  onEditModule,
  onDeleteModule,
  onEditEvent,
}: ModuleSidebarProps) {
  const [expandedDescIds, setExpandedDescIds] = useState<Set<string>>(
    () => new Set()
  );

  const toggleDescription = (moduleId: string) => {
    setExpandedDescIds((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  };

  const visibleEvents = getVisibleEvents(schedule);

  const totalWeeklyMinutes = visibleEvents.reduce(
    (sum, evt) => sum + (evt.endMinutes - evt.startMinutes),
    0
  );
  const totalCredits = schedule.modules
    .filter((m) => m.visible && typeof m.credits === 'number')
    .reduce((sum, m) => sum + (m.credits ?? 0), 0);

  const standaloneEvents = schedule.events.filter((e) => e.moduleId === null);
  const allVisible =
    schedule.modules.length > 0 && schedule.modules.every((m) => m.visible);

  const summarizeModuleEvents = (moduleId: string): string => {
    const evts = schedule.events.filter((e) => e.moduleId === moduleId);
    if (evts.length === 0) return 'No sessions yet';
    const fixedCounts = new Map<EventKind, number>();
    const groupsByKind = getModuleGroupsByKind(evts, moduleId);
    const kindOrder: EventKind[] = [];
    const seenKind = new Set<EventKind>();

    for (const evt of evts) {
      if (!seenKind.has(evt.kind)) {
        seenKind.add(evt.kind);
        kindOrder.push(evt.kind);
      }
      if (!normalizeGroupName(evt.group)) {
        fixedCounts.set(evt.kind, (fixedCounts.get(evt.kind) ?? 0) + 1);
      }
    }

    return kindOrder
      .map((kind) => {
        const short = EVENT_KIND_MAP[kind]?.shortLabel ?? kind;
        const fixed = fixedCounts.get(kind) ?? 0;
        const groups = groupsByKind[kind] ?? [];
        if (groups.length > 0 && fixed > 0) {
          return `${fixed} ${short} + ${groups.length} grp`;
        }
        if (groups.length > 0) {
          return `${short} (${groups.length} grp)`;
        }
        return `${fixed} ${short}`;
      })
      .join(' · ');
  };

  const handleCardClick = (mod: ModuleItem) => {
    if (activeView === 'exams') {
      onCloseMobile();
      onEditModule(mod);
      return;
    }
    if (quickPlace?.moduleId === mod.id) {
      onSetQuickPlace(null);
    } else {
      const modEvents = schedule.events.filter((e) => e.moduleId === mod.id);
      const lectureGroups = getModuleGroupsByKind(modEvents, mod.id).lecture ?? [];
      const hasFixedLecture = modEvents.some(
        (e) => e.kind === 'lecture' && !normalizeGroupName(e.group)
      );
      const effectiveGroups = getEffectiveSelectedGroups(mod, modEvents);
      onSetQuickPlace({
        moduleId: mod.id,
        kind: 'lecture',
        group:
          lectureGroups.length > 0 && !hasFixedLecture
            ? effectiveGroups.lecture
            : undefined,
        defaultLocation: '',
      });
    }
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Summary Strip */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 py-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Active Load
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatDurationHours(totalWeeklyMinutes)}
            </span>
            {totalCredits > 0 && (
              <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                · {formatCreditBadge(totalCredits, settings.creditUnit)}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Modules Header */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Modules ({schedule.modules.length})
          </h2>
          {schedule.modules.length > 0 && (
            <button
              type="button"
              onClick={() => onToggleAllModules(!allVisible)}
              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {allVisible ? 'Hide all' : 'Show all'}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onAddModule();
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {/* Module List */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1.5">
        {schedule.modules.length === 0 ? (
          <div className="mt-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2.5">
              Add your courses/modules (e.g. Lectures + Exercise groups) to start building your timetable.
            </p>
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onAddModule();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Create First Module
            </button>
          </div>
        ) : (
          schedule.modules.map((mod) => {
            const theme = MODULE_COLORS[mod.color];
            const isQuickActive =
              activeView === 'timetable' && quickPlace?.moduleId === mod.id;
            const modExams = [...(mod.exams ?? [])].sort((a, b) =>
              a.date.localeCompare(b.date)
            );
            const modEvents = schedule.events.filter((e) => e.moduleId === mod.id);
            const modGroupsByKind = getModuleGroupsByKind(modEvents, mod.id);
            const groupedKinds = Object.keys(modGroupsByKind) as EventKind[];
            const effectiveGroups = getEffectiveSelectedGroups(mod, modEvents);

            return (
              <div
                key={mod.id}
                draggable={activeView === 'timetable'}
                onDragStart={(e) => {
                  if (activeView !== 'timetable') return;
                  e.dataTransfer.setData(
                    'application/json',
                    JSON.stringify({ type: 'module', moduleId: mod.id })
                  );
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => handleCardClick(mod)}
                className={`group relative flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-all ${
                  isQuickActive
                    ? 'border-indigo-500 dark:border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30 ring-1 ring-indigo-500/30'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                } ${!mod.visible ? 'opacity-55' : ''}`}
              >
                {/* Visibility checkbox */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={mod.visible}
                  aria-label={`Toggle ${mod.name} visibility`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleModule(mod.id);
                  }}
                  className="mt-0.5 flex h-5 w-5 lg:h-4 lg:w-4 shrink-0 items-center justify-center rounded border transition-colors"
                  style={{
                    borderColor: mod.visible ? theme.swatchHex : '#CBD5E1',
                    backgroundColor: mod.visible ? theme.swatchHex : 'transparent',
                  }}
                >
                  {mod.visible && <Check className="h-3 w-3 text-white stroke-[3]" />}
                </button>

                {/* Module details */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`truncate text-xs font-semibold ${
                        mod.visible
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 line-through'
                      }`}
                    >
                      {mod.name}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {mod.shortCode && (
                      <span
                        className="rounded px-1.5 py-0.2 font-medium"
                        style={{
                          backgroundColor: theme.bgHex,
                          color: theme.textHex,
                        }}
                      >
                        {mod.shortCode}
                      </span>
                    )}
                    <span>{summarizeModuleEvents(mod.id)}</span>
                    {mod.credits !== undefined && (
                      <span>· {formatCreditBadge(mod.credits, settings.creditUnit)}</span>
                    )}
                  </div>
                  {groupedKinds.length > 0 && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1.5 space-y-1"
                    >
                      {groupedKinds.map((kind) => {
                        const groups = modGroupsByKind[kind] ?? [];
                        const activeGrp = effectiveGroups[kind];
                        const kindShort = EVENT_KIND_MAP[kind]?.shortLabel ?? kind;
                        return (
                          <div
                            key={kind}
                            className="flex flex-wrap items-center gap-1 text-[10px]"
                          >
                            <span className="font-medium text-slate-400 dark:text-slate-500">
                              {kindShort}:
                            </span>
                            {groups.map((grp) => {
                              const isSelected = activeGrp === grp;
                              return (
                                <button
                                  key={grp}
                                  type="button"
                                  onClick={() =>
                                    onSelectModuleGroup(mod.id, kind, grp)
                                  }
                                  style={
                                    isSelected
                                      ? {
                                          backgroundColor: theme.swatchHex,
                                          borderColor: theme.swatchHex,
                                          color: '#FFFFFF',
                                        }
                                      : undefined
                                  }
                                  className={`rounded-md border px-1.5 py-0.5 font-medium leading-none transition-colors ${
                                    isSelected
                                      ? 'shadow-2xs'
                                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                                  }`}
                                >
                                  {grp}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {(modExams.length > 0 || mod.description) && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {modExams.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="h-3 w-3 text-indigo-500 dark:text-indigo-400" />
                          <span>
                            {modExams.length === 1
                              ? formatReadableDate(modExams[0].date, {
                                  dateFormat: settings.dateFormat,
                                })
                              : `${modExams.length} exams (${formatReadableDate(modExams[0].date, { dateFormat: settings.dateFormat })}…)`}
                          </span>
                        </span>
                      )}
                      {mod.description && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleDescription(mod.id);
                          }}
                          title="Show module description & exam formalities"
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors ${
                            expandedDescIds.has(mod.id)
                              ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                          }`}
                        >
                          <FileText className="h-2.5 w-2.5" />
                          <span>Notes</span>
                        </button>
                      )}
                    </div>
                  )}
                  {mod.description && expandedDescIds.has(mod.id) && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/50 p-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-wrap max-h-36 overflow-y-auto cursor-text"
                    >
                      {mod.description}
                    </div>
                  )}
                  {isQuickActive && (
                    <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      <MousePointerClick className="h-3 w-3" />
                      Click any slot to place
                    </div>
                  )}
                </div>

                {/* Drag handle + Edit/Delete */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onEditModule(mod);
                    }}
                    className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100 rounded p-1.5 lg:p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity"
                    title="Edit module"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteModule(mod.id)}
                    className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100 rounded p-1.5 lg:p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 transition-opacity"
                    title="Delete module"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <GripVertical className="hidden lg:block h-3.5 w-3.5 text-slate-300 dark:text-slate-600 cursor-grab" />
                </div>
              </div>
            );
          })
        )}

        {/* Standalone custom events */}
        {standaloneEvents.length > 0 && (
          <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Standalone Events ({standaloneEvents.length})
            </div>
            <div className="space-y-1">
              {standaloneEvents.map((evt) => {
                const day = DAYS_OF_WEEK.find((d) => d.index === evt.day)?.short;
                const theme = MODULE_COLORS[evt.customColor ?? 'slate'];
                return (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => {
                      onCloseMobile();
                      onEditEvent(evt);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg border border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5 text-left text-xs hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: theme.swatchHex }}
                    />
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200 flex-1">
                      {evt.title}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
                      {day}{' '}
                      {formatTimeRange(
                        evt.startMinutes,
                        evt.endMinutes,
                        settings.timeFormat
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Subtle footer tip */}
      <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 px-4 py-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        {activeView === 'exams' ? (
          <>
            Tick modules on/off to compare exam schedules and{' '}
            <strong className="font-medium text-slate-700 dark:text-slate-300">
              preparation gaps
            </strong>
            . <span className="lg:hidden">Tap</span>
            <span className="hidden lg:inline">Click</span> a module to edit its exam dates.
          </>
        ) : (
          <>
            <span className="lg:hidden">
              Tap a module for{' '}
              <strong className="font-medium text-slate-700 dark:text-slate-300">
                1-tap slot drop
              </strong>
              .
            </span>
            <span className="hidden lg:inline">
              Click a module for{' '}
              <strong className="font-medium text-slate-700 dark:text-slate-300">
                1-click slot drop
              </strong>
              , or drag it directly onto a time slot.
            </span>
          </>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden lg:block w-76 shrink-0 h-full overflow-hidden">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
