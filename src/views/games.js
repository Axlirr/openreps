/**
 * Cavalier — My Games (#/games)
 * Sleek Apple Liquid-Glass Game Library matching the Home Dashboard:
 * - Compact header with 1-click Sync, + Import/PGN drawer toggle, and Review All CTA
 * - Unified glass filter bar (Outcome pills, Time-control pills with bespoke SVG logos, Search)
 * - Clean hairline-divided Game History list with bespoke time logos, opponent avatars,
 *   +/-/= outcome badges, tabular Accuracy % pills or 1-tap Review buttons, and subtle 2-tap delete.
 */

import {
  MAX_SAVED_GAMES,
  listSavedGames,
  savedGamesCounts,
  addSavedGames,
  saveGameReview,
  deleteSavedGame,
  gamesFromPgnText,
} from '../core/games-store.js';
import { reviewPgnGame, currentEnginePreset } from '../core/review-runner.js';
import { fetchChessComGames, fetchLichessGames } from '../core/lichess-api.js';
import { getState, getSettings, updateProfile } from '../core/storage.js';
import { syncBlunderPuzzlesFromGames } from '../core/blunder-puzzles.js';
import {
  getTimeControlLogoSvg,
  getReviewActionSvg,
  getPawnAvatarSvg,
  normalizeTimeClass,
} from '../components/time-icons.js';
import { showToast } from '../components/modals.js';

const STYLE_ID = 'or-view-games-css';
const IMPORT_COUNTS = [10, 25, 50, 100];
const OUTCOME_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'win', label: 'Wins' },
  { id: 'loss', label: 'Losses' },
  { id: 'draw', label: 'Draws' },
];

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

const TRASH_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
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
  if (!clean || h % 3 === 0) {
    return `<span class="gm-opp-avatar pawn" aria-hidden="true">${getPawnAvatarSvg(21)}</span>`;
  }
  const bg = AVATAR_PALETTES[h % AVATAR_PALETTES.length];
  return `<span class="gm-opp-avatar" style="background:${bg};" aria-hidden="true">${escapeHtml(clean[0].toUpperCase())}</span>`;
}

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .gm-page {
      max-width: 960px;
      margin: 0 auto;
      padding: 20px 18px 72px;
      color: var(--fg);
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    /* Header */
    .gm-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }
    .gm-title-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 3px 0 4px;
    }
    .gm-title {
      margin: 0;
      font-size: clamp(1.5rem, 3vw, 1.95rem);
      font-weight: 850;
      letter-spacing: -0.025em;
      line-height: 1.1;
    }
    .gm-count-pill {
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--fg-muted);
      background: color-mix(in srgb, var(--fg) 10%, transparent);
      padding: 3px 10px;
      border-radius: 999px;
      font-variant-numeric: tabular-nums;
    }
    .gm-sub {
      margin: 0;
      font-size: 0.86rem;
      color: var(--fg-muted);
    }
    .gm-head-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .gm-action-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 38px;
      padding: 0 14px;
      border-radius: 11px;
      font-family: inherit;
      font-size: 0.84rem;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent);
      background: color-mix(in srgb, var(--surface) 80%, transparent);
      color: var(--fg);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease;
      touch-action: manipulation;
    }
    .gm-action-btn:hover:not(:disabled) {
      background: color-mix(in srgb, var(--fg) 10%, transparent);
      border-color: color-mix(in srgb, var(--fg) 22%, transparent);
    }
    .gm-action-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .gm-action-btn.primary {
      background: var(--accent-strong);
      border-color: transparent;
      color: #fff;
      box-shadow: 0 6px 20px color-mix(in srgb, var(--accent) 32%, transparent);
    }
    .gm-action-btn.primary:hover:not(:disabled) { filter: brightness(1.08); }
    .gm-action-btn.emerald {
      background: linear-gradient(180deg, #86c94d, #5e9e35);
      border-color: transparent;
      color: #fff;
      box-shadow: 0 6px 18px rgba(94, 158, 53, 0.3);
    }
    .gm-action-btn.emerald:hover:not(:disabled) { filter: brightness(1.08); }

    /* Glass Card Primitive */
    .gm-glass-card {
      padding: 18px;
      border-radius: 18px;
      background: color-mix(in srgb, var(--surface) 78%, transparent);
      backdrop-filter: blur(22px) saturate(165%);
      -webkit-backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px rgba(0, 0, 0, 0.22);
    }

    /* Import / PGN Collapsible Drawer */
    .gm-import-drawer {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
    }
    .gm-import-drawer[hidden] { display: none !important; }
    @media (max-width: 780px) { .gm-import-drawer { grid-template-columns: 1fr; } }
    .gm-card-h { margin: 0 0 4px; font-size: 1rem; font-weight: 800; }
    .gm-card-p { margin: 0 0 14px; font-size: 0.82rem; color: var(--fg-muted); line-height: 1.45; }
    .gm-field-lbl { display: block; font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--fg-muted); margin: 12px 0 6px; }
    .gm-field-lbl:first-of-type { margin-top: 0; }
    .gm-seg {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 4px;
      padding: 3px;
      border-radius: 11px;
      background: color-mix(in srgb, var(--fg) 6%, transparent);
    }
    .gm-seg-btn {
      min-height: 32px;
      padding: 0 12px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--fg-muted);
      font-family: inherit;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      touch-action: manipulation;
    }
    .gm-seg-btn:hover:not(:disabled) { color: var(--fg); }
    .gm-seg-btn[aria-pressed="true"] {
      background: var(--accent-strong);
      color: #fff;
      box-shadow: 0 2px 8px color-mix(in srgb, var(--accent) 30%, transparent);
    }
    .gm-seg-btn:disabled { opacity: 0.45; cursor: not-allowed; }

    .gm-input, .gm-textarea {
      width: 100%;
      padding: 9px 12px;
      border-radius: 11px;
      border: 1px solid color-mix(in srgb, var(--fg) 13%, transparent);
      background: color-mix(in srgb, var(--surface-2) 88%, transparent);
      color: var(--fg);
      font-family: inherit;
      font-size: 0.88rem;
      box-sizing: border-box;
    }
    .gm-input:focus, .gm-textarea:focus { outline: 2px solid var(--accent-strong); outline-offset: 1px; }
    .gm-textarea { min-height: 92px; resize: vertical; font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; line-height: 1.45; }
    .gm-file-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; flex-wrap: wrap; }

    /* Slim Batch Review Banner */
    .gm-batch-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      padding: 13px 16px;
      border-radius: 15px;
      background: color-mix(in srgb, var(--accent) 10%, var(--surface));
      border: 1px solid color-mix(in srgb, var(--accent) 26%, transparent);
    }
    .gm-batch-banner[hidden] { display: none !important; }
    .gm-progress-wrap { width: 100%; margin-top: 8px; }
    .gm-progress { height: 7px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--fg) 12%, transparent); }
    .gm-progress-bar { height: 100%; width: 0; background: var(--accent-strong); transition: width 160ms ease; }
    .gm-status { margin: 6px 0 0; font-size: 0.8rem; font-weight: 600; color: var(--fg-muted); }
    .gm-status-error { color: #ff5b57; }
    .gm-status:empty { display: none; }

    /* Unified Filter Bar */
    .gm-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding: 11px 14px;
      border-radius: 16px;
      background: color-mix(in srgb, var(--surface) 76%, transparent);
      backdrop-filter: blur(18px) saturate(150%);
      -webkit-backdrop-filter: blur(18px) saturate(150%);
      border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
    }
    .gm-toolbar[hidden] { display: none !important; }
    .gm-toolbar-left {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .gm-search-wrap {
      flex: 1 1 200px;
      max-width: 280px;
      min-width: 160px;
    }
    .gm-search-wrap .gm-input {
      height: 36px;
      padding: 0 12px;
      font-size: 0.84rem;
    }

    /* Unified Game History List Card */
    .gm-list-card {
      padding: 16px 18px 14px;
      border-radius: 18px;
      background: color-mix(in srgb, var(--surface) 78%, transparent);
      backdrop-filter: blur(22px) saturate(165%);
      -webkit-backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px rgba(0, 0, 0, 0.22);
    }
    .gm-list-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 10px;
    }
    .gm-list-head-left {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .gm-list-title {
      margin: 0;
      font-size: 1.08rem;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .gm-quick-links {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      font-size: 0.8rem;
    }
    .gm-quick-links a {
      color: var(--accent);
      font-weight: 700;
      text-decoration: none;
    }
    .gm-quick-links a:hover { text-decoration: underline; }
    .gm-col-acc {
      font-size: 0.84rem;
      font-weight: 700;
      color: var(--fg-muted);
      padding-right: 40px;
    }

    .gm-list { display: flex; flex-direction: column; }
    .gm-row {
      display: grid;
      grid-template-columns: 28px 40px minmax(0, 1fr) 26px auto 34px;
      align-items: center;
      gap: 12px;
      padding: 11px 6px;
      border-top: 1px solid color-mix(in srgb, var(--fg) 7%, transparent);
      border-radius: 10px;
      cursor: pointer;
      transition: background-color 130ms ease;
      touch-action: manipulation;
    }
    .gm-row:first-child { border-top: none; }
    .gm-row:hover { background: color-mix(in srgb, var(--fg) 5%, transparent); }

    .gm-tc-icon { display: grid; place-items: center; width: 26px; height: 26px; }
    .gm-opp-avatar {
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
    .gm-opp-avatar.pawn {
      background: linear-gradient(180deg, #e5e7eb, #cfd4dc);
      color: #6b7280;
    }

    .gm-row-main { min-width: 0; }
    .gm-opp-line {
      font-size: 0.96rem;
      font-weight: 700;
      color: var(--fg);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .gm-opp-elo {
      font-weight: 500;
      color: var(--fg-muted);
      margin-left: 4px;
      font-variant-numeric: tabular-nums;
    }
    .gm-row-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 2px;
      font-size: 0.76rem;
      color: var(--fg-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .gm-color-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      border: 1px solid color-mix(in srgb, var(--fg) 26%, transparent);
      flex: 0 0 10px;
    }
    .gm-color-dot.w { background: #f8fafc; }
    .gm-color-dot.b { background: #1e242b; }

    /* Outcome Square Badge (+ / - / =) */
    .gm-outcome-sq {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      display: grid;
      place-items: center;
      font-family: 'JetBrains Mono', monospace;
      font-size: 14px;
      font-weight: 900;
      line-height: 1;
    }
    .gm-outcome-sq.win { background: #77c043; color: #0e1f09; }
    .gm-outcome-sq.loss { background: #e05252; color: #fff; }
    .gm-outcome-sq.draw { background: color-mix(in srgb, var(--fg) 24%, transparent); color: var(--fg); }

    /* Accuracy / Review Trigger */
    .gm-acc-link {
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .gm-acc-pill {
      min-width: 58px;
      height: 38px;
      padding: 0 11px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.88rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      background: color-mix(in srgb, var(--fg) 8%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent);
      color: var(--fg);
    }
    .gm-acc-pill.high {
      background: rgba(88, 185, 71, 0.16);
      border-color: rgba(88, 185, 71, 0.36);
      color: #6ee05c;
    }
    :root[data-theme="light"] .gm-acc-pill.high { color: #24782e; }
    .gm-review-sq {
      width: 40px;
      height: 38px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      background: linear-gradient(180deg, #86c94d, #5e9e35);
      color: #fff;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.34), 0 4px 12px rgba(94, 158, 53, 0.32);
      transition: filter 130ms ease, transform 130ms ease;
    }
    .gm-row:hover .gm-review-sq { filter: brightness(1.08); transform: scale(1.03); }

    /* Quiet Ghost Delete Icon -> Red Confirm Pill */
    .gm-del-btn {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--fg-muted);
      opacity: 0.55;
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: opacity 130ms ease, background-color 130ms ease, color 130ms ease;
      touch-action: manipulation;
    }
    .gm-row:hover .gm-del-btn, .gm-del-btn:focus-visible { opacity: 1; }
    .gm-del-btn:hover:not(:disabled) {
      background: rgba(224, 82, 82, 0.14);
      color: #ff5b57;
    }
    .gm-del-btn.confirming {
      opacity: 1;
      width: auto;
      padding: 0 9px;
      font-family: inherit;
      font-size: 0.72rem;
      font-weight: 800;
      background: #dc2626;
      color: #fff;
    }
    .gm-del-btn:disabled { opacity: 0.25; cursor: not-allowed; }

    .gm-empty {
      text-align: center;
      padding: 36px 18px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }
    .gm-empty h2 { margin: 0; font-size: 1.15rem; font-weight: 800; }
    .gm-empty p { margin: 0; font-size: 0.88rem; color: var(--fg-muted); max-width: 44ch; line-height: 1.5; }

    @media (max-width: 600px) {
      .gm-page { padding: 14px 12px 68px; gap: 14px; }
      .gm-list-card { padding: 14px 12px 12px; }
      .gm-col-acc { display: none; }
      .gm-search-wrap { max-width: none; flex: 1 1 100%; }
      .gm-row { grid-template-columns: 24px 34px minmax(0, 1fr) 22px auto 28px; gap: 8px; padding: 10px 2px; }
      .gm-opp-avatar { width: 34px; height: 34px; border-radius: 8px; font-size: 14px; }
      .gm-review-sq { width: 36px; height: 34px; }
      .gm-acc-pill { min-width: 50px; height: 34px; padding: 0 8px; font-size: 0.82rem; }
    }
  `;
  document.head.appendChild(style);
}

/* ---------- formatting helpers ---------- */

function presetLabel(preset) {
  let raw = '';
  if (typeof preset === 'string') raw = preset;
  else if (preset && typeof preset === 'object') raw = preset.label || preset.name || preset.id || '';
  raw = String(raw || '').trim();
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
}

function currentPresetLabel() {
  try {
    const label = presetLabel(currentEnginePreset());
    if (label) return label;
  } catch { /* fallback */ }
  try {
    return presetLabel(getSettings()?.engineStrength) || 'Balanced';
  } catch {
    return 'Balanced';
  }
}

function errorText(err) {
  if (!err) return '';
  if (typeof err === 'string') return err;
  return err.message || String(err);
}

function asGameArray(value) {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.games)) return value.games;
  return [];
}

function dateMs(game) {
  const ts = Number(game?.dateTs);
  if (Number.isFinite(ts) && ts > 0) return ts < 1e12 ? ts * 1000 : ts;
  if (game?.date) {
    const parsed = Date.parse(game.date);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function relativeDate(game) {
  const ms = dateMs(game);
  if (!ms) return game?.date ? String(game.date) : '';
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const days = Math.floor(diffHr / 24);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function formatTimeControl(game) {
  const tc = String(game?.timeControl ?? '').trim();
  const klass = String(game?.timeClass ?? '').trim();
  if (klass.toLowerCase() === 'daily' || /^daily$/i.test(tc)) return 'Daily';
  const base = tc.match(/(\d+)\s*\+\s*(\d+)/);
  if (base) {
    const first = Number(base[1]);
    const inc = Number(base[2]);
    const mins = first > 60 ? Math.round(first / 60) : first;
    return inc > 0 ? `${mins}+${inc}` : `${mins} min`;
  }
  if (/^\d+$/.test(tc)) {
    const mins = Math.round(Number(tc) / 60);
    return mins >= 1 ? `${mins} min` : tc;
  }
  if (tc) return tc;
  return klass ? klass[0].toUpperCase() + klass.slice(1) : '';
}

function normaliseProgress(args, fallbackText) {
  const [first, second] = args;
  let done = null;
  let total = null;
  let percent = null;
  let text = '';
  if (typeof first === 'number') {
    done = first;
    if (typeof second === 'number') total = second;
  } else if (first && typeof first === 'object') {
    done = first.ply ?? first.done ?? first.loaded ?? first.count ?? first.fetched ?? first.current ?? null;
    total = first.totalPlies ?? first.total ?? first.totalCount ?? null;
    percent = first.percent ?? first.percentage ?? null;
    if (percent === null && typeof first.progress === 'number') percent = first.progress;
    text = first.message || first.status || first.text || '';
  }
  if (percent !== null && Number.isFinite(Number(percent))) {
    percent = Number(percent);
    if (percent <= 1) percent *= 100;
    percent = Math.max(0, Math.min(100, Math.round(percent)));
  } else if (done !== null && total) {
    percent = Math.max(0, Math.min(100, Math.round((Number(done) / Number(total)) * 100)));
  }
  return { text: String(text || fallbackText || ''), percent, done, total };
}

export function renderGames(containerEl) {
  ensureStyles();
  let destroyed = false;

  const profile = getState().profile || {};
  const usernames = {
    chesscom: profile.chessComUser || '',
    lichess: profile.lichessUser || '',
  };

  let platform = ['chesscom', 'lichess'].includes(profile.lastPlayerPlatform)
    ? profile.lastPlayerPlatform
    : (usernames.lichess && !usernames.chesscom ? 'lichess' : 'chesscom');
  let importCount = 50;
  let outcomeFilter = 'all';
  let timeClassFilter = 'all';
  let searchText = '';

  let importing = false;
  let importController = null;
  let batchRunning = false;
  let batchCancelRequested = false;
  let confirmDeleteId = null;
  let confirmDeleteTimer = null;

  let initialSaved = 0;
  try { initialSaved = savedGamesCounts()?.total || 0; } catch { /* ignore */ }
  const activePlayerName = profile.lastPlayerUser || usernames[platform] || '';

  containerEl.innerHTML = `
    <div class="gm-page">
      <!-- HEADER -->
      <header class="gm-head">
        <div>
          <div class="cr-card-kicker">Game Analysis</div>
          <div class="gm-title-row">
            <h1 class="gm-title">My Games</h1>
            <span class="gm-count-pill" id="gm-total-pill">0</span>
          </div>
          <p class="gm-sub" id="gm-counts">Loading saved games…</p>
        </div>
        <div class="gm-head-actions">
          ${activePlayerName ? `<button type="button" class="gm-action-btn" id="gm-quick-sync">&#8635; Sync ${escapeHtml(activePlayerName)}</button>` : ''}
          <button type="button" class="gm-action-btn" id="gm-toggle-import" aria-expanded="${initialSaved === 0}">${initialSaved === 0 ? 'Hide Import' : '+ Import / PGN'}</button>
          <button type="button" class="gm-action-btn emerald" id="gm-head-review-all" hidden>Review All</button>
        </div>
      </header>

      <!-- LIVE BATCH REVIEW PROGRESS BANNER (only visible while reviewing) -->
      <div class="gm-batch-banner" id="gm-batch" hidden></div>

      <!-- COLLAPSIBLE IMPORT & PGN DRAWER -->
      <div class="gm-import-drawer" id="gm-import-drawer" ${initialSaved > 0 ? 'hidden' : ''}>
        <section class="gm-glass-card" aria-labelledby="gm-import-title">
          <h2 class="gm-card-h" id="gm-import-title">Sync Chess.com or Lichess</h2>
          <p class="gm-card-p">Fetch your latest games locally — up to ${MAX_SAVED_GAMES} games kept on this device.</p>

          <span class="gm-field-lbl" id="gm-platform-label">Platform</span>
          <div class="gm-seg" role="group" aria-labelledby="gm-platform-label" id="gm-platform-seg">
            <button type="button" class="gm-seg-btn" data-platform="chesscom" aria-pressed="${platform === 'chesscom'}">Chess.com</button>
            <button type="button" class="gm-seg-btn" data-platform="lichess" aria-pressed="${platform === 'lichess'}">Lichess</button>
          </div>

          <label class="gm-field-lbl" for="gm-username">Username</label>
          <input class="gm-input" id="gm-username" type="text" autocomplete="username"
            autocapitalize="none" autocorrect="off" spellcheck="false"
            placeholder="e.g. MagnusCarlsen" value="${escapeHtml(usernames[platform])}" />

          <span class="gm-field-lbl" id="gm-count-label">Games to fetch</span>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div class="gm-seg" role="group" aria-labelledby="gm-count-label" id="gm-count-seg">
              ${IMPORT_COUNTS.map((n) => `
                <button type="button" class="gm-seg-btn" data-count="${n}" aria-pressed="${n === importCount}">${n}</button>
              `).join('')}
            </div>
            <button type="button" class="gm-action-btn primary" id="gm-import-btn">Import games</button>
          </div>

          <div class="gm-progress-wrap" id="gm-import-progress" hidden>
            <div class="gm-progress" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" id="gm-import-bar-wrap">
              <div class="gm-progress-bar" id="gm-import-bar"></div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;">
              <p class="gm-status" id="gm-import-status" role="status" aria-live="polite" style="margin:0;"></p>
              <button type="button" class="gm-action-btn" id="gm-import-cancel" style="height:28px;padding:0 10px;font-size:0.75rem;">Cancel</button>
            </div>
          </div>
          <p class="gm-status" id="gm-import-message" role="status" aria-live="polite"></p>
        </section>

        <section class="gm-glass-card" aria-labelledby="gm-paste-title">
          <h2 class="gm-card-h" id="gm-paste-title">Paste PGN or Upload File</h2>
          <p class="gm-card-p">Drop in one or more PGNs from any platform or OTB tournament.</p>

          <textarea class="gm-textarea" id="gm-pgn-text" aria-label="Paste PGN text"
            placeholder="[White &quot;You&quot;] [Black &quot;Opponent&quot;] 1. e4 e5 2. Nf3 Nc6 …"></textarea>

          <div class="gm-file-row">
            <label class="gm-action-btn" for="gm-pgn-file" style="cursor:pointer;">Upload .pgn</label>
            <input id="gm-pgn-file" type="file" accept=".pgn,.txt,text/plain" hidden />
            <button type="button" class="gm-action-btn primary" id="gm-paste-btn">Save PGN</button>
          </div>
          <p class="gm-status" id="gm-paste-message" role="status" aria-live="polite"></p>
        </section>
      </div>

      <!-- UNIFIED GLASS FILTER BAR -->
      <div class="gm-toolbar" id="gm-filters" hidden>
        <div class="gm-toolbar-left">
          <div class="gm-seg" role="group" aria-label="Filter by outcome" id="gm-outcome-seg">
            ${OUTCOME_FILTERS.map((f) => `
              <button type="button" class="gm-seg-btn" data-outcome="${f.id}" aria-pressed="${f.id === outcomeFilter}">${f.label}</button>
            `).join('')}
          </div>
          <div class="gm-seg" role="group" aria-label="Filter by time control" id="gm-tc-seg"></div>
        </div>
        <div class="gm-search-wrap">
          <input class="gm-input" id="gm-search" type="search" autocomplete="off"
            placeholder="Search opponent or opening…" aria-label="Search opponent or opening" />
        </div>
      </div>

      <!-- GAME HISTORY LIST CARD -->
      <section class="gm-list-card" aria-labelledby="gm-list-title">
        <div class="gm-list-head">
          <div class="gm-list-head-left">
            <h2 class="gm-list-title" id="gm-list-title">
              <span>Game History</span>
              <span class="gm-count-pill" id="gm-shown-pill">0</span>
            </h2>
            <div class="gm-quick-links" id="gm-report-links">
              <a href="#/report">Report &rarr;</a>
              <a href="#/blunder-puzzles">Blunder Puzzles &rarr;</a>
            </div>
          </div>
          <span class="gm-col-acc">Accuracy</span>
        </div>
        <div class="gm-list" id="gm-list"></div>
      </section>
    </div>
  `;

  const $ = (sel) => containerEl.querySelector(sel);
  const totalPillEl = $('#gm-total-pill');
  const shownPillEl = $('#gm-shown-pill');
  const countsEl = $('#gm-counts');
  const headReviewAllBtn = $('#gm-head-review-all');
  const importDrawerEl = $('#gm-import-drawer');
  const toggleImportBtn = $('#gm-toggle-import');
  const quickSyncBtn = $('#gm-quick-sync');
  const usernameInput = $('#gm-username');
  const importBtn = $('#gm-import-btn');
  const importProgressEl = $('#gm-import-progress');
  const importBar = $('#gm-import-bar');
  const importBarWrap = $('#gm-import-bar-wrap');
  const importStatusEl = $('#gm-import-status');
  const importMessageEl = $('#gm-import-message');
  const pasteTextEl = $('#gm-pgn-text');
  const pasteFileEl = $('#gm-pgn-file');
  const pasteBtn = $('#gm-paste-btn');
  const pasteMessageEl = $('#gm-paste-message');
  const batchEl = $('#gm-batch');
  const filtersEl = $('#gm-filters');
  const tcSegEl = $('#gm-tc-seg');
  const searchInput = $('#gm-search');
  const listEl = $('#gm-list');

  function busy() {
    return importing || batchRunning;
  }

  function setMessage(el, text, isError = false) {
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('gm-status-error', Boolean(isError && text));
  }

  function setImportDrawerOpen(open) {
    if (!importDrawerEl) return;
    importDrawerEl.hidden = !open;
    if (toggleImportBtn) {
      toggleImportBtn.setAttribute('aria-expanded', String(open));
      toggleImportBtn.textContent = open ? 'Hide Import' : '+ Import / PGN';
    }
  }

  toggleImportBtn?.addEventListener('click', () => {
    setImportDrawerOpen(importDrawerEl?.hidden !== false);
  });

  quickSyncBtn?.addEventListener('click', () => {
    if (busy()) return;
    setImportDrawerOpen(true);
    if (activePlayerName && usernameInput) usernameInput.value = activePlayerName;
    runImport();
  });

  function syncBusyControls() {
    const locked = busy();
    importBtn.disabled = locked;
    pasteBtn.disabled = locked;
    pasteFileEl.disabled = locked;
    usernameInput.disabled = importing;
    if (quickSyncBtn) quickSyncBtn.disabled = locked;
    if (headReviewAllBtn) headReviewAllBtn.disabled = locked;
    containerEl.querySelectorAll('#gm-platform-seg .gm-seg-btn, #gm-count-seg .gm-seg-btn').forEach((b) => {
      b.disabled = locked;
    });
    listEl.querySelectorAll('.gm-del-btn').forEach((b) => {
      b.disabled = batchRunning;
    });
  }

  function renderCounts() {
    let counts = { total: 0, reviewed: 0, unreviewed: 0 };
    try { counts = savedGamesCounts() || counts; } catch { /* fallback */ }
    const total = counts.total ?? 0;
    const reviewed = counts.reviewed ?? 0;
    const unreviewed = counts.unreviewed ?? Math.max(0, total - reviewed);

    if (totalPillEl) totalPillEl.textContent = String(total);
    if (countsEl) {
      countsEl.textContent = total
        ? `${reviewed} reviewed · ${unreviewed} awaiting Win% review (${currentPresetLabel()} preset)`
        : 'Import your Chess.com or Lichess games, or paste a PGN to begin.';
    }
    if (headReviewAllBtn) {
      headReviewAllBtn.hidden = unreviewed === 0 || batchRunning;
      headReviewAllBtn.textContent = `Review All (${unreviewed})`;
    }
    return { total, reviewed, unreviewed };
  }

  function renderTimeClassChips(games) {
    const classes = [...new Set(games.map((g) => normalizeTimeClass(g)).filter(Boolean))];
    const order = ['rapid', 'blitz', 'bullet', 'daily', 'classical'];
    classes.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    if (timeClassFilter !== 'all' && !classes.includes(timeClassFilter)) timeClassFilter = 'all';

    if (classes.length <= 1) {
      tcSegEl.hidden = true;
      tcSegEl.innerHTML = '';
      return;
    }
    tcSegEl.hidden = false;
    tcSegEl.innerHTML = [
      `<button type="button" class="gm-seg-btn" data-tc="all" aria-pressed="${timeClassFilter === 'all'}">All speeds</button>`,
      ...classes.map((tc) => {
        const label = tc[0].toUpperCase() + tc.slice(1);
        return `<button type="button" class="gm-seg-btn" data-tc="${tc}" aria-pressed="${timeClassFilter === tc}">${getTimeControlLogoSvg(tc, 16)}<span>${label}</span></button>`;
      }),
    ].join('');

    tcSegEl.querySelectorAll('.gm-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        timeClassFilter = btn.dataset.tc;
        renderList();
      });
    });
  }

  function filteredGames(games) {
    const needle = searchText.trim().toLowerCase();
    return games.filter((g) => {
      if (outcomeFilter !== 'all' && g.outcome !== outcomeFilter) return false;
      if (timeClassFilter !== 'all' && normalizeTimeClass(g) !== timeClassFilter) return false;
      if (needle) {
        const hay = `${g.white || ''} ${g.black || ''} ${g.openingName || ''} ${g.openingEco || ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }

  function gameAccuracyValue(game) {
    const r = game?.review;
    if (!r) return null;
    const raw = game.userColor === 'w' ? r.whiteAcc : game.userColor === 'b' ? r.blackAcc : r.whiteAcc;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function rowHtml(game) {
    const userColor = game.userColor === 'w' || game.userColor === 'b' ? game.userColor : null;
    const oppName = userColor === 'w'
      ? (game.black || 'Opponent')
      : userColor === 'b'
        ? (game.white || 'Opponent')
        : `${game.white || 'White'} vs ${game.black || 'Black'}`;
    const oppRating = userColor === 'w' ? game.blackRating : userColor === 'b' ? game.whiteRating : null;
    const tc = normalizeTimeClass(game);
    const outcome = ['win', 'loss', 'draw'].includes(game.outcome) ? game.outcome : 'draw';
    const outcomeChar = outcome === 'win' ? '+' : outcome === 'loss' ? '−' : '=';
    const outcomeLabel = outcome === 'win' ? 'Win' : outcome === 'loss' ? 'Loss' : 'Draw';

    const opening = [game.openingEco, game.openingName].filter(Boolean).join(' ');
    const metaParts = [formatTimeControl(game), opening, relativeDate(game)].filter(Boolean);
    const acc = gameAccuracyValue(game);
    const reviewHref = `#/analysis?game=${encodeURIComponent(game.id)}&tab=review`;
    const isConfirming = confirmDeleteId === game.id;

    return `
      <article class="gm-row" data-game-id="${escapeHtml(game.id)}">
        <span class="gm-tc-icon" title="${escapeHtml(tc[0].toUpperCase() + tc.slice(1))}">${getTimeControlLogoSvg(tc, 24)}</span>
        ${renderOpponentAvatar(oppName)}
        <div class="gm-row-main">
          <div class="gm-opp-line">
            <span>${escapeHtml(oppName)}</span>
            ${oppRating ? `<span class="gm-opp-elo">(${escapeHtml(oppRating)})</span>` : ''}
          </div>
          <div class="gm-row-meta">
            ${userColor ? `<span class="gm-color-dot ${userColor}" aria-hidden="true"></span>` : ''}
            <span>${escapeHtml(metaParts.join(' · '))}</span>
          </div>
        </div>
        <span class="gm-outcome-sq ${outcome}" title="${outcomeLabel}" aria-label="${outcomeLabel}">${outcomeChar}</span>
        <a class="gm-acc-link" href="${reviewHref}" title="${acc !== null ? 'View Game Review' : 'Run Game Review'}">
          ${acc !== null
            ? `<span class="gm-acc-pill${acc >= 80 ? ' high' : ''}">${acc.toFixed(1)}%</span>`
            : `<span class="gm-review-sq" aria-label="Run Game Review">${getReviewActionSvg(18)}</span>`}
        </a>
        <button type="button" class="gm-del-btn${isConfirming ? ' confirming' : ''}"
          data-delete-id="${escapeHtml(game.id)}"
          aria-label="${isConfirming ? 'Confirm delete game' : 'Delete game'}"
          title="${isConfirming ? 'Click again to delete' : 'Delete game'}"
          ${batchRunning ? 'disabled' : ''}>
          ${isConfirming ? 'Delete?' : TRASH_SVG}
        </button>
      </article>
    `;
  }

  function renderList() {
    const counts = renderCounts();
    let games = [];
    try { games = listSavedGames() || []; } catch { games = []; }

    filtersEl.hidden = games.length === 0;
    renderTimeClassChips(games);

    if (!games.length) {
      if (shownPillEl) shownPillEl.textContent = '0';
      listEl.innerHTML = `
        <div class="gm-empty">
          <h2>No saved games yet</h2>
          <p>Sync your Chess.com or Lichess account above, paste a PGN, or play a bot match to build your local game library.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:6px;">
            <button type="button" class="gm-action-btn primary" id="gm-empty-focus">Import Games</button>
            <a class="gm-action-btn" href="#/play">Play vs Bots</a>
          </div>
        </div>`;
      listEl.querySelector('#gm-empty-focus')?.addEventListener('click', () => {
        setImportDrawerOpen(true);
        usernameInput?.focus();
      });
      syncBusyControls();
      return;
    }

    const shown = filteredGames(games);
    if (shownPillEl) shownPillEl.textContent = String(shown.length);

    if (!shown.length) {
      listEl.innerHTML = `
        <div class="gm-empty">
          <h2>No games match your filters</h2>
          <p>None of your ${games.length} saved games match the current filter.</p>
          <button type="button" class="gm-action-btn primary" id="gm-clear-filters">Clear filters</button>
        </div>`;
      listEl.querySelector('#gm-clear-filters')?.addEventListener('click', () => {
        outcomeFilter = 'all';
        timeClassFilter = 'all';
        searchText = '';
        searchInput.value = '';
        containerEl.querySelectorAll('#gm-outcome-seg .gm-seg-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.outcome === 'all'));
        });
        renderList();
      });
      return;
    }

    listEl.innerHTML = shown.map(rowHtml).join('');

    listEl.querySelectorAll('.gm-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        window.location.hash = `#/analysis?game=${encodeURIComponent(row.dataset.gameId)}&tab=review`;
      });
    });
    listEl.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleDelete(btn.dataset.deleteId);
      });
    });
    syncBusyControls();
  }

  function handleDelete(id) {
    if (batchRunning) return;
    if (confirmDeleteId !== id) {
      confirmDeleteId = id;
      clearTimeout(confirmDeleteTimer);
      confirmDeleteTimer = setTimeout(() => {
        confirmDeleteId = null;
        if (!destroyed) renderList();
      }, 4000);
      renderList();
      listEl.querySelector(`[data-delete-id="${CSS.escape(id)}"]`)?.focus();
      return;
    }
    clearTimeout(confirmDeleteTimer);
    confirmDeleteId = null;
    try {
      if (deleteSavedGame(id) === false) showToast('Could not delete that game.', 'error');
      else showToast('Game deleted.', 'info');
    } catch (err) {
      showToast(`Could not delete that game: ${errorText(err)}`, 'error');
    }
    renderList();
  }

  /* ---------- batch review ---------- */

  async function runBatchReview() {
    if (busy()) return;
    let queue = [];
    try { queue = (listSavedGames() || []).filter((g) => !g.review); } catch { queue = []; }
    if (!queue.length) return;

    batchRunning = true;
    batchCancelRequested = false;
    batchEl.hidden = false;
    batchEl.innerHTML = `
      <div style="flex:1;min-width:220px;">
        <div style="font-size:0.9rem;font-weight:800;">Reviewing ${queue.length} ${queue.length === 1 ? 'game' : 'games'} locally (${escapeHtml(currentPresetLabel())})</div>
        <div class="gm-progress-wrap">
          <div class="gm-progress" role="progressbar" aria-label="Batch review progress" aria-valuemin="0" aria-valuemax="100" id="gm-batch-bar-wrap">
            <div class="gm-progress-bar" id="gm-batch-bar"></div>
          </div>
          <p class="gm-status" id="gm-batch-status" role="status" aria-live="polite"></p>
        </div>
      </div>
      <button type="button" class="gm-action-btn" id="gm-batch-cancel">Stop</button>
    `;
    const statusEl = batchEl.querySelector('#gm-batch-status');
    const barEl = batchEl.querySelector('#gm-batch-bar');
    const barWrap = batchEl.querySelector('#gm-batch-bar-wrap');
    batchEl.querySelector('#gm-batch-cancel')?.addEventListener('click', () => {
      batchCancelRequested = true;
      if (statusEl) statusEl.textContent = 'Stopping after current position…';
    });

    renderCounts();
    syncBusyControls();
    renderList();

    let reviewed = 0;
    let failed = 0;
    let saveError = '';
    for (let i = 0; i < queue.length; i++) {
      if (destroyed || batchCancelRequested) break;
      const game = queue[i];
      const setStatus = (plyText) => {
        if (statusEl) statusEl.textContent = `Game ${i + 1} of ${queue.length}${plyText ? ` · ${plyText}` : ''}`;
        const pct = Math.round((i / queue.length) * 100);
        if (barEl) barEl.style.width = `${pct}%`;
        if (barWrap) barWrap.setAttribute('aria-valuenow', String(pct));
      };
      setStatus('');
      try {
        const result = await reviewPgnGame(game.pgn, {
          shouldCancel: () => destroyed || batchCancelRequested,
          onProgress: (...args) => {
            const p = normaliseProgress(args, '');
            if (p.done !== null && p.total) setStatus(`ply ${p.done}/${p.total}`);
            else if (p.text) setStatus(p.text);
          },
        });
        if (!result) {
          if (destroyed || batchCancelRequested) break;
          failed++;
          if (!destroyed) renderList();
          continue;
        }
        if (!result.storedReview) {
          failed++;
          if (!destroyed) renderList();
          continue;
        }
        const saved = saveGameReview(game.id, result.storedReview);
        if (saved?.ok && saved.game) {
          try { syncBlunderPuzzlesFromGames([saved.game]); } catch { /* best effort */ }
        }
        if (!saved?.ok) {
          saveError = errorText(saved?.error) || 'storage is full';
          break;
        }
        reviewed++;
      } catch {
        if (destroyed || batchCancelRequested) break;
        failed++;
      }
      if (!destroyed) renderList();
    }

    batchRunning = false;
    if (destroyed) return;
    batchEl.hidden = true;
    batchEl.innerHTML = '';
    syncBusyControls();
    renderList();

    const parts = [];
    if (batchCancelRequested) parts.push('Review stopped.');
    parts.push(`Reviewed ${reviewed} of ${queue.length} game${queue.length === 1 ? '' : 's'}.`);
    if (failed) parts.push(`${failed} skipped.`);
    if (saveError) parts.push(`Saving stopped: ${saveError}`);
    showToast(parts.join(' '), saveError || failed ? 'error' : 'success');
  }

  /* ---------- import ---------- */

  function describeAddResult(result, fallbackTotal) {
    const added = Number(result?.added) || 0;
    const updated = Number(result?.updated) || 0;
    const pruned = Number(result?.pruned) || 0;
    const parts = [`Added ${added} game${added === 1 ? '' : 's'} (${updated} already saved).`];
    if (pruned) parts.push(`${pruned} oldest unreviewed removed to stay within ${MAX_SAVED_GAMES}.`);
    if (result?.error) parts.push(`Some games could not be saved: ${errorText(result.error)}`);
    if (!added && !updated && fallbackTotal) parts.push('Nothing new was saved.');
    return { text: parts.join(' '), added, error: result?.error || null };
  }

  async function runImport() {
    if (busy()) return;
    const username = usernameInput.value.trim();
    if (!username || /\s/.test(username)) {
      setMessage(importMessageEl, 'Type your username first (no spaces).', true);
      usernameInput.focus();
      return;
    }
    usernames[platform] = username;
    try {
      updateProfile(platform === 'chesscom'
        ? { chessComUser: username, lastPlayerUser: username, lastPlayerPlatform: 'chesscom' }
        : { lichessUser: username, lastPlayerUser: username, lastPlayerPlatform: 'lichess' });
    } catch { /* best effort */ }

    importing = true;
    importController = new AbortController();
    setMessage(importMessageEl, '');
    importProgressEl.hidden = false;
    importBar.style.width = '0%';
    importBarWrap.removeAttribute('aria-valuenow');
    const platformName = platform === 'chesscom' ? 'Chess.com' : 'Lichess';
    importStatusEl.textContent = `Fetching ${importCount} games from ${platformName}…`;
    syncBusyControls();

    try {
      const fetchGames = platform === 'chesscom' ? fetchChessComGames : fetchLichessGames;
      const inputs = asGameArray(await fetchGames(username, {
        limit: importCount,
        signal: importController.signal,
        onProgress: (...args) => {
          if (destroyed) return;
          const p = normaliseProgress(args, `Fetching from ${platformName}…`);
          importStatusEl.textContent = p.done !== null && p.total ? `Fetching ${p.done} of ${p.total}…` : p.text;
          if (p.percent !== null) {
            importBar.style.width = `${p.percent}%`;
            importBarWrap.setAttribute('aria-valuenow', String(p.percent));
          }
        },
      }));
      if (destroyed) return;
      if (!inputs.length) {
        setMessage(importMessageEl, `No games found for “${username}” on ${platformName}.`, true);
        return;
      }
      const result = addSavedGames(inputs);
      const { text, error } = describeAddResult(result, inputs.length);
      setMessage(importMessageEl, text, !!error);
      showToast(text, error ? 'error' : 'success');
      if (!error) setImportDrawerOpen(false);
    } catch (err) {
      if (destroyed) return;
      if (err?.name === 'AbortError' || importController.signal.aborted) {
        setMessage(importMessageEl, 'Import cancelled.');
      } else {
        setMessage(importMessageEl, `Import failed: ${errorText(err) || 'check connection and try again.'}`, true);
      }
    } finally {
      importing = false;
      importController = null;
      if (!destroyed) {
        importProgressEl.hidden = true;
        syncBusyControls();
        renderList();
      }
    }
  }

  /* ---------- paste / file ---------- */

  function savePgnText(text, sourceLabel) {
    const trimmed = String(text || '').trim();
    if (!trimmed) {
      setMessage(pasteMessageEl, 'Paste some PGN text first.', true);
      pasteTextEl.focus();
      return false;
    }
    const username = usernameInput.value.trim() || usernames.chesscom || usernames.lichess || '';
    let inputs;
    try {
      inputs = asGameArray(gamesFromPgnText(trimmed, { source: 'pgn', username }));
    } catch (err) {
      setMessage(pasteMessageEl, `Could not read that PGN: ${errorText(err)}`, true);
      return false;
    }
    if (!inputs.length) {
      setMessage(pasteMessageEl, 'No valid chess moves found in that PGN.', true);
      return false;
    }
    const result = addSavedGames(inputs);
    const { text: message, error } = describeAddResult(result, inputs.length);
    setMessage(pasteMessageEl, `${sourceLabel}${message}`, !!error);
    showToast(message, error ? 'error' : 'success');
    renderList();
    return !error;
  }

  /* ---------- wiring ---------- */

  headReviewAllBtn?.addEventListener('click', runBatchReview);

  containerEl.querySelectorAll('#gm-platform-seg .gm-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      usernames[platform] = usernameInput.value.trim();
      platform = btn.dataset.platform;
      containerEl.querySelectorAll('#gm-platform-seg .gm-seg-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.platform === platform));
      });
      usernameInput.value = usernames[platform] || '';
      setMessage(importMessageEl, '');
    });
  });

  containerEl.querySelectorAll('#gm-count-seg .gm-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      importCount = Number(btn.dataset.count) || 50;
      containerEl.querySelectorAll('#gm-count-seg .gm-seg-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(Number(b.dataset.count) === importCount));
      });
    });
  });

  importBtn.addEventListener('click', runImport);
  usernameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runImport();
  });
  $('#gm-import-cancel')?.addEventListener('click', () => {
    importController?.abort();
    importStatusEl.textContent = 'Cancelling…';
  });

  pasteBtn.addEventListener('click', () => {
    if (busy()) return;
    if (savePgnText(pasteTextEl.value, '')) pasteTextEl.value = '';
  });
  pasteFileEl.addEventListener('change', async () => {
    const file = pasteFileEl.files?.[0];
    pasteFileEl.value = '';
    if (!file || busy()) return;
    try {
      const text = await file.text();
      if (destroyed) return;
      pasteTextEl.value = text;
      if (savePgnText(text, `From ${file.name}: `)) pasteTextEl.value = '';
    } catch (err) {
      if (!destroyed) setMessage(pasteMessageEl, `Could not read that file: ${errorText(err)}`, true);
    }
  });

  containerEl.querySelectorAll('#gm-outcome-seg .gm-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      outcomeFilter = btn.dataset.outcome;
      containerEl.querySelectorAll('#gm-outcome-seg .gm-seg-btn').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.outcome === outcomeFilter));
      });
      renderList();
    });
  });
  searchInput.addEventListener('input', () => {
    searchText = searchInput.value;
    renderList();
  });

  const onSynced = () => {
    if (!destroyed) renderList();
  };
  window.addEventListener('cavalier:games-synced', onSynced);

  renderList();

  return function cleanup() {
    destroyed = true;
    batchCancelRequested = true;
    importController?.abort();
    clearTimeout(confirmDeleteTimer);
    window.removeEventListener('cavalier:games-synced', onSynced);
  };
}
