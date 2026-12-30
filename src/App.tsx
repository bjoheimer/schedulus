import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { EVENT_KIND_MAP } from './constants/colors';
import { ExamOverview } from './components/ExamOverview';
import { Header } from './components/Header';
import { ModuleSidebar } from './components/ModuleSidebar';
import { QuickPlaceBar } from './components/QuickPlaceBar';
import { TimetableGrid } from './components/TimetableGrid';
import { CalendarExportModal } from './components/modals/CalendarExportModal';
import { EventModal, type EventModalDraft } from './components/modals/EventModal';
import { ExamModal, type ExamModalDraft } from './components/modals/ExamModal';
import { LegalModal, type LegalTab } from './components/modals/LegalModal';
import { ModuleModal } from './components/modals/ModuleModal';
import { OptimizerModal } from './components/modals/OptimizerModal';
import { ScheduleWizardModal } from './components/modals/ScheduleWizardModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { useSchedules } from './hooks/useSchedules';
import type {
  AppView,
  DayOfWeek,
  ModuleItem,
  QuickPlaceState,
  TimeSlot,
} from './types/schedule';
import {
  computeExamGaps,
  computeExamSummary,
  getActiveExams,
} from './utils/exams';
import { getVisibleEvents, normalizeGroupName } from './utils/groups';
import type { OptimizerScope } from './utils/optimizer';
import { exportScheduleToIcs } from './utils/icsExport';
import { computeScheduleLayout } from './utils/overlap';
import { exportExamsToPdf, exportScheduleToPdf } from './utils/pdfExport';
import {
  THEME_STORAGE_KEY,
  exportScheduleJson,
  exportWorkspaceJson,
  parseImportedData,
} from './utils/storage';

type ScheduleModalState = { mode: 'create' | 'edit' } | null;
type ModuleModalState =
  | { mode: 'create' }
  | { mode: 'edit'; module: ModuleItem }
  | null;

export function App() {
  const {
    schedules,
    activeSchedule,
    activeScheduleId,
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
    canUndo,
    canRedo,
  } = useSchedules();

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const darkMode =
    settings.theme === 'dark' ||
    (settings.theme === 'system' && systemPrefersDark);

  const [activeView, setActiveView] = useState<AppView>('timetable');
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [quickPlace, setQuickPlace] = useState<QuickPlaceState>(null);

  const [scheduleModal, setScheduleModal] = useState<ScheduleModalState>(null);
  const [moduleModal, setModuleModal] = useState<ModuleModalState>(null);
  const [eventModalDraft, setEventModalDraft] = useState<EventModalDraft | null>(
    null
  );
  const [examModalDraft, setExamModalDraft] = useState<ExamModalDraft | null>(null);
  const [optimizerScope, setOptimizerScope] = useState<OptimizerScope | null>(null);
  const [calendarExportOpen, setCalendarExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (storageInfo.migratedNotice) {
      showToast('Saved your existing schedule(s) to schedulus-data.json');
      dismissMigratedNotice();
    }
  }, [storageInfo.migratedNotice, dismissMigratedNotice, showToast]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [darkMode]);

  // Clear quickPlace if active schedule changes or quickPlace module no longer exists
  useEffect(() => {
    if (!quickPlace || !activeSchedule) return;
    if (!activeSchedule.modules.some((m) => m.id === quickPlace.moduleId)) {
      setQuickPlace(null);
    }
  }, [activeSchedule, quickPlace]);

  // Global keyboard shortcuts (Esc, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (legalTab) {
          setLegalTab(null);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (calendarExportOpen) {
          setCalendarExportOpen(false);
          return;
        }
        if (optimizerScope) {
          setOptimizerScope(null);
          return;
        }
        if (examModalDraft) {
          setExamModalDraft(null);
          return;
        }
        if (eventModalDraft) {
          setEventModalDraft(null);
          return;
        }
        if (moduleModal) {
          setModuleModal(null);
          return;
        }
        if (scheduleModal) {
          setScheduleModal(null);
          return;
        }
        if (quickPlace) {
          setQuickPlace(null);
          return;
        }
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      const isEditingText =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (isEditingText) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (canRedo) {
            redo();
            showToast('Redone');
          }
        } else if (canUndo) {
          undo();
          showToast('Undone');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    legalTab,
    settingsOpen,
    calendarExportOpen,
    optimizerScope,
    examModalDraft,
    eventModalDraft,
    moduleModal,
    scheduleModal,
    quickPlace,
    canUndo,
    canRedo,
    undo,
    redo,
    showToast,
  ]);

  const visibleEvents = useMemo(() => {
    if (!activeSchedule) return [];
    return getVisibleEvents(activeSchedule);
  }, [activeSchedule]);

  const ghostEvents = useMemo(() => {
    if (!activeSchedule || !quickPlace) return [];
    const visibleIds = new Set(visibleEvents.map((e) => e.id));
    return activeSchedule.events.filter((evt) => {
      if (visibleIds.has(evt.id)) return false;
      if (evt.moduleId !== quickPlace.moduleId) return false;
      if (evt.kind !== quickPlace.kind) return false;
      return Boolean(normalizeGroupName(evt.group));
    });
  }, [activeSchedule, quickPlace, visibleEvents]);

  const layout = useMemo(
    () => computeScheduleLayout(visibleEvents),
    [visibleEvents]
  );

  const examSummary = useMemo(() => {
    if (!activeSchedule) {
      return { totalActiveExams: 0, sameDayCollisionCount: 0 };
    }
    const active = getActiveExams(activeSchedule);
    const gaps = computeExamGaps(active, settings.prepThresholds);
    return computeExamSummary(activeSchedule, active, gaps);
  }, [activeSchedule, settings.prepThresholds]);

  const quickPlaceModule = useMemo(() => {
    if (!quickPlace || !activeSchedule) return null;
    return (
      activeSchedule.modules.find((m) => m.id === quickPlace.moduleId) ?? null
    );
  }, [quickPlace, activeSchedule]);

  const handleChangeView = (view: AppView) => {
    if (view === 'exams') {
      setQuickPlace(null);
    }
    setActiveView(view);
  };

  const handleQuickDropInSlot = (day: DayOfWeek, slot: TimeSlot) => {
    if (!quickPlace || !quickPlaceModule) return;
    const normalizedGroup = normalizeGroupName(quickPlace.group);
    addEvent({
      moduleId: quickPlaceModule.id,
      title: quickPlaceModule.name,
      kind: quickPlace.kind,
      ...(normalizedGroup ? { group: normalizedGroup } : {}),
      day,
      startMinutes: slot.startMinutes,
      endMinutes: slot.endMinutes,
      slotId: slot.id,
      location: quickPlace.defaultLocation,
      notes: '',
    });
    if (!quickPlaceModule.visible) {
      toggleModule(quickPlaceModule.id);
    }
    const groupSuffix = normalizedGroup ? ` · ${normalizedGroup}` : '';
    showToast(
      `Added ${quickPlaceModule.shortCode || quickPlaceModule.name} (${EVENT_KIND_MAP[quickPlace.kind].label}${groupSuffix})`
    );
  };

  const handleDropModuleInSlot = (
    moduleId: string,
    day: DayOfWeek,
    slot: TimeSlot
  ) => {
    if (!activeSchedule) return;
    const mod = activeSchedule.modules.find((m) => m.id === moduleId);
    if (!mod) return;
    addEvent({
      moduleId: mod.id,
      title: mod.name,
      kind: 'lecture',
      day,
      startMinutes: slot.startMinutes,
      endMinutes: slot.endMinutes,
      slotId: slot.id,
      location: '',
      notes: '',
    });
    if (!mod.visible) {
      toggleModule(mod.id);
    }
    showToast(`Dropped ${mod.shortCode || mod.name} into ${slot.label}`);
  };

  const handleMoveEventToSlot = (
    eventId: string,
    day: DayOfWeek,
    slot: TimeSlot
  ) => {
    moveEventToSlot(eventId, day, slot);
    showToast(`Moved event to ${slot.label}`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseImportedData(text);
      if (parsed.kind === 'workspace') {
        const count = importWorkspaceMerge(parsed.state);
        showToast(`Imported ${count} schedule${count === 1 ? '' : 's'}`);
      } else {
        importSchedule(parsed.schedule);
        showToast(`Imported "${parsed.schedule.name}"`);
      }
    } catch {
      showToast('Failed to import schedule JSON file');
    }
  };

  const handleExportPdf = () => {
    if (!activeSchedule) return;
    if (activeView === 'exams') {
      exportExamsToPdf(activeSchedule, settings);
      showToast('Exam overview PDF exported');
    } else {
      exportScheduleToPdf(activeSchedule, settings);
      showToast('Timetable PDF exported');
    }
  };

  const legalFooter = (
    <footer className="sticky left-0 shrink-0 px-3 sm:px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <nav
        aria-label="Legal and licenses"
        className="mx-auto flex max-w-[1440px] items-center justify-center gap-3 border-t border-slate-200/70 dark:border-slate-800/80 pt-3 text-[11px] text-slate-400 dark:text-slate-500"
      >
        <button
          type="button"
          onClick={() => setLegalTab('privacy')}
          className="hover:text-slate-700 dark:hover:text-slate-200 hover:underline transition-colors"
        >
          Privacy Policy
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
          ·
        </span>
        <button
          type="button"
          onClick={() => setLegalTab('impressum')}
          className="hover:text-slate-700 dark:hover:text-slate-200 hover:underline transition-colors"
        >
          Legal Notice
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
          ·
        </span>
        <button
          type="button"
          onClick={() => setLegalTab('licenses')}
          className="hover:text-slate-700 dark:hover:text-slate-200 hover:underline transition-colors"
        >
          Licenses
        </button>
      </nav>
    </footer>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Header
        schedules={schedules}
        activeSchedule={activeSchedule}
        activeView={activeView}
        activeExamCount={examSummary.totalActiveExams}
        sameDayExamCollisions={examSummary.sameDayCollisionCount}
        conflicts={layout.conflicts}
        storageInfo={storageInfo}
        timeFormat={settings.timeFormat}
        canUndo={canUndo}
        canRedo={canRedo}
        onChangeView={handleChangeView}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleSidebar={() => setSidebarOpenMobile((o) => !o)}
        onSelectSchedule={(id) => {
          setQuickPlace(null);
          selectSchedule(id);
        }}
        onNewSchedule={() => setScheduleModal({ mode: 'create' })}
        onEditSchedule={() => setScheduleModal({ mode: 'edit' })}
        onDuplicateSchedule={() => {
          if (!activeSchedule) return;
          const dup = duplicateSchedule(activeSchedule.id);
          if (dup) showToast(`Duplicated "${dup.name}"`);
        }}
        onDeleteSchedule={(id) => {
          deleteSchedule(id);
          showToast('Schedule deleted');
        }}
        onExportJson={() => {
          if (activeSchedule) {
            exportScheduleJson(activeSchedule);
            showToast('Schedule backup downloaded');
          }
        }}
        onExportWorkspace={() => {
          exportWorkspaceJson({ schedules, activeScheduleId });
          showToast('Exported all schedules to schedulus-data.json');
        }}
        onImportJson={handleImportJson}
        onUndo={() => {
          undo();
          showToast('Undone');
        }}
        onRedo={() => {
          redo();
          showToast('Redone');
        }}
        onOptimize={() => setOptimizerScope('all')}
        onAutoResolveConflicts={() => setOptimizerScope('active-only')}
        onAddCustomEvent={() => setEventModalDraft({ customMode: true })}
        onAddExam={() => setExamModalDraft({})}
        onExportPdf={handleExportPdf}
        onExportCalendar={() => setCalendarExportOpen(true)}
        onSelectEvent={(evt) => setEventModalDraft({ event: evt })}
      />

      {activeSchedule ? (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <ModuleSidebar
            schedule={activeSchedule}
            settings={settings}
            activeView={activeView}
            quickPlace={quickPlace}
            isOpenMobile={sidebarOpenMobile}
            onCloseMobile={() => setSidebarOpenMobile(false)}
            onSetQuickPlace={setQuickPlace}
            onToggleModule={toggleModule}
            onToggleAllModules={toggleAllModules}
            onSelectModuleGroup={setModuleSelectedGroup}
            onAddModule={() => setModuleModal({ mode: 'create' })}
            onEditModule={(mod) => setModuleModal({ mode: 'edit', module: mod })}
            onDeleteModule={(id) => {
              deleteModule(id);
              showToast('Module deleted');
            }}
            onEditEvent={(evt) => setEventModalDraft({ event: evt })}
          />

          <main className="flex flex-1 flex-col min-w-0 min-h-0">
            {activeView === 'timetable' && quickPlace && quickPlaceModule && (
              <QuickPlaceBar
                quickPlace={quickPlace}
                module={quickPlaceModule}
                moduleEvents={activeSchedule.events.filter(
                  (e) => e.moduleId === quickPlaceModule.id
                )}
                onSelectModuleGroup={setModuleSelectedGroup}
                onChange={setQuickPlace}
                onExit={() => setQuickPlace(null)}
              />
            )}

            <div className="flex-1 overflow-auto bg-slate-50/70 dark:bg-slate-950">
              <div className="flex min-h-full flex-col">
                <div className="flex-1">
                  {activeView === 'timetable' ? (
                    <TimetableGrid
                      schedule={activeSchedule}
                      settings={settings}
                      layout={layout}
                      visibleEvents={visibleEvents}
                      ghostEvents={ghostEvents}
                      quickPlace={quickPlace}
                      darkMode={darkMode}
                      onQuickDropInSlot={handleQuickDropInSlot}
                      onClickEmptySlot={(day, slot) =>
                        setEventModalDraft({
                          day,
                          slotId: slot.id,
                          startMinutes: slot.startMinutes,
                          endMinutes: slot.endMinutes,
                          customMode: false,
                        })
                      }
                      onClickEvent={(evt) => setEventModalDraft({ event: evt })}
                      onDeleteEvent={(eventId) => {
                        deleteEvent(eventId);
                        showToast('Event removed');
                      }}
                      onDropModuleInSlot={handleDropModuleInSlot}
                      onMoveEventToSlot={handleMoveEventToSlot}
                      onEditTimeSlots={() => setScheduleModal({ mode: 'edit' })}
                      onAddCustomEvent={() => setEventModalDraft({ customMode: true })}
                    />
                  ) : (
                    <ExamOverview
                      schedule={activeSchedule}
                      settings={settings}
                      darkMode={darkMode}
                      onAddExam={(defaultDate, moduleId) =>
                        setExamModalDraft({ defaultDate, moduleId })
                      }
                      onEditExam={(mod, exam) =>
                        setExamModalDraft({ moduleId: mod.id, exam })
                      }
                      onEditModule={(mod) =>
                        setModuleModal({ mode: 'edit', module: mod })
                      }
                    />
                  )}
                </div>
                {legalFooter}
              </div>
            </div>
          </main>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-auto bg-slate-50/70 dark:bg-slate-950">
          <div className="flex min-h-full flex-col">
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 max-w-md shadow-xs">
                <CalendarPlus className="mx-auto h-9 w-9 text-slate-400 mb-3" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  No Schedules Yet
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Create your first semester schedule and configure your university time slots.
                </p>
                <button
                  type="button"
                  onClick={() => setScheduleModal({ mode: 'create' })}
                  className="mt-4 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900"
                >
                  Create Schedule
                </button>
              </div>
            </div>
            {legalFooter}
          </div>
        </div>
      )}

      {/* Modals */}
      {scheduleModal && (
        <ScheduleWizardModal
          mode={scheduleModal.mode}
          weekStartsOn={settings.weekStartsOn}
          initialSchedule={
            scheduleModal.mode === 'edit' ? activeSchedule ?? undefined : undefined
          }
          onSubmit={(data) => {
            if (scheduleModal.mode === 'create') {
              const created = createSchedule(data);
              setQuickPlace(null);
              showToast(`Created "${created.name}"`);
            } else if (activeSchedule) {
              updateSchedule(activeSchedule.id, data);
              showToast('Schedule updated');
            }
            setScheduleModal(null);
          }}
          onClose={() => setScheduleModal(null)}
        />
      )}

      {moduleModal && activeSchedule && (
        <ModuleModal
          mode={moduleModal.mode}
          settings={settings}
          initialModule={
            moduleModal.mode === 'edit' ? moduleModal.module : undefined
          }
          moduleEvents={
            moduleModal.mode === 'edit'
              ? activeSchedule.events.filter(
                  (e) => e.moduleId === moduleModal.module.id
                )
              : []
          }
          onSubmit={(data) => {
            if (moduleModal.mode === 'create') {
              const created = addModule(data);
              if (activeView === 'timetable') {
                setQuickPlace({
                  moduleId: created.id,
                  kind: 'lecture',
                  defaultLocation: '',
                });
                showToast(`Added "${created.name}" — click slots to place!`);
              } else {
                showToast(`Added "${created.name}"`);
              }
            } else {
              updateModule(moduleModal.module.id, data);
              showToast('Module updated');
            }
            setModuleModal(null);
          }}
          onEditEvent={(evt) => {
            setModuleModal(null);
            setEventModalDraft({ event: evt });
          }}
          onDeleteEvent={(eventId) => {
            deleteEvent(eventId);
            showToast('Session removed');
          }}
          onSelectModuleGroup={setModuleSelectedGroup}
          onRenameModuleGroup={(modId, kind, oldGroup, newGroup) => {
            renameModuleGroup(modId, kind, oldGroup, newGroup);
            showToast(
              newGroup.trim()
                ? `Renamed group to "${newGroup.trim()}"`
                : 'Converted group to fixed session(s)'
            );
          }}
          onDeleteModuleGroup={(modId, kind, group) => {
            deleteModuleGroup(modId, kind, group);
            showToast(`Removed group "${group}"`);
          }}
          onClose={() => setModuleModal(null)}
        />
      )}

      {eventModalDraft && activeSchedule && (
        <EventModal
          schedule={activeSchedule}
          settings={settings}
          draft={eventModalDraft}
          onSave={(data) => {
            if (eventModalDraft.event) {
              updateEvent(eventModalDraft.event.id, data);
              showToast('Event updated');
            } else {
              addEvent(data);
              showToast('Event added');
            }
            setEventModalDraft(null);
          }}
          onDelete={(eventId) => {
            deleteEvent(eventId);
            setEventModalDraft(null);
            showToast('Event deleted');
          }}
          onAddModuleExam={(modId, exam) => {
            addModuleExam(modId, exam);
            showToast('Exam date added');
          }}
          onDeleteModuleExam={(modId, examId) => {
            deleteModuleExam(modId, examId);
            showToast('Exam date removed');
          }}
          onClose={() => setEventModalDraft(null)}
        />
      )}

      {examModalDraft && activeSchedule && (
        <ExamModal
          schedule={activeSchedule}
          draft={examModalDraft}
          onSave={(targetModuleId, data, originalModuleId, examId) => {
            if (examId && originalModuleId) {
              updateModuleExam(originalModuleId, examId, data, targetModuleId);
              showToast('Exam updated');
            } else {
              addModuleExam(targetModuleId, data);
              showToast('Exam added');
            }
            setExamModalDraft(null);
          }}
          onDelete={(modId, examId) => {
            deleteModuleExam(modId, examId);
            setExamModalDraft(null);
            showToast('Exam deleted');
          }}
          onClose={() => setExamModalDraft(null)}
        />
      )}

      {optimizerScope && activeSchedule && (
        <OptimizerModal
          schedule={activeSchedule}
          settings={settings}
          initialScope={optimizerScope}
          onApply={(visibleIds, selectedGroupsByModule) => {
            applyOptimizerPlan(visibleIds, selectedGroupsByModule);
            setOptimizerScope(null);
            showToast(
              `Applied optimal plan (${visibleIds.size} module${visibleIds.size === 1 ? '' : 's'})`
            );
          }}
          onClose={() => setOptimizerScope(null)}
        />
      )}

      {calendarExportOpen && activeSchedule && (
        <CalendarExportModal
          schedule={activeSchedule}
          settings={settings}
          activeView={activeView}
          onExport={(options) => {
            exportScheduleToIcs(activeSchedule, options);
            setCalendarExportOpen(false);
            showToast('Calendar (.ics) exported');
          }}
          onClose={() => setCalendarExportOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdate={updateSettings}
          onReset={() => {
            resetSettings();
            showToast('Settings reset to defaults');
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {legalTab && (
        <LegalModal initialTab={legalTab} onClose={() => setLegalTab(null)} />
      )}

      {/* Subtle Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 sm:inset-x-auto sm:right-4 z-50 rounded-xl bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-center sm:text-left text-xs font-medium text-white dark:text-slate-900 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
