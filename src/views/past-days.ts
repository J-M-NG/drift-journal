import type { DriftStore, JournalEntry, PhotoAttachment } from '../types';
import { escapeHtml, formatDayHeading } from '../utils/dates';

export interface PastDaysViewOptions {
  openPhotoLightbox: (day: JournalEntry) => void;
}

type EntryWithPhoto = JournalEntry & { photo: PhotoAttachment };

let activeFilterQuery = '';
let activeFilterTag = '';

export function renderPastDaysView(
  container: HTMLElement,
  store: DriftStore,
  { openPhotoLightbox }: PastDaysViewOptions
): void {
  const state = store.getState();
  const allLogged = [...state.days]
    .filter((d) => d.savedAt || d.mood || d.note || d.photo)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (allLogged.length === 0) {
    container.innerHTML = `
      <div class="jm-stack drift-notebook">
        <h1>Past days</h1>
        <div class="jm-panel jm-empty">
          <p class="jm-empty__title">No saved days yet</p>
          <p class="jm-secondary-text">Finish a page from Today to see your stream here.</p>
        </div>
      </div>
    `;
    return;
  }

  const allTags = [...new Set(allLogged.flatMap((d) => [...(d.mood ? [d.mood] : []), ...(d.eveningTags || [])]))];
  const withPhotos = allLogged.filter((d): d is EntryWithPhoto => Boolean(d.photo));
  const memoryPick = allLogged.length > 1 ? allLogged[allLogged.length - 1] : null;

  const q = activeFilterQuery.trim().toLowerCase();
  const entries = allLogged.filter((d) => {
    const tags = [...(d.mood ? [d.mood] : []), ...(d.eveningTags || [])];
    if (activeFilterTag && !tags.includes(activeFilterTag)) return false;
    if (!q) return true;
    const haystack = [d.date, d.note, d.mood, ...(d.eveningTags || []), ...(d.signals?.google?.bookings || [])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  container.innerHTML = `
    <div class="jm-stack jm-stack--loose drift-notebook">
      <header class="jm-stack jm-stack--tight">
        <h1>Past days</h1>
        <p class="jm-secondary-text jm-num">
          ${allLogged.length} ${allLogged.length === 1 ? 'entry' : 'entries'} kept.
        </p>
      </header>

      ${
        memoryPick && memoryPick.note
          ? `<aside class="drift-memory-whisper" aria-label="Earlier memory">
               <p class="drift-eyebrow">Earlier page · ${escapeHtml(formatDayHeading(memoryPick.date))}</p>
               <p class="drift-memory-whisper__text">${escapeHtml(memoryPick.note)}</p>
             </aside>`
          : ''
      }

      ${
        withPhotos.length > 0
          ? `<section class="jm-stack jm-stack--tight" aria-label="Photo contact sheet">
               <p class="drift-eyebrow">Contact sheet (${withPhotos.length})</p>
               <div class="drift-contact-sheet">
                 ${withPhotos
                   .map(
                     (d) => `
                       <button
                         type="button"
                         class="drift-contact-frame"
                         data-past-photo="${d.date}"
                         aria-label="Open photo from ${escapeHtml(formatDayHeading(d.date))}"
                       >
                         <img src="${d.photo.dataUrl}" alt="${escapeHtml(d.photo.caption || 'Daily photo')}">
                         <span class="jm-num">${escapeHtml(d.date.slice(5))}</span>
                       </button>
                     `
                   )
                   .join('')}
               </div>
             </section>`
          : ''
      }

      <section class="jm-stack jm-stack--tight" aria-label="Filter entries">
        <div class="jm-field">
          <label class="jm-label" for="past-search">Search entries</label>
          <input
            class="jm-input"
            id="past-search"
            type="search"
            value="${escapeHtml(activeFilterQuery)}"
            placeholder="Search notes, moods, or events..."
          >
        </div>
        ${
          allTags.length > 0
            ? `<div class="jm-chip-group" role="group" aria-label="Filter by tag">
                 <button type="button" class="jm-chip" data-filter-tag="" aria-pressed="${activeFilterTag === '' ? 'true' : 'false'}">All</button>
                 ${allTags
                   .map(
                     (t) =>
                       `<button type="button" class="jm-chip" data-filter-tag="${escapeHtml(t)}" aria-pressed="${activeFilterTag === t ? 'true' : 'false'}">${escapeHtml(t)}</button>`
                   )
                   .join('')}
               </div>`
            : ''
        }
      </section>

      <div class="drift-stream" data-review-id="past-days-stream" data-review-label="Past days stream">
        ${
          entries.length === 0
            ? '<p class="jm-secondary-text">No entries match your filter.</p>'
            : entries
                .map((entry) => {
                  const tags = [...(entry.mood ? [entry.mood] : []), ...(entry.eveningTags || [])];
                  return `
                    <article class="drift-stream__entry jm-stack jm-stack--tight">
                      <div class="jm-cluster">
                        <h2>${escapeHtml(formatDayHeading(entry.date))}</h2>
                        ${entry.photo ? `<span class="jm-tag">Photo ${escapeHtml(entry.photo.capturedAt)}</span>` : ''}
                      </div>

                      ${entry.note ? `<blockquote class="drift-quote">${escapeHtml(entry.note)}</blockquote>` : ''}

                      ${
                        tags.length > 0
                          ? `<div class="jm-cluster">
                               ${tags.map((t) => `<span class="jm-tag">${escapeHtml(t)}</span>`).join('')}
                             </div>`
                          : ''
                      }

                      ${
                        entry.photo
                          ? `<div>
                               <button type="button" class="drift-photo-thumb-btn" data-past-photo="${entry.date}" aria-label="Open photo from ${escapeHtml(formatDayHeading(entry.date))}">
                                 <img class="drift-photo-thumb drift-photo-thumb--compact" src="${entry.photo.dataUrl}" alt="${escapeHtml(entry.photo.caption || 'Daily photo')}">
                               </button>
                             </div>`
                          : ''
                      }

                      <div>
                        <button type="button" class="jm-button jm-button--secondary" data-open-entry="${entry.date}">
                          Open page
                        </button>
                      </div>
                    </article>
                  `;
                })
                .join('')
        }
      </div>
    </div>
  `;

  const searchInput = container.querySelector<HTMLInputElement>('#past-search');
  searchInput?.addEventListener('input', () => {
    activeFilterQuery = searchInput.value;
    const pos = searchInput.selectionStart;
    renderPastDaysView(container, store, { openPhotoLightbox });
    const nextInput = container.querySelector<HTMLInputElement>('#past-search');
    if (nextInput) {
      nextInput.focus();
      if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
    }
  });

  container.querySelectorAll<HTMLButtonElement>('[data-filter-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilterTag = btn.getAttribute('data-filter-tag') || '';
      renderPastDaysView(container, store, { openPhotoLightbox });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-open-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const date = btn.getAttribute('data-open-entry');
      if (!date) return;
      store.setActiveDate(date);
      store.setView('today');
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-past-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const date = btn.getAttribute('data-past-photo');
      if (!date) return;
      const entry = store.getDay(date);
      if (entry?.photo) {
        openPhotoLightbox(entry);
      }
    });
  });
}
