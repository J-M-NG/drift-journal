import { useEffect, useRef } from 'preact/hooks';
import { TODAY_DATE } from '../data/sample-days';
import { buildMonthGrid, formatDayHeading, formatMonthTitle, shiftDay, shiftMonth } from '../utils/dates';
import type { AppState, DriftStore } from '../types';

interface CalendarDrawerProps {
  open: boolean;
  state: AppState;
  store: DriftStore;
  onClose: () => void;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function CalendarDrawer({ open, state, store, onClose }: CalendarDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const cells = buildMonthGrid(state.calendarMonth);
  const loggedDates = new Set(
    state.days.filter((d) => d.savedAt || d.mood || d.note || d.photo).map((d) => d.date)
  );
  const selectedDay = store.getDay(state.activeDate);

  function handleDayKeyDown(e: KeyboardEvent, date: string) {
    let delta = 0;
    if (e.key === 'ArrowRight') delta = 1;
    else if (e.key === 'ArrowLeft') delta = -1;
    else if (e.key === 'ArrowDown') delta = 7;
    else if (e.key === 'ArrowUp') delta = -7;
    if (delta === 0) return;
    e.preventDefault();
    const nextDate = shiftDay(date, delta);
    store.setActiveDate(nextDate);
    requestAnimationFrame(() => {
      const target = dialogRef.current?.querySelector<HTMLButtonElement>(`[data-cal-date="${nextDate}"]`);
      target?.focus();
    });
  }

  return (
    <dialog
      ref={dialogRef}
      class="jm-dialog"
      id="calendar-dialog"
      aria-labelledby="calendar-dialog-title"
      onClose={onClose}
    >
      <div class="jm-dialog__header">
        <h2 class="jm-dialog__title" id="calendar-dialog-title">Month calendar</h2>
        <button type="button" class="jm-dialog__close" onClick={onClose}>
          Close
        </button>
      </div>

      <div class="jm-dialog__body">
        <div class="jm-calendar">
          <div class="jm-calendar__header">
            <h3 class="jm-calendar__title">{formatMonthTitle(state.calendarMonth)}</h3>
            <div class="jm-calendar__nav">
              <button
                type="button"
                class="jm-button jm-button--ghost drift-icon-btn"
                aria-label="Previous month"
                onClick={() => store.setCalendarMonth(shiftMonth(state.calendarMonth, -1))}
              >
                &larr;
              </button>
              <button
                type="button"
                class="jm-button jm-button--ghost"
                onClick={() => {
                  store.setCalendarMonth(TODAY_DATE.slice(0, 7));
                  store.setActiveDate(TODAY_DATE);
                }}
              >
                Today
              </button>
              <button
                type="button"
                class="jm-button jm-button--ghost drift-icon-btn"
                aria-label="Next month"
                onClick={() => store.setCalendarMonth(shiftMonth(state.calendarMonth, 1))}
              >
                &rarr;
              </button>
            </div>
          </div>

          <div class="jm-calendar__weekdays" aria-hidden="true">
            {WEEKDAY_HEADERS.map((label) => (
              <span key={label} class="jm-calendar__weekday">{label}</span>
            ))}
          </div>

          <div class="jm-calendar__grid" role="grid" aria-label={formatMonthTitle(state.calendarMonth)}>
            {cells.map((cell) => {
              const isLogged = loggedDates.has(cell.date);
              const isToday = cell.date === TODAY_DATE;
              const isSelected = cell.date === state.activeDate;
              const classes = [
                'jm-calendar__day',
                !cell.inMonth ? 'jm-calendar__day--outside' : '',
                isLogged ? 'jm-calendar__day--logged' : '',
                isToday ? 'jm-calendar__day--today' : '',
                isSelected ? 'jm-calendar__day--selected' : ''
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={cell.date}
                  type="button"
                  class={classes}
                  data-cal-date={cell.date}
                  aria-label={`${formatDayHeading(cell.date)}${isLogged ? ', logged' : ''}`}
                  aria-pressed={isSelected ? 'true' : 'false'}
                  onKeyDown={(e) => handleDayKeyDown(e, cell.date)}
                  onClick={() => {
                    store.setActiveDate(cell.date);
                    store.setView('today');
                    store.setPageMode(isLogged ? 'read' : 'edit');
                    onClose();
                  }}
                >
                  <span>{cell.dayNumber}</span>
                  {isLogged && <span class="jm-calendar__dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div class="jm-calendar__preview jm-stack jm-stack--tight">
            <p class="jm-secondary-text">
              <strong>{formatDayHeading(state.activeDate)}</strong>
              {selectedDay?.mood ? ` (${selectedDay.mood})` : ''}
            </p>
            <p class="jm-secondary-text">
              {selectedDay?.note?.trim()
                ? selectedDay.note.trim()
                : selectedDay?.daySnapshot || 'No entry logged for this day yet.'}
            </p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
