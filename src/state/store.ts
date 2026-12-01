import type { Session } from '@supabase/supabase-js';
import { createInitialSampleDays, TODAY_DATE } from '../data/sample-days';
import { normaliseSignals } from '../services/signals';
import { buildOfflinePrompts, DEFAULT_QUESTION_PREFS, normaliseQuestionPrefs } from '../services/prompts';
import { generateRandomPingTime } from '../services/photo-ping';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabase';
import { createSupabaseStorageAdapter, DemoStorageAdapter } from './storage-adapter';
import type {
  AppState,
  AppView,
  DayUpdater,
  DriftStore,
  JournalEntry,
  PageMode,
  RawQuestionPrefs,
  RemoteStorageAdapter,
  StatusBanner,
  StoreListener,
  UpdateDayOptions
} from '../types';

export function createStore(): DriftStore {
  const persisted = typeof window !== 'undefined' ? DemoStorageAdapter.load() : null;
  const initialDays = persisted?.days?.length ? persisted.days : createInitialSampleDays();

  let remoteAdapter: RemoteStorageAdapter | null = null;

  const state: AppState = {
    view: 'today',
    activeDate: persisted?.activeDate || TODAY_DATE,
    calendarMonth: '2026-11',
    days: initialDays,
    questionPrefs: normaliseQuestionPrefs(persisted?.questionPrefs || DEFAULT_QUESTION_PREFS),
    focusMode: true,
    focusIndex: 0,
    pageMode: 'edit',
    statusBanner: null,
    isGeneratingPrompts: false,
    storageMode: 'demo',
    supabaseConfigured: isSupabaseConfigured(),
    user: null
  };

  const listeners = new Set<StoreListener>();

  function notify(): void {
    if (typeof window !== 'undefined' && state.storageMode === 'demo') {
      DemoStorageAdapter.save({
        activeDate: state.activeDate,
        days: state.days,
        questionPrefs: state.questionPrefs
      });
    }
    for (const listener of listeners) {
      listener(state);
    }
  }

  function getDay(date: string = state.activeDate): JournalEntry | null {
    return state.days.find((d) => d.date === date) || null;
  }

  function ensureDay(date: string): JournalEntry {
    let day = getDay(date);
    if (day) return day;
    day = {
      date,
      signals: normaliseSignals({ date }, date),
      daySnapshot: 'A quiet day with no passive signals recorded yet.',
      prompts: [
        {
          id: 'energy',
          question: 'How did today feel overall?',
          mode: 'single',
          options: ['Light', 'Steady', 'Tired', 'Drained']
        },
        {
          id: 'pace',
          question: 'Which word fits the pace of today?',
          mode: 'single',
          options: ['Unrushed', 'Focused', 'Scattered', 'Restorative']
        },
        {
          id: 'highlights',
          question: 'Anything worth keeping from today?',
          mode: 'multi',
          options: ['Got outside', 'Took a proper break', 'Good conversation', 'Finished on time']
        }
      ],
      promptSource: 'offline',
      mood: '',
      answers: {},
      eveningTags: [],
      note: '',
      pingTime: generateRandomPingTime(),
      photo: null,
      savedAt: null
    };
    state.days = [...state.days, day].sort((a, b) => a.date.localeCompare(b.date));
    return day;
  }

  function updateDay(
    date: string,
    updater: DayUpdater,
    { syncRemote = false }: UpdateDayOptions = {}
  ): JournalEntry {
    const existing = ensureDay(date);
    const updated = typeof updater === 'function' ? updater(existing) : { ...existing, ...updater };
    state.days = state.days.map((d) => (d.date === date ? updated : d));
    notify();

    if (syncRemote && remoteAdapter) {
      remoteAdapter.saveDay(updated).catch((err: unknown) => {
        state.statusBanner = {
          variant: 'warning',
          title: 'Cloud sync paused',
          body: err instanceof Error && err.message ? err.message : 'Could not reach Supabase right now.'
        };
        notify();
      });
    }

    return updated;
  }

  async function initSupabaseAuth(): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;

    const applySession = async (session: Session | null): Promise<void> => {
      if (session?.user) {
        state.user = session.user;
        state.storageMode = 'supabase';
        remoteAdapter = createSupabaseStorageAdapter(session.user.id);
        try {
          const remoteDays = await remoteAdapter.loadDays();
          if (remoteDays.length > 0) {
            state.days = remoteDays;
          }
        } catch (err: unknown) {
          state.statusBanner = {
            variant: 'warning',
            title: 'Could not load cloud entries',
            body: err instanceof Error && err.message ? err.message : 'Showing local entries for now.'
          };
        }
      } else {
        state.user = null;
        state.storageMode = 'demo';
        remoteAdapter = null;
        const local = DemoStorageAdapter.load();
        state.days = local?.days?.length ? local.days : createInitialSampleDays();
      }
      notify();
    };

    const { data } = await client.auth.getSession();
    if (data?.session) {
      await applySession(data.session);
    }

    client.auth.onAuthStateChange((_event, session) => {
      void applySession(session);
    });
  }

  return {
    getState: (): AppState => state,
    subscribe(listener: StoreListener): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    initSupabaseAuth,
    setView(view: AppView): void {
      state.view = view;
      notify();
    },
    setActiveDate(date: string): void {
      const target = ensureDay(date);
      state.activeDate = date;
      state.calendarMonth = date.slice(0, 7);
      state.focusIndex = 0;
      state.pageMode = target.savedAt && date !== TODAY_DATE ? 'read' : 'edit';
      state.statusBanner = null;
      notify();
    },
    setPageMode(mode: PageMode): void {
      state.pageMode = mode === 'read' ? 'read' : 'edit';
      notify();
    },
    setCalendarMonth(monthStr: string): void {
      state.calendarMonth = monthStr;
      notify();
    },
    setStatusBanner(banner: StatusBanner | null): void {
      state.statusBanner = banner;
      notify();
    },
    setGeneratingPrompts(flag: boolean): void {
      state.isGeneratingPrompts = flag;
      notify();
    },
    toggleFocusMode(): void {
      state.focusMode = !state.focusMode;
      state.focusIndex = 0;
      notify();
    },
    setFocusIndex(index: number): void {
      const currentDay = ensureDay(state.activeDate);
      const max = Math.max(0, (currentDay.prompts?.length || 1) - 1);
      state.focusIndex = Math.min(max, Math.max(0, index));
      notify();
    },
    setQuestionPrefs(nextPrefs: RawQuestionPrefs): void {
      state.questionPrefs = normaliseQuestionPrefs(nextPrefs);
      const currentDay = ensureDay(state.activeDate);
      const regenerated = buildOfflinePrompts(currentDay.signals, state.questionPrefs);
      state.days = state.days.map((d) =>
        d.date === state.activeDate
          ? { ...d, daySnapshot: regenerated.daySnapshot, prompts: regenerated.prompts, promptSource: regenerated.source }
          : d
      );
      state.statusBanner = {
        variant: 'info',
        title: 'Question preferences updated',
        body: `Showing ${state.questionPrefs.questionCount} ${state.questionPrefs.questionCount === 1 ? 'question' : 'questions'} for ${state.activeDate}.`
      };
      notify();
    },
    getDay,
    ensureDay,
    updateDay,
    resetDemoData(): void {
      state.days = createInitialSampleDays();
      state.activeDate = TODAY_DATE;
      state.calendarMonth = '2026-11';
      state.statusBanner = {
        variant: 'info',
        title: 'Demo data reset',
        body: 'Restored the 4 sample days for November 2026.'
      };
      notify();
    }
  };
}
