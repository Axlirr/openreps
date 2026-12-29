/**
 * OpenReps Floating Frosted-Glass Sidebar & Mobile Bottom Tab Bar
 * Provides ChessRank-style effortless navigation: embedded quick username
 * loader, grouped routes with live due/count badges, and bottom theme dock.
 */

import { getAllCourses } from '../data/courses.js';
import { getState, getSettings, updateSettings, updateProfile, getTotalDueCount } from '../core/storage.js';
import { fetchChessComGames, fetchLichessGames } from '../core/lichess-api.js';
import { addSavedGames, normalizeSavedGame, savedGamesCounts, listSavedGames } from '../core/games-store.js';
import { blunderPuzzleCounts, syncBlunderPuzzlesFromGames } from '../core/blunder-puzzles.js';
import { navigate } from '../core/router.js';

const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z"/></svg>`,
  games: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9h8M8 13h6M8 17h4"/></svg>`,
  analysis: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/></svg>`,
  report: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V5"/><path d="M4 19h16"/><path d="m8 15 4-4 3 3 5-6"/></svg>`,
  courses: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
  review: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
  puzzles: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l2.4 5.2L20 9.5l-4.2 3.8 1.1 5.7L12 16.2 7.1 19l1.1-5.7L4 9.5l5.6-2.3Z"/></svg>`,
  tree: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H15.5M6 8.5V15a3 3 0 0 0 3 3h6.5"/></svg>`,
  endgames: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v3M9 6h6"/><path d="M7 21h10l-1.5-9.5L18 8h-3.5L12 10.5 9.5 8H6l2.5 3.5Z"/></svg>`,
  guides: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m14.8 9.2-1.8 5.6-5.6 1.8 1.8-5.6Z"/></svg>`,
  studio: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4a2 2 0 0 1-2-2V5h4M18 9h2a2 2 0 0 0 2-2V5h-4"/><path d="M6 4h12v6a6 6 0 0 1-12 0Z"/><path d="M12 16v4M8 20h8"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  monitor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>`,
  github: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61a3.18 3.18 0 0 0-1.33-1.76c-1.09-.74.08-.73.08-.73a2.52 2.52 0 0 1 1.84 1.24 2.56 2.56 0 0 0 3.5 1 2.56 2.56 0 0 1 .76-1.6c-2.66-.3-5.47-1.33-5.47-5.93a4.64 4.64 0 0 1 1.24-3.22 4.3 4.3 0 0 1 .12-3.18s1.01-.32 3.3 1.23a11.38 11.38 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23a4.3 4.3 0 0 1 .12 3.18 4.64 4.64 0 0 1 1.24 3.22c0 4.61-2.81 5.62-5.49 5.92a2.87 2.87 0 0 1 .82 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z"/></svg>`,
  more: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`,
  bots: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/></svg>`,
};

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getFirstSeg(route) {
  return route?.segments?.[0] || '';
}

let sbPlatform = null;

export function renderSidebar(containerEl, activeRoute, { closeIfMobile } = {}) {
  if (!containerEl) return;
  const seg = getFirstSeg(activeRoute);
  const state = getState();
  const profile = state.profile || {};
  const settings = getSettings();
  const themeChoice = ['light', 'dark', 'system'].includes(settings.theme) ? settings.theme : 'dark';

  if (!sbPlatform) {
    sbPlatform = ['chesscom', 'lichess'].includes(profile.lastPlayerPlatform)
      ? profile.lastPlayerPlatform
      : (profile.lichessUser && !profile.chessComUser ? 'lichess' : 'chesscom');
  }
  const prefill = sbPlatform === 'lichess'
    ? (profile.lichessUser || '')
    : (profile.chessComUser || '');

  const dueCourses = getTotalDueCount(getAllCourses());
  let savedCount = 0;
  try { savedCount = savedGamesCounts()?.total || 0; } catch { /* ignore */ }
  let blunderDue = 0;
  try { blunderDue = blunderPuzzleCounts()?.due || 0; } catch { /* ignore */ }

  const groups = [
    {
      title: 'Overview',
      items: [
        { href: '#/', label: profile.lastPlayerUser ? 'Dashboard' : 'Home', icon: ICONS.home, active: !seg || seg === 'player' },
        { href: '#/games', label: 'Game Analysis', icon: ICONS.games, active: seg === 'games', badge: savedCount > 0 ? String(savedCount) : '', badgeMuted: true },
        { href: '#/analysis', label: 'Board Analysis', icon: ICONS.analysis, active: seg === 'analysis' },
        { href: '#/play', label: 'Play Bots', icon: ICONS.bots, active: seg === 'play' },
        { href: '#/report', label: 'Performance Report', icon: ICONS.report, active: seg === 'report' },
      ],
    },
    {
      title: 'Training',
      items: [
        { href: '#/learn', label: 'Opening Courses', icon: ICONS.courses, active: seg === 'learn' || seg === 'opening' },
        { href: '#/review', label: 'Spaced Review', icon: ICONS.review, active: seg === 'review', badge: dueCourses > 0 ? String(dueCourses) : '' },
        { href: '#/blunder-puzzles', label: 'Blunder Puzzles', icon: ICONS.puzzles, active: seg === 'blunder-puzzles', badge: blunderDue > 0 ? String(blunderDue) : '' },
        { href: '#/tree', label: 'Repertoire Tree', icon: ICONS.tree, active: seg === 'tree' },
        { href: '#/endgames', label: 'Endgame Arena', icon: ICONS.endgames, active: seg === 'endgames' },
      ],
    },
    {
      title: 'Library & Studio',
      items: [
        { href: '#/openings', label: 'Opening Guides', icon: ICONS.guides, active: seg === 'openings' },
        { href: '#/course-creator/new', label: 'Course Studio', icon: ICONS.studio, active: seg === 'course-creator' },
        { href: '#/leaderboards', label: 'Personal Bests', icon: ICONS.trophy, active: seg === 'leaderboards' || seg === 'insights' },
        { href: '#/landing', label: 'Welcome Page', icon: ICONS.more, active: seg === 'landing' },
      ],
    },
  ];

  containerEl.innerHTML = `
    <div class="or-sidebar">
      <div class="or-sb-quickload">
        <div class="or-sb-seg" role="group" aria-label="Platform">
          <button type="button" class="or-sb-seg-btn${sbPlatform === 'chesscom' ? ' active' : ''}" data-sb-plat="chesscom">chess.com</button>
          <button type="button" class="or-sb-seg-btn${sbPlatform === 'lichess' ? ' active' : ''}" data-sb-plat="lichess">lichess.org</button>
        </div>
        <form class="or-sb-form" id="or-sb-form" novalidate>
          <input class="or-sb-input" id="or-sb-user" type="text" placeholder="Load username…"
            autocomplete="username" autocapitalize="none" spellcheck="false"
            value="${escapeHtml(prefill)}" aria-label="Chess username" />
          <button type="submit" class="or-sb-load-btn" id="or-sb-submit">Load</button>
        </form>
        <p class="or-sb-status" id="or-sb-status" hidden></p>
      </div>

      <nav class="or-sb-scroll" aria-label="Main sections">
        ${groups.map((g) => `
          <div>
            <div class="or-sb-group-title">${g.title}</div>
            <div class="or-sb-list">
              ${g.items.map((item) => `
                <a class="or-sb-link${item.active ? ' active' : ''}" href="${item.href}"${item.active ? ' aria-current="page"' : ''}>
                  ${item.icon}
                  <span>${item.label}</span>
                  ${item.badge ? `<span class="or-sb-badge${item.badgeMuted ? ' muted' : ''}">${item.badge}</span>` : ''}
                </a>
              `).join('')}
            </div>
          </div>
        `).join('')}
      </nav>

      <div class="or-sb-footer">
        <div class="or-theme-dock" role="group" aria-label="Theme">
          <button type="button" class="or-theme-dock-btn${themeChoice === 'system' ? ' active' : ''}" data-sb-theme="system" title="System theme">${ICONS.monitor}<span>Auto</span></button>
          <button type="button" class="or-theme-dock-btn${themeChoice === 'light' ? ' active' : ''}" data-sb-theme="light" title="Light theme">${ICONS.sun}<span>Light</span></button>
          <button type="button" class="or-theme-dock-btn${themeChoice === 'dark' ? ' active' : ''}" data-sb-theme="dark" title="Dark theme">${ICONS.moon}<span>Dark</span></button>
        </div>
        <div class="or-sb-footer-links">
          <a href="#/settings">${ICONS.settings}<span>Settings</span></a>
          <a href="https://github.com/Axlirr/openreps" target="_blank" rel="noopener noreferrer">${ICONS.github}<span>GitHub</span></a>
        </div>
      </div>
    </div>
  `;

  // Wire platform switcher
  containerEl.querySelectorAll('[data-sb-plat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sbPlatform = btn.dataset.sbPlat;
      containerEl.querySelectorAll('[data-sb-plat]').forEach((b) => b.classList.toggle('active', b === btn));
      const input = containerEl.querySelector('#or-sb-user');
      if (input) {
        const p = getState().profile || {};
        input.value = sbPlatform === 'lichess' ? (p.lichessUser || '') : (p.chessComUser || '');
      }
    });
  });

  // Wire quick-load player form
  const form = containerEl.querySelector('#or-sb-form');
  const input = containerEl.querySelector('#or-sb-user');
  const submitBtn = containerEl.querySelector('#or-sb-submit');
  const statusEl = containerEl.querySelector('#or-sb-status');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = (input?.value || '').trim();
    if (!user) return;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '…';
    }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = `Fetching games from ${sbPlatform === 'chesscom' ? 'chess.com' : 'lichess.org'}…`;
    }
    try {
      const rawGames = sbPlatform === 'chesscom'
        ? await fetchChessComGames(user, { limit: 40 })
        : await fetchLichessGames(user, { limit: 40 });
      const normalized = (rawGames || []).map((g) => normalizeSavedGame(g, { source: sbPlatform, username: user })).filter(Boolean);
      addSavedGames(normalized);
      try { syncBlunderPuzzlesFromGames(listSavedGames()); } catch { /* ignore */ }
      const patch = {
        lastPlayerUser: user,
        lastPlayerPlatform: sbPlatform,
      };
      if (sbPlatform === 'chesscom') patch.chessComUser = user;
      else patch.lichessUser = user;
      updateProfile(patch);
      if (statusEl) statusEl.textContent = `Loaded ${normalized.length} games.`;
      if (typeof closeIfMobile === 'function') closeIfMobile();
      navigate('/');
    } catch (err) {
      if (statusEl) statusEl.textContent = err?.message || 'Could not load player games.';
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Load';
      }
    }
  });

  // Wire theme buttons
  containerEl.querySelectorAll('[data-sb-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateSettings({ theme: btn.dataset.sbTheme });
    });
  });

  // Close mobile drawer on nav click
  containerEl.querySelectorAll('.or-sb-link, .or-sb-footer-links a[href^="#/"]').forEach((a) => {
    a.addEventListener('click', () => {
      if (typeof closeIfMobile === 'function') closeIfMobile();
    });
  });
}

export function renderMobileTabBar(containerEl, activeRoute) {
  if (!containerEl) return;
  const seg = getFirstSeg(activeRoute);
  const items = [
    { href: '#/', label: 'Home', icon: ICONS.home, active: !seg || seg === 'player' || seg === 'landing' },
    { href: '#/games', label: 'Games', icon: ICONS.games, active: seg === 'games' || seg === 'report' },
    { href: '#/analysis', label: 'Analyze', icon: ICONS.analysis, active: seg === 'analysis' },
    { href: '#/learn', label: 'Openings', icon: ICONS.courses, active: seg === 'learn' || seg === 'opening' || seg === 'review' || seg === 'tree' },
    { href: '#/settings', label: 'Settings', icon: ICONS.settings, active: seg === 'settings' || seg === 'more' },
  ];

  containerEl.innerHTML = `
    <div class="or-mobile-tabbar">
      ${items.map((item) => `
        <a href="${item.href}" class="or-mt-item${item.active ? ' active' : ''}"${item.active ? ' aria-current="page"' : ''}>
          ${item.icon}
          <span>${item.label}</span>
        </a>
      `).join('')}
    </div>
  `;
}
