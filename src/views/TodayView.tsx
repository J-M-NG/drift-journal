import { useState } from 'preact/hooks';
import { SignalEditor } from '../components/SignalEditor';
import { DEMO_SNAP_IMAGES, EVENING_TAG_OPTIONS, TODAY_DATE } from '../data/sample-days';
import { downloadMarkdown, entryToMarkdown } from '../services/export';
import { formatCurrentTime24h, generateRandomPingTime, readAndResizeImage } from '../services/photo-ping';
import { listSignalMoments } from '../services/signals';
import { shiftDay } from '../utils/dates';
import type { AppState, DriftStore, JournalEntry, PromptItem, SignalMomentKind } from '../types';

interface TodayViewProps {
  state: AppState;
  store: DriftStore;
  onOpenLightbox: (day: JournalEntry) => void;
}

const MOMENT_ICONS: Record<SignalMomentKind, preact.JSX.Element> = {
  sleep: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  ),
  calendar: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
  event: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polygon points="12 2 15 9 22 9.5 16.5 14.5 18 22 12 18.2 6 22 7.5 14.5 2 9.5 9 9 12 2" />
    </svg>
  ),
  activity: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  ),
  music: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  )
};

function formatSavedStamp(day: JournalEntry, isToday: boolean): string {
  if (!day.savedAt) return isToday ? 'Today' : 'Draft';
  try {
    const dt = new Date(day.savedAt);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `Saved ${hh}:${mm}`;
  } catch {
    return 'Saved';
  }
}

export function TodayView({ state, store, onOpenLightbox }: TodayViewProps) {
  const day = store.ensureDay(state.activeDate);
  const isToday = day.date === TODAY_DATE;
  const moments = listSignalMoments(day.signals);

  const [customPromptId, setCustomPromptId] = useState<string | null>(null);
  const [customValue, setCustomValue] = useState('');
  const [dictating, setDictating] = useState(false);

  const prompts = day.prompts || [];
  const totalPrompts = prompts.length;
  const answeredCount = prompts.filter(
    (p) => Array.isArray(day.answers?.[p.id]) && day.answers[p.id].length > 0
  ).length;
  const progressPct = totalPrompts > 0 ? Math.round((answeredCount / totalPrompts) * 100) : 0;
  const focusIndex = Math.min(Math.max(0, state.focusIndex || 0), Math.max(0, totalPrompts - 1));

  const [yearNum, monthNum, dayNum] = day.date.split('-').map(Number);
  const dt = new Date(Date.UTC(yearNum, monthNum - 1, dayNum));
  const weekdayName = dt.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
  const monthYearLabel = dt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const tagCount = (day.eveningTags || []).length;

  function handleSelectOption(prompt: PromptItem, option: string) {
    store.updateDay(day.date, (curr) => {
      const existing = Array.isArray(curr.answers?.[prompt.id]) ? curr.answers[prompt.id] : [];
      const next =
        prompt.mode === 'multi'
          ? existing.includes(option)
            ? existing.filter((x) => x !== option)
            : [...existing, option]
          : existing[0] === option
            ? []
            : [option];

      const nextAnswers = { ...(curr.answers || {}), [prompt.id]: next };
      const nextMood = prompt.id === 'energy' ? next[0] || '' : curr.mood;
      return {
        ...curr,
        answers: nextAnswers,
        mood: nextMood,
        savedAt: new Date().toISOString()
      };
    });

    if (state.focusMode && prompt.mode === 'single' && focusIndex < totalPrompts - 1) {
      store.setFocusIndex(focusIndex + 1);
    }
  }

  function handleAddCustomOption(e: Event, prompt: PromptItem) {
    e.preventDefault();
    const cleaned = customValue.trim();
    if (!cleaned) return;
    handleSelectOption(prompt, cleaned);
    setCustomValue('');
    setCustomPromptId(null);
  }

  function toggleEveningTag(tag: string) {
    store.updateDay(day.date, (curr) => {
      const tags = curr.eveningTags || [];
      const nextTags = tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
      return {
        ...curr,
        eveningTags: nextTags,
        savedAt: new Date().toISOString()
      };
    });
  }

  async function handlePhotoUpload(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndResizeImage(file);
      store.updateDay(day.date, {
        photo: {
          dataUrl,
          caption: 'Daily moment',
          capturedAt: formatCurrentTime24h()
        },
        savedAt: new Date().toISOString()
      });
    } catch {
      store.setStatusBanner({
        variant: 'warning',
        title: 'Could not read image',
        body: 'Try another photo file or use the sample snap.'
      });
    }
  }

  function handleUseSampleSnap() {
    const keys = Object.keys(DEMO_SNAP_IMAGES) as Array<keyof typeof DEMO_SNAP_IMAGES>;
    const pick = keys[dayNum % keys.length];
    store.updateDay(day.date, {
      photo: {
        dataUrl: DEMO_SNAP_IMAGES[pick],
        caption: `Captured around ${day.pingTime}`,
        capturedAt: formatCurrentTime24h()
      },
      savedAt: new Date().toISOString()
    });
  }

  function handleDictate() {
    const SpeechRec = (window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: never }).webkitSpeechRecognition;

    if (!SpeechRec) {
      store.setStatusBanner({
        variant: 'info',
        title: 'Dictation unavailable',
        body: 'Voice dictation is not supported in this browser.'
      });
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-GB';
    rec.interimResults = false;
    setDictating(true);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        store.updateDay(day.date, (curr) => ({
          ...curr,
          note: curr.note ? `${curr.note.trim()} ${transcript}` : transcript,
          savedAt: new Date().toISOString()
        }));
      }
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    rec.start();
  }

  function renderPromptFieldset(prompt: PromptItem, stepLabel?: string) {
    const selected = Array.isArray(day.answers?.[prompt.id]) ? day.answers[prompt.id] : [];
    const allOptions = [...new Set([...(prompt.options || []), ...selected])];

    return (
      <fieldset key={prompt.id} class="jm-fieldset drift-prompt">
        {stepLabel && <p class="jm-secondary-text">{stepLabel}</p>}
        <legend class="drift-prompt__question">{prompt.question}</legend>
        <div class="jm-chip-group" role="group" aria-label={prompt.question}>
          {allOptions.map((option) => (
            <button
              key={option}
              type="button"
              class="jm-chip"
              aria-pressed={selected.includes(option) ? 'true' : 'false'}
              onClick={() => handleSelectOption(prompt, option)}
            >
              {option}
            </button>
          ))}
          <button
            type="button"
            class="jm-chip"
            aria-pressed={customPromptId === prompt.id ? 'true' : 'false'}
            onClick={() => {
              setCustomPromptId((curr) => (curr === prompt.id ? null : prompt.id));
              setCustomValue('');
            }}
          >
            + Custom
          </button>
        </div>
        {customPromptId === prompt.id && (
          <form class="drift-custom-form" onSubmit={(e) => handleAddCustomOption(e, prompt)}>
            <input
              class="jm-input"
              type="text"
              placeholder="Add your own word..."
              aria-label="Custom option"
              value={customValue}
              onInput={(e) => setCustomValue((e.target as HTMLInputElement).value)}
            />
            <button type="submit" class="jm-button jm-button--secondary">Add</button>
          </form>
        )}
      </fieldset>
    );
  }

  return (
    <div class="jm-stack jm-stack--loose drift-notebook">
      {state.statusBanner && (
        <div class={`jm-banner jm-banner--${state.statusBanner.variant || 'info'}`} role="alert">
          <p class="jm-banner__title">{state.statusBanner.title}</p>
          <p>{state.statusBanner.body}</p>
        </div>
      )}

      <header class="drift-masthead">
        <div class="drift-masthead__date">
          <span class="drift-masthead__num">{String(dayNum).padStart(2, '0')}</span>
          <div class="drift-masthead__meta">
            <h1 class="drift-masthead__weekday">{weekdayName}</h1>
            <p class="drift-masthead__month">{monthYearLabel}</p>
          </div>
        </div>

        <div class="drift-masthead__controls">
          <span class="jm-secondary-text jm-num">{formatSavedStamp(day, isToday)}</span>
          <div class="drift-day-flip">
            <button
              type="button"
              class="jm-button jm-button--secondary drift-icon-btn"
              aria-label="Previous day"
              title="Previous day"
              onClick={() => store.setActiveDate(shiftDay(day.date, -1))}
            >
              &larr;
            </button>
            <button
              type="button"
              class="jm-button jm-button--secondary drift-icon-btn"
              aria-label="Next day"
              title="Next day"
              onClick={() => store.setActiveDate(shiftDay(day.date, 1))}
            >
              &rarr;
            </button>
          </div>
        </div>
      </header>

      {moments.length > 0 && (
        <ul class="drift-moments" aria-label="Today's moments">
          {moments.map((m, idx) => (
            <li key={`${m.kind}-${idx}`} class="drift-moment">
              <span class="drift-moment__icon">{MOMENT_ICONS[m.kind] || MOMENT_ICONS.event}</span>
              <span>{m.label}</span>
            </li>
          ))}
        </ul>
      )}

      {state.pageMode === 'read' ? (
        <section class="jm-stack jm-stack--loose" aria-label="Finished diary page">
          {prompts.some((p) => (day.answers?.[p.id] || []).length > 0) ? (
            <dl class="jm-summary-list jm-summary-list--no-actions">
              {prompts.map((p) => {
                const ans = day.answers?.[p.id] || [];
                if (ans.length === 0) return null;
                return (
                  <div key={p.id} class="jm-summary-list__row">
                    <dt>{p.question}</dt>
                    <dd><strong>{ans.join(', ')}</strong></dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p class="jm-secondary-text">No check-in taps recorded for this page yet.</p>
          )}

          {day.note && day.note.trim() && (
            <blockquote class="drift-quote">{day.note.trim()}</blockquote>
          )}

          {(day.eveningTags || []).length > 0 && (
            <div class="jm-cluster">
              {day.eveningTags.map((tag) => (
                <span key={tag} class="jm-tag">{tag}</span>
              ))}
            </div>
          )}

          {day.photo && (
            <figure class="drift-photo-box">
              <button
                type="button"
                class="drift-photo-thumb-btn"
                aria-label="Open full-size photo"
                onClick={() => onOpenLightbox(day)}
              >
                <img
                  class="drift-photo-thumb"
                  src={day.photo.dataUrl}
                  alt={day.photo.caption || 'Daily photo moment'}
                />
              </button>
              <figcaption class="jm-secondary-text jm-num">
                {day.date} · {day.photo.capturedAt}
              </figcaption>
            </figure>
          )}

          <div class="drift-actions">
            <button type="button" class="jm-button" onClick={() => store.setPageMode('edit')}>
              Edit page
            </button>
            <button
              type="button"
              class="jm-button jm-button--secondary"
              onClick={() => downloadMarkdown(`drift-${day.date}.md`, entryToMarkdown(day))}
            >
              Export .md
            </button>
            {!isToday && (
              <button
                type="button"
                class="jm-button jm-button--secondary"
                onClick={() => {
                  store.setActiveDate(TODAY_DATE);
                  store.setPageMode('edit');
                }}
              >
                Back to today
              </button>
            )}
          </div>
        </section>
      ) : (
        <section class="jm-stack jm-stack--loose" aria-label="Tap check-in">
          <div class="drift-ritual-bar">
            <div class="drift-ritual-progress">
              <span class="jm-secondary-text jm-num">{answeredCount} / {totalPrompts}</span>
              <span class="drift-ritual-track" aria-hidden="true">
                <span class="drift-ritual-fill" style={{ width: `${progressPct}%` }} />
              </span>
            </div>
            <button
              type="button"
              class="jm-chip"
              aria-pressed={state.focusMode ? 'true' : 'false'}
              onClick={() => store.toggleFocusMode()}
            >
              {state.focusMode ? 'Show all' : 'Focus mode'}
            </button>
          </div>

          <div class="drift-prompts__list">
            {state.focusMode && totalPrompts > 0 ? (
              <>
                {renderPromptFieldset(
                  prompts[focusIndex],
                  `Question ${focusIndex + 1} of ${totalPrompts}`
                )}
                <div class="drift-focus-nav">
                  <button
                    type="button"
                    class="jm-button jm-button--secondary"
                    disabled={focusIndex === 0}
                    onClick={() => store.setFocusIndex(focusIndex - 1)}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    class="jm-button jm-button--secondary"
                    disabled={focusIndex >= totalPrompts - 1}
                    onClick={() => store.setFocusIndex(focusIndex + 1)}
                  >
                    Next question
                  </button>
                </div>
              </>
            ) : (
              prompts.map((p) => renderPromptFieldset(p))
            )}
          </div>

          <details class="jm-details">
            <summary>More tags{tagCount > 0 ? ` (${tagCount} selected)` : ''}</summary>
            <div class="jm-details__text">
              <div class="jm-chip-group" role="group" aria-label="Evening tags">
                {EVENING_TAG_OPTIONS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    class="jm-chip"
                    aria-pressed={(day.eveningTags || []).includes(tag) ? 'true' : 'false'}
                    onClick={() => toggleEveningTag(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </details>

          <div class="jm-field">
            <div class="drift-note-head">
              <label class="jm-label" for="daily-note">Quick note (optional)</label>
              <button
                type="button"
                class="jm-button jm-button--ghost"
                onClick={handleDictate}
                disabled={dictating}
              >
                {dictating ? 'Listening...' : 'Dictate'}
              </button>
            </div>
            <textarea
              class="jm-textarea drift-note-input"
              id="daily-note"
              placeholder="One honest line about today, or leave it blank."
              value={day.note}
              onInput={(e) => {
                const value = (e.target as HTMLTextAreaElement).value;
                store.updateDay(day.date, {
                  note: value,
                  savedAt: new Date().toISOString()
                });
              }}
            />
          </div>

          <section class="drift-photo-box" aria-label="Private daily photo moment">
            <div class="drift-photo-box__head">
              <div>
                <h2 class="jm-panel__title">Daily photo moment</h2>
                <p class="jm-secondary-text jm-num">
                  Random ping at {day.pingTime} · strictly private
                </p>
              </div>
              <button
                type="button"
                class="jm-button jm-button--ghost"
                onClick={() =>
                  store.updateDay(day.date, {
                    pingTime: generateRandomPingTime()
                  })
                }
              >
                New ping time
              </button>
            </div>

            {day.photo ? (
              <div class="jm-stack">
                <button
                  type="button"
                  class="drift-photo-thumb-btn"
                  aria-label="Open full-size photo"
                  onClick={() => onOpenLightbox(day)}
                >
                  <img
                    class="drift-photo-thumb"
                    src={day.photo.dataUrl}
                    alt={day.photo.caption || 'Daily photo moment'}
                  />
                </button>
                <div class="jm-cluster">
                  <span class="jm-secondary-text jm-num">Captured at {day.photo.capturedAt}</span>
                  <button
                    type="button"
                    class="jm-button jm-button--secondary"
                    onClick={() => store.updateDay(day.date, { photo: null })}
                  >
                    Remove photo
                  </button>
                </div>
              </div>
            ) : (
              <div class="jm-cluster">
                <label class="jm-button jm-button--secondary">
                  Add photo
                  <input
                    type="file"
                    accept="image/*"
                    class="jm-visually-hidden"
                    onChange={handlePhotoUpload}
                  />
                </label>
                <button
                  type="button"
                  class="jm-button jm-button--ghost"
                  onClick={handleUseSampleSnap}
                >
                  Use sample snap
                </button>
              </div>
            )}
          </section>

          <SignalEditor day={day} store={store} isGenerating={state.isGeneratingPrompts} />

          <div class="drift-actions">
            <button
              type="button"
              class="jm-button"
              onClick={() => {
                store.updateDay(day.date, { savedAt: new Date().toISOString() });
                store.setPageMode('read');
              }}
            >
              Finish page
            </button>
            <button
              type="button"
              class="jm-button jm-button--secondary"
              onClick={() => downloadMarkdown(`drift-${day.date}.md`, entryToMarkdown(day))}
            >
              Export .md
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
