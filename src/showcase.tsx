import '../static/ui-kit/ui-kit.js';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { AppView } from './types';

const THEME_KEY = 'drift:theme';
const PORTFOLIO_URL = 'https://j-m-ng.github.io/';
const REPO_URL = 'https://github.com/J-M-NG/drift-journal';

interface ScreenSpec {
  id: AppView;
  label: string;
  headline: string;
  summary: string;
}

const SCREENS: ScreenSpec[] = [
  {
    id: 'today',
    label: 'Today',
    headline: 'One-tap evening check-in without the blank page',
    summary:
      'Passive daily signals from sleep, calendar, and Spotify sit at the top as quiet context. Tap-first prompts adapt to your day, paired with an optional one-line note and a strictly private random-interval photo moment.'
  },
  {
    id: 'past-days',
    label: 'Past days',
    headline: 'Chronological stream and private photo contact sheet',
    summary:
      'Browse previous entries in reverse chronological order, filter instantly by mood or evening tag, and open any day from the photo contact sheet into its full-page reading view.'
  },
  {
    id: 'ask',
    label: 'Ask',
    headline: 'Semantic recall and weekly editorial letters',
    summary:
      'Ask natural-language questions across your journal history with clickable dated citations, or generate a calm weekly reflection letter grounded in your mood, notes, and passive signals.'
  },
  {
    id: 'looking-back',
    label: 'Looking back',
    headline: 'Quiet patterns with zero streaks or guilt',
    summary:
      'Clean summary figures, energy and tag distributions, and cross-signal observations (such as how sleep or heavy meeting days align with mood), plus one-click Obsidian Markdown digest export.'
  }
];

function getInitialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function ShowcaseApp() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getInitialTheme());
  const [activeScreen, setActiveScreen] = useState<AppView>('today');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const currentScreen = SCREENS.find((s) => s.id === activeScreen) || SCREENS[0];
  const demoHref = `./demo/#${activeScreen}`;
  const iframeSrc = `./demo/?embed=1#${activeScreen}`;

  function handleToggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    // Sync embedded same-origin iframe immediately
    const frame = document.querySelector<HTMLIFrameElement>('.drift-preview-frame');
    try {
      frame?.contentDocument?.documentElement.setAttribute('data-theme', next);
    } catch {
      // Ignore cross-origin edge cases
    }
  }

  return (
    <div class="jm-page">
      <a class="jm-skip-link" href="#main">Skip to main content</a>

      <header class="jm-header">
        <div class="jm-header__inner">
          <a class="jm-header__name drift-brand" href="./">
            <span>drift</span>
            <span class="drift-brand__dot" aria-hidden="true" />
          </a>

          <nav class="jm-header__nav" aria-label="Showcase navigation">
            <ul class="drift-nav-list">
              <li>
                <a class="drift-nav-link" href={PORTFOLIO_URL}>Portfolio</a>
              </li>
              <li>
                <a class="drift-nav-link" href={REPO_URL} target="_blank" rel="noreferrer">
                  GitHub
                </a>
              </li>
              <li>
                <a class="jm-button" href="./demo/">Try live demo</a>
              </li>
              <li>
                <button
                  type="button"
                  class="jm-button jm-button--secondary drift-icon-btn"
                  aria-pressed={theme === 'dark' ? 'true' : 'false'}
                  aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                  title="Switch theme"
                  onClick={handleToggleTheme}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                  </svg>
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <main id="main" class="jm-container jm-container--wide">
        <div class="jm-stack jm-stack--loose drift-showcase">
          <section class="drift-showcase__hero jm-stack">
            <div class="jm-cluster">
              <span class="jm-tag">Personal project</span>
              <span class="jm-tag">Preact + TypeScript</span>
              <span class="jm-tag">ui-kit v1.0.0</span>
            </div>
            <h1 class="drift-showcase__title">A calm daily journal for people who rarely finish journals.</h1>
            <p class="drift-showcase__lead">
              Drift replaces the blank page with passive signals from your day, tap-first prompts, a private random-interval photo moment, and semantic recall across past entries. Everything below runs live in browser Demo Mode with zero sign-in.
            </p>
            <div class="jm-cluster">
              <a class="jm-button" href="./demo/">Launch full Demo Mode</a>
              <a class="jm-button jm-button--secondary" href={REPO_URL} target="_blank" rel="noreferrer">
                View source on GitHub
              </a>
            </div>
          </section>

          <section class="jm-stack" aria-label="Interactive screen showcase">
            <div class="drift-showcase__section-head">
              <div>
                <h2>Interactive screen showcase</h2>
                <p class="jm-secondary-text">
                  Switch views or resize to mobile. The preview below is the live Demo Mode app.
                </p>
              </div>
              <div class="jm-cluster">
                <div class="jm-chip-group" role="group" aria-label="Preview viewport">
                  <button
                    type="button"
                    class="jm-chip"
                    aria-pressed={viewport === 'desktop' ? 'true' : 'false'}
                    onClick={() => setViewport('desktop')}
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    class="jm-chip"
                    aria-pressed={viewport === 'mobile' ? 'true' : 'false'}
                    onClick={() => setViewport('mobile')}
                  >
                    Mobile
                  </button>
                </div>
                <a class="jm-button jm-button--ghost" href={demoHref}>
                  Open screen full-size
                </a>
              </div>
            </div>

            <div class="jm-tabs">
              <div class="jm-tabs__list" role="tablist" aria-label="Drift screens">
                {SCREENS.map((screen) => (
                  <button
                    key={screen.id}
                    type="button"
                    class="jm-tabs__tab"
                    role="tab"
                    aria-selected={activeScreen === screen.id ? 'true' : 'false'}
                    onClick={() => setActiveScreen(screen.id)}
                  >
                    {screen.label}
                  </button>
                ))}
              </div>

              <div class="jm-tabs__panel jm-stack" role="tabpanel">
                <div class="drift-preview-shell">
                  <iframe
                    key={activeScreen}
                    class={`drift-preview-frame ${viewport === 'mobile' ? 'drift-preview-frame--mobile' : ''}`}
                    src={iframeSrc}
                    title={`Drift ${currentScreen.label} live preview`}
                  />
                </div>
                <div class="jm-stack jm-stack--tight">
                  <h3>{currentScreen.headline}</h3>
                  <p class="jm-secondary-text" style={{ maxWidth: '65ch' }}>{currentScreen.summary}</p>
                </div>
              </div>
            </div>
          </section>

          <section class="jm-stack" aria-label="System architecture">
            <h2>System architecture</h2>
            <dl class="jm-summary-list jm-summary-list--no-actions">
              <div class="jm-summary-list__row">
                <dt>Frontend &amp; design system</dt>
                <dd>
                  Preact with strict TypeScript on top of <strong>ui-kit v1.0.0</strong> (Newsreader + DM Sans, semantic <code>--jm-*</code> tokens, and 228/228 WCAG 2.2 AA contrast pairs passing in light and dark themes).
                </dd>
              </div>
              <div class="jm-summary-list__row">
                <dt>Memory &amp; synthesis engine</dt>
                <dd>
                  Vercel TypeScript API routes (<code>/api/prompts</code>, <code>/api/ask</code>, <code>/api/reflections</code>, <code>/api/embed</code>) backed by Supabase <code>pgvector</code> (768-dim Gemini embeddings, HNSW cosine index, <code>security invoker</code> RPC) with deterministic offline fallbacks for Demo Mode.
                </dd>
              </div>
              <div class="jm-summary-list__row">
                <dt>Passive signal pipeline</dt>
                <dd>
                  Provider-agnostic daily signal snapshots fed by Spotify OAuth (<code>user_connectors</code> RLS table with HMAC-signed state and automatic token refresh) and an Apple Health Shortcut webhook.
                </dd>
              </div>
            </dl>
          </section>

          <section class="jm-stack" aria-label="Key design decisions">
            <h2>Key design decisions</h2>
            <div class="drift-decisions-grid">
              <article class="jm-panel">
                <div class="jm-panel__header">
                  <h3 class="jm-panel__title">Zero streaks or guilt</h3>
                </div>
                <div class="jm-panel__body">
                  <p class="jm-secondary-text">
                    Skipping a day leaves no broken counter. Returning to the journal always starts calmly from today.
                  </p>
                </div>
              </article>

              <article class="jm-panel">
                <div class="jm-panel__header">
                  <h3 class="jm-panel__title">Demo Mode first</h3>
                </div>
                <div class="jm-panel__body">
                  <p class="jm-secondary-text">
                    Every AI and retrieval endpoint shares deterministic local fallbacks so visitors can test the full product without OAuth or API keys.
                  </p>
                </div>
              </article>

              <article class="jm-panel">
                <div class="jm-panel__header">
                  <h3 class="jm-panel__title">Private by default</h3>
                </div>
                <div class="jm-panel__body">
                  <p class="jm-secondary-text">
                    Daily photo moments stay strictly private, and Supabase queries enforce per-user isolation via row-level security and <code>security invoker</code> vector RPCs.
                  </p>
                </div>
              </article>

              <article class="jm-panel">
                <div class="jm-panel__header">
                  <h3 class="jm-panel__title">Portable Markdown</h3>
                </div>
                <div class="jm-panel__body">
                  <p class="jm-secondary-text">
                    Any single day, full archive, or Monday-to-Sunday weekly digest exports cleanly to Markdown for Obsidian or local backups.
                  </p>
                </div>
              </article>
            </div>
          </section>
        </div>
      </main>

      <footer class="jm-footer">
        <div class="jm-footer__inner">
          <p class="jm-secondary-text">
            Built with ui-kit · <a href={PORTFOLIO_URL}>Back to portfolio</a> ·{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">J-M-NG/drift-journal</a>
          </p>
        </div>
      </footer>
    </div>
  );
}

const root = document.getElementById('showcase-app');
if (root) {
  render(<ShowcaseApp />, root);
}
