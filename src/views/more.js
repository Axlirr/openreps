/**
 * "More" — every advanced tool in one calm list of big labelled rows.
 * Reached in one tap from the main nav; each tool is one more tap.
 * Keeps Home / Learn / Review free of competing buttons.
 */

import {
  getState,
  getSettings,
  updateSettings,
  getActiveStreak,
} from '../core/storage.js';
import { openProfileModal } from '../components/modals.js';

const ROWS = [
  {
    href: '#/tree',
    glyph: '♟',
    title: 'Opening tree',
    line: 'See all the moves in a picture. Find moves you have not learned yet.',
  },
  {
    href: '#/analysis',
    glyph: '♞',
    title: 'Analysis board',
    line: 'Move pieces on a free board. The computer shows the best move.',
  },
  {
    href: '#/endgames',
    glyph: '♔',
    title: 'Endgames',
    line: 'Practice the end of the game, when few pieces are left.',
  },
  {
    href: '#/openings',
    glyph: '♝',
    title: 'Guides',
    line: 'Read about each opening and see games by great players.',
  },
  {
    href: '#/opening-review',
    glyph: '♜',
    title: 'Check my games',
    line: 'Bring in your games and see where the opening went wrong.',
  },
  {
    href: '#/course-creator/new',
    glyph: '♛',
    title: 'Make a course',
    line: 'Build your own set of moves to learn.',
  },
  {
    href: '#/leaderboards',
    glyph: '♚',
    title: 'Ranks and progress',
    line: 'See how much you have learned and how you compare.',
  },
];

const RATING_BRACKETS = ['800', '1200', '1400', '1600', '1800', '2000', '2200', 'Masters'];

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderMore(containerEl) {
  const state = getState();
  const settings = getSettings();
  const profile = state.profile || { name: 'Guest Player', avatar: '♞' };
  const streak = getActiveStreak();
  const activeBracket =
    settings.explorerSource === 'masters' || settings.ratingBracket === 'Masters'
      ? 'Masters'
      : String(settings.ratingBracket || '1400');

  containerEl.innerHTML = `
    <div class="more-page">
      <h1 class="more-title">More things to do</h1>
      <p class="more-sub">Pick one. You can always tap <strong>Home</strong> to go back.</p>

      <nav class="more-list" aria-label="More tools">
        ${ROWS.map(
          (r) => `
          <a class="more-row" href="${r.href}">
            <span class="more-row-glyph" aria-hidden="true">${r.glyph}</span>
            <span class="more-row-text">
              <span class="more-row-title">${r.title}</span>
              <span class="more-row-line">${r.line}</span>
            </span>
            <span class="more-row-chev" aria-hidden="true">›</span>
          </a>`
        ).join('')}
        <button type="button" class="more-row" id="more-profile-btn">
          <span class="more-row-glyph" aria-hidden="true">${escapeHtml(profile.avatar || '♞')}</span>
          <span class="more-row-text">
            <span class="more-row-title">My profile and settings</span>
            <span class="more-row-line">${escapeHtml(profile.name || 'Guest Player')}${streak > 0 ? ` · ${streak}-day streak` : ''} · sound, board, backup</span>
          </span>
          <span class="more-row-chev" aria-hidden="true">›</span>
        </button>
      </nav>

      <details class="more-grownups">
        <summary>For grown-ups: player level for move stats</summary>
        <p>When OpenReps shows how often players pick a move, it can look at
        games from players near this level.</p>
        <label class="more-rating-label" for="more-rating-bracket">Player level</label>
        <select id="more-rating-bracket" class="more-rating-select">
          ${RATING_BRACKETS.map(
            (b) =>
              `<option value="${b}" ${activeBracket === b ? 'selected' : ''}>${b === 'Masters' ? 'Masters' : b}</option>`
          ).join('')}
        </select>
      </details>

      <section class="more-oss-card" aria-label="Open source and community">
        <div class="more-oss-head">
          <strong>OpenReps is 100% free &amp; MIT open source</strong>
          <span class="badge badge-emerald">MIT License</span>
        </div>
        <p class="more-oss-desc">Zero paywalls, zero build step, local-first storage. Fork the repo, add an opening course, or report a bug on GitHub.</p>
        <div class="more-oss-links">
          <a class="btn btn-sm" href="https://github.com/Axlirr/openreps" target="_blank" rel="noopener">GitHub Repository &rarr;</a>
          <a class="btn btn-sm btn-soft" href="https://github.com/Axlirr/openreps/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">Contribute a Course</a>
          <a class="btn btn-sm btn-soft" href="https://github.com/Axlirr/openreps/issues" target="_blank" rel="noopener">Report an Issue</a>
          <a class="btn btn-sm btn-soft" href="https://github.com/Axlirr/openreps/blob/main/LICENSE" target="_blank" rel="noopener">MIT License</a>
        </div>
      </section>
    </div>
  `;

  containerEl.querySelector('#more-profile-btn')?.addEventListener('click', () => {
    openProfileModal();
  });

  containerEl.querySelector('#more-rating-bracket')?.addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === 'Masters') {
      updateSettings({ ratingBracket: 'Masters', explorerSource: 'masters' });
    } else {
      updateSettings({ ratingBracket: val, explorerSource: 'lichess' });
    }
  });

  return function cleanup() {};
}
