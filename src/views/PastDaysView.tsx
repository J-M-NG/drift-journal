import { useState } from 'preact/hooks';
import { formatDayHeading } from '../utils/dates';
import type { AppState, DriftStore, JournalEntry } from '../types';

interface PastDaysViewProps {
  state: AppState;
  store: DriftStore;
  onOpenLightbox: (day: JournalEntry) => void;
}

export function PastDaysView({ state, store, onOpenLightbox }: PastDaysViewProps) {
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState('');

  const allLogged = [...state.days]
    .filter((d) => d.savedAt || d.mood || d.note || d.photo)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (allLogged.length === 0) {
    return (
      <div class="jm-stack drift-notebook">
        <h1>Past days</h1>
        <div class="jm-section jm-empty">
          <p class="jm-empty__title">No saved days yet</p>
          <p class="jm-secondary-text">Finish a page from Today to see your stream here.</p>
        </div>
      </div>
    );
  }

  const allTags = [
    ...new Set(allLogged.flatMap((d) => [...(d.mood ? [d.mood] : []), ...(d.eveningTags || [])]))
  ];
  const withPhotos = allLogged.filter((d) => Boolean(d.photo));

  const q = query.trim().toLowerCase();
  const entries = allLogged.filter((d) => {
    const tags = [...(d.mood ? [d.mood] : []), ...(d.eveningTags || [])];
    if (activeTag && !tags.includes(activeTag)) return false;
    if (!q) return true;
    const haystack = [
      d.date,
      d.note,
      d.mood,
      ...(d.eveningTags || []),
      ...(d.signals?.google?.bookings || [])
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return (
    <div class="jm-stack jm-stack--loose drift-notebook">
      <header class="jm-stack jm-stack--tight">
        <h1>Past days</h1>
        <p class="jm-secondary-text jm-num">
          {allLogged.length} {allLogged.length === 1 ? 'entry' : 'entries'} kept.
        </p>
      </header>

      {withPhotos.length > 0 && (
        <section class="jm-section jm-stack" aria-label="Photo contact sheet">
          <div class="drift-section-head">
            <h2>Contact sheet</h2>
            <span class="jm-secondary-text jm-num">
              {withPhotos.length} {withPhotos.length === 1 ? 'photo' : 'photos'}
            </span>
          </div>
          <div class="drift-contact-sheet">
            {withPhotos.map((d) => (
              <button
                key={d.date}
                type="button"
                class="drift-contact-frame"
                aria-label={`Open photo from ${formatDayHeading(d.date)}`}
                onClick={() => onOpenLightbox(d)}
              >
                <img src={d.photo!.dataUrl} alt={d.photo!.caption || 'Daily photo'} />
                <span class="jm-num">{d.date.slice(5)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section class="jm-section jm-stack" aria-label="Filter entries">
        <div class="jm-field">
          <label class="jm-label" for="past-search">Search entries</label>
          <input
            class="jm-input"
            id="past-search"
            type="search"
            value={query}
            placeholder="Search notes, moods, or events..."
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
        </div>

        {allTags.length > 0 && (
          <div class="jm-tabs__list drift-filter-bar" role="group" aria-label="Filter by mood or tag">
            <button
              type="button"
              class="jm-tabs__tab"
              aria-pressed={activeTag === '' ? 'true' : 'false'}
              onClick={() => setActiveTag('')}
            >
              All
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                class="jm-tabs__tab"
                aria-pressed={activeTag === tag ? 'true' : 'false'}
                onClick={() => setActiveTag((curr) => (curr === tag ? '' : tag))}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </section>

      <section class="jm-section" aria-label="Journal entries">
        {entries.length === 0 ? (
          <p class="jm-secondary-text">No entries match your filter.</p>
        ) : (
          <ul class="jm-list">
            {entries.map((entry) => {
              const metaItems = [
                ...(entry.mood ? [entry.mood] : []),
                ...(entry.eveningTags || []),
                ...(entry.photo ? [`Photo ${entry.photo.capturedAt}`] : [])
              ];
              return (
                <li key={entry.date}>
                  <article class="jm-stack jm-stack--tight">
                    <div class="drift-stream__head">
                      <h2 class="drift-stream__title">{formatDayHeading(entry.date)}</h2>
                      <button
                        type="button"
                        class="jm-button jm-button--ghost"
                        onClick={() => {
                          store.setActiveDate(entry.date);
                          store.setView('today');
                          store.setPageMode('read');
                        }}
                      >
                        Open page
                      </button>
                    </div>

                    {entry.note && entry.note.trim() ? (
                      <p class="drift-stream__excerpt">{entry.note.trim()}</p>
                    ) : (
                      <p class="drift-stream__excerpt jm-secondary-text">{entry.daySnapshot}</p>
                    )}

                    {metaItems.length > 0 && (
                      <ul class="jm-meta">
                        {metaItems.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
