/**
 * "More" — every tool in one calm list of big labelled cards.
 * Reached in one tap from the main nav; each tool is one more tap.
 * Settings gets the prominent first card. Colours are design tokens only,
 * so the page follows the light/dark theme and accent choice.
 */

import {
  getState,
  getSettings,
  updateSettings,
  getActiveStreak,
} from '../core/storage.js';
import { openProfileModal } from '../components/modals.js';
import { savedGamesCounts } from '../core/games-store.js';
import { blunderPuzzleCounts } from '../core/blunder-puzzles.js';

const STYLE_ID = 'or-view-more-css';

// "My games" and "Game review" both open the saved-games page: one is the
// import/list door, the other the review door. "My games report" is the
// Phase 3 stats page; "Blunder puzzles" is the real puzzle queue built
// from reviewed games. Counts are real, read from the stores; when
// nothing is saved yet the line says what to do.
function buildRows() {
  let counts = { total: 0, reviewed: 0, unreviewed: 0 };
  try { counts = savedGamesCounts() || counts; } catch { /* store unavailable */ }
  const gamesLine = counts.total
    ? `${counts.total} game${counts.total === 1 ? '' : 's'} saved · ${counts.reviewed} reviewed`
    : 'Import your chess.com or lichess games and review them here.';
  const reportLine = counts.reviewed > 0
    ? `Accuracy trend, best and weakest openings, error patterns · ${counts.reviewed} game${counts.reviewed === 1 ? '' : 's'} reviewed.`
    : 'Accuracy trend, openings and error patterns from your reviewed games.';
  let puzzleCounts = { total: 0, due: 0 };
  try { puzzleCounts = blunderPuzzleCounts() || puzzleCounts; } catch { /* store unavailable */ }
  const puzzleLine = puzzleCounts.due > 0
    ? `${puzzleCounts.due} puzzle${puzzleCounts.due === 1 ? '' : 's'} due now, from your own mistakes.`
    : puzzleCounts.total > 0
      ? `${puzzleCounts.total} puzzle${puzzleCounts.total === 1 ? '' : 's'} from your own mistakes. None due right now.`
      : 'Find the best move in positions where you blundered. Review games to build the queue.';
  const profile = getState().profile || {};
  const playerLine = profile.lastPlayerUser
    ? `Rating, last 7 days and recent games for ${profile.lastPlayerUser}.`
    : 'Load your games on Home to see your rating and recent games here.';
  return [
    {
      href: '#/player',
      glyph: '♚',
      title: 'Player stats',
      line: playerLine,
    },
    {
      href: '#/games',
      glyph: '♟',
      title: 'My games',
      line: gamesLine,
    },
    {
      href: '#/games',
      glyph: '♜',
      title: 'Game review',
      line: 'Review your saved games move by move and see your accuracy for each one.',
    },
    {
      href: '#/report',
      glyph: '♚',
      title: 'My games report',
      line: reportLine,
    },
    {
      href: '#/blunder-puzzles',
      glyph: '♟',
      title: 'Blunder puzzles',
      line: puzzleLine,
    },
    {
      href: '#/analysis',
      glyph: '♞',
      title: 'Analysis board',
      line: 'Move pieces on a free board. The computer shows the best move.',
    },
    {
      href: '#/tree',
      glyph: '♝',
      title: 'Opening tree',
      line: 'See all the moves in a picture. Find moves you have not learned yet.',
    },
    {
      href: '#/endgames',
      glyph: '♔',
      title: 'Endgames',
      line: 'Practice the end of the game, when few pieces are left.',
    },
    {
      href: '#/openings',
      glyph: '♗',
      title: 'Guides',
      line: 'Read about each opening and see games by great players.',
    },
    {
      href: '#/course-creator/new',
      glyph: '♛',
      title: 'Make a course',
      line: 'Build your own set of moves to learn.',
    },
  ];
}

const RATING_BRACKETS = ['800', '1200', '1400', '1600', '1800', '2000', '2200', 'Masters'];

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .more-page { max-width: 760px; margin: 0 auto; padding: 30px 18px 64px; color: var(--fg); }
    .more-title { font-size: clamp(1.9rem, 4.5vw, 2.6rem); margin: 0 0 8px; color: var(--fg); }
    .more-sub { font-size: 1.08rem; color: var(--fg-muted); margin: 0 0 24px; line-height: 1.5; }
    .more-list { display: flex; flex-direction: column; gap: 12px; }
    .more-row {
      display: flex; align-items: center; gap: 16px; width: 100%; text-align: left;
      min-height: 76px; padding: 16px 18px; box-sizing: border-box;
      background: var(--surface); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-lg);
      font-family: inherit; text-decoration: none; cursor: pointer;
    }
    .more-row:hover { background: var(--surface-2); color: var(--fg); }
    .more-row-settings {
      background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); min-height: 88px;
    }
    .more-row-settings:hover { background: var(--accent-strong, var(--accent)); color: var(--on-accent); }
    .more-row-settings .more-row-line { color: var(--on-accent); }
    .more-row-settings .more-row-chev { color: var(--on-accent); }
    .more-row-glyph { font-size: 2rem; line-height: 1; width: 44px; text-align: center; flex: 0 0 44px; }
    .more-row-text { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .more-row-title { font-size: 1.18rem; font-weight: 800; }
    .more-row-line { font-size: 1rem; color: var(--fg-muted); line-height: 1.45; }
    .more-row-chev { font-size: 1.8rem; font-weight: 800; color: var(--fg-muted); }
    .more-grownups { margin-top: 30px; color: var(--fg-muted); }
    .more-grownups > summary { min-height: 52px; display: flex; align-items: center;
      cursor: pointer; font-weight: 700; color: var(--fg); }
    .more-rating-label { display: block; font-weight: 700; color: var(--fg); margin: 10px 0 6px; }
    .more-rating-select { min-height: 52px; font-size: 1rem; padding: 10px 14px; font: inherit;
      background: var(--surface-2); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-md); }
    .more-page :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    :root[data-reduce-motion="true"] .more-page * { transition: none !important; animation: none !important; }
  `;
  document.head.appendChild(style);
}

export function renderMore(containerEl) {
  ensureStyles();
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
      <div class="cr-card-kicker">Directory</div>
      <h1 class="more-title">All Tools</h1>
      <p class="more-sub">Every analysis, repertoire, and training tool in Cavalier — also accessible anytime from the left sidebar.</p>

      <nav class="more-list" aria-label="All tools">
        <a class="more-row more-row-settings" href="#/settings">
          <span class="more-row-glyph" aria-hidden="true">⚙</span>
          <span class="more-row-text">
            <span class="more-row-title">Settings &amp; Appearance</span>
            <span class="more-row-line">Liquid-glass theme, 20 board themes, 18 Lichess piece sets, Stockfish WASM, and backup.</span>
          </span>
          <span class="more-row-chev" aria-hidden="true">›</span>
        </a>
        ${buildRows().map(
          (r) => `
          <a class="more-row" href="${r.href}">
            <span class="more-row-glyph" aria-hidden="true">${r.glyph}</span>
            <span class="more-row-text">
              <span class="more-row-title">${escapeHtml(r.title)}</span>
              <span class="more-row-line">${escapeHtml(r.line)}</span>
            </span>
            <span class="more-row-chev" aria-hidden="true">›</span>
          </a>`
        ).join('')}
        <button type="button" class="more-row" id="more-profile-btn">
          <span class="more-row-glyph" aria-hidden="true">${escapeHtml(profile.avatar || '♞')}</span>
          <span class="more-row-text">
            <span class="more-row-title">Profile &amp; Backup</span>
            <span class="more-row-line">${escapeHtml(profile.name || 'Guest Player')}${streak > 0 ? ` · ${streak}-day streak` : ''} · name, avatar, export/import</span>
          </span>
          <span class="more-row-chev" aria-hidden="true">›</span>
        </button>
      </nav>

      <details class="more-grownups">
        <summary>Opening Explorer rating bracket</summary>
        <p>Choose which Lichess player rating bracket (or Masters DB) is used for opening move statistics.</p>
        <label class="more-rating-label" for="more-rating-bracket">Rating bracket</label>
        <select id="more-rating-bracket" class="more-rating-select">
          ${RATING_BRACKETS.map(
            (b) =>
              `<option value="${b}" ${activeBracket === b ? 'selected' : ''}>${b === 'Masters' ? 'Masters' : b}</option>`
          ).join('')}
        </select>
      </details>

      <section class="more-oss-card" aria-label="Open source and community">
        <div class="more-oss-head">
          <strong>Cavalier is 100% free &amp; MIT open source</strong>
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
