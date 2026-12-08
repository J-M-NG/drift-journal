import { useEffect, useRef, useState } from 'preact/hooks';
import { allEntriesToMarkdown, downloadMarkdown } from '../services/export';
import { clearPinLock, hasPinLock, setPinLock } from '../services/pin-lock';
import { generatePromptsForSignals, QUESTION_TYPE_CATALOG } from '../services/prompts';
import { getAccessToken, signInWithMagicLink, signOutSupabase } from '../services/supabase';
import type { AppState, ConnectorStatus, DriftStore, QuestionTypeId, SpotifySignals } from '../types';

interface SettingsDialogProps {
  open: boolean;
  state: AppState;
  store: DriftStore;
  onClose: () => void;
}

export function SettingsDialog({ open, state, store, onClose }: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [questionCount, setQuestionCount] = useState(state.questionPrefs.questionCount);
  const [selectedTypes, setSelectedTypes] = useState<QuestionTypeId[]>(state.questionPrefs.questionTypes);
  const [email, setEmail] = useState('');
  const [syncFeedback, setSyncFeedback] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinFeedback, setPinFeedback] = useState('');
  const [pinEnabled, setPinEnabled] = useState(() => hasPinLock());
  const [connectors, setConnectors] = useState<ConnectorStatus | null>(null);
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [spotifyFeedback, setSpotifyFeedback] = useState('');

  useEffect(() => {
    setQuestionCount(state.questionPrefs.questionCount);
    setSelectedTypes(state.questionPrefs.questionTypes);
  }, [state.questionPrefs]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      getAccessToken()
        .then((token) =>
          fetch('/api/connectors/status', {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
          })
        )
        .then((r) => (r.ok ? r.json() : null))
        .then((data: ConnectorStatus | null) => {
          if (data) setConnectors(data);
        })
        .catch(() => {});
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function toggleType(id: QuestionTypeId) {
    setSelectedTypes((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  }

  function handleSavePrefs(e: Event) {
    e.preventDefault();
    store.setQuestionPrefs({
      questionCount,
      questionTypes: selectedTypes
    });
    store.setStatusBanner({
      variant: 'success',
      title: 'Preferences updated',
      body: `Check-ins will now use ${questionCount} ${questionCount === 1 ? 'question' : 'questions'}.`
    });
    onClose();
  }

  async function handleSignIn(e: Event) {
    e.preventDefault();
    setSyncFeedback('Sending magic link...');
    try {
      await signInWithMagicLink(email.trim());
      setSyncFeedback('Check your inbox for the sign-in link.');
    } catch (err: unknown) {
      setSyncFeedback(err instanceof Error ? err.message : 'Unable to send magic link.');
    }
  }

  async function handleSetPin(e: Event) {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!/^\d{4,6}$/.test(cleaned)) {
      setPinFeedback('Enter 4 to 6 digits.');
      return;
    }
    await setPinLock(cleaned);
    setPinInput('');
    setPinEnabled(true);
    setPinFeedback('App PIN enabled.');
  }

  function handleRemovePin() {
    clearPinLock();
    setPinEnabled(false);
    setPinFeedback('App PIN removed.');
  }

  async function handleConnectSpotify() {
    setSpotifyBusy(true);
    setSpotifyFeedback('');
    try {
      const token = await getAccessToken();
      if (!token) {
        setSpotifyFeedback('Sign in with Supabase above first to link Spotify.');
        return;
      }
      const res = await fetch('/api/connectors/spotify/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ origin: window.location.origin })
      });
      const data = (await res.json()) as { configured?: boolean; url?: string; error?: string };
      if (!data.configured) {
        setSpotifyFeedback('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET on the server to enable OAuth.');
        return;
      }
      if (data.url) {
        window.location.assign(data.url);
      } else {
        setSpotifyFeedback(data.error || 'Could not start Spotify OAuth.');
      }
    } catch {
      setSpotifyFeedback('Unable to reach Spotify auth endpoint.');
    } finally {
      setSpotifyBusy(false);
    }
  }

  async function handleSyncSpotify() {
    setSpotifyBusy(true);
    setSpotifyFeedback('');
    try {
      const token = await getAccessToken();
      if (!token) {
        setSpotifyFeedback('Sign in with Supabase first.');
        return;
      }
      const res = await fetch('/api/connectors/spotify/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ date: state.activeDate })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        spotify?: SpotifySignals;
        tracksCount?: number;
        reason?: string;
      };
      if (!data.ok || !data.spotify) {
        setSpotifyFeedback(
          data.reason === 'not_connected' ? 'Connect Spotify first.' : 'Could not sync Spotify.'
        );
        return;
      }
      const currentDay = store.ensureDay(state.activeDate);
      const nextSignals = { ...currentDay.signals, spotify: data.spotify };
      store.updateDay(state.activeDate, { signals: nextSignals });
      const generated = await generatePromptsForSignals(nextSignals, state.questionPrefs);
      store.updateDay(state.activeDate, {
        daySnapshot: generated.daySnapshot,
        prompts: generated.prompts,
        promptSource: generated.source
      });
      setSpotifyFeedback(`Synced ${data.tracksCount ?? 0} recent tracks (${data.spotify.listeningMinutes}m).`);
    } catch {
      setSpotifyFeedback('Unable to sync Spotify listening.');
    } finally {
      setSpotifyBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      class="jm-dialog"
      id="settings-dialog"
      aria-labelledby="settings-dialog-title"
      onClose={onClose}
    >
      <div class="jm-dialog__header">
        <h2 class="jm-dialog__title" id="settings-dialog-title">Settings</h2>
        <button type="button" class="jm-dialog__close" onClick={onClose}>
          Close
        </button>
      </div>

      <div class="jm-dialog__body jm-stack jm-stack--loose">
        <section class="jm-stack">
          <h3>Journal questions</h3>
          <form class="jm-stack" onSubmit={handleSavePrefs}>
            <div class="jm-field">
              <label class="jm-label" for="pref-question-count">
                Number of daily questions: <output class="jm-num">{questionCount}</output>
              </label>
              <div class="drift-slider-row">
                <span class="jm-secondary-text jm-num">1</span>
                <input
                  class="drift-slider"
                  id="pref-question-count"
                  type="range"
                  min="1"
                  max="8"
                  step="1"
                  value={questionCount}
                  onInput={(e) => setQuestionCount(Number((e.target as HTMLInputElement).value))}
                />
                <span class="jm-secondary-text jm-num">8</span>
              </div>
            </div>

            <fieldset class="jm-fieldset">
              <legend class="jm-label">Question types to include</legend>
              <div class="jm-choices">
                {QUESTION_TYPE_CATALOG.map((item) => (
                  <div key={item.id} class="jm-choice">
                    <input
                      class="jm-choice__input"
                      type="checkbox"
                      id={`qtype-${item.id}`}
                      checked={selectedTypes.includes(item.id)}
                      onChange={() => toggleType(item.id)}
                    />
                    <label class="jm-choice__label" for={`qtype-${item.id}`}>
                      {item.label}
                    </label>
                  </div>
                ))}
              </div>
            </fieldset>

            <div>
              <button type="submit" class="jm-button">Save preferences</button>
            </div>
          </form>
        </section>

        <section class="jm-section jm-stack">
          <h3>Account &amp; cloud sync</h3>
          {!state.supabaseConfigured ? (
            <p class="jm-secondary-text">
              Supabase sync is ready to connect via <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>. Until then, Drift runs in local Demo Mode.
            </p>
          ) : state.user ? (
            <div class="jm-stack">
              <div class="jm-cluster">
                <span class="jm-status jm-status--success">Connected</span>
                <span>{state.user.email || 'Signed in'}</span>
              </div>
              <div>
                <button type="button" class="jm-button jm-button--ghost" onClick={() => signOutSupabase()}>
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <form class="jm-stack" onSubmit={handleSignIn}>
              <div class="jm-field">
                <label class="jm-label" for="sync-email">Email address</label>
                <input
                  class="jm-input"
                  id="sync-email"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="jm-cluster">
                <button type="submit" class="jm-button jm-button--tonal">Send magic link</button>
              </div>
              {syncFeedback && <p class="jm-secondary-text">{syncFeedback}</p>}
            </form>
          )}
        </section>

        {connectors && (
          <section class="jm-section jm-stack">
            <h3>Connectors</h3>
            <dl class="jm-summary-list jm-summary-list--no-actions">
              <div class="jm-summary-list__row">
                <dt>Spotify</dt>
                <dd>
                  <div class="jm-cluster">
                    <span class={`jm-status ${connectors.spotifyConnected ? 'jm-status--success' : connectors.spotify ? 'jm-status--info' : ''}`}>
                      {connectors.spotifyConnected ? 'Connected' : connectors.spotify ? 'Ready' : 'Demo'}
                    </span>
                    {connectors.spotify && !connectors.spotifyConnected && (
                      <button
                        type="button"
                        class="jm-button jm-button--tonal"
                        disabled={spotifyBusy}
                        onClick={handleConnectSpotify}
                      >
                        Connect Spotify
                      </button>
                    )}
                    {connectors.spotify && connectors.spotifyConnected && (
                      <button
                        type="button"
                        class="jm-button jm-button--tonal"
                        disabled={spotifyBusy}
                        onClick={handleSyncSpotify}
                      >
                        {spotifyBusy ? 'Syncing...' : 'Sync listening'}
                      </button>
                    )}
                  </div>
                </dd>
              </div>
              <div class="jm-summary-list__row">
                <dt>Google Calendar</dt>
                <dd><span class={`jm-status ${connectors.googleCalendar ? 'jm-status--success' : ''}`}>{connectors.googleCalendar ? 'Ready' : 'Planned'}</span></dd>
              </div>
              <div class="jm-summary-list__row">
                <dt>Apple Health Shortcut</dt>
                <dd><span class={`jm-status ${connectors.appleHealthShortcut ? 'jm-status--success' : ''}`}>{connectors.appleHealthShortcut ? 'Ready' : 'Planned'}</span></dd>
              </div>
            </dl>
            {spotifyFeedback && <p class="jm-secondary-text">{spotifyFeedback}</p>}
          </section>
        )}

        <section class="jm-section jm-stack">
          <h3>Privacy PIN lock</h3>
          {pinEnabled ? (
            <div class="jm-cluster">
              <span class="jm-status jm-status--success">Enabled</span>
              <button type="button" class="jm-button jm-button--ghost" onClick={handleRemovePin}>
                Remove PIN
              </button>
            </div>
          ) : (
            <form class="jm-cluster" onSubmit={handleSetPin}>
              <input
                class="jm-input jm-input--width-10"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="4 to 6 digits"
                aria-label="New PIN"
                value={pinInput}
                onInput={(e) => setPinInput((e.target as HTMLInputElement).value)}
              />
              <button type="submit" class="jm-button jm-button--tonal">Set PIN</button>
            </form>
          )}
          {pinFeedback && <p class="jm-secondary-text">{pinFeedback}</p>}
        </section>

        <section class="jm-section jm-stack">
          <h3>Export &amp; demo data</h3>
          <div class="jm-cluster">
            <button
              type="button"
              class="jm-button jm-button--tonal"
              onClick={() => downloadMarkdown('drift-journal-export.md', allEntriesToMarkdown(state.days))}
            >
              Export all (.md)
            </button>
            <button
              type="button"
              class="jm-button jm-button--warning"
              onClick={() => {
                store.resetDemoData();
                onClose();
              }}
            >
              Reset demo data
            </button>
          </div>
        </section>
      </div>
    </dialog>
  );
}
