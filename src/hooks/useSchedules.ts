import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, normalizeSettings } from '../constants/settings';
import { createSampleSchedules } from '../constants/sampleData';
import type {
  AppSettings,
  DayOfWeek,
  EventKind,
  ExamEntry,
  ModuleColorId,
  ModuleItem,
  Schedule,
  ScheduleEvent,
  TimeSlot,
} from '../types/schedule';
import {
  normalizeGroupName,
  reconcileModuleSelectedGroups,
} from '../utils/groups';
import { createId } from '../utils/id';
import {
  FILE_SYNCED_KEY,
  type PersistedAppState,
  fetchPortableFile,
  loadAppState,
  mergePersistedStates,
  saveAppState,
  savePortableFile,
} from '../utils/storage';

const MAX_HISTORY = 30;

export interface CreateScheduleInput {
  name: string;
  subtitle: string;
  activeDays: DayOfWeek[];
  timeSlots: TimeSlot[];
}

export interface UpdateScheduleInput {
  name?: string;
  subtitle?: string;
  activeDays?: DayOfWeek[];
  timeSlots?: TimeSlot[];
}

export interface ModuleInput {
  name: string;
  shortCode: string;
  color: ModuleColorId;
  credits?: number;
  description?: string;
  exams?: ExamEntry[];
}

export interface EventInput {
  moduleId: string | null;
  title: string;
  kind: EventKind;
  group?: string;
  day: DayOfWeek;
  startMinutes: number;
  endMinutes: number;
  slotId: string | null;
  location: string;
  notes: string;
  customColor?: ModuleColorId;
}

interface HistoryState {
  past: PersistedAppState[];
  present: PersistedAppState;
  future: PersistedAppState[];
}

export interface StorageInfo {
  mode: 'file' | 'browser';
  filePath: string | null;
  hydrated: boolean;
  migratedNotice: boolean;
}

function getDefaultAppState(): PersistedAppState {
  const defaults = createSampleSchedules();
  return {
    schedules: defaults,
    activeScheduleId: defaults[0].id,
    settings: DEFAULT_SETTINGS,
  };
}

export function useSchedules() {
  const initialLocalRef = useRef<PersistedAppState | null>(null);
  if (initialLocalRef.current === null) {
    initialLocalRef.current = loadAppState();
  }

  const [history, setHistory] = useState<HistoryState>(() => ({
    past: [],
    present: initialLocalRef.current ?? getDefaultAppState(),
    future: [],
  }));
  const state = history.present;

  const [storageInfo, setStorageInfo] = useState<StorageInfo>({
    mode: 'browser',
    filePath: null,
    hydrated: false,
    migratedNotice: false,
  });

  const latestStateRef = useRef<PersistedAppState>(state);
  latestStateRef.current = state;

  const skipNextFileWriteRef = useRef(false);
  const pendingFileSaveRef = useRef(false);

  // Hydrate from portable file storage (/api/data) on mount with zero-loss migration
  useEffect(() => {
    let cancelled = false;

    async function hydrateFromFile() {
      const res = await fetchPortableFile();
      if (cancelled) return;

      if (!res.connected) {
        setStorageInfo({
          mode: 'browser',
          filePath: null,
          hydrated: true,
          migratedNotice: false,
        });
        return;
      }

      const localSnapshot = initialLocalRef.current;
      let alreadySynced = false;
      try {
        alreadySynced = localStorage.getItem(FILE_SYNCED_KEY) === '1';
      } catch {
        alreadySynced = false;
      }

      if (!res.exists || !res.data) {
        // File does not exist yet: persist current state (preserving user's localStorage!)
        const saveRes = await savePortableFile(latestStateRef.current);
        if (cancelled) return;
        if (saveRes.ok) {
          try {
            localStorage.setItem(FILE_SYNCED_KEY, '1');
          } catch {
            // Ignore
          }
        }
        setStorageInfo({
          mode: 'file',
          filePath: saveRes.filePath ?? res.filePath,
          hydrated: true,
          migratedNotice: Boolean(localSnapshot),
        });
        return;
      }

      if (!alreadySynced && localSnapshot) {
        // First time syncing while both localStorage and file exist -> non-destructive union merge
        const merged = mergePersistedStates(localSnapshot, res.data);
        skipNextFileWriteRef.current = true;
        setHistory((h) => ({ ...h, present: merged }));
        await savePortableFile(merged);
        if (cancelled) return;
        try {
          localStorage.setItem(FILE_SYNCED_KEY, '1');
        } catch {
          // Ignore
        }
        setStorageInfo({
          mode: 'file',
          filePath: res.filePath,
          hydrated: true,
          migratedNotice: true,
        });
        return;
      }

      // Portable file is authoritative
      skipNextFileWriteRef.current = true;
      setHistory((h) => ({ ...h, present: res.data! }));
      try {
        localStorage.setItem(FILE_SYNCED_KEY, '1');
      } catch {
        // Ignore
      }
      setStorageInfo({
        mode: 'file',
        filePath: res.filePath,
        hydrated: true,
        migratedNotice: false,
      });
    }

    hydrateFromFile();
    return () => {
      cancelled = true;
    };
  }, []);

  // Mirror to localStorage immediately, and write to portable file when hydrated
  useEffect(() => {
    saveAppState(state);

    if (storageInfo.mode !== 'file' || !storageInfo.hydrated) {
      return;
    }

    if (skipNextFileWriteRef.current) {
      skipNextFileWriteRef.current = false;
      return;
    }

    pendingFileSaveRef.current = true;
    const timer = window.setTimeout(() => {
      pendingFileSaveRef.current = false;
      void savePortableFile(latestStateRef.current);
    }, 150);

    return () => {
      window.clearTimeout(timer);
    };
  }, [state, storageInfo.mode, storageInfo.hydrated]);

  // Flush any pending file write if user closes/refreshes tab immediately after an edit
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (pendingFileSaveRef.current && storageInfo.mode === 'file') {
        pendingFileSaveRef.current = false;
        void savePortableFile(latestStateRef.current, true);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [storageInfo.mode]);

  const dismissMigratedNotice = useCallback(() => {
    setStorageInfo((prev) =>
      prev.migratedNotice ? { ...prev, migratedNotice: false } : prev
    );
  }, []);

  const commit = useCallback(
    (updater: (prev: PersistedAppState) => PersistedAppState, recordHistory = true) => {
      setHistory((h) => {
        const next = updater(h.present);
        if (next === h.present) return h;
        if (!recordHistory) {
          return { ...h, present: next };
        }
        return {
          past: [...h.past.slice(-(MAX_HISTORY - 1)), h.present],
          present: next,
          future: [],
        };
      });
    },
    []
  );

  const settings = useMemo(
    () => normalizeSettings(state.settings),
    [state.settings]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      commit((prev) => {
        const current = normalizeSettings(prev.settings);
        const next = normalizeSettings({
          ...current,
          ...patch,
          prepThresholds: patch.prepThresholds
            ? { ...current.prepThresholds, ...patch.prepThresholds }
            : current.prepThresholds,
        });
        return { ...prev, settings: next };
      }, false);
    },
    [commit]
  );

  const resetSettings = useCallback(() => {
    commit((prev) => ({
      ...prev,
      settings: DEFAULT_SETTINGS,
    }), false);
  }, [commit]);

  const activeSchedule = useMemo(
    () =>
      state.schedules.find((s) => s.id === state.activeScheduleId) ??
      state.schedules[0] ??
      null,
    [state]
  );

  const selectSchedule = useCallback(
    (id: string) => {
      commit((prev) => {
        if (prev.activeScheduleId === id) return prev;
        if (!prev.schedules.some((s) => s.id === id)) return prev;
        return { ...prev, activeScheduleId: id };
      }, false);
    },
    [commit]
  );

  const createSchedule = useCallback(
    (input: CreateScheduleInput): Schedule => {
      const now = new Date().toISOString();
      const sortedSlots = [...input.timeSlots].sort(
        (a, b) => a.startMinutes - b.startMinutes
      );
      const newSchedule: Schedule = {
        id: createId('sched'),
        name: input.name.trim() || 'Untitled Schedule',
        subtitle: input.subtitle.trim(),
        activeDays:
          input.activeDays.length > 0
            ? [...input.activeDays].sort((a, b) => a - b)
            : [0, 1, 2, 3, 4],
        timeSlots: sortedSlots,
        modules: [],
        events: [],
        createdAt: now,
        updatedAt: now,
      };
      commit((prev) => ({
        schedules: [...prev.schedules, newSchedule],
        activeScheduleId: newSchedule.id,
      }));
      return newSchedule;
    },
    [commit]
  );

  const updateSchedule = useCallback(
    (id: string, patch: UpdateScheduleInput) => {
      commit((prev) => ({
        ...prev,
        schedules: prev.schedules.map((s) => {
          if (s.id !== id) return s;
          const nextSlots = patch.timeSlots
            ? [...patch.timeSlots].sort((a, b) => a.startMinutes - b.startMinutes)
            : s.timeSlots;
          const slotMap = new Map(nextSlots.map((sl) => [sl.id, sl]));

          const nextEvents = patch.timeSlots
            ? s.events.map((evt) => {
                if (!evt.slotId) return evt;
                const matched = slotMap.get(evt.slotId);
                if (!matched) {
                  return { ...evt, slotId: null };
                }
                return {
                  ...evt,
                  startMinutes: matched.startMinutes,
                  endMinutes: matched.endMinutes,
                };
              })
            : s.events;

          return {
            ...s,
            name: patch.name !== undefined ? patch.name.trim() || s.name : s.name,
            subtitle: patch.subtitle !== undefined ? patch.subtitle.trim() : s.subtitle,
            activeDays: patch.activeDays
              ? [...patch.activeDays].sort((a, b) => a - b)
              : s.activeDays,
            timeSlots: nextSlots,
            events: nextEvents,
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [commit]
  );

  const duplicateSchedule = useCallback(
    (id: string): Schedule | null => {
      const source = state.schedules.find((s) => s.id === id);
      if (!source) return null;
      const now = new Date().toISOString();
      const duplicated: Schedule = {
        ...structuredClone(source),
        id: createId('sched'),
        name: `${source.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };
      commit((prev) => ({
        schedules: [...prev.schedules, duplicated],
        activeScheduleId: duplicated.id,
      }));
      return duplicated;
    },
    [commit, state.schedules]
  );

  const deleteSchedule = useCallback(
    (id: string) => {
      commit((prev) => {
        const remaining = prev.schedules.filter((s) => s.id !== id);
        const nextActive =
          prev.activeScheduleId === id
            ? remaining[0]?.id ?? ''
            : prev.activeScheduleId;
        return {
          schedules: remaining,
          activeScheduleId: nextActive,
        };
      });
    },
    [commit]
  );

  const importSchedule = useCallback(
    (schedule: Schedule) => {
      commit((prev) => ({
        schedules: [...prev.schedules, schedule],
        activeScheduleId: schedule.id,
      }));
    },
    [commit]
  );

  const updateActiveSchedule = useCallback(
    (transform: (schedule: Schedule) => Schedule, recordHistory = true) => {
      commit((prev) => {
        const targetId = prev.activeScheduleId;
        let changed = false;
        const schedules = prev.schedules.map((s) => {
          if (s.id !== targetId) return s;
          changed = true;
          return {
            ...transform(s),
            updatedAt: new Date().toISOString(),
          };
        });
        return changed ? { ...prev, schedules } : prev;
      }, recordHistory);
    },
    [commit]
  );

  const addModule = useCallback(
    (input: ModuleInput): ModuleItem => {
      const mod: ModuleItem = {
        id: createId('mod'),
        name: input.name.trim(),
        shortCode: input.shortCode.trim(),
        color: input.color,
        visible: true,
        credits: input.credits,
        description: input.description?.trim() || undefined,
        exams: input.exams ?? [],
      };
      updateActiveSchedule((s) => ({
        ...s,
        modules: [...s.modules, mod],
      }));
      return mod;
    },
    [updateActiveSchedule]
  );

  const updateModule = useCallback(
    (moduleId: string, patch: Partial<ModuleInput & { visible: boolean }>) => {
      updateActiveSchedule((s) => {
        const prevMod = s.modules.find((m) => m.id === moduleId);
        const nextName =
          patch.name !== undefined
            ? patch.name.trim() || prevMod?.name || ''
            : prevMod?.name || '';
        return {
          ...s,
          modules: s.modules.map((m) =>
            m.id === moduleId
              ? {
                  ...m,
                  ...patch,
                  name: patch.name !== undefined ? nextName : m.name,
                  shortCode:
                    patch.shortCode !== undefined
                      ? patch.shortCode.trim()
                      : m.shortCode,
                  description:
                    patch.description !== undefined
                      ? patch.description.trim() || undefined
                      : m.description,
                }
              : m
          ),
          events:
            patch.name !== undefined && prevMod
              ? s.events.map((e) =>
                  e.moduleId === moduleId && e.title === prevMod.name
                    ? { ...e, title: nextName }
                    : e
                )
              : s.events,
        };
      });
    },
    [updateActiveSchedule]
  );

  const toggleModule = useCallback(
    (moduleId: string) => {
      updateActiveSchedule((s) => ({
        ...s,
        modules: s.modules.map((m) =>
          m.id === moduleId ? { ...m, visible: !m.visible } : m
        ),
      }));
    },
    [updateActiveSchedule]
  );

  const toggleAllModules = useCallback(
    (visible: boolean) => {
      updateActiveSchedule((s) => ({
        ...s,
        modules: s.modules.map((m) => ({ ...m, visible })),
      }));
    },
    [updateActiveSchedule]
  );

  const deleteModule = useCallback(
    (moduleId: string) => {
      updateActiveSchedule((s) => ({
        ...s,
        modules: s.modules.filter((m) => m.id !== moduleId),
        events: s.events.filter((e) => e.moduleId !== moduleId),
      }));
    },
    [updateActiveSchedule]
  );

  const addEvent = useCallback(
    (input: EventInput): ScheduleEvent => {
      const normalizedGroup =
        input.moduleId !== null ? normalizeGroupName(input.group) : undefined;
      const evt: ScheduleEvent = {
        id: createId('evt'),
        ...input,
        title: input.title.trim(),
        location: input.location.trim(),
        notes: input.notes.trim(),
        ...(normalizedGroup ? { group: normalizedGroup } : { group: undefined }),
      };
      if (!normalizedGroup) {
        delete evt.group;
      }
      updateActiveSchedule((s) => {
        const nextEvents = [...s.events, evt];
        if (evt.moduleId === null) {
          return { ...s, events: nextEvents };
        }
        const modEvents = nextEvents.filter((e) => e.moduleId === evt.moduleId);
        return {
          ...s,
          events: nextEvents,
          modules: s.modules.map((m) => {
            if (m.id !== evt.moduleId) return m;
            const updatedMod: ModuleItem = normalizedGroup
              ? {
                  ...m,
                  selectedGroups: {
                    ...(m.selectedGroups ?? {}),
                    [evt.kind]: normalizedGroup,
                  },
                }
              : m;
            const reconciled = reconcileModuleSelectedGroups(updatedMod, modEvents);
            if (reconciled) return { ...updatedMod, selectedGroups: reconciled };
            const { selectedGroups: _unused, ...rest } = updatedMod;
            return rest;
          }),
        };
      });
      return evt;
    },
    [updateActiveSchedule]
  );

  const updateEvent = useCallback(
    (eventId: string, patch: Partial<EventInput>) => {
      updateActiveSchedule((s) => {
        const prevEvent = s.events.find((e) => e.id === eventId);
        if (!prevEvent) return s;

        const nextModuleId =
          patch.moduleId !== undefined ? patch.moduleId : prevEvent.moduleId;
        const nextKind = patch.kind !== undefined ? patch.kind : prevEvent.kind;
        const rawGroup =
          patch.group !== undefined ? patch.group : prevEvent.group;
        const normalizedGroup =
          nextModuleId !== null ? normalizeGroupName(rawGroup) : undefined;

        const nextEvents = s.events.map((e) => {
          if (e.id !== eventId) return e;
          const updated: ScheduleEvent = {
            ...e,
            ...patch,
            moduleId: nextModuleId,
            kind: nextKind,
            title: patch.title !== undefined ? patch.title.trim() : e.title,
            location:
              patch.location !== undefined ? patch.location.trim() : e.location,
            notes: patch.notes !== undefined ? patch.notes.trim() : e.notes,
          };
          if (normalizedGroup) {
            updated.group = normalizedGroup;
          } else {
            delete updated.group;
          }
          return updated;
        });

        const affectedModuleIds = new Set<string>();
        if (prevEvent.moduleId) affectedModuleIds.add(prevEvent.moduleId);
        if (nextModuleId) affectedModuleIds.add(nextModuleId);

        const nextModules = s.modules.map((m) => {
          if (!affectedModuleIds.has(m.id)) return m;
          const modEvents = nextEvents.filter((e) => e.moduleId === m.id);
          const candidateMod: ModuleItem =
            m.id === nextModuleId && normalizedGroup && patch.group !== undefined
              ? {
                  ...m,
                  selectedGroups: {
                    ...(m.selectedGroups ?? {}),
                    [nextKind]: normalizedGroup,
                  },
                }
              : m;
          const reconciled = reconcileModuleSelectedGroups(
            candidateMod,
            modEvents
          );
          if (reconciled) {
            return { ...candidateMod, selectedGroups: reconciled };
          }
          const { selectedGroups: _unused, ...rest } = candidateMod;
          return rest;
        });

        return {
          ...s,
          modules: nextModules,
          events: nextEvents,
        };
      });
    },
    [updateActiveSchedule]
  );

  const deleteEvent = useCallback(
    (eventId: string) => {
      updateActiveSchedule((s) => {
        const target = s.events.find((e) => e.id === eventId);
        const nextEvents = s.events.filter((e) => e.id !== eventId);
        if (!target || !target.moduleId) {
          return { ...s, events: nextEvents };
        }
        const modEvents = nextEvents.filter(
          (e) => e.moduleId === target.moduleId
        );
        return {
          ...s,
          events: nextEvents,
          modules: s.modules.map((m) => {
            if (m.id !== target.moduleId) return m;
            const reconciled = reconcileModuleSelectedGroups(m, modEvents);
            if (reconciled) return { ...m, selectedGroups: reconciled };
            const { selectedGroups: _unused, ...rest } = m;
            return rest;
          }),
        };
      });
    },
    [updateActiveSchedule]
  );

  const setModuleSelectedGroup = useCallback(
    (moduleId: string, kind: EventKind, group: string) => {
      const normalized = normalizeGroupName(group);
      if (!normalized) return;
      updateActiveSchedule((s) => {
        const modEvents = s.events.filter((e) => e.moduleId === moduleId);
        return {
          ...s,
          modules: s.modules.map((m) => {
            if (m.id !== moduleId) return m;
            const candidate: ModuleItem = {
              ...m,
              selectedGroups: {
                ...(m.selectedGroups ?? {}),
                [kind]: normalized,
              },
            };
            const reconciled = reconcileModuleSelectedGroups(
              candidate,
              modEvents
            );
            if (reconciled) return { ...candidate, selectedGroups: reconciled };
            const { selectedGroups: _unused, ...rest } = candidate;
            return rest;
          }),
        };
      });
    },
    [updateActiveSchedule]
  );

  const renameModuleGroup = useCallback(
    (moduleId: string, kind: EventKind, oldGroup: string, newGroup: string) => {
      const normalizedOld = normalizeGroupName(oldGroup);
      if (!normalizedOld) return;
      const normalizedNew = normalizeGroupName(newGroup);
      if (normalizedOld === normalizedNew) return;

      updateActiveSchedule((s) => {
        const nextEvents = s.events.map((e) => {
          if (
            e.moduleId !== moduleId ||
            e.kind !== kind ||
            normalizeGroupName(e.group) !== normalizedOld
          ) {
            return e;
          }
          if (normalizedNew) {
            return { ...e, group: normalizedNew };
          }
          const { group: _unused, ...rest } = e;
          return rest;
        });

        const modEvents = nextEvents.filter((e) => e.moduleId === moduleId);
        return {
          ...s,
          events: nextEvents,
          modules: s.modules.map((m) => {
            if (m.id !== moduleId) return m;
            const nextSelected = { ...(m.selectedGroups ?? {}) };
            if (normalizeGroupName(nextSelected[kind]) === normalizedOld) {
              if (normalizedNew) {
                nextSelected[kind] = normalizedNew;
              } else {
                delete nextSelected[kind];
              }
            }
            const reconciled = reconcileModuleSelectedGroups(
              { ...m, selectedGroups: nextSelected },
              modEvents
            );
            if (reconciled) return { ...m, selectedGroups: reconciled };
            const { selectedGroups: _unused, ...rest } = m;
            return rest;
          }),
        };
      });
    },
    [updateActiveSchedule]
  );

  const deleteModuleGroup = useCallback(
    (moduleId: string, kind: EventKind, group: string) => {
      const normalized = normalizeGroupName(group);
      if (!normalized) return;
      updateActiveSchedule((s) => {
        const nextEvents = s.events.filter(
          (e) =>
            !(
              e.moduleId === moduleId &&
              e.kind === kind &&
              normalizeGroupName(e.group) === normalized
            )
        );
        const modEvents = nextEvents.filter((e) => e.moduleId === moduleId);
        return {
          ...s,
          events: nextEvents,
          modules: s.modules.map((m) => {
            if (m.id !== moduleId) return m;
            const reconciled = reconcileModuleSelectedGroups(m, modEvents);
            if (reconciled) return { ...m, selectedGroups: reconciled };
            const { selectedGroups: _unused, ...rest } = m;
            return rest;
          }),
        };
      });
    },
    [updateActiveSchedule]
  );

  const moveEventToSlot = useCallback(
    (eventId: string, day: DayOfWeek, slot: TimeSlot) => {
      updateActiveSchedule((s) => ({
        ...s,
        events: s.events.map((e) =>
          e.id === eventId
            ? {
                ...e,
                day,
                slotId: slot.id,
                startMinutes: slot.startMinutes,
                endMinutes: slot.endMinutes,
              }
            : e
        ),
      }));
    },
    [updateActiveSchedule]
  );

  const addModuleExam = useCallback(
    (moduleId: string, exam: Omit<ExamEntry, 'id'>): ExamEntry => {
      const created: ExamEntry = {
        id: createId('exam'),
        date: exam.date,
        label: exam.label.trim() || 'Exam',
        startTime: exam.startTime?.trim() || undefined,
        durationMinutes: exam.durationMinutes,
        location: exam.location?.trim() || undefined,
        notes: exam.notes?.trim() || undefined,
      };
      updateActiveSchedule((s) => ({
        ...s,
        modules: s.modules.map((m) =>
          m.id === moduleId
            ? { ...m, exams: [...(m.exams ?? []), created] }
            : m
        ),
      }));
      return created;
    },
    [updateActiveSchedule]
  );

  const updateModuleExam = useCallback(
    (
      moduleId: string,
      examId: string,
      patch: Partial<Omit<ExamEntry, 'id'>>,
      targetModuleId?: string
    ) => {
      updateActiveSchedule((s) => {
        const destModuleId = targetModuleId ?? moduleId;
        if (destModuleId === moduleId) {
          return {
            ...s,
            modules: s.modules.map((m) =>
              m.id === moduleId
                ? {
                    ...m,
                    exams: (m.exams ?? []).map((ex) =>
                      ex.id === examId
                        ? {
                            ...ex,
                            ...patch,
                            label:
                              patch.label !== undefined
                                ? patch.label.trim() || ex.label
                                : ex.label,
                            location:
                              patch.location !== undefined
                                ? patch.location.trim() || undefined
                                : ex.location,
                            notes:
                              patch.notes !== undefined
                                ? patch.notes.trim() || undefined
                                : ex.notes,
                          }
                        : ex
                    ),
                  }
                : m
            ),
          };
        }

        const sourceMod = s.modules.find((m) => m.id === moduleId);
        const existingExam = sourceMod?.exams?.find((ex) => ex.id === examId);
        if (!existingExam) return s;

        const movedExam: ExamEntry = {
          ...existingExam,
          ...patch,
          label:
            patch.label !== undefined
              ? patch.label.trim() || existingExam.label
              : existingExam.label,
          location:
            patch.location !== undefined
              ? patch.location.trim() || undefined
              : existingExam.location,
          notes:
            patch.notes !== undefined
              ? patch.notes.trim() || undefined
              : existingExam.notes,
        };

        return {
          ...s,
          modules: s.modules.map((m) => {
            if (m.id === moduleId) {
              return {
                ...m,
                exams: (m.exams ?? []).filter((ex) => ex.id !== examId),
              };
            }
            if (m.id === destModuleId) {
              return {
                ...m,
                exams: [...(m.exams ?? []), movedExam],
              };
            }
            return m;
          }),
        };
      });
    },
    [updateActiveSchedule]
  );

  const deleteModuleExam = useCallback(
    (moduleId: string, examId: string) => {
      updateActiveSchedule((s) => ({
        ...s,
        modules: s.modules.map((m) =>
          m.id === moduleId
            ? { ...m, exams: (m.exams ?? []).filter((ex) => ex.id !== examId) }
            : m
        ),
      }));
    },
    [updateActiveSchedule]
  );

  const setModuleVisibilities = useCallback(
    (visibleModuleIds: Set<string>) => {
      updateActiveSchedule((s) => ({
        ...s,
        modules: s.modules.map((m) => ({
          ...m,
          visible: visibleModuleIds.has(m.id),
        })),
      }));
    },
    [updateActiveSchedule]
  );

  const applyOptimizerPlan = useCallback(
    (
      visibleModuleIds: Set<string>,
      selectedGroupsByModule: Record<string, Partial<Record<EventKind, string>>>
    ) => {
      updateActiveSchedule((s) => ({
        ...s,
        modules: s.modules.map((m) => {
          const isVisible = visibleModuleIds.has(m.id);
          const planned = selectedGroupsByModule[m.id];
          if (!isVisible || !planned) {
            return { ...m, visible: isVisible };
          }
          const modEvents = s.events.filter((e) => e.moduleId === m.id);
          const candidate: ModuleItem = {
            ...m,
            visible: true,
            selectedGroups: {
              ...(m.selectedGroups ?? {}),
              ...planned,
            },
          };
          const reconciled = reconcileModuleSelectedGroups(candidate, modEvents);
          if (reconciled) {
            return { ...candidate, selectedGroups: reconciled };
          }
          const { selectedGroups: _unused, ...rest } = candidate;
          return rest;
        }),
      }));
    },
    [updateActiveSchedule]
  );

  const importWorkspaceMerge = useCallback(
    (imported: PersistedAppState): number => {
      let addedCount = 0;
      commit((prev) => {
        const existingIds = new Set(prev.schedules.map((s) => s.id));
        const now = new Date().toISOString();
        const additions: Schedule[] = [];

        for (const s of imported.schedules) {
          if (existingIds.has(s.id)) {
            additions.push({
              ...s,
              id: createId('sched'),
              name: `${s.name} (Imported)`,
              updatedAt: now,
            });
          } else {
            additions.push(s);
          }
          addedCount += 1;
        }

        if (additions.length === 0) return prev;
        return {
          schedules: [...prev.schedules, ...additions],
          activeScheduleId: additions[0].id,
        };
      });
      return addedCount;
    },
    [commit]
  );

  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        past: h.past.slice(0, -1),
        present: previous,
        future: [h.present, ...h.future.slice(0, MAX_HISTORY - 1)],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      return {
        past: [...h.past.slice(-(MAX_HISTORY - 1)), h.present],
        present: next,
        future: h.future.slice(1),
      };
    });
  }, []);

  return {
    schedules: state.schedules,
    activeSchedule,
    activeScheduleId: state.activeScheduleId,
    settings,
    updateSettings,
    resetSettings,
    storageInfo,
    dismissMigratedNotice,
    selectSchedule,
    createSchedule,
    updateSchedule,
    duplicateSchedule,
    deleteSchedule,
    importSchedule,
    importWorkspaceMerge,
    addModule,
    updateModule,
    toggleModule,
    toggleAllModules,
    setModuleVisibilities,
    applyOptimizerPlan,
    deleteModule,
    addEvent,
    updateEvent,
    deleteEvent,
    setModuleSelectedGroup,
    renameModuleGroup,
    deleteModuleGroup,
    moveEventToSlot,
    addModuleExam,
    updateModuleExam,
    deleteModuleExam,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
