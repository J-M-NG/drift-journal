import '../static/ui-kit/ui-kit.js';
import { createStore } from './state/store';
import { renderCalendarDrawer } from './components/calendar-drawer';
import { renderTodayView } from './views/today';
import { renderPastDaysView } from './views/past-days';
import { renderLookingBackView } from './views/looking-back';
import { initDesignReview } from './components/design-review';
import { QUESTION_TYPE_CATALOG } from './services/prompts';
import { allEntriesToMarkdown, downloadMarkdown } from './services/export';
import { clearPinLock, hasPinLock, setPinLock, verifyPinLock } from './services/pin-lock';
import { signInWithMagicLink, signOutSupabase } from './services/supabase';
import { escapeHtml, formatDayHeading, shiftDay } from './utils/dates';
import type { AppState, AppView, JournalEntry } from './types';

function getDialogById(id: string): HTMLDialogElement | null {
  const el = document.getElementById(id);
  return el instanceof HTMLDialogElement ? el : null;
}

function isAppView(value: string | null): value is AppView {
  return value === 'today' || value === 'past-days' || value === 'looking-back';
}

const store = createStore();
const appRoot = document.getElementById('app-root');
const calendarBody = document.getElementById('calendar-dialog-body');
const settingsBody = document.getElementById('settings-dialog-body');
const settingsNavBtnEl = document.getElementById('settings-nav-btn');
const settingsNavBtn = settingsNavBtnEl instanceof HTMLButtonElement ? settingsNavBtnEl : null;
const footerModeNote = document.getElementById('footer-mode-note');
const photoLightbox = getDialogById('photo-lightbox');
const photoLightboxTitle = document.getElementById('photo-lightbox-title');
const photoLightboxBody = document.getElementById('photo-lightbox-body');
const themeToggleEl = document.getElementById('theme-toggle');
const themeToggle = themeToggleEl instanceof HTMLButtonElement ? themeToggleEl : null;

function openPhotoLightbox(day: JournalEntry | null): void {
  if (!day?.photo || !photoLightbox || !photoLightboxTitle || !photoLightboxBody) return;
  photoLightboxTitle.textContent = formatDayHeading(day.date);
  photoLightboxBody.innerHTML = `
    <img class="drift-photo-lightbox-img" src="${day.photo.dataUrl}" alt="${escapeHtml(day.photo.caption || 'Daily photo moment')}">
    <p class="jm-secondary-text">
      Captured at ${escapeHtml(day.photo.capturedAt)}${day.photo.caption ? `: ${escapeHtml(day.photo.caption)}` : ''}
    </p>
  `;
  photoLightbox.showModal();
}

function renderSettingsDialog(state: AppState): void {
  if (!settingsBody) return;
  const prefs = state.questionPrefs;

  const syncSection = !state.supabaseConfigured
    ? `
      <p>
        Supabase sync is ready to connect. Add <code>VITE_SUPABASE_URL</code> and
        <code>VITE_SUPABASE_ANON_KEY</code> to your environment and run
        <code>supabase/migrations/001_init.sql</code>.
      </p>
      <p class="jm-secondary-text">
        Until then, Drift runs in local Demo Mode using your browser storage.
      </p>
    `
    : state.user
      ? `
        <div class="jm-cluster">
          <span class="jm-tag jm-tag--success">Connected</span>
          <span>${escapeHtml(state.user.email || 'Signed in')}</span>
        </div>
        <p class="jm-secondary-text">
          Your entries and private daily photos sync to your Supabase project.
        </p>
        <div>
          <button type="button" class="jm-button jm-button--secondary" data-supabase-signout>Sign out</button>
        </div>
      `
      : `
        <p class="jm-secondary-text">
          Sign in with a magic link to save your journal entries and private photos in Supabase.
        </p>
        <form class="jm-stack" data-supabase-signin-form>
          <div class="jm-field">
            <label class="jm-label" for="sync-email">Email address</label>
            <input class="jm-input" id="sync-email" name="email" type="email" required placeholder="you@example.com">
          </div>
          <div class="jm-cluster">
            <button type="submit" class="jm-button">Send magic link</button>
          </div>
          <p class="jm-secondary-text" data-sync-feedback></p>
        </form>
      `;

  settingsBody.innerHTML = `
    <section class="jm-stack">
      <h3>Journal questions</h3>
      <form class="jm-stack" data-question-prefs-form>
        <div class="jm-field">
          <label class="jm-label" for="pref-question-count">
            Number of daily questions: <output class="jm-num" id="pref-question-count-out" for="pref-question-count">${prefs.questionCount}</output>
          </label>
          <div class="drift-slider-row">
            <span class="jm-secondary-text jm-num">1</span>
            <input
              class="drift-slider"
              id="pref-question-count"
              name="questionCount"
              type="range"
              min="1"
              max="8"
              step="1"
              value="${prefs.questionCount}"
            >
            <span class="jm-secondary-text jm-num">8</span>
          </div>
        </div>

        <fieldset class="jm-fieldset">
          <legend class="jm-label">Question types to include</legend>
          <div class="jm-choices">
            ${QUESTION_TYPE_CATALOG.map((item) => {
              const checked = prefs.questionTypes.includes(item.id);
              return `
                <div class="jm-choice">
                  <input class="jm-choice__input" type="checkbox" id="qtype-${item.id}" name="questionTypes" value="${item.id}" ${checked ? 'checked' : ''}>
                  <label class="jm-choice__label" for="qtype-${item.id}">${escapeHtml(item.label)}</label>
                </div>
              `;
            }).join('')}
          </div>
        </fieldset>

        <div class="jm-cluster">
          <button type="submit" class="jm-button">Apply question settings</button>
        </div>
      </form>
    </section>

    <section class="jm-stack">
      <h3>Privacy lock</h3>
      ${
        hasPinLock()
          ? `<p class="jm-secondary-text">A local 4 to 6 digit PIN is active on this browser.</p>
             <div class="jm-cluster">
               <button type="button" class="jm-button jm-button--secondary" data-lock-now>Lock now</button>
               <button type="button" class="jm-button jm-button--secondary" data-pin-clear>Remove PIN</button>
             </div>`
          : `<form class="jm-stack jm-stack--tight" data-pin-set-form>
               <div class="jm-field">
                 <label class="jm-label" for="pref-pin">Set 4 to 6 digit PIN</label>
                 <input class="jm-input jm-input--width-10" id="pref-pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" required placeholder="1234">
               </div>
               <div>
                 <button type="submit" class="jm-button jm-button--secondary">Enable PIN lock</button>
               </div>
             </form>`
      }
    </section>

    <section class="jm-stack">
      <h3>Export journal</h3>
      <p class="jm-secondary-text">
        Download your logged days as plain Markdown with YAML frontmatter (ready for Obsidian).
      </p>
      <div>
        <button type="button" class="jm-button jm-button--secondary" data-export-all>Export all entries (.md)</button>
      </div>
    </section>

    <section class="jm-stack">
      <h3>Connected sources</h3>
      <p class="jm-secondary-text">
        Phase 2 adapters: POST Apple Health data from an iOS Shortcut to <code>/api/signals</code>, or configure Google, Spotify, and Web Push env vars in Vercel.
      </p>
    </section>

    <section class="jm-stack">
      <h3>Cloud sync (Supabase)</h3>
      ${syncSection}
    </section>
  `;

  settingsBody.querySelector('[data-lock-now]')?.addEventListener('click', () => {
    getDialogById('settings-dialog')?.close();
    mountPinGate();
  });

  settingsBody.querySelector('[data-pin-clear]')?.addEventListener('click', () => {
    clearPinLock();
    renderSettingsDialog(store.getState());
  });

  const pinSetFormEl = settingsBody.querySelector('[data-pin-set-form]');
  const pinSetForm = pinSetFormEl instanceof HTMLFormElement ? pinSetFormEl : null;
  pinSetForm?.addEventListener('submit', async (event: SubmitEvent) => {
    event.preventDefault();
    const pin = String(new FormData(pinSetForm).get('pin') || '').trim();
    try {
      await setPinLock(pin);
      renderSettingsDialog(store.getState());
    } catch {
      // Ignore invalid PIN
    }
  });

  settingsBody.querySelector('[data-export-all]')?.addEventListener('click', () => {
    const md = allEntriesToMarkdown(store.getState().days);
    downloadMarkdown('drift-journal-export.md', md || '# Drift\n\nNo logged entries yet.\n');
  });

  const prefsFormEl = settingsBody.querySelector('[data-question-prefs-form]');
  const prefsForm = prefsFormEl instanceof HTMLFormElement ? prefsFormEl : null;
  const sliderEl = settingsBody.querySelector('#pref-question-count');
  const slider = sliderEl instanceof HTMLInputElement ? sliderEl : null;
  const sliderOutEl = settingsBody.querySelector('#pref-question-count-out');
  const sliderOut = sliderOutEl instanceof HTMLOutputElement ? sliderOutEl : null;
  slider?.addEventListener('input', () => {
    if (sliderOut) {
      sliderOut.textContent = slider.value;
    }
  });
  prefsForm?.addEventListener('submit', (event: SubmitEvent) => {
    event.preventDefault();
    const fd = new FormData(prefsForm);
    const questionCount = Number(fd.get('questionCount')) || 3;
    const questionTypes = fd.getAll('questionTypes').map(String);
    store.setQuestionPrefs({ questionCount, questionTypes });
    getDialogById('settings-dialog')?.close();
  });

  settingsBody.querySelector('[data-supabase-signout]')?.addEventListener('click', async () => {
    await signOutSupabase();
    getDialogById('settings-dialog')?.close();
  });

  const formEl = settingsBody.querySelector('[data-supabase-signin-form]');
  const form = formEl instanceof HTMLFormElement ? formEl : null;
  const feedback = settingsBody.querySelector('[data-sync-feedback]');
  form?.addEventListener('submit', async (event: SubmitEvent) => {
    event.preventDefault();
    const email = String(new FormData(form).get('email') || '').trim();
    if (!email) return;
    try {
      await signInWithMagicLink(email);
      if (feedback) {
        feedback.textContent = `Check ${email} for your sign-in link.`;
      }
    } catch (err: unknown) {
      if (feedback) {
        const message =
          err instanceof Error
            ? err.message
            : typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string'
              ? err.message
              : '';
        feedback.textContent = message || 'Could not send sign-in link.';
      }
    }
  });
}

function updateNav(activeView: AppView): void {
  document.querySelectorAll('[data-nav-view]').forEach((link) => {
    const target = link.getAttribute('data-nav-view');
    if (link.tagName === 'A' && link.closest('.jm-header__nav')) {
      if (target === activeView) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  });
}

function render(): void {
  const state = store.getState();
  updateNav(state.view);

  if (settingsNavBtn) {
    const label = state.storageMode === 'supabase' ? 'Settings (Cloud synced)' : 'Settings';
    settingsNavBtn.setAttribute('aria-label', label);
    settingsNavBtn.setAttribute('title', label);
  }
  if (footerModeNote) {
    footerModeNote.textContent =
      state.storageMode === 'supabase'
        ? 'Drift: synced with your private Supabase journal.'
        : 'Drift Demo Mode: entries stay in your browser unless you sign in to sync.';
  }

  renderSettingsDialog(state);

  if (calendarBody) {
    renderCalendarDrawer(calendarBody, store);
  }

  if (!appRoot) return;
  if (state.view === 'past-days') {
    renderPastDaysView(appRoot, store, { openPhotoLightbox });
  } else if (state.view === 'looking-back') {
    renderLookingBackView(appRoot, store);
  } else {
    renderTodayView(appRoot, store, { openPhotoLightbox });
  }
}

document.querySelectorAll('[data-nav-view]').forEach((el) => {
  el.addEventListener('click', (event: Event) => {
    event.preventDefault();
    const view = el.getAttribute('data-nav-view');
    if (isAppView(view)) {
      store.setView(view);
    }
  });
});

if (themeToggle) {
  const savedTheme = window.localStorage.getItem('drift.theme');
  if (savedTheme === 'dark' || savedTheme === 'light') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  const SUN_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;
  const MOON_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;

  const syncThemeButton = (): void => {
    const isDark =
      document.documentElement.getAttribute('data-theme') === 'dark' ||
      (!document.documentElement.getAttribute('data-theme') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    themeToggle.innerHTML = isDark ? SUN_ICON : MOON_ICON;
    const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    themeToggle.setAttribute('aria-label', label);
    themeToggle.setAttribute('title', label);
    themeToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
  };

  syncThemeButton();
  themeToggle.addEventListener('click', () => {
    const currentlyDark = themeToggle.getAttribute('aria-pressed') === 'true';
    const next = currentlyDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    window.localStorage.setItem('drift.theme', next);
    syncThemeButton();
  });
}

store.subscribe(() => {
  render();
  designReview.refresh();
});
const designReview = initDesignReview(store);
store.initSupabaseAuth();
render();
designReview.refresh();

// Desktop keyboard shortcuts (ignored when typing in inputs or when a dialog is open)
document.addEventListener('keydown', (event: KeyboardEvent) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement) {
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return;
    }
  }
  if (document.querySelector('dialog[open]')) return;

  if (event.key === '[') {
    store.setActiveDate(shiftDay(store.getState().activeDate, -1));
    store.setView('today');
  } else if (event.key === ']') {
    store.setActiveDate(shiftDay(store.getState().activeDate, 1));
    store.setView('today');
  } else if (event.key === 'c') {
    getDialogById('calendar-dialog')?.showModal();
  } else if (event.key === 'f' && store.getState().view === 'today') {
    store.toggleFocusMode();
  }
});

function mountPinGate(): void {
  if (!hasPinLock() || document.querySelector('.drift-pin-gate')) return;
  const gate = document.createElement('div');
  gate.className = 'drift-pin-gate';
  gate.setAttribute('role', 'dialog');
  gate.setAttribute('aria-modal', 'true');
  gate.setAttribute('aria-label', 'Unlock drift');
  gate.innerHTML = `
    <form class="drift-pin-card jm-stack">
      <div class="drift-brand"><span>drift</span><span class="drift-brand__dot" aria-hidden="true"></span></div>
      <div class="jm-field">
        <label class="jm-label" for="unlock-pin">Enter PIN</label>
        <input class="jm-input jm-input--width-10" id="unlock-pin" name="pin" type="password" inputmode="numeric" maxlength="6" required autofocus>
      </div>
      <p class="jm-error-message" data-pin-error hidden>Incorrect PIN.</p>
      <div>
        <button type="submit" class="jm-button">Unlock</button>
      </div>
    </form>
  `;
  document.body.appendChild(gate);

  const inputEl = gate.querySelector('#unlock-pin');
  const input = inputEl instanceof HTMLInputElement ? inputEl : null;
  const errElRaw = gate.querySelector('[data-pin-error]');
  const errEl = errElRaw instanceof HTMLElement ? errElRaw : null;
  input?.focus();

  const pinFormEl = gate.querySelector('form');
  const pinForm = pinFormEl instanceof HTMLFormElement ? pinFormEl : null;
  pinForm?.addEventListener('submit', async (event: SubmitEvent) => {
    event.preventDefault();
    const ok = await verifyPinLock(input?.value || '');
    if (ok) {
      gate.remove();
    } else if (errEl) {
      errEl.hidden = false;
      if (input) {
        input.value = '';
        input.focus();
      }
    }
  });
}

if (hasPinLock()) {
  mountPinGate();
}

// Register offline service worker in production builds
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
