import { useEffect, useState } from 'preact/hooks';
import { CalendarDrawer } from './components/CalendarDrawer';
import { Header } from './components/Header';
import { PhotoLightbox } from './components/PhotoLightbox';
import { SettingsDialog } from './components/SettingsDialog';
import { hasPinLock, verifyPinLock } from './services/pin-lock';
import { AskView } from './views/AskView';
import { LookingBackView } from './views/LookingBackView';
import { PastDaysView } from './views/PastDaysView';
import { TodayView } from './views/TodayView';
import type { AppView, DriftStore, JournalEntry } from './types';

interface AppProps {
  store: DriftStore;
}

const THEME_KEY = 'drift:theme';

function isAppView(value: string): value is AppView {
  return value === 'today' || value === 'past-days' || value === 'ask' || value === 'looking-back';
}

function getInitialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App({ store }: AppProps) {
  const [, setTick] = useState(0);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getInitialTheme());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxDay, setLightboxDay] = useState<JournalEntry | null>(null);
  const [unlocked, setUnlocked] = useState(() => !hasPinLock());
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    return store.subscribe(() => setTick((n) => n + 1));
  }, [store]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        setTheme(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (isAppView(hash)) {
        store.setView(hash);
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [store]);

  useEffect(() => {
    store.initSupabaseAuth();
    const params = new URLSearchParams(window.location.search);
    const spotifyStatus = params.get('spotify');
    if (spotifyStatus) {
      if (spotifyStatus === 'connected') {
        store.setStatusBanner({
          variant: 'success',
          title: 'Spotify connected',
          body: 'Open Settings to sync your recent listening into today.'
        });
      } else if (spotifyStatus !== 'cancelled') {
        store.setStatusBanner({
          variant: 'warning',
          title: 'Spotify connection incomplete',
          body: 'Please try connecting Spotify again from Settings.'
        });
      }
      params.delete('spotify');
      const cleanSearch = params.toString();
      const nextUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [store]);

  const state = store.getState();

  function navigate(view: AppView) {
    store.setView(view);
    if (window.location.hash !== `#${view}`) {
      window.location.hash = view;
    }
  }

  async function handleUnlock(e: Event) {
    e.preventDefault();
    const ok = await verifyPinLock(pinAttempt.trim());
    if (ok) {
      setUnlocked(true);
      setPinError('');
      setPinAttempt('');
    } else {
      setPinError('Incorrect PIN. Please try again.');
    }
  }

  if (!unlocked) {
    return (
      <div class="jm-page">
        <main id="main" class="jm-container">
          <div class="jm-stack drift-notebook drift-lock-screen">
            <h1>Drift is locked</h1>
            <p class="jm-secondary-text">Enter your PIN to open your journal.</p>
            <form class="jm-stack" onSubmit={handleUnlock}>
              <div class={`jm-field ${pinError ? 'jm-field--error' : ''}`}>
                <label class="jm-label" for="pin-unlock">PIN</label>
                {pinError && (
                  <p class="jm-error-message" id="pin-unlock-error" role="alert">
                    {pinError}
                  </p>
                )}
                <input
                  class={`jm-input ${pinError ? 'jm-input--error' : ''}`}
                  id="pin-unlock"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  aria-invalid={pinError ? 'true' : undefined}
                  aria-describedby={pinError ? 'pin-unlock-error' : undefined}
                  value={pinAttempt}
                  onInput={(e) => setPinAttempt((e.target as HTMLInputElement).value)}
                />
              </div>
              <div>
                <button type="submit" class="jm-button">Unlock</button>
              </div>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div class="jm-page">
      <a class="jm-skip-link" href="#main">Skip to main content</a>

      <Header
        activeView={state.view}
        theme={theme}
        onNavigate={navigate}
        onOpenCalendar={() => setCalendarOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      <main id="main" class="jm-container" aria-live="polite">
        {state.view === 'today' && (
          <TodayView state={state} store={store} onOpenLightbox={(day) => setLightboxDay(day)} />
        )}
        {state.view === 'past-days' && (
          <PastDaysView state={state} store={store} onOpenLightbox={(day) => setLightboxDay(day)} />
        )}
        {state.view === 'ask' && <AskView state={state} store={store} />}
        {state.view === 'looking-back' && <LookingBackView state={state} />}
      </main>

      <footer class="jm-footer">
        <div class="jm-footer__inner">
          <p class="jm-secondary-text">
            {state.storageMode === 'supabase' && state.user
              ? `Synced to Supabase (${state.user.email || 'signed in'}).`
              : 'Drift Demo Mode: entries stay in your browser unless you sign in to sync.'}
          </p>
        </div>
      </footer>

      <CalendarDrawer
        open={calendarOpen}
        state={state}
        store={store}
        onClose={() => setCalendarOpen(false)}
      />

      <SettingsDialog
        open={settingsOpen}
        state={state}
        store={store}
        onClose={() => setSettingsOpen(false)}
      />

      <PhotoLightbox day={lightboxDay} onClose={() => setLightboxDay(null)} />
    </div>
  );
}
