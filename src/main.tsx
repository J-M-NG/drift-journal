import '../static/ui-kit/ui-kit.js';
import { render } from 'preact';
import { App } from './App';
import { createStore } from './state/store';

const store = createStore();
const root = document.getElementById('app');

if (root) {
  render(<App store={store} />, root);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
