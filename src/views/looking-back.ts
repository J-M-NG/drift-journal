import { buildWeeklyDigestMarkdown, computePersonalInsights } from '../services/insights';
import { downloadMarkdown } from '../services/export';
import type { DriftStore } from '../types';
import { escapeHtml } from '../utils/dates';

export function renderLookingBackView(container: HTMLElement, store: DriftStore): void {
  const state = store.getState();
  const logged = state.days.filter((d) => d.savedAt || d.mood || d.note);
  const withPhotos = state.days.filter((d) => Boolean(d.photo));
  const insights = computePersonalInsights(state.days);

  const avgSleep =
    state.days.length > 0
      ? (state.days.reduce((sum, d) => sum + (Number(d.signals?.health?.sleepHours) || 0), 0) / state.days.length).toFixed(1)
      : '0.0';

  const avgSteps =
    state.days.length > 0
      ? Math.round(state.days.reduce((sum, d) => sum + (Number(d.signals?.health?.steps) || 0), 0) / state.days.length)
      : 0;

  const tagCounts = new Map<string, number>();
  for (const day of logged) {
    for (const tag of day.eveningTags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const sortedTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxTagCount = sortedTags[0]?.[1] || 1;

  const moodCounts = new Map<string, number>();
  for (const day of logged) {
    if (day.mood) {
      moodCounts.set(day.mood, (moodCounts.get(day.mood) || 0) + 1);
    }
  }
  const sortedMoods = [...moodCounts.entries()].sort((a, b) => b[1] - a[1]);
  const maxMoodCount = sortedMoods[0]?.[1] || 1;

  container.innerHTML = `
    <div class="jm-stack jm-stack--loose drift-notebook">
      <header class="jm-stack jm-stack--tight">
        <h1>Looking back</h1>
        <p class="jm-secondary-text">A calm snapshot across your recorded days, with no streaks or scores.</p>
      </header>

      <dl class="jm-figures" data-review-id="looking-back-figures" data-review-label="Looking back summary figures">
        <div>
          <dt>Days logged</dt>
          <dd class="jm-num">${logged.length}<span class="jm-figures__note">of ${state.days.length} recorded</span></dd>
        </div>
        <div>
          <dt>Photo moments</dt>
          <dd class="jm-num">${withPhotos.length}<span class="jm-figures__note">strictly private</span></dd>
        </div>
        <div>
          <dt>Average sleep</dt>
          <dd class="jm-num">${avgSleep}h<span class="jm-figures__note">from health signal</span></dd>
        </div>
        <div>
          <dt>Average steps</dt>
          <dd class="jm-num">${avgSteps.toLocaleString('en-GB')}<span class="jm-figures__note">daily mean</span></dd>
        </div>
      </dl>

      <section class="jm-stack jm-stack--tight" aria-label="Quiet patterns">
        <h2>Patterns</h2>
        <ul class="drift-patterns-list">
          ${insights.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
        </ul>
      </section>

      <figure class="jm-chart" data-review-id="looking-back-energy" data-review-label="Energy check-ins chart">
        <figcaption class="jm-chart__title">Energy check-ins</figcaption>
        <p class="jm-chart__note">Count of logged days by word</p>
        ${
          sortedMoods.length > 0
            ? `<ul class="jm-bars">
                 ${sortedMoods
                   .map(([mood, count]) => {
                     const pct = Math.round((count / maxMoodCount) * 100);
                     return `
                       <li style="--jm-bar: ${pct}%">
                         <span>${escapeHtml(mood)}</span>
                         <span class="jm-bars__track"><span class="jm-bars__fill"></span></span>
                         <span class="jm-bars__value jm-num">${count}</span>
                       </li>
                     `;
                   })
                   .join('')}
               </ul>`
            : '<p class="jm-secondary-text">No energy check-ins recorded yet.</p>'
        }
      </figure>

      <figure class="jm-chart">
        <figcaption class="jm-chart__title">Evening tags</figcaption>
        <p class="jm-chart__note">Most frequent tags across logged days</p>
        ${
          sortedTags.length > 0
            ? `<ul class="jm-bars">
                 ${sortedTags
                   .map(([tag, count]) => {
                     const pct = Math.round((count / maxTagCount) * 100);
                     return `
                       <li style="--jm-bar: ${pct}%">
                         <span>${escapeHtml(tag)}</span>
                         <span class="jm-bars__track"><span class="jm-bars__fill"></span></span>
                         <span class="jm-bars__value jm-num">${count}</span>
                       </li>
                     `;
                   })
                   .join('')}
               </ul>`
            : '<p class="jm-secondary-text">No evening tags recorded yet.</p>'
        }
      </figure>

      <section class="jm-stack jm-stack--tight" aria-label="Weekly digest">
        <h2>Weekly digest</h2>
        <p class="jm-secondary-text">Download a single Monday-to-Sunday summary note for Obsidian or your archive.</p>
        <div>
          <button type="button" class="jm-button jm-button--secondary" data-export-weekly>Export weekly digest (.md)</button>
        </div>
      </section>
    </div>
  `;

  container.querySelector<HTMLButtonElement>('[data-export-weekly]')?.addEventListener('click', () => {
    const md = buildWeeklyDigestMarkdown(state.days);
    downloadMarkdown('drift-weekly-digest.md', md);
  });
}
