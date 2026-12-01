import type { AppView } from '../types';

interface HeaderProps {
  activeView: AppView;
  theme: 'light' | 'dark';
  onNavigate: (view: AppView) => void;
  onOpenCalendar: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'past-days', label: 'Past days' },
  { id: 'ask', label: 'Ask' },
  { id: 'looking-back', label: 'Looking back' }
];

export function Header({
  activeView,
  theme,
  onNavigate,
  onOpenCalendar,
  onOpenSettings,
  onToggleTheme
}: HeaderProps) {
  return (
    <header class="jm-header">
      <div class="jm-header__inner">
        <a
          class="jm-header__name drift-brand"
          href="#today"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('today');
          }}
        >
          <span>drift</span>
          <span class="drift-brand__dot" aria-hidden="true" />
        </a>

        <nav class="jm-header__nav" aria-label="Primary">
          <ul class="drift-nav-list">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  class="drift-nav-link"
                  href={`#${item.id}`}
                  aria-current={activeView === item.id ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.id);
                  }}
                >
                  {item.label}
                </a>
              </li>
            ))}

            <li>
              <button
                type="button"
                class="jm-button jm-button--secondary drift-icon-btn"
                aria-label="Open month calendar"
                title="Month calendar"
                onClick={onOpenCalendar}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </button>
            </li>

            <li>
              <button
                type="button"
                class="jm-button jm-button--secondary drift-icon-btn"
                aria-label="Open settings"
                title="Settings"
                onClick={onOpenSettings}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                </svg>
              </button>
            </li>

            <li>
              <button
                type="button"
                class="jm-button jm-button--secondary drift-icon-btn"
                aria-pressed={theme === 'dark' ? 'true' : 'false'}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                title="Switch theme"
                onClick={onToggleTheme}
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
  );
}
