/**
 * OpenReps Player Home Dashboard (#/ when player loaded, and #/player)
 * Clean, distraction-free liquid-glass Home layout built around:
 * 1. Ratings Strip — bespoke Rapid, Blitz, Bullet, Daily & Classical SVG logos
 * 2. Activity Heatmap — GitHub-style emerald contribution grid across real games & reps
 * 3. Game History — time-control icons, opponent avatars, +/-/= outcome badges,
 *    tabular Accuracy % or 1-tap Review trigger, and full-width View All Games CTA.
 */

import { listSavedGames, addSavedGames, gamesFromPgnText } from '../core/games-store.js';
import { getState } from '../core/storage.js';
import {
  PLATFORM_LABELS,
  TIME_CLASS_LABELS,
  timeClassSummaries,
  activityHeatmap,
  recentPlayerGames,
  playerPlatforms,
  opponentInGame,
  playerOutcome,
  playerColorInGame,
  shortTimeControl,
  relativeTime,
  reviewAccuracy,
} from '../core/player-stats.js';
import {
  getTimeControlLogoSvg,
  getReviewActionSvg,
  getPawnAvatarSvg,
  normalizeTimeClass,
} from '../components/time-icons.js';
import { navigate } from '../core/router.js';

const STYLE_ID = 'or-view-player-home-css';
const ALL_TIME_CLASSES = ['daily', 'rapid', 'blitz', 'bullet', 'classical'];

const AVATAR_PALETTES = [
  'linear-gradient(135deg, #d9534f, #a93226)',
  'linear-gradient(135deg, #2e86de, #1b4f72)',
  'linear-gradient(135deg, #27ae60, #196f3d)',
  'linear-gradient(135deg, #8e44ad, #5b2c6f)',
  'linear-gradient(135deg, #e67e22, #a04000)',
  'linear-gradient(135deg, #16a085, #0e6251)',
  'linear-gradient(135deg, #c0392b, #7b241c)',
  'linear-gradient(135deg, #3b82f6, #1d4ed8)',
];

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

function hashName(str) {
  let h = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function renderOpponentAvatar(name) {
  const clean = String(name || '').trim();
  const h = hashName(clean);
  // Alternate between clean monochrome pawn badge and rich initial tile for organic variety
  if (!clean || h % 3 === 0) {
    return `<span class="ph-opp-avatar pawn" aria-hidden="true">${getPawnAvatarSvg(22)}</span>`;
  }
  const bg = AVATAR_PALETTES[h % AVATAR_PALETTES.length];
  const letter = clean[0].toUpperCase();
  return `<span class="ph-opp-avatar" style="background:${bg};" aria-hidden="true">${escapeHtml(letter)}</span>`;
}

function formatCellTooltip(cell) {
  const d = new Date(cell.ts);
  const dateLabel = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  if (!cell.count) return `No chess activity on ${dateLabel}`;
  const parts = [];
  if (cell.games > 0) parts.push(`${cell.games} ${cell.games === 1 ? 'game' : 'games'}`);
  if (cell.reps > 0) parts.push(`${cell.reps} ${cell.reps === 1 ? 'rep' : 'reps'}`);
  const wld = [];
  if (cell.wins > 0) wld.push(`${cell.wins}W`);
  if (cell.losses > 0) wld.push(`${cell.losses}L`);
  if (cell.draws > 0) wld.push(`${cell.draws}D`);
  return `${parts.join(' · ')}${wld.length ? ` (${wld.join(' ')})` : ''} on ${dateLabel}`;
}

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .ph-page {
      max-width: 960px;
      margin: 0 auto;
      padding: 20px 18px 72px;
      color: var(--fg);
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    /* Compact Identity Header */
    .ph-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }
    .ph-id {
      display: flex;
      align-items: center;
      gap: 13px;
      min-width: 0;
    }
    .ph-user-avatar {
      width: 46px;
      height: 46px;
      border-radius: 14px;
      background: linear-gradient(135deg, var(--accent-strong), color-mix(in srgb, var(--accent-strong) 55%, #000));
      color: #fff;
      font-size: 16px;
      font-weight: 800;
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.28), 0 8px 20px rgba(0,0,0,0.24);
    }
    .ph-user-name {
      margin: 0;
      font-size: clamp(1.3rem, 2.5vw, 1.65rem);
      font-weight: 800;
      letter-spacing: -0.025em;
      line-height: 1.15;
    }
    .ph-user-meta {
      margin-top: 3px;
      font-size: 0.82rem;
      color: var(--fg-muted);
    }
    .ph-head-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    /* Section Headers */
    .ph-sec-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
    }
    .ph-sec-title {
      margin: 0;
      font-size: 1.18rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      display: inline-flex;
      align-items: center;
      gap: 9px;
    }
    .ph-count-pill {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--fg-muted);
      background: color-mix(in srgb, var(--fg) 10%, transparent);
      padding: 2px 9px;
      border-radius: 999px;
      font-variant-numeric: tabular-nums;
    }
    .ph-sec-link {
      font-size: 0.9rem;
      font-weight: 700;
      color: var(--fg-muted);
      text-decoration: none;
      transition: color 140ms ease;
    }
    .ph-sec-link:hover { color: var(--fg); }

    /* 1. Ratings Horizontal Strip (photo-3 inspired) */
    .ph-ratings-rail {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 720px) {
      .ph-ratings-rail {
        display: flex;
        overflow-x: auto;
        scroll-snap-type: x proximity;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
        padding-bottom: 4px;
        margin: 0 -18px;
        padding-left: 18px;
        padding-right: 18px;
      }
      .ph-ratings-rail::-webkit-scrollbar { display: none; }
      .ph-rating-card { flex: 0 0 132px; scroll-snap-align: start; }
    }
    .ph-rating-card {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 8px;
      padding: 18px 12px 16px;
      border-radius: 18px;
      text-decoration: none;
      color: var(--fg);
      background: color-mix(in srgb, var(--surface) 76%, transparent);
      backdrop-filter: blur(22px) saturate(165%);
      -webkit-backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.08), 0 10px 26px rgba(0, 0, 0, 0.22);
      transition: transform 160ms ease, border-color 160ms ease, background-color 160ms ease;
      touch-action: manipulation;
    }
    .ph-rating-card:hover {
      transform: translateY(-2px);
      border-color: color-mix(in srgb, var(--fg) 22%, transparent);
      background: color-mix(in srgb, var(--surface) 90%, transparent);
    }
    .ph-rating-logo {
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      filter: drop-shadow(0 5px 10px rgba(0, 0, 0, 0.26));
    }
    .ph-rating-val {
      font-size: 1.55rem;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.05;
      font-variant-numeric: tabular-nums;
      color: var(--fg);
    }
    .ph-rating-val.empty {
      color: var(--fg-muted);
      opacity: 0.6;
    }
    .ph-rating-label {
      font-size: 0.86rem;
      font-weight: 600;
      color: var(--fg-muted);
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .ph-rating-delta {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.7rem;
      font-weight: 800;
      padding: 1px 5px;
      border-radius: 6px;
    }
    .ph-rating-delta.up { color: #39d353; background: rgba(57, 211, 83, 0.14); }
    .ph-rating-delta.down { color: #ff5b57; background: rgba(255, 91, 87, 0.14); }

    /* 2. GitHub-Style Activity Heatmap Card (photo-1 inspired) */
    .ph-heat-card {
      padding: 18px 20px 16px;
      border-radius: 18px;
      background: color-mix(in srgb, var(--surface) 80%, transparent);
      backdrop-filter: blur(22px) saturate(165%);
      -webkit-backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px rgba(0, 0, 0, 0.22);
    }
    .ph-heat-scroll {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: thin;
      padding-bottom: 4px;
    }
    .ph-heat-inner {
      display: inline-flex;
      flex-direction: column;
      min-width: 100%;
    }
    .ph-heat-months {
      position: relative;
      height: 20px;
      margin-left: 36px;
      margin-bottom: 4px;
      font-size: 0.78rem;
      font-weight: 500;
      color: var(--fg-muted);
    }
    .ph-heat-month {
      position: absolute;
      top: 0;
      white-space: nowrap;
    }
    .ph-heat-body {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    .ph-heat-days {
      display: grid;
      grid-template-rows: repeat(7, 13px);
      gap: 4px;
      width: 28px;
      flex: 0 0 28px;
      font-size: 0.74rem;
      color: var(--fg-muted);
      line-height: 13px;
    }
    .ph-heat-grid {
      display: grid;
      grid-auto-flow: column;
      grid-template-rows: repeat(7, 13px);
      gap: 4px;
    }
    .ph-heat-cell {
      width: 13px;
      height: 13px;
      border-radius: 3px;
      border: 1px solid rgba(255, 255, 255, 0.04);
      padding: 0;
      cursor: pointer;
      transition: transform 110ms ease, outline-color 110ms ease;
    }
    .ph-heat-cell:hover { transform: scale(1.22); z-index: 2; }
    .ph-heat-cell.future { opacity: 0.25; cursor: default; pointer-events: none; }
    .ph-heat-cell.lv-0 { background: rgba(255, 255, 255, 0.065); }
    .ph-heat-cell.lv-1 { background: #0e4429; border-color: rgba(57, 211, 83, 0.14); }
    .ph-heat-cell.lv-2 { background: #006d32; border-color: rgba(57, 211, 83, 0.22); }
    .ph-heat-cell.lv-3 { background: #26a641; border-color: rgba(57, 211, 83, 0.34); }
    .ph-heat-cell.lv-4 { background: #39d353; border-color: rgba(140, 255, 160, 0.45); box-shadow: 0 0 8px rgba(57, 211, 83, 0.36); }

    :root[data-theme="light"] .ph-heat-cell { border-color: rgba(0, 0, 0, 0.05); }
    :root[data-theme="light"] .ph-heat-cell.lv-0 { background: rgba(0, 0, 0, 0.06); }
    :root[data-theme="light"] .ph-heat-cell.lv-1 { background: #9be9a8; }
    :root[data-theme="light"] .ph-heat-cell.lv-2 { background: #40c463; }
    :root[data-theme="light"] .ph-heat-cell.lv-3 { background: #30a14e; }
    :root[data-theme="light"] .ph-heat-cell.lv-4 { background: #216e39; box-shadow: none; }

    .ph-heat-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid color-mix(in srgb, var(--fg) 7%, transparent);
      font-size: 0.8rem;
      color: var(--fg-muted);
    }
    .ph-heat-legend {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-left: auto;
    }
    .ph-heat-legend .ph-heat-cell {
      width: 11px;
      height: 11px;
      cursor: default;
      pointer-events: none;
    }
    .ph-heat-legend span { margin: 0 3px; }

    /* 3. Game History Card (photo-2 inspired) */
    .ph-hist-card {
      padding: 18px 18px 16px;
      border-radius: 18px;
      background: color-mix(in srgb, var(--surface) 78%, transparent);
      backdrop-filter: blur(22px) saturate(165%);
      -webkit-backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px rgba(0, 0, 0, 0.22);
    }
    .ph-hist-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }
    .ph-hist-head-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .ph-col-acc {
      font-size: 0.88rem;
      font-weight: 700;
      color: var(--fg-muted);
    }
    .ph-pgn-box {
      margin-bottom: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px;
      border-radius: 13px;
      background: color-mix(in srgb, var(--fg) 4%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
    }
    .ph-pgn-box[hidden] { display: none !important; }
    .ph-hist-list {
      display: flex;
      flex-direction: column;
    }
    .ph-hist-row {
      display: grid;
      grid-template-columns: 28px 40px minmax(0, 1fr) 26px auto;
      align-items: center;
      gap: 12px;
      padding: 11px 6px;
      border-top: 1px solid color-mix(in srgb, var(--fg) 7%, transparent);
      text-decoration: none;
      color: var(--fg);
      border-radius: 10px;
      transition: background-color 130ms ease;
      touch-action: manipulation;
    }
    .ph-hist-row:first-child { border-top: none; }
    .ph-hist-row:hover { background: color-mix(in srgb, var(--fg) 5%, transparent); }

    .ph-tc-icon {
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
    }
    .ph-opp-avatar {
      width: 38px;
      height: 38px;
      border-radius: 9px;
      display: grid;
      place-items: center;
      font-size: 16px;
      font-weight: 800;
      color: #fff;
      flex: 0 0 auto;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.22);
    }
    .ph-opp-avatar.pawn {
      background: linear-gradient(180deg, #e5e7eb, #cfd4dc);
      color: #6b7280;
    }
    .ph-opp-main {
      min-width: 0;
    }
    .ph-opp-line {
      font-size: 0.96rem;
      font-weight: 700;
      color: var(--fg);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ph-opp-elo {
      font-weight: 500;
      color: var(--fg-muted);
      margin-left: 4px;
      font-variant-numeric: tabular-nums;
    }
    .ph-opp-sub {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 2px;
      font-size: 0.76rem;
      color: var(--fg-muted);
    }
    .ph-color-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      border: 1px solid color-mix(in srgb, var(--fg) 26%, transparent);
      display: inline-block;
    }
    .ph-color-dot.w { background: #f8fafc; }
    .ph-color-dot.b { background: #1e242b; }

    /* Outcome Square Badge (+ / - / =) */
    .ph-outcome-sq {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      display: grid;
      place-items: center;
      font-family: 'JetBrains Mono', monospace;
      font-size: 14px;
      font-weight: 900;
      line-height: 1;
      color: #111612;
    }
    .ph-outcome-sq.win { background: #77c043; color: #0e1f09; }
    .ph-outcome-sq.loss { background: #e05252; color: #fff; }
    .ph-outcome-sq.draw { background: color-mix(in srgb, var(--fg) 24%, transparent); color: var(--fg); }

    /* Right Accuracy / Review Tile */
    .ph-acc-pill {
      min-width: 58px;
      height: 38px;
      padding: 0 11px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      background: color-mix(in srgb, var(--fg) 8%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent);
      color: var(--fg);
    }
    .ph-acc-pill.high {
      background: rgba(88, 185, 71, 0.16);
      border-color: rgba(88, 185, 71, 0.36);
      color: #6ee05c;
    }
    :root[data-theme="light"] .ph-acc-pill.high { color: #24782e; }
    .ph-review-sq {
      width: 42px;
      height: 40px;
      border-radius: 11px;
      display: grid;
      place-items: center;
      background: linear-gradient(180deg, #86c94d, #5e9e35);
      color: #fff;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.34), 0 4px 12px rgba(94, 158, 53, 0.34);
      transition: filter 130ms ease, transform 130ms ease;
    }
    .ph-hist-row:hover .ph-review-sq { filter: brightness(1.08); transform: scale(1.03); }

    .ph-view-all-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 46px;
      margin-top: 12px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--fg) 10%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      color: var(--fg);
      font-size: 0.94rem;
      font-weight: 700;
      text-decoration: none;
      transition: background-color 140ms ease;
      touch-action: manipulation;
    }
    .ph-view-all-btn:hover { background: color-mix(in srgb, var(--fg) 16%, transparent); }

    @media (max-width: 540px) {
      .ph-page { padding: 14px 14px 64px; gap: 20px; }
      .ph-hist-card { padding: 16px 14px 14px; }
      .ph-hist-row { grid-template-columns: 24px 34px minmax(0, 1fr) 22px auto; gap: 9px; padding: 10px 2px; }
      .ph-opp-avatar { width: 34px; height: 34px; border-radius: 8px; font-size: 14px; }
      .ph-review-sq { width: 38px; height: 36px; }
    }
  `;
  document.head.appendChild(style);
}

export function renderPlayer(containerEl) {
  ensureStyles();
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
            <p class="cr-hero-sub">Import your chess.com or lichess.org username to view your Ratings, Activity Heatmap, and Game History.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
              <a class="cr-btn-primary" href="#/landing">Load a player &rarr;</a>
              <a class="cr-btn-glass" href="#/play">Play vs Bots</a>
            </div>
          </div>
        </div>`;
      return;
    }

    const all = getGames();
    const summaries = timeClassSummaries(all, username, platform);
    const summaryMap = new Map(summaries.map((s) => [s.timeClass, s]));

    // Show played time classes first (preserving Daily/Rapid/Blitz/Bullet/Classical elegance),
    // followed by any unplayed classes so every custom logo is represented.
    const playedClasses = ALL_TIME_CLASSES.filter((tc) => summaryMap.has(tc));
    const unplayedClasses = ALL_TIME_CLASSES.filter((tc) => !summaryMap.has(tc));
    const orderedClasses = [...playedClasses, ...unplayedClasses];

    const ratingCards = orderedClasses.map((tc) => {
      const found = summaryMap.get(tc);
      return {
        tc,
        label: TIME_CLASS_LABELS[tc] || tc,
        rating: found && found.latestRating !== null ? String(found.latestRating) : '—',
        hasRating: Boolean(found && found.latestRating !== null),
        delta: found?.change ?? null,
      };
    });

    const heat = activityHeatmap(all, username, {
      weeks: 26,
      streakHistory: state.streak?.history || null,
    });
    const defaultHeatSummary = heat.totalCount > 0
      ? `${heat.totalCount} ${heat.totalCount === 1 ? 'game & rep' : 'games & reps'} in the last 6 months · ${heat.activeDays} active ${heat.activeDays === 1 ? 'day' : 'days'}`
      : 'Play or import games to light up your activity map';

    const platforms = playerPlatforms(all, username);
    if (platformFilter !== 'all' && !platforms.includes(platformFilter)) platformFilter = 'all';
    const playerGamesCount = recentPlayerGames(all, username, { platform: platformFilter, limit: 9999 }).length;
    const recent = recentPlayerGames(all, username, { platform: platformFilter, limit: 8 });

    // Month header positioning (each column is 13px cell + 4px gap = 17px)
    const COL_STEP = 17;

    containerEl.innerHTML = `
      <div class="ph-page">
        <!-- PLAYER HEADER -->
        <header class="ph-head">
          <div class="ph-id">
            <span class="ph-user-avatar" aria-hidden="true">${escapeHtml(initials(username))}</span>
            <div>
              <h1 class="ph-user-name">${escapeHtml(username)}</h1>
              <div class="ph-user-meta">${escapeHtml(PLATFORM_LABELS[platform] || platform)} &middot; ${all.length} saved ${all.length === 1 ? 'game' : 'games'}</div>
            </div>
          </div>
          <div class="ph-head-actions">
            <a class="cr-btn-glass" href="#/landing">Switch player</a>
            <a class="cr-btn-primary" href="#/play" style="height:38px;padding:0 15px;font-size:0.84rem;">Play Bots</a>
          </div>
        </header>

        <!-- 1. RATINGS STRIP WITH BESPOKE LOGOS -->
        <section aria-label="Ratings">
          <div class="ph-sec-head">
            <h2 class="ph-sec-title">Ratings</h2>
            <a class="ph-sec-link" href="#/report">View All</a>
          </div>
          <div class="ph-ratings-rail">
            ${ratingCards.map((c) => `
              <a class="ph-rating-card" href="#/report" aria-label="${escapeHtml(c.label)} rating ${escapeHtml(c.rating)}">
                <div class="ph-rating-logo">${getTimeControlLogoSvg(c.tc, 44)}</div>
                <div class="ph-rating-val${c.hasRating ? '' : ' empty'}">${escapeHtml(c.rating)}</div>
                <div class="ph-rating-label">
                  <span>${escapeHtml(c.label)}</span>
                  ${c.delta !== null && c.delta !== 0
                    ? `<span class="ph-rating-delta ${c.delta > 0 ? 'up' : 'down'}">${c.delta > 0 ? '+' : ''}${c.delta}</span>`
                    : ''}
                </div>
              </a>
            `).join('')}
          </div>
        </section>

        <!-- 2. GITHUB-STYLE ACTIVITY HEATMAP -->
        <section class="ph-heat-card" aria-label="Activity heatmap">
          <div class="ph-heat-scroll" id="ph-heat-scroll">
            <div class="ph-heat-inner">
              <div class="ph-heat-months" style="width:${heat.weeks.length * COL_STEP}px;">
                ${heat.monthLabels.map((m) => `
                  <span class="ph-heat-month" style="left:${m.week * COL_STEP}px;">${escapeHtml(m.label)}</span>
                `).join('')}
              </div>
              <div class="ph-heat-body">
                <div class="ph-heat-days" aria-hidden="true">
                  <span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span>
                </div>
                <div class="ph-heat-grid" role="grid" aria-label="Daily chess activity over the last 6 months">
                  ${heat.weeks.map((col) => col.map((cell) => {
                    const tip = formatCellTooltip(cell);
                    return `<button type="button" class="ph-heat-cell lv-${cell.level}${cell.future ? ' future' : ''}" data-heat-tip="${escapeHtml(tip)}" title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}"></button>`;
                  }).join('')).join('')}
                </div>
              </div>
            </div>
          </div>
          <div class="ph-heat-foot">
            <span id="ph-heat-status">${escapeHtml(defaultHeatSummary)}</span>
            <div class="ph-heat-legend" aria-hidden="true">
              <span>Less</span>
              <span class="ph-heat-cell lv-0"></span>
              <span class="ph-heat-cell lv-1"></span>
              <span class="ph-heat-cell lv-2"></span>
              <span class="ph-heat-cell lv-3"></span>
              <span class="ph-heat-cell lv-4"></span>
              <span>More</span>
            </div>
          </div>
        </section>

        <!-- 3. GAME HISTORY -->
        <section class="ph-hist-card" aria-label="Game History">
          <div class="ph-hist-head">
            <h2 class="ph-sec-title">
              <span>Game History</span>
              <span class="ph-count-pill">${playerGamesCount}</span>
            </h2>
            <div class="ph-hist-head-right">
              ${platforms.length > 1 ? `
                <div style="display:inline-flex;gap:4px;">
                  <button type="button" class="cr-btn-glass" data-pf="all" style="height:28px;padding:0 9px;font-size:0.74rem;${platformFilter === 'all' ? 'border-color:var(--accent-strong);color:var(--accent);' : ''}">All</button>
                  ${platforms.map((p) => `<button type="button" class="cr-btn-glass" data-pf="${p}" style="height:28px;padding:0 9px;font-size:0.74rem;${platformFilter === p ? 'border-color:var(--accent-strong);color:var(--accent);' : ''}">${escapeHtml(PLATFORM_LABELS[p] || p)}</button>`).join('')}
                </div>` : ''}
              <button type="button" id="pl-pgn-toggle" class="cr-btn-glass" style="height:28px;padding:0 9px;font-size:0.74rem;">+ PGN</button>
              <span class="ph-col-acc">Accuracy</span>
            </div>
          </div>

          <div class="ph-pgn-box" id="ph-pgn-box" ${pgnOpen ? '' : 'hidden'}>
            <textarea id="pl-pgn-text" rows="3" placeholder="Paste PGN moves here…" style="width:100%;min-height:74px;padding:8px 10px;border-radius:10px;border:1px solid var(--glass-hairline-strong);background:var(--surface-2);color:var(--fg);font-family:var(--font-mono);font-size:0.8rem;box-sizing:border-box;"></textarea>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span style="font-size:0.78rem;color:var(--bad);">${escapeHtml(pgnMessage)}</span>
              <button type="button" id="pl-pgn-save" class="cr-btn-primary" style="height:34px;padding:0 14px;font-size:0.82rem;">Save &amp; Review</button>
            </div>
          </div>

          <div class="ph-hist-list">
            ${recent.length ? recent.map((game) => {
              const outcome = playerOutcome(game, username) || 'draw';
              const opp = opponentInGame(game, username);
              const colour = playerColorInGame(game, username);
              const acc = reviewAccuracy(game, username);
              const tc = normalizeTimeClass(game);
              const href = `#/analysis?game=${encodeURIComponent(game.id)}&tab=review`;
              const outcomeChar = outcome === 'win' ? '+' : outcome === 'loss' ? '−' : '=';
              const outcomeTitle = outcome === 'win' ? 'Win' : outcome === 'loss' ? 'Loss' : 'Draw';
              return `
                <a class="ph-hist-row" href="${href}">
                  <span class="ph-tc-icon" title="${escapeHtml(TIME_CLASS_LABELS[tc] || tc)}">${getTimeControlLogoSvg(tc, 24)}</span>
                  ${renderOpponentAvatar(opp.name)}
                  <div class="ph-opp-main">
                    <div class="ph-opp-line">
                      <span>${escapeHtml(opp.name)}</span>
                      ${opp.rating ? `<span class="ph-opp-elo">(${opp.rating})</span>` : ''}
                    </div>
                    <div class="ph-opp-sub">
                      ${colour ? `<span class="ph-color-dot ${colour}" aria-hidden="true"></span>` : ''}
                      <span>${escapeHtml(shortTimeControl(game) || PLATFORM_LABELS[game.source] || game.source)}</span>
                      ${relativeTime(game.dateTs) ? `<span>&middot; ${escapeHtml(relativeTime(game.dateTs))}</span>` : ''}
                    </div>
                  </div>
                  <span class="ph-outcome-sq ${outcome}" title="${outcomeTitle}" aria-label="${outcomeTitle}">${outcomeChar}</span>
                  ${game.review && acc !== null
                    ? `<span class="ph-acc-pill${acc >= 80 ? ' high' : ''}" title="Game Review Accuracy">${acc.toFixed(1)}%</span>`
                    : `<span class="ph-review-sq" title="Run Game Review" aria-label="Run Game Review">${getReviewActionSvg(19)}</span>`
                  }
                </a>
              `;
            }).join('') : `<p class="cr-hero-sub" style="padding:18px 4px;">No games saved yet. <a href="#/games" style="color:var(--accent);">Import games</a> or tap <strong>+ PGN</strong> above.</p>`}
          </div>

          <a class="ph-view-all-btn" href="#/games">View All Games</a>
        </section>
      </div>
    `;

    // Scroll heatmap to latest month on narrow viewports
    const heatScroll = containerEl.querySelector('#ph-heat-scroll');
    if (heatScroll) {
      heatScroll.scrollLeft = heatScroll.scrollWidth;
    }

    // Live tooltip status readout when hovering or tapping heatmap cells
    const statusEl = containerEl.querySelector('#ph-heat-status');
    containerEl.querySelectorAll('.ph-heat-cell[data-heat-tip]').forEach((cellEl) => {
      const show = () => { if (statusEl) statusEl.textContent = cellEl.dataset.heatTip || defaultHeatSummary; };
      cellEl.addEventListener('mouseenter', show);
      cellEl.addEventListener('focus', show);
      cellEl.addEventListener('click', show);
    });
    containerEl.querySelector('.ph-heat-grid')?.addEventListener('mouseleave', () => {
      if (statusEl) statusEl.textContent = defaultHeatSummary;
    });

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

  const onSynced = () => {
    if (!destroyed) render();
  };
  window.addEventListener('cavalier:games-synced', onSynced);

  render();
  return () => {
    destroyed = true;
    window.removeEventListener('cavalier:games-synced', onSynced);
  };
}
