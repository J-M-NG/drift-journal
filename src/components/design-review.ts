import type { AppView, DriftStore } from '../types';
import { escapeHtml } from '../utils/dates';

const REVIEW_STORAGE_KEY = 'drift.review.comments.v1';
const REVIEW_ACTIVE_KEY = 'drift.review.active.v1';

interface ReviewComment {
  id: string;
  view: AppView;
  targetId: string;
  targetLabel: string;
  xPct: number;
  yPct: number;
  text: string;
}

interface DraftTarget {
  targetId: string;
  targetLabel: string;
  xPct: number;
  yPct: number;
  pageX: number;
  pageY: number;
}

export interface DesignReviewController {
  refresh(): void;
}

function isReviewComment(value: unknown): value is ReviewComment {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.view === 'string' &&
    typeof candidate.targetId === 'string' &&
    typeof candidate.targetLabel === 'string' &&
    typeof candidate.xPct === 'number' &&
    typeof candidate.yPct === 'number' &&
    typeof candidate.text === 'string'
  );
}

function loadComments(): ReviewComment[] {
  try {
    const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isReviewComment) : [];
  } catch {
    return [];
  }
}

function saveComments(comments: ReviewComment[]): void {
  try {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(comments));
  } catch {
    // Ignore storage quota errors
  }
}

function loadActiveState(): boolean {
  if (new URLSearchParams(window.location.search).get('review') === '1') return true;
  try {
    return window.localStorage.getItem(REVIEW_ACTIVE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function initDesignReview(store: DriftStore): DesignReviewController {
  const enabled = new URLSearchParams(window.location.search).get('review') === '1';
  if (!enabled) {
    return { refresh: () => {} };
  }

  let active = loadActiveState();
  let comments = loadComments();
  let draftTarget: DraftTarget | null = null;

  const toolbar = document.createElement('aside');
  toolbar.className = 'drift-review-bar';
  toolbar.setAttribute('aria-label', 'Design review controls');
  document.body.appendChild(toolbar);

  const layer = document.createElement('div');
  layer.className = 'drift-review-layer';
  document.body.appendChild(layer);

  function setReviewActive(next: boolean): void {
    active = next;
    try {
      window.localStorage.setItem(REVIEW_ACTIVE_KEY, String(active));
    } catch {
      // Ignore storage errors
    }
    document.body.classList.toggle('drift-review-active', active);
    if (!active) {
      draftTarget = null;
    }
    renderOverlay();
  }

  function addComment(targetId: string, targetLabel: string, xPct: number, yPct: number, text: string): void {
    const view = store.getState().view;
    const item: ReviewComment = {
      id: `c-${Date.now()}`,
      view,
      targetId,
      targetLabel,
      xPct,
      yPct,
      text: text.trim()
    };
    comments = [...comments, item];
    saveComments(comments);
    draftTarget = null;
    renderOverlay();
  }

  function deleteComment(id: string): void {
    comments = comments.filter((c) => c.id !== id);
    saveComments(comments);
    renderOverlay();
  }

  function renderOverlay(): void {
    const view = store.getState().view;
    const viewComments = comments.filter((c) => c.view === view);
    const closedLabel =
      comments.length > 0
        ? `Review UI (${comments.length} ${comments.length === 1 ? 'pin' : 'pins'})`
        : 'Review UI (pins)';

    toolbar.innerHTML = `
      <div class="drift-review-bar__inner">
        <div class="jm-cluster">
          <button
            type="button"
            class="jm-button ${active ? '' : 'jm-button--secondary'}"
            data-review-toggle
            aria-pressed="${active ? 'true' : 'false'}"
          >${active ? 'Exit review mode' : closedLabel}</button>
          ${
            active
              ? `<span class="jm-tag jm-tag--info">${comments.length} ${comments.length === 1 ? 'pin' : 'pins'}</span>
                 <span class="jm-secondary-text">Click any section to drop a comment pin.</span>`
              : ''
          }
        </div>
        ${
          active && comments.length > 0
            ? `<div class="jm-cluster">
                 <button type="button" class="jm-button jm-button--secondary" data-review-copy>Copy all comments</button>
                 <button type="button" class="jm-button jm-button--secondary" data-review-clear>Clear pins</button>
               </div>`
            : ''
        }
      </div>
      ${
        active && comments.length > 0
          ? `<ol class="drift-review-list">
               ${comments
                 .map(
                   (c, idx) => `
                     <li class="drift-review-list__item">
                       <span class="drift-review-pin-badge">${idx + 1}</span>
                       <span><strong>${escapeHtml(c.targetLabel)}</strong> (${escapeHtml(c.view)}): ${escapeHtml(c.text)}</span>
                       <button type="button" class="jm-button jm-button--secondary" data-review-del="${c.id}" aria-label="Delete comment ${idx + 1}">Remove</button>
                     </li>
                   `
                 )
                 .join('')}
             </ol>`
          : ''
      }
    `;

    layer.innerHTML = '';
    if (!active) return;

    // Render existing pins anchored to matching [data-review-id] elements
    viewComments.forEach((c) => {
      const globalIdx = comments.findIndex((item) => item.id === c.id) + 1;
      const el = document.querySelector(`[data-review-id="${c.targetId}"]`);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const top = rect.top + window.scrollY + (rect.height * c.yPct) / 100;
      const left = rect.left + window.scrollX + (rect.width * c.xPct) / 100;

      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'drift-review-pin';
      pin.style.top = `${top}px`;
      pin.style.left = `${left}px`;
      pin.textContent = String(globalIdx);
      pin.title = `${c.targetLabel}: ${c.text}`;
      pin.setAttribute('aria-label', `Pin ${globalIdx} on ${c.targetLabel}: ${c.text}`);
      layer.appendChild(pin);
    });

    // Render draft comment popover if user clicked a section
    if (draftTarget) {
      const currentDraft = draftTarget;
      const box = document.createElement('form');
      box.className = 'drift-review-popover jm-stack jm-stack--tight';
      box.style.top = `${currentDraft.pageY}px`;
      box.style.left = `${Math.min(currentDraft.pageX, window.innerWidth - 300)}px`;
      box.innerHTML = `
        <div class="jm-cluster">
          <span class="jm-tag jm-tag--info">${escapeHtml(currentDraft.targetLabel)}</span>
        </div>
        <textarea class="jm-textarea" rows="2" required placeholder="Leave a design comment on this piece..."></textarea>
        <div class="jm-cluster">
          <button type="submit" class="jm-button">Add pin</button>
          <button type="button" class="jm-button jm-button--secondary" data-draft-cancel>Cancel</button>
        </div>
      `;
      layer.appendChild(box);

      const textarea = box.querySelector<HTMLTextAreaElement>('textarea');
      textarea?.focus();

      box.addEventListener('submit', (e: SubmitEvent) => {
        e.preventDefault();
        if (textarea?.value.trim()) {
          addComment(
            currentDraft.targetId,
            currentDraft.targetLabel,
            currentDraft.xPct,
            currentDraft.yPct,
            textarea.value
          );
        }
      });

      box.querySelector<HTMLButtonElement>('[data-draft-cancel]')?.addEventListener('click', () => {
        draftTarget = null;
        renderOverlay();
      });
    }
  }

  toolbar.addEventListener('click', async (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;

    const toggleBtn = event.target.closest('[data-review-toggle]');
    if (toggleBtn) {
      setReviewActive(!active);
      return;
    }

    const delBtn = event.target.closest('[data-review-del]');
    if (delBtn) {
      const id = delBtn.getAttribute('data-review-del');
      if (id) {
        deleteComment(id);
      }
      return;
    }

    if (event.target.closest('[data-review-clear]')) {
      comments = [];
      saveComments(comments);
      renderOverlay();
      return;
    }

    const copyBtn = event.target.closest<HTMLButtonElement>('[data-review-copy]');
    if (copyBtn) {
      const md = comments
        .map((c, idx) => `${idx + 1}. **[${c.view}] ${c.targetLabel}**: ${c.text}`)
        .join('\n');

      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(md);
          copied = true;
        }
      } catch {
        copied = false;
      }

      if (!copied) {
        try {
          const temp = document.createElement('textarea');
          temp.value = md;
          temp.setAttribute('readonly', '');
          temp.style.position = 'fixed';
          temp.style.opacity = '0';
          document.body.appendChild(temp);
          temp.select();
          copied = document.execCommand('copy');
          document.body.removeChild(temp);
        } catch {
          copied = false;
        }
      }

      if (copied) {
        copyBtn.textContent = 'Copied';
        setTimeout(() => {
          copyBtn.textContent = 'Copy all comments';
        }, 1500);
      } else {
        let box = toolbar.querySelector<HTMLTextAreaElement>('[data-review-export]');
        if (!box) {
          box = document.createElement('textarea');
          box.setAttribute('data-review-export', '');
          box.setAttribute('readonly', '');
          box.className = 'jm-textarea';
          box.rows = Math.min(6, Math.max(2, comments.length));
          toolbar.appendChild(box);
        }
        box.value = md;
        box.focus();
        box.select();
        copyBtn.textContent = 'Select & copy below';
      }
    }
  });

  // Intercept clicks on [data-review-id] when Review Mode is active
  document.addEventListener(
    'click',
    (event: MouseEvent) => {
      if (!active) return;
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('.drift-review-bar, .drift-review-layer')) return;

      const target = event.target.closest('[data-review-id]');
      if (!target) return;

      const targetId = target.getAttribute('data-review-id');
      if (!targetId) return;

      event.preventDefault();
      event.stopPropagation();

      const rect = target.getBoundingClientRect();
      const xPct = Math.max(2, Math.min(95, ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100));
      const yPct = Math.max(2, Math.min(95, ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100));

      draftTarget = {
        targetId,
        targetLabel: target.getAttribute('data-review-label') || targetId,
        xPct: Math.round(xPct),
        yPct: Math.round(yPct),
        pageX: event.pageX,
        pageY: event.pageY
      };
      renderOverlay();
    },
    true
  );

  window.addEventListener('resize', () => {
    if (active) renderOverlay();
  });

  setReviewActive(active);

  return {
    refresh: () => renderOverlay()
  };
}
