/**
 * Hash-based SPA Router (100% compatible with GitHub Pages, file servers, & deep links).
 */

const listeners = new Set();

export function parseRoute(hashStr = window.location.hash) {
  const raw = (hashStr || '#/').replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : '/' + pathPart;
  const params = new URLSearchParams(queryPart || '');
  const segments = path.split('/').filter(Boolean);
  return { path, segments, params };
}

export function navigate(to, { replace = false } = {}) {
  const normalized = to.startsWith('#') ? to : '#' + (to.startsWith('/') ? to : '/' + to);
  if (window.location.hash === normalized) {
    notify();
    return;
  }
  if (replace) {
    window.history.replaceState(null, '', normalized);
    notify();
  } else {
    window.location.hash = normalized;
  }
}

export function onRouteChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  const route = parseRoute();
  listeners.forEach((fn) => fn(route));
}

window.addEventListener('hashchange', notify);
