import { DEMO_SNAP_IMAGES, EVENING_TAG_OPTIONS, TODAY_DATE } from '../data/sample-days';
import { bindSignalEditor, renderSignalEditor } from '../components/signal-editor';
import { formatCurrentTime24h, generateRandomPingTime, readAndResizeImage } from '../services/photo-ping';
import { listSignalMoments } from '../services/signals';
import { downloadMarkdown, entryToMarkdown } from '../services/export';
import type { DriftStore, JournalEntry, PromptItem, SignalMomentKind } from '../types';
import { escapeHtml, formatDayHeading, shiftDay } from '../utils/dates';

export interface TodayViewOptions {
  openPhotoLightbox: (day: JournalEntry) => void;
}

interface AnsweredPair {
  question: string;
  answer: string;
}

const MOMENT_ICONS: Record<SignalMomentKind, string> = {
  sleep: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`,
  calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`,
  event: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15 9 22 9.5 16.5 14.5 18 22 12 18.2 6 22 7.5 14.5 2 9.5 9 9 12 2"></polygon></svg>`,
  activity: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>`,
  music: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`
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

function renderPromptFieldset(prompt: PromptItem, day: JournalEntry, stepLabel = ''): string {
  const selected = Array.isArray(day.answers?.[prompt.id]) ? day.answers[prompt.id] : [];
  const allOptions = [...new Set([...(prompt.options || []), ...selected])];

  return `
    <fieldset class="jm-fieldset drift-prompt" data-review-id="prompt-${escapeHtml(prompt.id)}" data-review-label="Tap prompt: ${escapeHtml(prompt.id)}">
      ${stepLabel ? `<p class="drift-prompt__eyebrow jm-secondary-text">${escapeHtml(stepLabel)}</p>` : ''}
      <legend class="drift-prompt__question">${escapeHtml(prompt.question)}</legend>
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
}

function renderFinishedPage(day: JournalEntry, isToday: boolean): string {
  const answeredPairs = (day.prompts || [])
    .map((p): AnsweredPair | null => {
      const ans = Array.isArray(day.answers?.[p.id]) ? day.answers[p.id] : [];
      return ans.length > 0 ? { question: p.question, answer: ans.join(', ') } : null;
    })
    .filter((pair): pair is AnsweredPair => pair !== null);

  return `
    <section class="jm-stack jm-stack--loose drift-finished" aria-label="Finished diary page">
      ${
        answeredPairs.length > 0
          ? `<dl class="jm-summary-list jm-summary-list--no-actions">
               ${answeredPairs
                 .map(
                   (pair) => `
                     <div class="jm-summary-list__row">
                       <dt>${escapeHtml(pair.question)}</dt>
                       <dd><strong>${escapeHtml(pair.answer)}</strong></dd>
                     </div>
                   `
                 )
                 .join('')}
             </dl>`
          : '<p class="jm-secondary-text">No check-in taps recorded for this page yet.</p>'
      }

      ${
        day.note && day.note.trim()
          ? `<blockquote class="drift-quote drift-finished__note">${escapeHtml(day.note.trim())}</blockquote>`
          : ''
      }

      ${
        (day.eveningTags || []).length > 0
          ? `<div class="jm-cluster">
               ${day.eveningTags.map((t) => `<span class="jm-tag">${escapeHtml(t)}</span>`).join('')}
             </div>`
          : ''
      }

      ${
        day.photo
          ? `<figure class="drift-photo-print" style="margin: 0;">
               <button type="button" class="drift-photo-thumb-btn" data-open-lightbox aria-label="Open full-size photo">
                 <img class="drift-photo-thumb" src="${day.photo.dataUrl}" alt="${escapeHtml(day.photo.caption || 'Daily photo moment')}">
               </button>
               <figcaption class="drift-photo-caption">${escapeHtml(day.date)} · ${escapeHtml(day.photo.capturedAt)}</figcaption>
             </figure>`
          : ''
      }

      <div class="jm-cluster drift-actions">
        <button type="button" class="jm-button" data-enter-edit>Edit page</button>
        <button type="button" class="jm-button jm-button--secondary" data-export-day>Export .md</button>
        ${
          !isToday
            ? '<button type="button" class="jm-button jm-button--secondary" data-jump-today>Back to today</button>'
            : ''
        }
      </div>
    </section>
  `;
}

export function renderTodayView(
  container: HTMLElement,
  store: DriftStore,
  { openPhotoLightbox }: TodayViewOptions
): void {
  const state = store.getState();
  const day = store.ensureDay(state.activeDate);
  const isToday = day.date === TODAY_DATE;
  const moments = listSignalMoments(day.signals);

  const prompts = day.prompts || [];
  const totalPrompts = prompts.length;
  const answeredCount = prompts.filter((p) => Array.isArray(day.answers?.[p.id]) && day.answers[p.id].length > 0).length;
  const progressPct = totalPrompts > 0 ? Math.round((answeredCount / totalPrompts) * 100) : 0;

  const focusIndex = Math.min(Math.max(0, state.focusIndex || 0), Math.max(0, totalPrompts - 1));
  const activePrompt = prompts[focusIndex];
  const visiblePromptsHtml =
    state.focusMode && activePrompt
      ? `
        ${renderPromptFieldset(activePrompt, day, `Question ${focusIndex + 1} of ${totalPrompts}`)}
        <div class="drift-focus-nav">
          <button
            type="button"
            class="jm-button jm-button--secondary"
            data-focus-prev
            ${focusIndex === 0 ? 'disabled' : ''}
          >Previous</button>
          <button
            type="button"
            class="jm-button jm-button--secondary"
            data-focus-next
            ${focusIndex >= totalPrompts - 1 ? 'disabled' : ''}
          >Next question</button>
        </div>
      `
      : prompts.map((p) => renderPromptFieldset(p, day)).join('');

  const [yearNum, monthNum, dayNum] = day.date.split('-').map(Number);
  const dt = new Date(Date.UTC(yearNum, monthNum - 1, dayNum));
  const weekdayName = dt.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
  const monthYearLabel = dt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const tagCount = (day.eveningTags || []).length;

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

      <header class="drift-masthead" data-review-id="day-header" data-review-label="Day header & moments">
        <div class="drift-masthead__date">
          <span class="drift-masthead__num">${String(dayNum).padStart(2, '0')}</span>
          <div class="drift-masthead__meta">
            <h1 class="drift-masthead__weekday">${escapeHtml(weekdayName)}</h1>
            <p class="drift-masthead__month">${escapeHtml(monthYearLabel)}</p>
          </div>
        </div>
        <div class="drift-masthead__controls">
          <span class="drift-stamp">${escapeHtml(formatSavedStamp(day, isToday))}</span>
          <div class="drift-day-flip">
            <button type="button" class="jm-button jm-button--secondary drift-icon-btn" data-day-prev aria-label="Previous day" title="Previous day">&larr;</button>
            <button type="button" class="jm-button jm-button--secondary drift-icon-btn" data-day-next aria-label="Next day" title="Next day">&rarr;</button>
          </div>
        </div>
      </header>

      ${
        moments.length > 0
          ? `<ul class="drift-moments" aria-label="Today's moments">
               ${moments
                 .map(
                   (m) => `
                     <li class="drift-moment">
                       <span class="drift-moment__icon">${MOMENT_ICONS[m.kind] || MOMENT_ICONS.event}</span>
                       <span>${escapeHtml(m.label)}</span>
                     </li>
                   `
                 )
                 .join('')}
             </ul>`
          : ''
      }

      ${
        state.pageMode === 'read'
          ? renderFinishedPage(day, isToday)
          : `
            <section class="jm-stack jm-stack--loose drift-prompts" aria-label="Tap check-in">
              <div class="drift-ritual-bar">
                <div class="drift-ritual-progress">
                  <span class="jm-secondary-text jm-num">${answeredCount} / ${totalPrompts}</span>
                  <span class="drift-ritual-track" aria-hidden="true">
                    <span class="drift-ritual-fill" style="width: ${progressPct}%"></span>
                  </span>
                </div>
                <button
                  type="button"
                  class="jm-chip"
                  data-toggle-focus
                  aria-pressed="${state.focusMode ? 'true' : 'false'}"
                >${state.focusMode ? 'Show all' : 'Focus mode'}</button>
              </div>

              <div class="drift-prompts__list">
                ${visiblePromptsHtml}
              </div>

              <details class="jm-details" data-review-id="evening-tags" data-review-label="More tags">
                <summary>More tags${tagCount > 0 ? ` (${tagCount} selected)` : ''}</summary>
                <div class="jm-details__text">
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
                </div>
              </details>

              <div class="jm-field" data-review-id="ruled-note" data-review-label="Margin note">
                <div class="drift-note-header">
                  <label class="drift-prompt__question" for="drift-note">Margin note</label>
                  ${
                    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
                      ? '<button type="button" class="jm-button jm-button--secondary" data-dictate-note>Dictate</button>'
                      : ''
                  }
                </div>
                <textarea
                  class="jm-textarea drift-ruled-note"
                  id="drift-note"
                  rows="3"
                  placeholder="One line, or leave it quiet..."
                >${escapeHtml(day.note || '')}</textarea>
              </div>
            </section>

            <section class="drift-photo-frame jm-stack" aria-labelledby="photo-moment-heading" data-review-id="photo-moment" data-review-label="One frame from today">
              <div class="jm-cluster">
                <h2 id="photo-moment-heading">One frame from today</h2>
                <span class="jm-secondary-text jm-num">${escapeHtml(day.pingTime || '15:42')}</span>
              </div>
              <p class="jm-secondary-text">Private. Stays with this page.</p>

              ${
                day.photo
                  ? `
                    <div class="jm-stack jm-stack--tight">
                      <figure class="drift-photo-print" style="margin: 0;">
                        <button type="button" class="drift-photo-thumb-btn" data-open-lightbox aria-label="Open full-size photo">
                          <img class="drift-photo-thumb" src="${day.photo.dataUrl}" alt="${escapeHtml(day.photo.caption || 'Daily photo moment')}">
                        </button>
                        <figcaption class="drift-photo-caption">${escapeHtml(day.date)} · ${escapeHtml(day.photo.capturedAt)}</figcaption>
                      </figure>
                      <div>
                        <button type="button" class="jm-button jm-button--secondary" data-remove-photo>Remove</button>
                      </div>
                    </div>
                  `
                  : `
                    <div class="jm-cluster">
                      <label class="jm-button jm-button--secondary" for="drift-photo-input">
                        Add photo
                        <input id="drift-photo-input" type="file" accept="image/*" capture="environment" class="jm-visually-hidden">
                      </label>
                      <button type="button" class="jm-button jm-button--secondary" data-sample-photo>Sample snap</button>
                      <button type="button" class="jm-button jm-button--secondary" data-simulate-ping>New ping time</button>
                    </div>
                  `
              }
            </section>

            <div class="jm-cluster drift-actions" data-review-id="save-actions" data-review-label="Finish & reset actions">
              <button type="button" class="jm-button" data-finish-page>Finish page</button>
              <button type="button" class="jm-button jm-button--secondary" data-export-day>Export .md</button>
              ${
                state.storageMode === 'demo'
                  ? '<button type="button" class="jm-button jm-button--secondary" data-reset-demo>Reset demo</button>'
                  : ''
              }
            </div>

            ${renderSignalEditor(day, store, state.isGeneratingPrompts)}
          `
      }
    </div>
  `;

  // Day flipping
  container.querySelector<HTMLButtonElement>('[data-day-prev]')?.addEventListener('click', () => {
    store.setActiveDate(shiftDay(day.date, -1));
  });
  container.querySelector<HTMLButtonElement>('[data-day-next]')?.addEventListener('click', () => {
    store.setActiveDate(shiftDay(day.date, 1));
  });

  // Finished page actions
  container.querySelector<HTMLButtonElement>('[data-enter-edit]')?.addEventListener('click', () => {
    store.setPageMode('edit');
  });
  container.querySelector<HTMLButtonElement>('[data-jump-today]')?.addEventListener('click', () => {
    store.setActiveDate(TODAY_DATE);
  });
  container.querySelector<HTMLButtonElement>('[data-export-day]')?.addEventListener('click', () => {
    downloadMarkdown(`${day.date}-drift.md`, entryToMarkdown(day));
  });

  // Lightbox (works in both read & edit mode)
  container.querySelector<HTMLButtonElement>('[data-open-lightbox]')?.addEventListener('click', () => {
    if (day.photo) {
      openPhotoLightbox(day);
    }
  });

  if (state.pageMode === 'read') return;

  bindSignalEditor(container, day, store);

  container.querySelector<HTMLButtonElement>('[data-toggle-focus]')?.addEventListener('click', () => {
    store.toggleFocusMode();
  });

  container.querySelector<HTMLButtonElement>('[data-focus-prev]')?.addEventListener('click', () => {
    store.setFocusIndex(focusIndex - 1);
  });

  container.querySelector<HTMLButtonElement>('[data-focus-next]')?.addEventListener('click', () => {
    store.setFocusIndex(focusIndex + 1);
  });

  container.querySelectorAll<HTMLButtonElement>('[data-prompt-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const promptId = btn.getAttribute('data-prompt-id');
      const mode = btn.getAttribute('data-prompt-mode');
      const option = btn.getAttribute('data-option');
      if (!promptId || option === null) return;

      let shouldAutoAdvance = false;
      store.updateDay(
        day.date,
        (current) => {
          const prev = Array.isArray(current.answers?.[promptId]) ? current.answers[promptId] : [];
          let next: string[];
          if (mode === 'multi') {
            next = prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option];
          } else {
            const deselecting = prev.includes(option);
            next = deselecting ? [] : [option];
            shouldAutoAdvance = !deselecting && state.focusMode && focusIndex < totalPrompts - 1;
          }
          const nextMood = promptId === 'energy' ? next[0] || '' : current.mood;
          return {
            ...current,
            mood: nextMood,
            savedAt: new Date().toISOString(),
            answers: {
              ...current.answers,
              [promptId]: next
            }
          };
        },
        { syncRemote: true }
      );

      if (shouldAutoAdvance) {
        setTimeout(() => {
          store.setFocusIndex(focusIndex + 1);
        }, 220);
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-custom-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const promptId = btn.getAttribute('data-custom-trigger');
      if (!promptId) return;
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
      const input = form.querySelector<HTMLInputElement>('input');
      input?.focus();

      form.addEventListener('submit', (event: SubmitEvent) => {
        event.preventDefault();
        const value = (input?.value || '').trim();
        if (!value) return;
        store.updateDay(
          day.date,
          (current) => {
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
              savedAt: new Date().toISOString(),
              prompts: nextPrompts,
              answers: {
                ...current.answers,
                [promptId]: next
              }
            };
          },
          { syncRemote: true }
        );

        if (mode !== 'multi' && state.focusMode && focusIndex < totalPrompts - 1) {
          setTimeout(() => {
            store.setFocusIndex(focusIndex + 1);
          }, 220);
        }
      });
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-evening-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tag = btn.getAttribute('data-evening-tag');
      if (!tag) return;
      store.updateDay(
        day.date,
        (current) => {
          const existing = current.eveningTags || [];
          const nextTags = existing.includes(tag) ? existing.filter((t) => t !== tag) : [...existing, tag];
          return { ...current, eveningTags: nextTags, savedAt: new Date().toISOString() };
        },
        { syncRemote: true }
      );
    });
  });

  const noteInput = container.querySelector<HTMLTextAreaElement>('#drift-note');
  noteInput?.addEventListener('change', () => {
    store.updateDay(
      day.date,
      (current) => ({
        ...current,
        note: noteInput.value,
        savedAt: new Date().toISOString()
      }),
      { syncRemote: true }
    );
  });

  const dictateBtn = container.querySelector<HTMLButtonElement>('[data-dictate-note]');
  dictateBtn?.addEventListener('click', () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || !noteInput) return;
    const rec = new SpeechRec();
    rec.lang = 'en-GB';
    rec.interimResults = false;
    dictateBtn.textContent = 'Listening...';
    dictateBtn.disabled = true;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        const prefix = noteInput.value.trim() ? `${noteInput.value.trim()} ` : '';
        noteInput.value = `${prefix}${transcript}`;
        store.updateDay(
          day.date,
          (current) => ({ ...current, note: noteInput.value, savedAt: new Date().toISOString() }),
          { syncRemote: true }
        );
      }
    };
    rec.onend = () => {
      dictateBtn.textContent = 'Dictate';
      dictateBtn.disabled = false;
    };
    rec.onerror = () => {
      dictateBtn.textContent = 'Dictate';
      dictateBtn.disabled = false;
    };
    rec.start();
  });

  const photoInput = container.querySelector<HTMLInputElement>('#drift-photo-input');
  photoInput?.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readAndResizeImage(file);
      store.updateDay(
        day.date,
        (current) => ({
          ...current,
          savedAt: new Date().toISOString(),
          photo: {
            dataUrl,
            caption: `Private snap on ${formatDayHeading(day.date)}`,
            capturedAt: formatCurrentTime24h()
          }
        }),
        { syncRemote: true }
      );
    } catch (err: unknown) {
      store.setStatusBanner({
        variant: 'error',
        title: 'Could not load image',
        body: err instanceof Error ? err.message : 'Could not load the selected image.'
      });
    }
  });

  container.querySelector<HTMLButtonElement>('[data-sample-photo]')?.addEventListener('click', () => {
    store.updateDay(
      day.date,
      (current) => ({
        ...current,
        savedAt: new Date().toISOString(),
        photo: {
          dataUrl: DEMO_SNAP_IMAGES.rain,
          caption: 'Sample snap: rain on the window',
          capturedAt: current.pingTime || formatCurrentTime24h()
        }
      }),
      { syncRemote: true }
    );
  });

  container.querySelector<HTMLButtonElement>('[data-simulate-ping]')?.addEventListener('click', () => {
    const newPing = generateRandomPingTime();
    store.updateDay(day.date, (current) => ({
      ...current,
      pingTime: newPing
    }));
  });

  container.querySelector<HTMLButtonElement>('[data-remove-photo]')?.addEventListener('click', () => {
    store.updateDay(
      day.date,
      (current) => ({
        ...current,
        photo: null,
        savedAt: new Date().toISOString()
      }),
      { syncRemote: true }
    );
  });

  container.querySelector<HTMLButtonElement>('[data-finish-page]')?.addEventListener('click', () => {
    store.updateDay(
      day.date,
      (current) => ({
        ...current,
        note: noteInput ? noteInput.value : current.note,
        savedAt: new Date().toISOString()
      }),
      { syncRemote: true }
    );
    store.setPageMode('read');
  });

  container.querySelector<HTMLButtonElement>('[data-reset-demo]')?.addEventListener('click', () => {
    store.resetDemoData();
  });
}
