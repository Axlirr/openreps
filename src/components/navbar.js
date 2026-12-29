/**
 * OpenReps Frosted-Glass Top Navigation Bar
 * Sleek 56px Apple/ChessRank-style bar:
 * Left: Sidebar toggle, crisp OpenReps mark, interactive page selector.
 * Right: Active player pill (or Load Player CTA), quick theme toggle, Settings gear.
 */

import { getState, getSettings, updateSettings } from '../core/storage.js';
import { getBrandLogoSvg } from './brand.js';

const PAGE_TITLES = {
  '': 'Home',
  landing: 'Welcome',
  player: 'Dashboard',
  games: 'Game Analysis',
  analysis: 'Board Analysis',
  play: 'Play Bots',
  report: 'Performance Report',
  learn: 'Opening Courses',
  opening: 'Opening Trainer',
  review: 'Spaced Review',
  'blunder-puzzles': 'Blunder Puzzles',
  tree: 'Repertoire Tree',
  endgames: 'Endgame Arena',
  openings: 'Opening Guides',
  'course-creator': 'Course Studio',
  leaderboards: 'Personal Bests',
  insights: 'Personal Bests',
  settings: 'Settings',
  more: 'All Tools',
};

function getFirstSeg(activeRoute) {
  if (!activeRoute) return '';
  if (Array.isArray(activeRoute.segments)) return activeRoute.segments[0] || '';
  if (typeof activeRoute === 'string') {
    return activeRoute.replace(/^#?\/?/, '').split('?')[0].split('/').filter(Boolean)[0] || '';
  }
  return '';
}

function initials(name) {
  const parts = String(name || '').replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '♟';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderNavbar(containerEl, activeRoute, { onToggleSidebar } = {}) {
  if (!containerEl) return;
  const seg = getFirstSeg(activeRoute);
  const pageTitle = PAGE_TITLES[seg] || 'OpenReps';
  const settings = getSettings();
  const profile = getState().profile || {};
  const activeUser = profile.lastPlayerUser || '';
  const isDark = document.documentElement.dataset.theme === 'dark';

  const sidebarIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg>`;
  const chevronIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
  const themeIcon = isDark
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  const gearIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`;

  containerEl.innerHTML = `
    <div class="or-topbar">
      <div class="or-topbar-left">
        <button type="button" class="or-icon-btn" id="or-sidebar-toggle" aria-label="Toggle navigation sidebar" title="Toggle sidebar">
          ${sidebarIcon}
        </button>
        <a class="or-brand-link" href="#/" aria-label="OpenReps Home">
          ${getBrandLogoSvg(28)}
          <span class="or-brand-name">Open<span>Reps</span></span>
        </a>
        <span class="or-page-sep" aria-hidden="true"></span>
        <button type="button" class="or-page-switcher" id="or-page-switcher" aria-label="Current page: ${escapeHtml(pageTitle)}. Open navigation">
          <span>${escapeHtml(pageTitle)}</span>
          ${chevronIcon}
        </button>
      </div>

      <div class="or-topbar-right">
        ${activeUser
          ? `<a class="or-player-pill" href="#/player" title="View ${escapeHtml(activeUser)} dashboard">
               <span class="or-player-pill-avatar" aria-hidden="true">${escapeHtml(initials(activeUser))}</span>
               <span>${escapeHtml(activeUser)}</span>
             </a>`
          : `<a class="or-player-pill cta" href="#/learn">Start Training</a>`
        }
        <button type="button" class="or-icon-btn or-topbar-theme-btn" id="or-quick-theme" aria-label="Switch to ${isDark ? 'light' : 'dark'} mode" title="Switch theme">
          ${themeIcon}
        </button>
        <a class="or-icon-btn" href="#/settings" aria-label="Settings" title="Settings">
          ${gearIcon}
        </a>
      </div>
    </div>
    ${settings.zenMode ? '<button type="button" class="zen-exit-btn" id="zen-exit-btn">Exit focus mode</button>' : ''}
  `;

  const toggleHandler = () => {
    if (typeof onToggleSidebar === 'function') onToggleSidebar();
  };
  containerEl.querySelector('#or-sidebar-toggle')?.addEventListener('click', toggleHandler);
  containerEl.querySelector('#or-page-switcher')?.addEventListener('click', toggleHandler);

  containerEl.querySelector('#or-quick-theme')?.addEventListener('click', () => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  });

  containerEl.querySelector('#zen-exit-btn')?.addEventListener('click', () => {
    updateSettings({ zenMode: false });
  });
}
