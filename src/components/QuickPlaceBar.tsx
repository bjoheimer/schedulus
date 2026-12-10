import { MousePointerClick, X } from 'lucide-react';
import { EVENT_KINDS, MODULE_COLORS } from '../constants/colors';
import type { ModuleItem, QuickPlaceState } from '../types/schedule';

interface QuickPlaceBarProps {
  quickPlace: NonNullable<QuickPlaceState>;
  module: ModuleItem;
  onChange: (next: NonNullable<QuickPlaceState>) => void;
  onExit: () => void;
}

export function QuickPlaceBar({
  quickPlace,
  module,
  onChange,
  onExit,
}: QuickPlaceBarProps) {
  const theme = MODULE_COLORS[module.color];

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
          <span className="truncate max-w-[160px] sm:max-w-[180px]">{module.name}</span>
        </div>

        {/* Kind selector pills */}
        <div className="flex items-center gap-1 rounded-lg bg-white/80 dark:bg-slate-900/70 p-0.5 border border-indigo-200/70 dark:border-indigo-800/60 overflow-x-auto no-scrollbar max-w-full">
          {EVENT_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => onChange({ ...quickPlace, kind: k.id })}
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

        {/* Optional default room */}
        <input
          type="text"
          value={quickPlace.defaultLocation}
          onChange={(e) =>
            onChange({ ...quickPlace, defaultLocation: e.target.value })
          }
          placeholder="Room (optional)"
          className="w-28 sm:w-40 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-2.5">
        <span className="md:hidden text-[11px] text-indigo-700 dark:text-indigo-300">
          Tap a slot to drop
        </span>
        <span className="hidden md:inline text-xs text-indigo-700 dark:text-indigo-300">
          Click any time slot on the grid to drop
        </span>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <span>Done</span>
          <span className="hidden sm:inline text-[10px] text-slate-400">(Esc)</span>
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
