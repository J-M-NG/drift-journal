import { createInitialSampleDays, TODAY_DATE } from '../data/sample-days.js';
import { normaliseSignals } from '../services/signals.js';
import { generateRandomPingTime } from '../services/photo-ping.js';

const STORAGE_KEY = 'drift.demo.v1';

function loadPersistedState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.days)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function savePersistedState(state) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        activeDate: state.activeDate,
        days: state.days
      })
    );
  } catch {
    // Ignore storage quota errors in demo mode
  }
}

export function createStore() {
  const persisted = typeof window !== 'undefined' ? loadPersistedState() : null;
  const initialDays = persisted?.days?.length ? persisted.days : createInitialSampleDays();

  const state = {
    view: 'today',
    activeDate: persisted?.activeDate || TODAY_DATE,
    calendarMonth: '2026-11',
    days: initialDays,
    statusBanner: null,
    isGeneratingPrompts: false
  };

  const listeners = new Set();

  function notify() {
    if (typeof window !== 'undefined') {
      savePersistedState(state);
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

  function updateDay(date, updater) {
    const existing = ensureDay(date);
    const updated = typeof updater === 'function' ? updater(existing) : { ...existing, ...updater };
    state.days = state.days.map((d) => (d.date === date ? updated : d));
    notify();
    return updated;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setView(view) {
      state.view = view;
      notify();
    },
    setActiveDate(date) {
      ensureDay(date);
      state.activeDate = date;
      state.calendarMonth = date.slice(0, 7);
      state.statusBanner = null;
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
