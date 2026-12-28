/**
 * OpenReps Global Navigation Bar & Zen Focus Exit Control
 * Includes Brand Logo, 7 primary views, Rating Bracket Explorer Selector,
 * live FSRS Due Review counter, Trophy/Insights link, Streak Flame, and Profile button.
 */

import {
  getState,
  getSettings,
  updateSettings,
  getActiveStreak,
  isStreakDoneToday,
  getTotalDueCount,
} from '../core/storage.js';
import { getAllCourses } from '../data/courses.js';
import { navigate } from '../core/router.js';

const RATING_BRACKETS = ['800', '1200', '1400', '1600', '1800', '2000', '2200', 'Masters'];

const NAV_ITEMS = [
  {
    id: 'hub',
    label: 'Hub',
    href: '#/',
    match: (seg) => !seg[0],
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  },
  {
    id: 'tree',
    label: 'Tree',
    href: '#/tree',
    match: (seg) => seg[0] === 'tree',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6h7M6 8.5v5.5a4 4 0 0 0 4 4h5.5"/></svg>`,
  },
  {
    id: 'analysis',
    label: 'Analysis',
    href: '#/analysis',
    match: (seg) => seg[0] === 'analysis',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-7"/></svg>`,
  },
  {
    id: 'endgames',
    label: 'Endgames',
    href: '#/endgames',
    match: (seg) => seg[0] === 'endgames',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4M10 4h4"/><path d="M7 20h10l-1-9a4 4 0 0 0-8 0l-1 9Z"/><path d="M5 20h14"/></svg>`,
  },
  {
    id: 'review',
    label: 'Review',
    href: '#/opening-review',
    match: (seg) => seg[0] === 'opening-review',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><path d="M11 8v6M8 11h6"/></svg>`,
  },
  {
    id: 'studio',
    label: 'Studio',
    href: '#/course-creator/new',
    match: (seg) => seg[0] === 'course-creator',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  },
  {
    id: 'guides',
    label: 'Guides',
    href: '#/openings',
    match: (seg) => seg[0] === 'openings',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
  },
];

const LOGO_SVG = `
  <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path d="M21 17.5L25.5 9L32 14.2L38.5 9L43 17.5H21Z" fill="#fbbf24" stroke="#f59e0b" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="25.5" cy="8.5" r="2" fill="#fef08a"/>
    <circle cx="32" cy="11.5" r="2" fill="#fef08a"/>
    <circle cx="38.5" cy="8.5" r="2" fill="#fef08a"/>
    <circle cx="32" cy="24.5" r="7.4" fill="#f8fafc"/>
    <path d="M25.5 32.8C25.5 31.2 27.2 30.2 32 30.2C36.8 30.2 38.5 31.2 38.5 32.8L36.5 35.5H27.5L25.5 32.8Z" fill="#cbd5e1"/>
    <path d="M27.5 35.5H36.5L40.8 47.5H23.2L27.5 35.5Z" fill="#f8fafc"/>
    <rect x="18.5" y="47.5" width="27" height="6.5" rx="3.2" fill="#f8fafc"/>
  </svg>
`;

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getSegments(activeRoute) {
  if (!activeRoute) return [];
  if (Array.isArray(activeRoute.segments)) return activeRoute.segments;
  if (typeof activeRoute === 'string') {
    return activeRoute.replace(/^#?\/?/, '').split('?')[0].split('/').filter(Boolean);
  }
  return [];
}

export function renderNavbar(containerEl, activeRoute, callbacks = {}) {
  if (!containerEl) return;

  const state = getState();
  const settings = getSettings();
  const profile = state.profile || { name: 'Guest Player', avatar: '⚔️' };
  const segments = getSegments(activeRoute);

  const dueCount = getTotalDueCount(getAllCourses());
  const streak = getActiveStreak();
  const doneToday = isStreakDoneToday();
  const streakLit = streak > 0 || doneToday;
  const bestStreak = state.streak?.best || 0;

  const activeBracket =
    settings.explorerSource === 'masters' || settings.ratingBracket === 'Masters'
      ? 'Masters'
      : String(settings.ratingBracket || '1400');

  const isLeaderboards = segments[0] === 'leaderboards' || segments[0] === 'insights';

  containerEl.innerHTML = `
    <nav class="navbar" aria-label="Primary Navigation">
      <div class="navbar-inner">
        <a href="#/" class="nav-brand" title="OpenReps Home Hub">
          <span class="nav-brand-logo">${LOGO_SVG}</span>
          <span class="nav-brand-wordmark">open<span>reps</span></span>
          <span class="nav-oss-pill">OSS</span>
        </a>

        <div class="nav-links" role="navigation">
          ${NAV_ITEMS.map((item) => {
            const active = item.match(segments) ? ' active' : '';
            return `
              <a href="${item.href}" class="nav-link${active}" data-nav-id="${item.id}">
                ${item.icon}
                <span>${item.label}</span>
              </a>
            `;
          }).join('')}
        </div>

        <div class="nav-right">
          <div class="nav-bracket-wrap" title="Explorer & Gap Finder rating bracket">
            <svg class="nav-bracket-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/>
              <path d="M12 7v5l3 2"/>
            </svg>
            <select class="nav-bracket-select" id="nav-rating-bracket" aria-label="Explorer rating bracket">
              ${RATING_BRACKETS.map((b) => {
                const label = b === 'Masters' ? 'Masters' : `${b}`;
                return `<option value="${b}" ${activeBracket === b ? 'selected' : ''}>${label}</option>`;
              }).join('')}
            </select>
          </div>

          <button type="button"
                  class="nav-due-pill ${dueCount > 0 ? 'has-due' : ''}"
                  id="nav-due-btn"
                  title="${dueCount > 0 ? `${dueCount} spaced-repetition lines due for review` : 'All FSRS reviews caught up!'}">
            <span>${dueCount > 0 ? 'Due' : 'FSRS'}</span>
            <span class="nav-due-count">${dueCount}</span>
          </button>

          <a href="#/leaderboards"
             class="nav-icon-btn ${isLeaderboards ? 'active' : ''}"
             title="Leaderboards & Insights"
             aria-label="Leaderboards & Insights">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
              <path d="M4 22h16"/>
              <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
            </svg>
          </a>

          <a href="#/leaderboards"
             class="nav-streak-pill ${streakLit ? 'active' : ''}"
             title="Daily Streak: ${streak} day${streak === 1 ? '' : 's'} (Best: ${bestStreak})">
            <svg viewBox="0 0 24 24" fill="${streakLit ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>
            </svg>
            <span class="tabular-nums">${streak}</span>
          </a>

          <button type="button" class="nav-profile-btn" id="nav-profile-btn" title="Profile & Backup">
            <span class="nav-profile-avatar">${escapeHtml(profile.avatar || '⚔️')}</span>
            <span class="nav-profile-name">${escapeHtml(profile.name || 'Guest Player')}</span>
          </button>
        </div>
      </div>
    </nav>

    <button type="button" class="zen-exit-btn" id="zen-exit-btn" title="Exit Zen Focus Mode">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>
      </svg>
      <span>Exit Zen</span>
    </button>
  `;

  // Wire rating bracket selector -> updateSettings({ ratingBracket, explorerSource })
  const bracketSel = containerEl.querySelector('#nav-rating-bracket');
  bracketSel?.addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === 'Masters') {
      updateSettings({ ratingBracket: 'Masters', explorerSource: 'masters' });
    } else {
      updateSettings({ ratingBracket: val, explorerSource: 'lichess' });
    }
  });

  // Wire Due FSRS review pill
  const dueBtn = containerEl.querySelector('#nav-due-btn');
  dueBtn?.addEventListener('click', () => {
    if (typeof callbacks.onOpenDueReview === 'function') {
      callbacks.onOpenDueReview();
    } else {
      navigate('/review');
    }
  });

  // Wire Profile / Backup modal button
  const profileBtn = containerEl.querySelector('#nav-profile-btn');
  profileBtn?.addEventListener('click', () => {
    if (typeof callbacks.onOpenProfile === 'function') {
      callbacks.onOpenProfile();
    }
  });

  // Wire Zen Focus Mode exit button
  const zenExitBtn = containerEl.querySelector('#zen-exit-btn');
  zenExitBtn?.addEventListener('click', () => {
    updateSettings({ zenMode: false });
  });
}
