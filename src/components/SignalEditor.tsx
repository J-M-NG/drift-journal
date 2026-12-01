import { useState } from 'preact/hooks';
import { generatePromptsForSignals } from '../services/prompts';
import { normaliseSignals } from '../services/signals';
import type { DriftStore, JournalEntry } from '../types';

interface SignalEditorProps {
  day: JournalEntry;
  store: DriftStore;
  isGenerating: boolean;
}

export function SignalEditor({ day, store, isGenerating }: SignalEditorProps) {
  const s = day.signals;
  const [meetingsCount, setMeetingsCount] = useState(String(s.google.meetingsCount));
  const [meetingHours, setMeetingHours] = useState(String(s.google.meetingHours));
  const [bookings, setBookings] = useState(s.google.bookings.join(', '));
  const [topVibe, setTopVibe] = useState(s.spotify.topVibe);
  const [sleepHours, setSleepHours] = useState(String(s.health.sleepHours));
  const [workout, setWorkout] = useState(s.health.workout);
  const [steps, setSteps] = useState(String(s.health.steps));

  async function handleSubmit(e: Event) {
    e.preventDefault();
    const updatedSignals = normaliseSignals(
      {
        date: day.date,
        google: {
          ...s.google,
          meetingsCount: Number(meetingsCount) || 0,
          meetingHours: Number(meetingHours) || 0,
          bookings: bookings
            .split(',')
            .map((b) => b.trim())
            .filter(Boolean)
        },
        spotify: {
          ...s.spotify,
          topVibe: topVibe.trim()
        },
        health: {
          sleepHours: Number(sleepHours) || 0,
          workout: workout.trim(),
          steps: Number(steps) || 0
        }
      },
      day.date
    );

    store.updateDay(day.date, { signals: updatedSignals });
    store.setGeneratingPrompts(true);
    try {
      const state = store.getState();
      const recentContext = [...state.days]
        .filter((d) => d.date !== day.date && (d.savedAt || d.mood || d.note))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 3)
        .map((d) => ({
          date: d.date,
          mood: d.mood,
          eveningTags: d.eveningTags,
          note: d.note
        }));
      const generated = await generatePromptsForSignals(updatedSignals, state.questionPrefs, recentContext);
      store.updateDay(day.date, {
        daySnapshot: generated.daySnapshot,
        prompts: generated.prompts,
        promptSource: generated.source
      });
    } finally {
      store.setGeneratingPrompts(false);
    }
  }

  return (
    <details class="jm-details">
      <summary>Edit today&apos;s signals (Demo Mode)</summary>
      <div class="jm-details__text">
        <form class="jm-stack" onSubmit={handleSubmit}>
          <div class="drift-signal-grid">
            <div class="jm-field">
              <label class="jm-label" for="sig-meetings">Meetings</label>
              <input
                class="jm-input"
                id="sig-meetings"
                type="number"
                min="0"
                max="20"
                value={meetingsCount}
                onInput={(e) => setMeetingsCount((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="jm-field">
              <label class="jm-label" for="sig-meeting-hours">Meeting hours</label>
              <input
                class="jm-input"
                id="sig-meeting-hours"
                type="number"
                step="0.5"
                min="0"
                max="16"
                value={meetingHours}
                onInput={(e) => setMeetingHours((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="jm-field">
              <label class="jm-label" for="sig-sleep">Sleep (hours)</label>
              <input
                class="jm-input"
                id="sig-sleep"
                type="number"
                step="0.1"
                min="0"
                max="16"
                value={sleepHours}
                onInput={(e) => setSleepHours((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="jm-field">
              <label class="jm-label" for="sig-steps">Steps</label>
              <input
                class="jm-input"
                id="sig-steps"
                type="number"
                step="100"
                min="0"
                max="60000"
                value={steps}
                onInput={(e) => setSteps((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="jm-field">
              <label class="jm-label" for="sig-vibe">Spotify vibe</label>
              <input
                class="jm-input"
                id="sig-vibe"
                type="text"
                value={topVibe}
                onInput={(e) => setTopVibe((e.target as HTMLInputElement).value)}
              />
            </div>

            <div class="jm-field">
              <label class="jm-label" for="sig-workout">Workout</label>
              <input
                class="jm-input"
                id="sig-workout"
                type="text"
                value={workout}
                placeholder="e.g. Evening run"
                onInput={(e) => setWorkout((e.target as HTMLInputElement).value)}
              />
            </div>
          </div>

          <div class="jm-field">
            <label class="jm-label" for="sig-bookings">Bookings or plans (comma separated)</label>
            <input
              class="jm-input"
              id="sig-bookings"
              type="text"
              value={bookings}
              placeholder="e.g. Pottery class at 19:00"
              onInput={(e) => setBookings((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="jm-cluster">
            <button type="submit" class="jm-button jm-button--secondary" disabled={isGenerating}>
              {isGenerating ? 'Refreshing prompts...' : 'Refresh check-in prompts'}
            </button>
          </div>
        </form>
      </div>
    </details>
  );
}
