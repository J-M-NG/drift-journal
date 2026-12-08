import { useState } from 'preact/hooks';
import { askJournal, buildOfflineReflection, generateWeeklyReflection } from '../services/memory';
import { formatDayHeading } from '../utils/dates';
import type { AppState, AskResult, DriftStore, WeeklyReflection } from '../types';

interface AskViewProps {
  state: AppState;
  store: DriftStore;
}

const STARTER_QUESTIONS = [
  'When did I feel most Light?',
  'How did heavy meeting days affect me?',
  'What helped me reset on weekends?'
];

export function AskView({ state, store }: AskViewProps) {
  const [query, setQuery] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);
  const [reflection, setReflection] = useState<WeeklyReflection>(() => buildOfflineReflection(state.days));
  const [isWritingLetter, setIsWritingLetter] = useState(false);

  async function runAsk(text: string) {
    const clean = text.trim();
    if (!clean) return;
    setQuery(clean);
    setIsAsking(true);
    try {
      const next = await askJournal(clean, state.days);
      setResult(next);
    } finally {
      setIsAsking(false);
    }
  }

  async function handleGenerateLetter() {
    setIsWritingLetter(true);
    try {
      const next = await generateWeeklyReflection(state.days);
      setReflection(next);
    } finally {
      setIsWritingLetter(false);
    }
  }

  function openCitedDay(date: string) {
    store.setActiveDate(date);
    store.setView('today');
    store.setPageMode('read');
  }

  return (
    <div class="jm-stack jm-stack--loose drift-notebook">
      <header class="jm-stack jm-stack--tight">
        <h1>Ask your journal</h1>
        <p class="jm-secondary-text">
          Search across your past notes, moods, and daily signals, or read your weekly reflection letter.
        </p>
      </header>

      <section class="jm-stack" aria-label="Semantic journal recall">
        <form
          class="drift-ask-form"
          onSubmit={(e) => {
            e.preventDefault();
            runAsk(query);
          }}
        >
          <input
            class="jm-input"
            type="search"
            aria-label="Ask a question about your journal"
            placeholder="Ask about energy, sleep, meetings, or moments..."
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          <button type="submit" class="jm-button" disabled={isAsking || !query.trim()}>
            {isAsking ? 'Searching...' : 'Ask'}
          </button>
        </form>

        <ul class="jm-list" aria-label="Suggested questions">
          {STARTER_QUESTIONS.map((q) => (
            <li key={q}>
              <button
                type="button"
                class="drift-text-trigger"
                onClick={() => runAsk(q)}
              >
                {q}
              </button>
            </li>
          ))}
        </ul>

        {result && (
          <article class="jm-section jm-stack" aria-live="polite">
            <div class="drift-section-head">
              <h2>{result.query}</h2>
              <span class="jm-secondary-text">
                {result.source === 'gemini' ? 'Memory AI' : 'Local recall'}
              </span>
            </div>

            <p class="drift-recall-body">{result.answer}</p>

            {result.citations.length > 0 && (
              <div class="jm-stack jm-stack--tight">
                <p class="jm-secondary-text">Referenced pages</p>
                <ul class="jm-list">
                  {result.citations.map((c) => (
                    <li key={c.date}>
                      <button
                        type="button"
                        class="drift-text-trigger"
                        onClick={() => openCitedDay(c.date)}
                      >
                        {formatDayHeading(c.date)}
                        {c.mood && c.mood !== 'Unmarked' ? ` (${c.mood})` : ''}
                      </button>
                      {c.snippet && <p class="jm-secondary-text">{c.snippet}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        )}
      </section>

      <section class="jm-section jm-stack" aria-label="Weekly reflection letter">
        <div class="drift-section-head">
          <div>
            <h2>{reflection.title}</h2>
            <p class="jm-secondary-text">
              {reflection.source === 'gemini' ? 'Synthesised with Gemini' : 'Generated from your local week'}
            </p>
          </div>
          <button
            type="button"
            class="jm-button jm-button--ghost"
            disabled={isWritingLetter}
            onClick={handleGenerateLetter}
          >
            {isWritingLetter ? 'Writing...' : 'Refresh letter'}
          </button>
        </div>

        <article class="drift-letter">
          <p class="drift-letter__body">{reflection.letter}</p>
        </article>
      </section>
    </div>
  );
}
