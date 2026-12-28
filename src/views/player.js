/**
 * Player stats (#/player) — where landing Load lands.
 *
 * Original implementation of the profile anatomy Ono asked for: huge
 * username, platform + time-class rating with an honest change figure
 * across the loaded games, a last-7-days card with daily activity bars
 * and puzzles due, and recent games with platform filters and a
 * paste-PGN row. Every number comes from saved games
 * (core/player-stats.js); missing data is omitted or labelled, never
 * invented. Identity persists in profile (lastPlayerUser/Platform) so
 * refresh and deep links work.
 */

import { listSavedGames, addSavedGames, gamesFromPgnText } from '../core/games-store.js?v=20261229-landing2';
import { blunderPuzzleCounts } from '../core/blunder-puzzles.js?v=20261229-landing2';
import { getState } from '../core/storage.js?v=20261229-landing2';
import {
  PLATFORM_LABELS,
  timeClassSummaries,
  lastSevenDays,
  recentPlayerGames,
  playerPlatforms,
  opponentInGame,
  playerOutcome,
  playerColorInGame,
  shortTimeControl,
  relativeTime,
  reviewAccuracy,
} from '../core/player-stats.js?v=20261229-landing2';

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function initials(name) {
  const parts = String(name || '?').replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function dateRangeLabel(fromTs, toTs) {
  if (!fromTs || !toTs) return '';
  const fmt = (ts) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return fromTs === toTs ? fmt(toTs) : `${fmt(fromTs)} – ${fmt(toTs)}`;
}

export function renderPlayer(containerEl) {
  let destroyed = false;
  const profile = getState().profile || {};
  const username = profile.lastPlayerUser || profile.chessComUser || profile.lichessUser || '';
  const platform = ['chesscom', 'lichess'].includes(profile.lastPlayerPlatform)
    ? profile.lastPlayerPlatform
    : profile.lichessUser && !profile.chessComUser
      ? 'lichess'
      : 'chesscom';

  let selectedClass = null; // null = most-played class
  let platformFilter = 'all';
  let pgnOpen = false;
  let pgnMessage = '';

  function games() {
    try { return listSavedGames() || []; } catch { return []; }
  }

  function headerHtml(all) {
    const summaries = timeClassSummaries(all, username, platform);
    const current = summaries.find((s) => s.timeClass === selectedClass) || summaries[0] || null;
    const site = PLATFORM_LABELS[platform];
    let ratingHtml;
    if (current && current.latestRating !== null) {
      const change = current.change;
      const changeHtml = change === null
        ? ''
        : `<span class="pl-rating-change ${change > 0 ? 'up' : change < 0 ? 'down' : 'flat'}"
             aria-label="${change > 0 ? 'up' : change < 0 ? 'down' : 'unchanged'} ${Math.abs(change)} points in loaded games">
             ${change > 0 ? '+' : ''}${change}</span>`;
      const range = dateRangeLabel(current.fromTs, current.toTs);
      ratingHtml = `
        <div class="pl-rating-block">
          <div class="pl-rating-class">
            <span class="or-platform-mark ${platform === 'chesscom' ? 'or-platform-mark-cc' : 'or-platform-mark-li'}" aria-hidden="true">${platform === 'chesscom' ? '&#9823;' : '&#9822;'}</span>
            ${escapeHtml(current.label)} &middot; ${escapeHtml(site)}
          </div>
          <div class="pl-rating-row">
            <span class="pl-rating" aria-label="Latest loaded ${escapeHtml(current.label)} rating ${current.latestRating}">${current.latestRating}</span>
            ${changeHtml}
          </div>
        </div>
${summaries.length > 1 ? `
            <div class="pl-class-switch" role="group" aria-label="Time control">
              ${summaries.map((s) => `
                <button type="button" class="pl-class-btn${s.timeClass === current.timeClass ? ' active' : ''}"
                  data-class="${s.timeClass}" aria-pressed="${s.timeClass === current.timeClass}">
                  ${escapeHtml(s.label)}
                </button>`).join('')}
            </div>` : ''}
        <div class="pl-rating-note">${change === null
          ? `Latest loaded rating &middot; ${current.games} ${current.games === 1 ? 'game' : 'games'} loaded`
          : `In ${current.ratedGames} loaded games${range ? ` &middot; ${escapeHtml(range)}` : ''}`}</div>`;
    } else {
      ratingHtml = `
        <div class="pl-rating-block">
          <div class="pl-rating-class">${escapeHtml(site)}</div>
        </div>
        <div class="pl-rating-note">No rated games loaded yet.
          <a href="#/">Load games from Home</a></div>`;
    }
    return `
      <div class="pl-head">
        <div class="pl-identity">
          <span class="pl-avatar" aria-hidden="true">${escapeHtml(initials(username))}</span>
          <h1 class="pl-username${username.length > 12 ? ' pl-username-long' : ''}" title="${escapeHtml(username)}">${escapeHtml(username)}</h1>
        </div>
        ${ratingHtml}
      </div>`;
  }

  function lastSevenHtml(all) {
    const week = lastSevenDays(all, username, platform);
    let puzzles = { due: 0, total: 0 };
    try { puzzles = blunderPuzzleCounts() || puzzles; } catch { /* store unavailable */ }
    const max = Math.max(1, ...week.daily.map((d) => d.count));
    const bars = week.daily.map((d) => {
      const dayLabel = new Date(d.ts).toLocaleDateString(undefined, { weekday: 'narrow' });
      const pct = d.count ? Math.max(18, Math.round((d.count / max) * 100)) : 0;
      return `
        <div class="pl-bar-col">
          <div class="pl-bar-track" aria-hidden="true">
            <div class="pl-bar-fill" style="height:${pct}%"></div>
          </div>
          <span class="pl-bar-day" aria-hidden="true">${escapeHtml(dayLabel)}</span>
        </div>`;
    }).join('');
    const summary = week.total
      ? `${week.total} ${week.total === 1 ? 'game' : 'games'} &middot;
         <span class="pl-w">${week.wins} W</span> &middot;
         <span class="pl-l">${week.losses} L</span> &middot;
         <span class="pl-d">${week.draws} D</span>`
      : 'No games in the last 7 days';
    return `
      <section class="pl-card pl-week" aria-label="Last 7 days on ${escapeHtml(PLATFORM_LABELS[platform])}">
        <div class="pl-week-main">
          <h2 class="pl-card-title">Last 7 days</h2>
          <p class="pl-week-summary">${summary}</p>
        </div>
        <div class="pl-bars" role="img"
          aria-label="Daily games, last 7 days: ${week.daily.map((d) => d.count).join(', ')}">
          ${bars}
        </div>
        <a class="pl-puzzles" href="#/blunder-puzzles"
          aria-label="Blunder puzzles, ${puzzles.due} due">
          <span class="pl-puzzles-label">Puzzles due</span>
          <span class="pl-puzzles-count"><span aria-hidden="true">&#9822;</span> ${puzzles.due}</span>
        </a>
      </section>`;
  }

  function rowHtml(game) {
    const outcome = playerOutcome(game, username);
    const outcomeLabel = outcome === 'win' ? 'Win' : outcome === 'loss' ? 'Loss' : outcome === 'draw' ? 'Draw' : '';
    const opponent = opponentInGame(game, username);
    const colour = playerColorInGame(game, username);
    const href = `#/analysis?game=${encodeURIComponent(game.id)}&tab=review`;
    const acc = reviewAccuracy(game, username);
    const side = game.review && acc !== null
      ? `<span class="pl-acc" aria-label="Accuracy ${acc.toFixed(1)} percent">${acc.toFixed(1)}<span class="pl-acc-pct">%</span></span>`
      : `<span class="pl-analyse-pill">Analyse</span>`;
    const meta = [
      colour ? `<span class="pl-colour-sq ${colour === 'w' ? 'white' : 'black'}"
          role="img" aria-label="You played ${colour === 'w' ? 'White' : 'Black'}"></span>` : '',
      `<span>${escapeHtml(PLATFORM_LABELS[game.source] || game.source)}</span>`,
      shortTimeControl(game) ? `<span>${escapeHtml(shortTimeControl(game))}</span>` : '',
      relativeTime(game.dateTs) ? `<span>${escapeHtml(relativeTime(game.dateTs))}</span>` : '',
    ].filter(Boolean).join('<span class="pl-meta-dot" aria-hidden="true">&middot;</span>');
    return `
      <a class="pl-row" href="${href}"
        aria-label="${outcomeLabel ? `${outcomeLabel}. ` : ''}Game against ${escapeHtml(opponent.name)}${opponent.rating ? `, rated ${opponent.rating}` : ''}. ${game.review ? 'See review' : 'Analyse'}">
        <span class="pl-result-bar ${outcome || 'unknown'}" aria-hidden="true"></span>
        <span class="pl-row-main">
          <span class="pl-row-top">
            <span class="pl-opponent">${escapeHtml(opponent.name)}</span>
            ${opponent.rating ? `<span class="pl-opp-rating">&middot; ${opponent.rating}</span>` : ''}
            ${outcomeLabel ? `<span class="pl-outcome ${outcome}">${outcomeLabel}</span>` : ''}
          </span>
          <span class="pl-row-meta">${meta}</span>
        </span>
        ${side}
        <span class="pl-chev" aria-hidden="true">&#8250;</span>
      </a>`;
  }

  function recentHtml(all) {
    const platforms = playerPlatforms(all, username);
    const filterChips = [
      { id: 'all', label: 'All' },
      ...platforms.map((p) => ({ id: p, label: PLATFORM_LABELS[p] })),
    ];
    if (!filterChips.some((c) => c.id === platformFilter)) platformFilter = 'all';
    const rows = recentPlayerGames(all, username, platformFilter, 6);
    return `
      <section class="pl-card" aria-label="Recent games">
        <div class="pl-recent-head">
          <h2 class="pl-card-title">Recent games</h2>
          <div class="pl-filter" role="group" aria-label="Filter by platform">
            ${filterChips.map((c) => `
              <button type="button" class="pl-filter-btn${platformFilter === c.id ? ' active' : ''}"
                data-filter="${c.id}" aria-pressed="${platformFilter === c.id}">${escapeHtml(c.label)}</button>`).join('')}
          </div>
        </div>

        <button type="button" class="pl-add-pgn" id="pl-pgn-toggle"
          aria-expanded="${pgnOpen}" aria-controls="pl-pgn-panel">
          <span class="pl-add-plus" aria-hidden="true">+</span>
          <span class="pl-add-text">
            <span class="pl-add-title">Add a game from PGN</span>
            <span class="pl-add-sub">Any board, any site</span>
          </span>
          <span class="pl-add-pill">Paste PGN</span>
          <span class="pl-chev" aria-hidden="true">&#8250;</span>
        </button>
        <div class="pl-pgn-panel" id="pl-pgn-panel" ${pgnOpen ? '' : 'hidden'}>
          <label class="or-load-label" for="pl-pgn-text">Paste PGN text</label>
          <textarea class="or-pgn-text" id="pl-pgn-text" rows="4"
            placeholder="[White &quot;You&quot;] [Black &quot;Opponent&quot;] 1. e4 e5 2. Nf3 …"></textarea>
          <button type="button" class="or-pgn-save" id="pl-pgn-save">Save game</button>
          <p class="or-load-message" id="pl-pgn-message" role="alert" ${pgnMessage ? '' : 'hidden'}>${escapeHtml(pgnMessage)}</p>
        </div>

        ${rows.length
          ? `<div class="pl-rows">${rows.map(rowHtml).join('')}</div>`
          : `<p class="pl-empty">No games here yet. Load games from
               <a href="#/">Home</a>, or paste a PGN above.</p>`}
        <a class="pl-view-all" href="#/games">View all games</a>
      </section>`;
  }

  function render() {
    if (destroyed) return;
    if (!username) {
      containerEl.innerHTML = `
        <div class="pl-page">
          <a class="pl-back" href="#/">&larr; Back to Home</a>
          <section class="pl-card pl-empty-card">
            <h1 class="pl-card-title">No player loaded yet</h1>
            <p>Load your chess.com or lichess games on Home and your stats
               will live here — rating, last 7 days, and recent games.</p>
            <a class="pl-cta" href="#/">Load my games</a>
          </section>
        </div>`;
      return;
    }
    const all = games();
    containerEl.innerHTML = `
      <div class="pl-page">
        <a class="pl-back" href="#/">&larr; Back to Home</a>
        ${headerHtml(all)}
        ${lastSevenHtml(all)}
        ${recentHtml(all)}
        <p class="pl-footnote">Stats come from the games saved on this device.
          Load again from <a href="#/">Home</a> to refresh them.</p>
      </div>`;

    containerEl.querySelectorAll('[data-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedClass = btn.dataset.class;
        render();
      });
    });
    containerEl.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        platformFilter = btn.dataset.filter;
        render();
      });
    });
    containerEl.querySelector('#pl-pgn-toggle')?.addEventListener('click', () => {
      pgnOpen = !pgnOpen;
      pgnMessage = '';
      render();
      if (pgnOpen) containerEl.querySelector('#pl-pgn-text')?.focus();
    });
    containerEl.querySelector('#pl-pgn-save')?.addEventListener('click', () => {
      const text = containerEl.querySelector('#pl-pgn-text')?.value.trim() || '';
      if (!text) {
        pgnMessage = 'Paste some PGN text first.';
        render();
        return;
      }
      let inputs;
      try {
        inputs = gamesFromPgnText(text, { source: 'pgn', username });
      } catch {
        pgnMessage = 'We could not read that PGN. Paste a full game with moves, like 1. e4 e5 2. Nf3 …';
        render();
        return;
      }
      if (!inputs.length) {
        pgnMessage = 'No game found in that text. Paste a full PGN with moves, like 1. e4 e5 2. Nf3 …';
        render();
        return;
      }
      const result = addSavedGames(inputs);
      if (result.error && !result.added && !result.updated) {
        pgnMessage = 'This device could not save that game. Free up space and try again.';
        render();
        return;
      }
      pgnOpen = false;
      pgnMessage = '';
      platformFilter = 'all';
      render();
    });
  }

  render();
  return function cleanup() { destroyed = true; };
}
