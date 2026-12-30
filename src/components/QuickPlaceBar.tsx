import { MousePointerClick, Plus, X } from 'lucide-react';
import { EVENT_KINDS, MODULE_COLORS } from '../constants/colors';
import type {
  EventKind,
  ModuleItem,
  QuickPlaceState,
  ScheduleEvent,
} from '../types/schedule';
import {
  getEffectiveSelectedGroups,
  getModuleGroupsByKind,
  normalizeGroupName,
  suggestNextGroupName,
} from '../utils/groups';

interface QuickPlaceBarProps {
  quickPlace: NonNullable<QuickPlaceState>;
  module: ModuleItem;
  moduleEvents: ScheduleEvent[];
  onSelectModuleGroup: (moduleId: string, kind: EventKind, group: string) => void;
  onChange: (next: NonNullable<QuickPlaceState>) => void;
  onExit: () => void;
}

export function QuickPlaceBar({
  quickPlace,
  module,
  moduleEvents,
  onSelectModuleGroup,
  onChange,
  onExit,
}: QuickPlaceBarProps) {
  const theme = MODULE_COLORS[module.color];
  const groupsByKind = getModuleGroupsByKind(moduleEvents, module.id);
  const effectiveGroups = getEffectiveSelectedGroups(module, moduleEvents);
  const existingGroups = groupsByKind[quickPlace.kind] ?? [];
  const activeGroup = quickPlace.group;
  const isCustomGroup =
    activeGroup !== undefined && !existingGroups.includes(activeGroup);

  const handleKindChange = (kind: EventKind) => {
    const kindGroups = groupsByKind[kind] ?? [];
    const hasFixed = moduleEvents.some(
      (e) => e.kind === kind && !normalizeGroupName(e.group)
    );
    const nextGroup =
      kindGroups.length > 0 && !hasFixed ? effectiveGroups[kind] : undefined;
    onChange({ ...quickPlace, kind, group: nextGroup });
  };

  const handleSelectExistingGroup = (grp: string) => {
    onChange({ ...quickPlace, group: grp });
    onSelectModuleGroup(module.id, quickPlace.kind, grp);
  };

  const handleNewGroup = () => {
    const suggested = suggestNextGroupName(existingGroups);
    onChange({ ...quickPlace, group: suggested });
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/80 dark:bg-indigo-950/40 px-3 sm:px-4 py-2">
      <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <span
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{ backgroundColor: theme.swatchHex }}
          />
          <MousePointerClick className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>Quick-Place:</span>
          <span className="truncate max-w-[160px] sm:max-w-[180px]">
            {module.name}
          </span>
        </div>

        {/* Kind selector pills */}
        <div className="flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-900/70 p-0.5 border border-indigo-200/70 dark:border-indigo-800/60 overflow-x-auto no-scrollbar max-w-full">
          {EVENT_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => handleKindChange(k.id)}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 sm:px-2 sm:py-0.5 text-[11px] font-medium transition-colors ${
                quickPlace.kind === k.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {/* Group / Alternative selector */}
        <div className="flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-900/70 p-0.5 border border-indigo-200/70 dark:border-indigo-800/60 overflow-x-auto no-scrollbar max-w-full">
          <button
            type="button"
            onClick={() => onChange({ ...quickPlace, group: undefined })}
            title="Fixed session (always taken when module is active)"
            className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
              activeGroup === undefined
                ? 'bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Fixed
          </button>
          {existingGroups.map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => handleSelectExistingGroup(grp)}
              className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                activeGroup === grp
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {grp}
            </button>
          ))}
          {isCustomGroup && (
            <span className="whitespace-nowrap rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white">
              {activeGroup || 'New Group'}
            </span>
          )}
          <button
            type="button"
            onClick={handleNewGroup}
            title="Create a new alternative group for this category"
            className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 transition-colors"
          >
            <Plus className="h-3 w-3" />
            <span>Group</span>
          </button>
        </div>

        {/* Editable group name when placing into a group */}
        {activeGroup !== undefined && (
          <input
            type="text"
            value={activeGroup}
            onChange={(e) =>
              onChange({ ...quickPlace, group: e.target.value })
            }
            placeholder="Group name"
            title="Sessions with the same type and group name belong together (e.g. 2 slots per week)"
            className="w-28 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
        )}

        {/* Optional default room */}
        <input
          type="text"
          value={quickPlace.defaultLocation}
          onChange={(e) =>
            onChange({ ...quickPlace, defaultLocation: e.target.value })
          }
          placeholder="Room (optional)"
          className="w-28 sm:w-36 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-2.5">
        <span className="md:hidden text-[11px] text-indigo-700 dark:text-indigo-300">
          Tap a slot to drop
        </span>
        <span className="hidden md:inline text-xs text-indigo-700 dark:text-indigo-300">
          {activeGroup !== undefined
            ? 'Click slots to add to this group'
            : 'Click any time slot on the grid to drop'}
        </span>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <span>Done</span>
          <span className="hidden sm:inline text-[10px] text-slate-400">
            (Esc)
          </span>
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
