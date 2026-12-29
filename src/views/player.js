/**
 * Unified Liquid-Glass Player Bento Dashboard (#/ when loaded & #/player)
 * Shows rating strip across time controls, recent games with W/L/D bars and
 * instant PGN import, last 7 days activity + blunder puzzle queue, opening
 * repertoire FSRS progress, and quick tool launchers.
 */

import { listSavedGames, addSavedGames, gamesFromPgnText } from '../core/games-store.js';
import { blunderPuzzleCounts } from '../core/blunder-puzzles.js';
import { getState, getTotalDueCount, getCourseStats, getLastActiveCourseId } from '../core/storage.js';
import { getAllCourses, getCourseBySlug } from '../data/courses.js';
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
} from '../core/player-stats.js';
import { navigate } from '../core/router.js';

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
  if (!parts.length) return '♟';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function renderPlayer(containerEl) {
  let destroyed = false;
  const state = getState();
  const profile = state.profile || {};
  const username = profile.lastPlayerUser || profile.chessComUser || profile.lichessUser || '';
  const platform = ['chesscom', 'lichess'].includes(profile.lastPlayerPlatform)
    ? profile.lastPlayerPlatform
    : (profile.lichessUser && !profile.chessComUser ? 'lichess' : 'chesscom');

  let platformFilter = 'all';
  let pgnOpen = false;
  let pgnMessage = '';

  function getGames() {
    try { return listSavedGames() || []; } catch { return []; }
  }

  function render() {
    if (destroyed) return;
    if (!username) {
      containerEl.innerHTML = `
        <div class="cr-page">
          <div class="cr-glass cr-card-pad" style="max-width:560px;margin:40px auto;text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
            <h1 class="cr-dash-name">No player loaded yet</h1>
            <p class="cr-hero-sub">Import your chess.com or lichess.org username to see your rating strip, recent games, performance report, and personalized blunder puzzles.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
              <a class="cr-btn-primary" href="#/landing">Load a player &rarr;</a>
              <a class="cr-btn-glass" href="#/learn">Browse Openings</a>
            </div>
          </div>
        </div>`;
      return;
    }

    const all = getGames();
    const summaries = timeClassSummaries(all, username, platform);
    const week = lastSevenDays(all, username, platform);
    let puzzles = { due: 0, total: 0 };
    try { puzzles = blunderPuzzleCounts() || puzzles; } catch { /* ignore */ }

    const allCourses = getAllCourses();
    const dueCourses = getTotalDueCount(allCourses);
    const lastCourse = getCourseBySlug(getLastActiveCourseId()) || allCourses[0];
    let totalDiscovered = 0;
    for (const c of allCourses) totalDiscovered += getCourseStats(c).discovered;

    const topRatings = ['bullet', 'blitz', 'rapid'].map((tc) => {
      const found = summaries.find((s) => s.timeClass === tc);
      const label = tc[0].toUpperCase() + tc.slice(1);
      if (!found || found.latestRating === null) {
        return { label, rating: '—', delta: null, sub: 'No games loaded' };
      }
      return {
        label,
        rating: String(found.latestRating),
        delta: found.change,
        sub: `${found.games} ${found.games === 1 ? 'game' : 'games'}`,
      };
    });

    const platforms = playerPlatforms(all, username);
    if (platformFilter !== 'all' && !platforms.includes(platformFilter)) platformFilter = 'all';
    const recent = recentPlayerGames(all, username, { platform: platformFilter, limit: 8 });
    const maxDay = Math.max(1, ...week.daily.map((d) => d.count));

    containerEl.innerHTML = `
      <div class="cr-page">
        <!-- HEADER -->
        <header class="cr-dash-head">
          <div class="cr-dash-identity">
            <span class="cr-dash-avatar" aria-hidden="true">${escapeHtml(initials(username))}</span>
            <div>
              <h1 class="cr-dash-name">${escapeHtml(username)}</h1>
              <div class="cr-dash-meta">${escapeHtml(PLATFORM_LABELS[platform] || platform)} · ${all.length} saved ${all.length === 1 ? 'game' : 'games'} on this device</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="cr-btn-glass" href="#/landing">Switch player</a>
            <a class="cr-btn-primary" href="#/games" style="height:40px;padding:0 16px;font-size:0.86rem;">Review Games</a>
          </div>
        </header>

        <!-- 4-CARD RATING & MASTERY STRIP -->
        <section class="cr-rating-strip" aria-label="Ratings and training overview">
          ${topRatings.map((r) => `
            <a class="cr-glass cr-glass-interactive cr-stat-card" href="#/report">
              <span class="cr-stat-label">${r.label}</span>
              <div class="cr-stat-val-row">
                <span class="cr-stat-val">${r.rating}</span>
                ${r.delta !== null ? `<span class="cr-stat-delta ${r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : 'flat'}">${r.delta > 0 ? '+' : ''}${r.delta}</span>` : ''}
              </div>
              <span class="cr-stat-sub">${r.sub}</span>
            </a>
          `).join('')}
          <a class="cr-glass cr-glass-interactive cr-stat-card" href="${dueCourses > 0 ? '#/review' : '#/learn'}">
            <span class="cr-stat-label">Opening Mastery</span>
            <div class="cr-stat-val-row">
              <span class="cr-stat-val">${totalDiscovered}</span>
              ${dueCourses > 0 ? `<span class="cr-stat-delta up">${dueCourses} due</span>` : ''}
            </div>
            <span class="cr-stat-sub">FSRS-5 lines learned</span>
          </a>
        </section>

        <!-- 2-COLUMN LIQUID-GLASS BENTO -->
        <div class="cr-dash-grid">
          <!-- LEFT: RECENT GAMES -->
          <section class="cr-glass cr-card-pad" aria-label="Recent games">
            <div class="cr-card-head">
              <div>
                <div class="cr-card-kicker">Game Analysis</div>
                <h2 class="cr-card-title">Recent Games</h2>
              </div>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                ${platforms.length > 1 ? `
                  <div style="display:inline-flex;gap:4px;">
                    <button type="button" class="cr-btn-glass" data-pf="all" style="height:30px;padding:0 10px;font-size:0.76rem;${platformFilter === 'all' ? 'border-color:var(--accent-strong);color:var(--accent);' : ''}">All</button>
                    ${platforms.map((p) => `<button type="button" class="cr-btn-glass" data-pf="${p}" style="height:30px;padding:0 10px;font-size:0.76rem;${platformFilter === p ? 'border-color:var(--accent-strong);color:var(--accent);' : ''}">${escapeHtml(PLATFORM_LABELS[p] || p)}</button>`).join('')}
                  </div>` : ''}
                <button type="button" id="pl-pgn-toggle" class="cr-btn-glass" style="height:30px;padding:0 10px;font-size:0.76rem;">+ Paste PGN</button>
              </div>
            </div>

            ${pgnOpen ? `
              <div style="margin-bottom:12px;display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:14px;background:var(--glass-pill-bg);border:1px solid var(--glass-hairline);">
                <textarea id="pl-pgn-text" class="ol-pgn-area" rows="3" placeholder="Paste PGN moves here…" style="width:100%;min-height:74px;padding:8px 10px;border-radius:10px;border:1px solid var(--glass-hairline-strong);background:var(--paper-raised);color:var(--ink);font-family:var(--font-mono);font-size:0.78rem;box-sizing:border-box;"></textarea>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span style="font-size:0.78rem;color:var(--bad);">${escapeHtml(pgnMessage)}</span>
                  <button type="button" id="pl-pgn-save" class="cr-btn-primary" style="height:34px;padding:0 14px;font-size:0.82rem;">Save &amp; Review</button>
                </div>
              </div>
            ` : ''}

            <div>
              ${recent.length ? recent.map((game) => {
                const outcome = playerOutcome(game, username);
                const opp = opponentInGame(game, username);
                const colour = playerColorInGame(game, username);
                const acc = reviewAccuracy(game, username);
                const href = `#/analysis?game=${encodeURIComponent(game.id)}&tab=review`;
                return `
                  <a class="cr-game-row" href="${href}">
                    <span class="cr-game-bar ${outcome || 'draw'}" aria-hidden="true"></span>
                    <div class="cr-game-info">
                      <div class="cr-game-opp">${escapeHtml(opp.name)}${opp.rating ? ` <span style="color:var(--ink-muted);font-weight:500;">(${opp.rating})</span>` : ''}</div>
                      <div class="cr-game-sub">
                        ${colour ? `<span class="pl-colour-sq ${colour === 'w' ? 'white' : 'black'}" style="width:11px;height:11px;border-radius:3px;"></span>` : ''}
                        <span>${escapeHtml(shortTimeControl(game) || PLATFORM_LABELS[game.source] || game.source)}</span>
                        ${relativeTime(game.dateTs) ? `<span>· ${escapeHtml(relativeTime(game.dateTs))}</span>` : ''}
                      </div>
                    </div>
                    ${game.review && acc !== null
                      ? `<span style="font-weight:700;font-size:0.96rem;font-variant-numeric:tabular-nums;">${acc.toFixed(1)}%</span>`
                      : `<span style="padding:5px 11px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-size:0.76rem;font-weight:600;">Review</span>`
                    }
                  </a>
                `;
              }).join('') : `<p class="cr-hero-sub" style="padding:16px 0;">No games saved for this filter yet. <a href="#/games" style="color:var(--accent);">Import games</a> or paste a PGN above.</p>`}
            </div>

            <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--glass-hairline);display:flex;justify-content:space-between;align-items:center;">
              <a href="#/games" style="font-size:0.84rem;font-weight:600;color:var(--accent);text-decoration:none;">View all games &rarr;</a>
              <a href="#/report" style="font-size:0.84rem;font-weight:600;color:var(--ink-muted);text-decoration:none;">Full performance report &rarr;</a>
            </div>
          </section>

          <!-- RIGHT COLUMN STACK -->
          <div class="cr-dash-col-right">
            <!-- LAST 7 DAYS + BLUNDER PUZZLES -->
            <section class="cr-glass cr-card-pad" aria-label="Last 7 days and blunder puzzles">
              <div class="cr-card-head">
                <div>
                  <div class="cr-card-kicker">Last 7 Days</div>
                  <h2 class="cr-card-title">${week.total} ${week.total === 1 ? 'game' : 'games'} · <span style="color:var(--ios-green);">${week.wins}W</span> <span style="color:var(--ios-red);">${week.losses}L</span> <span style="color:var(--ink-muted);">${week.draws}D</span></h2>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;height:68px;align-items:end;margin:10px 0 14px;">
                ${week.daily.map((d) => {
                  const pct = d.count ? Math.max(18, Math.round((d.count / maxDay) * 100)) : 6;
                  const lbl = new Date(d.ts).toLocaleDateString(undefined, { weekday: 'narrow' });
                  return `
                    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;justify-content:flex-end;">
                      <div style="width:100%;height:${pct}%;border-radius:6px;background:${d.count ? 'var(--accent-strong)' : 'var(--glass-pill-bg)'};"></div>
                      <span style="font-size:0.68rem;color:var(--ink-faint);font-weight:600;">${escapeHtml(lbl)}</span>
                    </div>
                  `;
                }).join('')}
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:12px;border-top:1px solid var(--glass-hairline);">
                <div>
                  <div style="font-size:0.86rem;font-weight:700;">Fix your Blunders</div>
                  <div style="font-size:0.78rem;color:var(--ink-muted);">${puzzles.due > 0 ? `${puzzles.due} puzzle${puzzles.due === 1 ? '' : 's'} due from your games` : 'Review games to extract mistake puzzles'}</div>
                </div>
                <a class="cr-btn-primary" href="#/blunder-puzzles" style="height:36px;padding:0 14px;font-size:0.82rem;">Train &rarr;</a>
              </div>
            </section>

            <!-- OPENING REPERTOIRE CARD -->
            <section class="cr-glass cr-card-pad" aria-label="Opening repertoire">
              <div class="cr-card-head">
                <div>
                  <div class="cr-card-kicker">FSRS-5 Repertoire</div>
                  <h2 class="cr-card-title">${escapeHtml(lastCourse?.title || 'The Italian Game')}</h2>
                </div>
                ${dueCourses > 0 ? `<span class="or-sb-badge">${dueCourses} due</span>` : ''}
              </div>
              <p class="cr-feature-desc" style="margin-bottom:14px;">
                Drill lines move-by-move with spaced repetition and transposition-aware gap analysis.
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <a class="cr-btn-primary" href="#/opening/${encodeURIComponent(lastCourse?.slug || 'italian-game')}" style="height:38px;padding:0 15px;font-size:0.84rem;">Continue Course &rarr;</a>
                <a class="cr-btn-glass" href="#/learn" style="height:38px;padding:0 14px;font-size:0.84rem;">All ${allCourses.length} Courses</a>
              </div>
            </section>

            <!-- QUICK TOOLS BENTO -->
            <section class="cr-glass cr-card-pad" aria-label="Chess tools">
              <div class="cr-card-kicker" style="margin-bottom:10px;">Quick Launch</div>
              <div class="cr-quick-tools">
                <a class="cr-tool-tile" href="#/analysis"><strong>Board Analysis</strong><span>Stockfish &amp; FEN/PGN</span></a>
                <a class="cr-tool-tile" href="#/report"><strong>Full Report</strong><span>Trends &amp; openings</span></a>
                <a class="cr-tool-tile" href="#/tree"><strong>Repertoire Tree</strong><span>Coverage &amp; gaps</span></a>
                <a class="cr-tool-tile" href="#/endgames"><strong>Endgame Arena</strong><span>Bot sparring</span></a>
              </div>
            </section>
          </div>
        </div>
      </div>
    `;

    containerEl.querySelectorAll('[data-pf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        platformFilter = btn.dataset.pf || 'all';
        render();
      });
    });

    containerEl.querySelector('#pl-pgn-toggle')?.addEventListener('click', () => {
      pgnOpen = !pgnOpen;
      pgnMessage = '';
      render();
    });

    containerEl.querySelector('#pl-pgn-save')?.addEventListener('click', () => {
      const raw = (containerEl.querySelector('#pl-pgn-text')?.value || '').trim();
      const parsed = gamesFromPgnText(raw, { username });
      if (!parsed.length) {
        pgnMessage = 'Could not read moves from that PGN.';
        render();
        return;
      }
      addSavedGames(parsed);
      navigate(`/analysis?game=${encodeURIComponent(parsed[0].id)}&tab=review`);
    });
  }

  render();
  return () => { destroyed = true; };
}
