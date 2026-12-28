/**
 * OpenReps navigation — four big labelled destinations, same everywhere:
 * Home · Learn · Review · More.
 * Advanced tools live behind "More" (see views/more.js) so a first-time
 * or young user only ever has to choose between four plain words.
 * PC: top bar. Mobile: fixed bottom bar (thumb zone). No hamburger,
 * no icon-only buttons, no rating/streak/profile utilities in the bar.
 */

import { getAllCourses } from '../data/courses.js?v=20261229-landing2';
import { getTotalDueCount, getSettings, updateSettings } from '../core/storage.js?v=20261229-landing2';

const MORE_ROUTES = new Set([
  'more',
  'tree',
  'analysis',
  'endgames',
  'openings',
  'opening-review',
  'course-creator',
  'leaderboards',
  'insights',
  'games',
  'player',
  'report',
  'blunder-puzzles',
  'settings',
]);

const NAV_ITEMS = [
  {
    id: 'home',
    label: 'Home',
    href: '#/',
    match: (seg) => !seg[0],
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z"/></svg>`,
  },
  {
    id: 'learn',
    label: 'Learn',
    href: '#/learn',
    match: (seg) => seg[0] === 'learn' || seg[0] === 'opening',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
  },
  {
    id: 'review',
    label: 'Review',
    href: '#/review',
    match: (seg) => seg[0] === 'review',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
  },
  {
    id: 'more',
    label: 'More',
    href: '#/more',
    match: (seg) => MORE_ROUTES.has(seg[0]),
    icon: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>`,
  },
];

const LOGO_SVG = `
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <rect x="6" y="6" width="26" height="26" fill="#1e4d38"/>
    <rect x="32" y="32" width="26" height="26" fill="#1e4d38"/>
    <rect x="32" y="6" width="26" height="26" fill="#ece3cb"/>
    <rect x="6" y="32" width="26" height="26" fill="#ece3cb"/>
    <text x="32" y="46" font-family="Georgia, serif" font-size="36" text-anchor="middle" fill="#1a1d16">&#9822;</text>
  </svg>
`;

function getSegments(activeRoute) {
  if (!activeRoute) return [];
  if (Array.isArray(activeRoute.segments)) return activeRoute.segments;
  if (typeof activeRoute === 'string') {
    return activeRoute.replace(/^#?\/?/, '').split('?')[0].split('/').filter(Boolean);
  }
  return [];
}

export function renderNavbar(containerEl, activeRoute) {
  if (!containerEl) return;
  const segments = getSegments(activeRoute);
  const dueCount = getTotalDueCount(getAllCourses());

  containerEl.innerHTML = `
    <nav class="navbar" aria-label="Main">
      <div class="navbar-inner">
        <a class="nav-brand" href="#/" aria-label="OpenReps home">
          <span class="nav-brand-logo" aria-hidden="true">${LOGO_SVG}</span>
          <span class="nav-brand-wordmark" aria-hidden="true">Open<span>Reps</span></span>
        </a>
        <div class="nav-links">
          ${NAV_ITEMS.map((item) => {
            const active = item.match(segments);
            const badge =
              item.id === 'review' && dueCount > 0
                ? `<span class="nav-due-badge" aria-label="${dueCount} to review">${dueCount}</span>`
                : '';
            return `
              <a href="${item.href}" class="nav-link${active ? ' active' : ''}" data-nav-id="${item.id}"${active ? ' aria-current="page"' : ''}>
                ${item.icon}
                <span>${item.label}</span>${badge}
              </a>`;
          }).join('')}
        </div>
        <a class="nav-start-pill" href="#/learn">Start learning</a>
      </div>
    </nav>
    ${getSettings().zenMode ? '<button type="button" class="zen-exit-btn" id="zen-exit-btn">Exit focus mode</button>' : ''}
  `;
  containerEl.querySelector('#zen-exit-btn')?.addEventListener('click', () => {
    updateSettings({ zenMode: false });
  });
}
