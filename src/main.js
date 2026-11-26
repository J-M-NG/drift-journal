import '../static/ui-kit/ui-kit.js';
import { createStore } from './state/store.js';
import { renderCalendarDrawer } from './components/calendar-drawer.js';
import { renderTodayView } from './views/today.js';
import { renderPastDaysView } from './views/past-days.js';
import { renderLookingBackView } from './views/looking-back.js';
import { escapeHtml, formatDayHeading } from './utils/dates.js';

const store = createStore();
const appRoot = document.getElementById('app-root');
const calendarBody = document.getElementById('calendar-dialog-body');
const photoLightbox = document.getElementById('photo-lightbox');
const photoLightboxTitle = document.getElementById('photo-lightbox-title');
const photoLightboxBody = document.getElementById('photo-lightbox-body');
const themeToggle = document.getElementById('theme-toggle');

function openPhotoLightbox(day) {
  if (!day?.photo || !photoLightbox) return;
  photoLightboxTitle.textContent = formatDayHeading(day.date);
  photoLightboxBody.innerHTML = `
    <img class="drift-photo-lightbox-img" src="${day.photo.dataUrl}" alt="${escapeHtml(day.photo.caption || 'Daily photo moment')}">
    <p class="jm-secondary-text">
      Captured at ${escapeHtml(day.photo.capturedAt)}${day.photo.caption ? `: ${escapeHtml(day.photo.caption)}` : ''}
    </p>
  `;
  photoLightbox.showModal();
}

function updateNav(activeView) {
  document.querySelectorAll('[data-nav-view]').forEach((link) => {
    const target = link.getAttribute('data-nav-view');
    if (link.tagName === 'A' && link.closest('.jm-header__nav')) {
      if (target === activeView) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  });
}

function render() {
  const state = store.getState();
  updateNav(state.view);

  if (calendarBody) {
    renderCalendarDrawer(calendarBody, store);
  }

  if (!appRoot) return;
  if (state.view === 'past-days') {
    renderPastDaysView(appRoot, store, { openPhotoLightbox });
  } else if (state.view === 'looking-back') {
    renderLookingBackView(appRoot, store);
  } else {
    renderTodayView(appRoot, store, { openPhotoLightbox });
  }
}

document.querySelectorAll('[data-nav-view]').forEach((el) => {
  el.addEventListener('click', (event) => {
    event.preventDefault();
    const view = el.getAttribute('data-nav-view');
    if (view) {
      store.setView(view);
    }
  });
});

if (themeToggle) {
  const savedTheme = window.localStorage.getItem('drift.theme');
  if (savedTheme === 'dark' || savedTheme === 'light') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  const syncThemeButton = () => {
    const isDark =
      document.documentElement.getAttribute('data-theme') === 'dark' ||
      (!document.documentElement.getAttribute('data-theme') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    themeToggle.textContent = isDark ? 'Light theme' : 'Dark theme';
    themeToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
  };

  syncThemeButton();
  themeToggle.addEventListener('click', () => {
    const currentlyDark = themeToggle.getAttribute('aria-pressed') === 'true';
    const next = currentlyDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    window.localStorage.setItem('drift.theme', next);
    syncThemeButton();
  });
}

store.subscribe(render);
render();
