import { createInitialSampleDays, TODAY_DATE } from '../data/sample-days.js';
import { normaliseSignals } from '../services/signals.js';
import { buildOfflinePrompts, DEFAULT_QUESTION_PREFS, normaliseQuestionPrefs } from '../services/prompts.js';
import { generateRandomPingTime } from '../services/photo-ping.js';
import { getSupabaseClient, isSupabaseConfigured } from '../services/supabase.js';
import { createSupabaseStorageAdapter, DemoStorageAdapter } from './storage-adapter.js';

export function createStore() {
  const persisted = typeof window !== 'undefined' ? DemoStorageAdapter.load() : null;
  const initialDays = persisted?.days?.length ? persisted.days : createInitialSampleDays();

  let remoteAdapter = null;

  const state = {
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

  const listeners = new Set();

  function notify() {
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

  function getDay(date = state.activeDate) {
    return state.days.find((d) => d.date === date) || null;
  }

  function ensureDay(date) {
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

  function updateDay(date, updater, { syncRemote = false } = {}) {
    const existing = ensureDay(date);
    const updated = typeof updater === 'function' ? updater(existing) : { ...existing, ...updater };
    state.days = state.days.map((d) => (d.date === date ? updated : d));
    notify();

    if (syncRemote && remoteAdapter) {
      remoteAdapter.saveDay(updated).catch((err) => {
        state.statusBanner = {
          variant: 'warning',
          title: 'Cloud sync paused',
          body: err?.message || 'Could not reach Supabase right now.'
        };
        notify();
      });
    }

    return updated;
  }

  async function initSupabaseAuth() {
    const client = getSupabaseClient();
    if (!client) return;

    const applySession = async (session) => {
      if (session?.user) {
        state.user = session.user;
        state.storageMode = 'supabase';
        remoteAdapter = createSupabaseStorageAdapter(session.user.id);
        try {
          const remoteDays = await remoteAdapter.loadDays();
          if (remoteDays.length > 0) {
            state.days = remoteDays;
          }
        } catch (err) {
          state.statusBanner = {
            variant: 'warning',
            title: 'Could not load cloud entries',
            body: err?.message || 'Showing local entries for now.'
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
      applySession(session);
    });
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    initSupabaseAuth,
    setView(view) {
      state.view = view;
      notify();
    },
    setActiveDate(date) {
      const target = ensureDay(date);
      state.activeDate = date;
      state.calendarMonth = date.slice(0, 7);
      state.focusIndex = 0;
      state.pageMode = target.savedAt && date !== TODAY_DATE ? 'read' : 'edit';
      state.statusBanner = null;
      notify();
    },
    setPageMode(mode) {
      state.pageMode = mode === 'read' ? 'read' : 'edit';
      notify();
    },
    setCalendarMonth(monthStr) {
      state.calendarMonth = monthStr;
      notify();
    },
    setStatusBanner(banner) {
      state.statusBanner = banner;
      notify();
    },
    setGeneratingPrompts(flag) {
      state.isGeneratingPrompts = flag;
      notify();
    },
    toggleFocusMode() {
      state.focusMode = !state.focusMode;
      state.focusIndex = 0;
      notify();
    },
    setFocusIndex(index) {
      const currentDay = ensureDay(state.activeDate);
      const max = Math.max(0, (currentDay.prompts?.length || 1) - 1);
      state.focusIndex = Math.min(max, Math.max(0, index));
      notify();
    },
    setQuestionPrefs(nextPrefs) {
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
    resetDemoData() {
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
