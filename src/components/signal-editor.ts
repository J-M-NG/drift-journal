import { generatePromptsForSignals } from '../services/prompts';
import { normaliseSignals } from '../services/signals';
import type { DriftStore, JournalEntry } from '../types';
import { escapeHtml } from '../utils/dates';

export function renderSignalEditor(day: JournalEntry, _store: DriftStore, isGenerating: boolean): string {
  const s = normaliseSignals(day.signals, day.date);

  return `
    <details class="jm-details" data-signal-details data-review-id="signal-editor" data-review-label="Passive signal editor">
      <summary>Adjust today's demo signals (Google, Spotify, Health)</summary>
      <div class="jm-details__text jm-stack">
        <p class="jm-secondary-text">
          In Demo Mode you can tweak these passive signals and regenerate the summary and tap prompts.
        </p>
        <form class="jm-stack" data-signal-form>
          <div class="drift-signal-grid">
            <div class="jm-field">
              <label class="jm-label" for="sig-meetings">Google meetings</label>
              <input class="jm-input jm-input--width-4" id="sig-meetings" name="meetingsCount" type="number" min="0" max="20" value="${s.google.meetingsCount}">
            </div>
            <div class="jm-field">
              <label class="jm-label" for="sig-meeting-hours">Meeting hours</label>
              <input class="jm-input jm-input--width-4" id="sig-meeting-hours" name="meetingHours" type="number" min="0" max="16" step="0.5" value="${s.google.meetingHours}">
            </div>
            <div class="jm-field">
              <label class="jm-label" for="sig-sleep">Sleep (hours)</label>
              <input class="jm-input jm-input--width-4" id="sig-sleep" name="sleepHours" type="number" min="0" max="16" step="0.1" value="${s.health.sleepHours}">
            </div>
            <div class="jm-field">
              <label class="jm-label" for="sig-steps">Steps</label>
              <input class="jm-input jm-input--width-10" id="sig-steps" name="steps" type="number" min="0" max="50000" step="100" value="${s.health.steps}">
            </div>
          </div>

          <div class="drift-signal-grid">
            <div class="jm-field">
              <label class="jm-label" for="sig-bookings">Calendar booking or highlight</label>
              <input class="jm-input" id="sig-bookings" name="bookings" type="text" value="${escapeHtml(s.google.bookings.join(', '))}" placeholder="e.g. Pottery class at 19:00">
            </div>
            <div class="jm-field">
              <label class="jm-label" for="sig-workout">Workout</label>
              <input class="jm-input" id="sig-workout" name="workout" type="text" value="${escapeHtml(s.health.workout)}" placeholder="e.g. Lunchtime walk (30 min)">
            </div>
            <div class="jm-field">
              <label class="jm-label" for="sig-minutes">Spotify minutes</label>
              <input class="jm-input jm-input--width-4" id="sig-minutes" name="listeningMinutes" type="number" min="0" max="600" value="${s.spotify.listeningMinutes}">
            </div>
            <div class="jm-field">
              <label class="jm-label" for="sig-vibe">Spotify vibe</label>
              <input class="jm-input jm-input--width-10" id="sig-vibe" name="topVibe" type="text" value="${escapeHtml(s.spotify.topVibe)}" placeholder="e.g. lo-fi, jazz">
            </div>
          </div>

          <div class="jm-cluster">
            <button class="jm-button jm-button--secondary" type="submit" ${isGenerating ? 'disabled' : ''}>
              ${isGenerating ? 'Refreshing prompts...' : 'Regenerate prompts'}
            </button>
          </div>
        </form>
      </div>
    </details>
  `;
}

export function bindSignalEditor(container: HTMLElement, day: JournalEntry, store: DriftStore): void {
  const form = container.querySelector<HTMLFormElement>('[data-signal-form]');
  if (!form) return;

  form.addEventListener('submit', async (event: SubmitEvent) => {
    event.preventDefault();
    const fd = new FormData(form);
    const updatedSignals = normaliseSignals(
      {
        date: day.date,
        google: {
          meetingsCount: Number(fd.get('meetingsCount')),
          meetingHours: Number(fd.get('meetingHours')),
          events: day.signals?.google?.events || [],
          bookings: String(fd.get('bookings') || '')
        },
        spotify: {
          listeningMinutes: Number(fd.get('listeningMinutes')),
          topVibe: String(fd.get('topVibe') || ''),
          artists: day.signals?.spotify?.artists || []
        },
        health: {
          sleepHours: Number(fd.get('sleepHours')),
          workout: String(fd.get('workout') || ''),
          steps: Number(fd.get('steps'))
        }
      },
      day.date
    );

    store.setGeneratingPrompts(true);
    const generated = await generatePromptsForSignals(updatedSignals, store.getState().questionPrefs);
    store.setGeneratingPrompts(false);

    store.updateDay(day.date, (current) => ({
      ...current,
      signals: updatedSignals,
      daySnapshot: generated.daySnapshot,
      prompts: generated.prompts,
      promptSource: generated.source
    }));

    store.setStatusBanner({
      variant: 'success',
      title: 'Prompts updated',
      body:
        generated.source === 'gemini'
          ? 'Generated fresh prompts with Gemini Flash-Lite from your updated signals.'
          : 'Generated fresh prompts using the offline fallback from your updated signals.'
    });
  });
}
