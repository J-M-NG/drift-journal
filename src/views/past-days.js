import { escapeHtml, formatDayHeading } from '../utils/dates.js';

export function renderPastDaysView(container, store, { openPhotoLightbox }) {
  const state = store.getState();
  const entries = [...state.days]
    .filter((d) => d.savedAt || d.mood || d.note || d.photo)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (entries.length === 0) {
    container.innerHTML = `
      <div class="jm-stack">
        <h1>Past days</h1>
        <div class="jm-panel jm-empty">
          <p class="jm-empty__title">No saved days yet</p>
          <p class="jm-secondary-text">Save a check-in from Today to see your stream here.</p>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="jm-stack jm-stack--loose drift-notebook">
      <header class="jm-stack jm-stack--tight">
        <h1>Past days</h1>
        <p class="jm-secondary-text">
          ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} in reverse chronological order.
        </p>
      </header>

      <div class="drift-stream" data-review-id="past-days-stream" data-review-label="Past days stream">
        ${entries
          .map((entry) => {
            const tags = [
              ...(entry.mood ? [entry.mood] : []),
              ...(entry.eveningTags || [])
            ];

            return `
              <article class="drift-stream__entry jm-stack jm-stack--tight">
                <div class="jm-cluster">
                  <h2>${escapeHtml(formatDayHeading(entry.date))}</h2>
                  ${entry.mood ? `<span class="jm-tag jm-tag--success">${escapeHtml(entry.mood)}</span>` : ''}
                  ${entry.photo ? `<span class="jm-tag jm-tag--info">Photo ${escapeHtml(entry.photo.capturedAt)}</span>` : ''}
                </div>

                <p class="jm-secondary-text">${escapeHtml(entry.daySnapshot)}</p>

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
                    Edit this day
                  </button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-open-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const date = btn.getAttribute('data-open-entry');
      store.setActiveDate(date);
      store.setView('today');
    });
  });

  container.querySelectorAll('[data-past-photo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const date = btn.getAttribute('data-past-photo');
      const entry = store.getDay(date);
      if (entry?.photo) {
        openPhotoLightbox(entry);
      }
    });
  });
}
