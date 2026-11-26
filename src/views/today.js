import { DEMO_SNAP_IMAGES, EVENING_TAG_OPTIONS, TODAY_DATE } from '../data/sample-days.js';
import { bindSignalEditor, renderSignalEditor } from '../components/signal-editor.js';
import { formatCurrentTime24h, generateRandomPingTime, readAndResizeImage } from '../services/photo-ping.js';
import { listSignalBullets } from '../services/signals.js';
import { escapeHtml, formatDayHeading } from '../utils/dates.js';

export function renderTodayView(container, store, { openPhotoLightbox }) {
  const state = store.getState();
  const day = store.ensureDay(state.activeDate);
  const isToday = day.date === TODAY_DATE;
  const statusWord = day.savedAt ? 'Saved' : 'Draft';
  const statusClass = day.savedAt ? 'jm-tag--success' : 'jm-tag--info';
  const modeLabel = state.storageMode === 'supabase' ? 'Cloud synced' : 'Demo mode';
  const signalBullets = listSignalBullets(day.signals);

  container.innerHTML = `
    <div class="jm-stack jm-stack--loose drift-notebook">
      ${
        state.statusBanner
          ? `<div class="jm-banner jm-banner--${escapeHtml(state.statusBanner.variant || 'info')}" role="alert">
               <p class="jm-banner__title">${escapeHtml(state.statusBanner.title)}</p>
               <p>${escapeHtml(state.statusBanner.body)}</p>
             </div>`
          : ''
      }

      <header class="jm-stack jm-stack--tight drift-day-header" data-review-id="day-header" data-review-label="Day header & reflection lead">
        <div class="jm-cluster">
          <span class="jm-tag ${statusClass}">${statusWord}</span>
          <span class="jm-tag">${escapeHtml(modeLabel)}</span>
          ${isToday ? '<span class="jm-secondary-text">Today</span>' : ''}
        </div>
        <h1>${escapeHtml(formatDayHeading(day.date))}</h1>
        <p class="drift-snapshot">${escapeHtml(day.daySnapshot)}</p>
        ${
          signalBullets.length > 0
            ? `<ul class="drift-signal-bullets">
                 ${signalBullets.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
               </ul>`
            : ''
        }
      </header>

      ${renderSignalEditor(day, store, state.isGeneratingPrompts)}

      <section class="jm-stack jm-stack--loose drift-prompts" aria-label="Tap check-in">
        ${(day.prompts || [])
          .map((prompt) => {
            const selected = Array.isArray(day.answers?.[prompt.id]) ? day.answers[prompt.id] : [];
            const allOptions = [...new Set([...(prompt.options || []), ...selected])];
            return `
              <fieldset class="jm-fieldset" data-review-id="prompt-${escapeHtml(prompt.id)}" data-review-label="Tap prompt: ${escapeHtml(prompt.id)}">
                <legend class="jm-label jm-label--large">${escapeHtml(prompt.question)}</legend>
                <div class="jm-chip-group" role="group" aria-label="${escapeHtml(prompt.question)}">
                  ${allOptions
                    .map((option) => {
                      const pressed = selected.includes(option);
                      return `
                        <button
                          type="button"
                          class="jm-chip"
                          data-prompt-id="${escapeHtml(prompt.id)}"
                          data-prompt-mode="${escapeHtml(prompt.mode || 'single')}"
                          data-option="${escapeHtml(option)}"
                          aria-pressed="${pressed ? 'true' : 'false'}"
                        >${escapeHtml(option)}</button>
                      `;
                    })
                    .join('')}
                  <button
                    type="button"
                    class="jm-chip"
                    data-custom-trigger="${escapeHtml(prompt.id)}"
                    data-custom-mode="${escapeHtml(prompt.mode || 'single')}"
                  >+ Custom</button>
                </div>
              </fieldset>
            `;
          })
          .join('')}

        <fieldset class="jm-fieldset" data-review-id="evening-tags" data-review-label="Evening tags">
          <legend class="jm-label jm-label--large">Evening tags</legend>
          <div class="jm-chip-group" role="group" aria-label="Evening tags">
            ${EVENING_TAG_OPTIONS.map((tag) => {
              const pressed = (day.eveningTags || []).includes(tag);
              return `
                <button
                  type="button"
                  class="jm-chip"
                  data-evening-tag="${escapeHtml(tag)}"
                  aria-pressed="${pressed ? 'true' : 'false'}"
                >${escapeHtml(tag)}</button>
              `;
            }).join('')}
          </div>
        </fieldset>

        <div class="jm-field" data-review-id="ruled-note" data-review-label="Ruled-line note">
          <label class="jm-label jm-label--large" for="drift-note">One line for yourself</label>
          <textarea
            class="jm-textarea drift-ruled-note"
            id="drift-note"
            rows="3"
            placeholder="A single line, or leave it quiet..."
          >${escapeHtml(day.note || '')}</textarea>
        </div>
      </section>

      <section class="drift-photo-frame jm-stack" aria-labelledby="photo-moment-heading" data-review-id="photo-moment" data-review-label="Private photo moment">
        <div class="jm-cluster">
          <h2 id="photo-moment-heading">Private daily photo moment</h2>
          <span class="jm-tag jm-tag--info">Ping at ${escapeHtml(day.pingTime || '15:42')}</span>
        </div>
        <p class="jm-secondary-text">
          One quiet snapshot from your day, kept strictly private.
        </p>

        ${
          day.photo
            ? `
              <div class="jm-stack jm-stack--tight">
                <button type="button" class="drift-photo-thumb-btn" data-open-lightbox aria-label="Open full-size photo">
                  <img class="drift-photo-thumb" src="${day.photo.dataUrl}" alt="${escapeHtml(day.photo.caption || 'Daily photo moment')}">
                </button>
                <div class="jm-cluster">
                  <span class="jm-secondary-text">Captured at ${escapeHtml(day.photo.capturedAt)}</span>
                  <button type="button" class="jm-button jm-button--secondary" data-remove-photo>Remove photo</button>
                </div>
              </div>
            `
            : `
              <div class="jm-cluster">
                <label class="jm-button jm-button--secondary" for="drift-photo-input">
                  Add photo
                  <input id="drift-photo-input" type="file" accept="image/*" capture="environment" class="jm-visually-hidden">
                </label>
                <button type="button" class="jm-button jm-button--secondary" data-sample-photo>Use sample snap</button>
                <button type="button" class="jm-button jm-button--secondary" data-simulate-ping>Simulate random ping</button>
              </div>
            `
        }
      </section>

      <div class="jm-cluster drift-actions" data-review-id="save-actions" data-review-label="Save & reset actions">
        <button type="button" class="jm-button" data-save-day>Save check-in</button>
        ${
          state.storageMode === 'demo'
            ? '<button type="button" class="jm-button jm-button--secondary" data-reset-demo>Reset demo data</button>'
            : ''
        }
      </div>
    </div>
  `;

  bindSignalEditor(container, day, store);

  container.querySelectorAll('[data-prompt-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const promptId = btn.getAttribute('data-prompt-id');
      const mode = btn.getAttribute('data-prompt-mode');
      const option = btn.getAttribute('data-option');

      store.updateDay(day.date, (current) => {
        const prev = Array.isArray(current.answers?.[promptId]) ? current.answers[promptId] : [];
        let next;
        if (mode === 'multi') {
          next = prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option];
        } else {
          next = prev.includes(option) ? [] : [option];
        }
        const nextMood = promptId === 'energy' ? next[0] || '' : current.mood;
        return {
          ...current,
          mood: nextMood,
          answers: {
            ...current.answers,
            [promptId]: next
          }
        };
      });
    });
  });

  container.querySelectorAll('[data-custom-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const promptId = btn.getAttribute('data-custom-trigger');
      const mode = btn.getAttribute('data-custom-mode') || 'single';
      const group = btn.closest('.jm-chip-group');
      if (!group || group.querySelector('[data-custom-form]')) return;

      const form = document.createElement('form');
      form.className = 'drift-custom-chip-form';
      form.setAttribute('data-custom-form', '');
      form.innerHTML = `
        <input class="jm-input drift-custom-chip-input" type="text" maxlength="40" placeholder="Your word..." aria-label="Custom answer">
        <button type="submit" class="jm-button jm-button--secondary">Add</button>
      `;
      btn.replaceWith(form);
      const input = form.querySelector('input');
      input?.focus();

      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const value = (input?.value || '').trim();
        if (!value) return;
        store.updateDay(day.date, (current) => {
          const prev = Array.isArray(current.answers?.[promptId]) ? current.answers[promptId] : [];
          const next = mode === 'multi' ? (prev.includes(value) ? prev : [...prev, value]) : [value];
          const nextPrompts = (current.prompts || []).map((p) =>
            p.id === promptId && !(p.options || []).includes(value)
              ? { ...p, options: [...(p.options || []), value] }
              : p
          );
          const nextMood = promptId === 'energy' ? value : current.mood;
          return {
            ...current,
            mood: nextMood,
            prompts: nextPrompts,
            answers: {
              ...current.answers,
              [promptId]: next
            }
          };
        });
      });
    });
  });

  container.querySelectorAll('[data-evening-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.getAttribute('data-evening-tag');
      store.updateDay(day.date, (current) => {
        const existing = current.eveningTags || [];
        const nextTags = existing.includes(tag) ? existing.filter((t) => t !== tag) : [...existing, tag];
        return { ...current, eveningTags: nextTags };
      });
    });
  });

  const noteInput = container.querySelector('#drift-note');
  noteInput?.addEventListener('input', () => {
    store.updateDay(day.date, (current) => ({
      ...current,
      note: noteInput.value
    }));
  });

  const photoInput = container.querySelector('#drift-photo-input');
  photoInput?.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndResizeImage(file);
      store.updateDay(day.date, (current) => ({
        ...current,
        photo: {
          dataUrl,
          caption: `Private snap on ${formatDayHeading(day.date)}`,
          capturedAt: formatCurrentTime24h()
        }
      }));
    } catch (err) {
      store.setStatusBanner({
        variant: 'error',
        title: 'Could not load image',
        body: err.message
      });
    }
  });

  container.querySelector('[data-sample-photo]')?.addEventListener('click', () => {
    store.updateDay(day.date, (current) => ({
      ...current,
      photo: {
        dataUrl: DEMO_SNAP_IMAGES.rain,
        caption: 'Sample snap: rain on the window',
        capturedAt: current.pingTime || formatCurrentTime24h()
      }
    }));
  });

  container.querySelector('[data-simulate-ping]')?.addEventListener('click', () => {
    const newPing = generateRandomPingTime();
    store.updateDay(day.date, (current) => ({
      ...current,
      pingTime: newPing
    }));
    store.setStatusBanner({
      variant: 'info',
      title: `Photo ping set to ${newPing}`,
      body: 'In Phase 2 this arrives as a quiet daily notification at a random time.'
    });
  });

  container.querySelector('[data-remove-photo]')?.addEventListener('click', () => {
    store.updateDay(day.date, (current) => ({
      ...current,
      photo: null
    }));
  });

  container.querySelector('[data-open-lightbox]')?.addEventListener('click', () => {
    if (day.photo) {
      openPhotoLightbox(day);
    }
  });

  container.querySelector('[data-save-day]')?.addEventListener('click', () => {
    store.updateDay(
      day.date,
      (current) => ({
        ...current,
        savedAt: new Date().toISOString()
      }),
      { syncRemote: true }
    );
    store.setStatusBanner({
      variant: 'success',
      title: 'Check-in saved',
      body:
        state.storageMode === 'supabase'
          ? `Saved ${formatDayHeading(day.date)} to your Supabase journal.`
          : `Saved ${formatDayHeading(day.date)} in your browser.`
    });
  });

  container.querySelector('[data-reset-demo]')?.addEventListener('click', () => {
    store.resetDemoData();
  });
}
