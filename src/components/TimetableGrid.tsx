import { useMemo, useState } from 'react';
import { CalendarPlus, Plus } from 'lucide-react';
import { DAYS_OF_WEEK, EVENT_KIND_MAP, MODULE_COLORS } from '../constants/colors';
import { orderDaysForWeekStart } from '../constants/settings';
import type {
  AppSettings,
  DayOfWeek,
  QuickPlaceState,
  Schedule,
  ScheduleEvent,
  TimeSlot,
} from '../types/schedule';
import type { ScheduleLayoutResult } from '../utils/overlap';
import {
  computeGridBounds,
  formatDisplayTime,
  formatTimeRange,
} from '../utils/time';
import { EventCard } from './EventCard';

interface TimetableGridProps {
  schedule: Schedule;
  settings: AppSettings;
  layout: ScheduleLayoutResult;
  visibleEvents: ScheduleEvent[];
  quickPlace: QuickPlaceState;
  darkMode: boolean;
  onQuickDropInSlot: (day: DayOfWeek, slot: TimeSlot) => void;
  onClickEmptySlot: (day: DayOfWeek, slot: TimeSlot) => void;
  onClickEvent: (evt: ScheduleEvent) => void;
  onDeleteEvent: (eventId: string) => void;
  onDropModuleInSlot: (moduleId: string, day: DayOfWeek, slot: TimeSlot) => void;
  onMoveEventToSlot: (eventId: string, day: DayOfWeek, slot: TimeSlot) => void;
  onEditTimeSlots: () => void;
  onAddCustomEvent: () => void;
}

const PX_PER_MINUTE = 1.15;

export function TimetableGrid({
  schedule,
  settings,
  layout,
  visibleEvents,
  quickPlace,
  darkMode,
  onQuickDropInSlot,
  onClickEmptySlot,
  onClickEvent,
  onDeleteEvent,
  onDropModuleInSlot,
  onMoveEventToSlot,
  onEditTimeSlots,
  onAddCustomEvent,
}: TimetableGridProps) {
  const [dragHoverTarget, setDragHoverTarget] = useState<string | null>(null);

  const moduleMap = useMemo(
    () => new Map(schedule.modules.map((m) => [m.id, m])),
    [schedule.modules]
  );
  const eventMap = useMemo(
    () => new Map(visibleEvents.map((e) => [e.id, e])),
    [visibleEvents]
  );

  const { startMinutes: gridStart, endMinutes: gridEnd } = useMemo(
    () => computeGridBounds(schedule.timeSlots, visibleEvents),
    [schedule.timeSlots, visibleEvents]
  );

  const totalHeight = (gridEnd - gridStart) * PX_PER_MINUTE;

  const hourTicks = useMemo(() => {
    const ticks: number[] = [];
    const first = Math.ceil(gridStart / 60) * 60;
    for (let m = first; m <= gridEnd; m += 60) {
      ticks.push(m);
    }
    return ticks;
  }, [gridStart, gridEnd]);

  const quickModule = quickPlace ? moduleMap.get(quickPlace.moduleId) : undefined;
  const quickTheme = quickModule ? MODULE_COLORS[quickModule.color] : null;

  const activeDays = useMemo(
    () => orderDaysForWeekStart(schedule.activeDays, settings.weekStartsOn),
    [schedule.activeDays, settings.weekStartsOn]
  );

  return (
    <div className="flex-1 overflow-auto bg-slate-50/70 dark:bg-slate-950 p-3 sm:p-5">
      <div className="mx-auto min-w-[680px] max-w-[1440px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        {/* Top helper strip if no slots configured yet */}
        {schedule.timeSlots.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
            <span>
              No recurring university time slots configured for this schedule yet.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onEditTimeSlots}
                className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Configure Time Slots
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={onAddCustomEvent}
                className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200 hover:underline"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Add Custom Event
              </button>
            </div>
          </div>
        )}

        {/* Day Column Headers */}
        <div className="sticky top-0 z-20 flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs">
          <div className="w-24 shrink-0 border-r border-slate-200 dark:border-slate-800 px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 text-right">
            Time
          </div>
          <div
            className="grid flex-1"
            style={{
              gridTemplateColumns: `repeat(${activeDays.length}, minmax(0, 1fr))`,
            }}
          >
            {activeDays.map((dayIdx, i) => {
              const dayMeta = DAYS_OF_WEEK.find((d) => d.index === dayIdx);
              const dayCount = layout.byDay.get(dayIdx)?.length ?? 0;
              return (
                <div
                  key={dayIdx}
                  className={`flex items-center justify-between px-3 py-2.5 ${
                    i > 0 ? 'border-l border-slate-200/80 dark:border-slate-800' : ''
                  }`}
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {dayMeta?.full}
                  </span>
                  {dayCount > 0 && (
                    <span className="rounded-full bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
                      {dayCount}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Continuous Vertical Time Grid Body */}
        <div className="flex relative" style={{ height: `${totalHeight}px` }}>
          {/* Left Time Gutter */}
          <div className="relative w-24 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 select-none">
            {/* Hour tick labels */}
            {hourTicks.map((m) => {
              const top = (m - gridStart) * PX_PER_MINUTE;
              // Hide hour tick label if a slot label starts very close to it
              const nearSlot = schedule.timeSlots.some(
                (s) => Math.abs(s.startMinutes - m) < 20
              );
              if (schedule.timeSlots.length > 0 && nearSlot) return null;
              return (
                <div
                  key={`tick-${m}`}
                  style={{ top: `${Math.max(2, top - 7)}px` }}
                  className="absolute right-2.5 text-[10px] tabular-nums text-slate-400 dark:text-slate-500"
                >
                  {formatDisplayTime(m, settings.timeFormat)}
                </div>
              );
            })}

            {/* University Time Slot gutter labels */}
            {schedule.timeSlots.map((slot) => {
              const top = (slot.startMinutes - gridStart) * PX_PER_MINUTE;
              const height = (slot.endMinutes - slot.startMinutes) * PX_PER_MINUTE;
              return (
                <div
                  key={`gutter-${slot.id}`}
                  style={{ top: `${top}px`, height: `${height}px` }}
                  className="absolute inset-x-0 flex flex-col justify-start px-2.5 py-1.5 text-right border-t border-slate-100 dark:border-slate-800/80"
                >
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate leading-tight">
                    {slot.label}
                  </span>
                  <span className="text-[10px] tabular-nums text-slate-400 dark:text-slate-500 leading-tight mt-0.5">
                    {formatDisplayTime(slot.startMinutes, settings.timeFormat)}
                  </span>
                  {height >= 50 && (
                    <span className="mt-auto text-[10px] tabular-nums text-slate-300 dark:text-slate-600 leading-tight">
                      {formatDisplayTime(slot.endMinutes, settings.timeFormat)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Day Columns */}
          <div
            className="relative grid flex-1"
            style={{
              gridTemplateColumns: `repeat(${activeDays.length}, minmax(0, 1fr))`,
            }}
          >
            {/* Faint horizontal hourly gridlines */}
            <div className="pointer-events-none absolute inset-0 z-0">
              {hourTicks.map((m) => (
                <div
                  key={`line-${m}`}
                  style={{ top: `${(m - gridStart) * PX_PER_MINUTE}px` }}
                  className="absolute inset-x-0 border-t border-slate-100 dark:border-slate-800/60"
                />
              ))}
            </div>

            {activeDays.map((dayIdx, colIndex) => {
              const dayEvents = layout.byDay.get(dayIdx) ?? [];

              return (
                <div
                  key={dayIdx}
                  className={`relative h-full ${
                    colIndex > 0
                      ? 'border-l border-slate-200/80 dark:border-slate-800'
                      : ''
                  }`}
                >
                  {/* Interactive University Time Slot Bands */}
                  {schedule.timeSlots.map((slot) => {
                    const top = (slot.startMinutes - gridStart) * PX_PER_MINUTE + 2;
                    const height =
                      (slot.endMinutes - slot.startMinutes) * PX_PER_MINUTE - 4;
                    const targetKey = `${dayIdx}-${slot.id}`;
                    const isDragOver = dragHoverTarget === targetKey;

                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => {
                          if (quickPlace) {
                            onQuickDropInSlot(dayIdx, slot);
                          } else {
                            onClickEmptySlot(dayIdx, slot);
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'copy';
                          if (dragHoverTarget !== targetKey) {
                            setDragHoverTarget(targetKey);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragHoverTarget === targetKey) {
                            setDragHoverTarget(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragHoverTarget(null);
                          try {
                            const raw = e.dataTransfer.getData('application/json');
                            if (!raw) return;
                            const payload = JSON.parse(raw) as
                              | { type: 'module'; moduleId: string }
                              | { type: 'event'; eventId: string };
                            if (payload.type === 'module') {
                              onDropModuleInSlot(payload.moduleId, dayIdx, slot);
                            } else if (payload.type === 'event') {
                              onMoveEventToSlot(payload.eventId, dayIdx, slot);
                            }
                          } catch {
                            // Ignore malformed drag payload
                          }
                        }}
                        style={{ top: `${top}px`, height: `${height}px` }}
                        className={`group/slot absolute inset-x-1 z-10 flex items-center justify-center rounded-lg border transition-all text-left ${
                          isDragOver
                            ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 ring-2 ring-indigo-500/30'
                            : quickPlace
                              ? 'border-dashed border-indigo-300/80 dark:border-indigo-800/80 bg-indigo-50/20 dark:bg-indigo-950/10 hover:border-indigo-500 hover:bg-indigo-50/75 dark:hover:bg-indigo-950/45'
                              : 'border-dashed border-slate-200/85 dark:border-slate-800/90 bg-slate-50/45 dark:bg-slate-800/20 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/60 dark:hover:bg-slate-800/45'
                        }`}
                        title={
                          quickPlace
                            ? `Drop ${quickModule?.name ?? 'module'} into ${slot.label} (${formatTimeRange(slot.startMinutes, slot.endMinutes, settings.timeFormat)})`
                            : `Add event in ${slot.label} (${formatTimeRange(slot.startMinutes, slot.endMinutes, settings.timeFormat)})`
                        }
                      >
                        {quickPlace && quickModule && quickTheme ? (
                          <span
                            className="opacity-0 group-hover/slot:opacity-100 pointer-events-none flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold shadow-xs transition-opacity"
                            style={{
                              backgroundColor: quickTheme.bgHex,
                              color: quickTheme.textHex,
                              border: `1px solid ${quickTheme.borderHex}`,
                            }}
                          >
                            <Plus className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[120px]">
                              {quickModule.shortCode || quickModule.name} ·{' '}
                              {EVENT_KIND_MAP[quickPlace.kind]?.shortLabel}
                            </span>
                          </span>
                        ) : (
                          <span className="opacity-0 group-hover/slot:opacity-100 pointer-events-none inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500 transition-opacity">
                            <Plus className="h-3 w-3" />
                            <span>{slot.label}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* Scheduled Event Cards */}
                  {dayEvents.map((positioned) => (
                    <EventCard
                      key={positioned.event.id}
                      positioned={positioned}
                      moduleMap={moduleMap}
                      eventMap={eventMap}
                      gridStartMinutes={gridStart}
                      pxPerMinute={PX_PER_MINUTE}
                      quickPlaceActive={quickPlace !== null}
                      darkMode={darkMode}
                      timeFormat={settings.timeFormat}
                      onClick={onClickEvent}
                      onDelete={onDeleteEvent}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
