import { TODAY_DATE } from '../data/sample-days';
import type { DriftStore, JournalEntry } from '../types';
import { buildMonthGrid, escapeHtml, formatLongDate, formatMonthTitle, shiftMonth } from '../utils/dates';

export function renderCalendarDrawer(container: HTMLElement, store: DriftStore): void {
  const state = store.getState();
  const monthStr = state.calendarMonth || TODAY_DATE.slice(0, 7);
  const cells = buildMonthGrid(monthStr);
  const dayMap = new Map<string, JournalEntry>(state.days.map((d) => [d.date, d]));
  const selectedDay = dayMap.get(state.activeDate) || null;

  container.innerHTML = `
    <div class="jm-calendar" data-calendar-root>
      <div class="jm-calendar__header">
        <h3 class="jm-calendar__title">${escapeHtml(formatMonthTitle(monthStr))}</h3>
        <div class="jm-calendar__nav">
          <button class="jm-button jm-button--secondary" type="button" data-cal-prev aria-label="Previous month">Prev</button>
          <button class="jm-button jm-button--secondary" type="button" data-cal-next aria-label="Next month">Next</button>
        </div>
      </div>

      <div class="jm-calendar__weekdays" aria-hidden="true">
        <span class="jm-calendar__weekday">Mon</span>
        <span class="jm-calendar__weekday">Tue</span>
        <span class="jm-calendar__weekday">Wed</span>
        <span class="jm-calendar__weekday">Thu</span>
        <span class="jm-calendar__weekday">Fri</span>
        <span class="jm-calendar__weekday">Sat</span>
        <span class="jm-calendar__weekday">Sun</span>
      </div>

      <div class="jm-calendar__grid" role="grid" aria-label="${escapeHtml(formatMonthTitle(monthStr))}">
        ${cells
          .map((cell) => {
            const entry = dayMap.get(cell.date);
            const isLogged = Boolean(entry && (entry.savedAt || entry.mood || entry.note));
            const hasPhoto = Boolean(entry && entry.photo);
            const isSelected = cell.date === state.activeDate;
            const isToday = cell.date === TODAY_DATE;

            const classes = [
              'jm-calendar__day',
              !cell.inMonth ? 'jm-calendar__day--outside' : '',
              isLogged ? 'jm-calendar__day--logged' : '',
              isToday ? 'jm-calendar__day--today' : '',
              isSelected ? 'jm-calendar__day--selected' : ''
            ]
              .filter(Boolean)
              .join(' ');

            const labelParts = [formatLongDate(cell.date)];
            if (isToday) labelParts.push('today');
            if (isLogged) labelParts.push('logged');
            if (hasPhoto) labelParts.push('has photo');

            return `
              <button
                type="button"
                class="${classes}"
                data-cal-date="${cell.date}"
                aria-label="${escapeHtml(labelParts.join(', '))}"
                aria-pressed="${isSelected ? 'true' : 'false'}"
              >
                <span>${cell.dayNumber}</span>
                ${hasPhoto ? '<span class="jm-calendar__dot" aria-hidden="true"></span>' : ''}
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="jm-calendar__preview jm-stack jm-stack--tight">
        ${renderPreview(state.activeDate, selectedDay)}
      </div>
    </div>
  `;

  container.querySelector<HTMLButtonElement>('[data-cal-prev]')?.addEventListener('click', () => {
    store.setCalendarMonth(shiftMonth(monthStr, -1));
  });

  container.querySelector<HTMLButtonElement>('[data-cal-next]')?.addEventListener('click', () => {
    store.setCalendarMonth(shiftMonth(monthStr, 1));
  });

  const dayButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-cal-date]'));
  dayButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const date = btn.getAttribute('data-cal-date');
      if (date) {
        store.setActiveDate(date);
      }
    });

    btn.addEventListener('keydown', (event: KeyboardEvent) => {
      let nextIdx = -1;
      if (event.key === 'ArrowRight') nextIdx = idx + 1;
      if (event.key === 'ArrowLeft') nextIdx = idx - 1;
      if (event.key === 'ArrowDown') nextIdx = idx + 7;
      if (event.key === 'ArrowUp') nextIdx = idx - 7;
      if (nextIdx >= 0 && nextIdx < dayButtons.length) {
        event.preventDefault();
        dayButtons[nextIdx].focus();
      }
    });
  });

  container.querySelector<HTMLButtonElement>('[data-cal-open-day]')?.addEventListener('click', () => {
    store.setView('today');
    const dialog = document.getElementById('calendar-dialog');
    if (dialog instanceof HTMLDialogElement) {
      dialog.close();
    }
  });
}

function renderPreview(date: string, entry: JournalEntry | null): string {
  const formatted = formatLongDate(date);
  if (!entry || (!entry.savedAt && !entry.mood && !entry.note && !entry.photo)) {
    return `
      <p class="jm-secondary-text"><strong>${escapeHtml(formatted)}</strong>: nothing logged yet.</p>
      <div>
        <button class="jm-button jm-button--secondary" type="button" data-cal-open-day>Open this day</button>
      </div>
    `;
  }

  const moodTag = entry.mood ? `<span class="jm-tag jm-tag--success">${escapeHtml(entry.mood)}</span>` : '';
  const photoTag = entry.photo ? `<span class="jm-tag jm-tag--info">Photo ${escapeHtml(entry.photo.capturedAt)}</span>` : '';

  return `
    <div class="jm-cluster">
      <strong>${escapeHtml(formatted)}</strong>
      ${moodTag}
      ${photoTag}
    </div>
    <p class="jm-secondary-text">${escapeHtml(entry.note || entry.daySnapshot)}</p>
    <div>
      <button class="jm-button jm-button--secondary" type="button" data-cal-open-day>Open this day</button>
    </div>
  `;
}
