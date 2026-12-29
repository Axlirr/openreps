/**
 * "My games" — import your own chess.com / lichess games (or paste a PGN),
 * keep them on this device, and review them with the built-in engine.
 *
 * Data lives in core/games-store.js; reviewing is core/review-runner.js;
 * platform fetching is core/lichess-api.js. This view only renders and
 * wires those contracts together. Colours are design tokens only, so the
 * page follows the light/dark theme and accent choice. Result colours are
 * always paired with a Win/Loss/Draw text label.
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
import { showToast } from '../components/modals.js';

const STYLE_ID = 'or-view-games-css';
const IMPORT_COUNTS = [10, 25, 50, 100];
const OUTCOME_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'win', label: 'Wins' },
  { id: 'loss', label: 'Losses' },
  { id: 'draw', label: 'Draws' },
];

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
    .gm-page { max-width: 820px; margin: 0 auto; padding: 24px 18px 72px; color: var(--fg); }
    .gm-back { display: inline-flex; align-items: center; min-height: 48px; font-weight: 800;
      color: var(--accent); text-decoration: none; }
    .gm-title { font-size: clamp(1.9rem, 4.5vw, 2.6rem); margin: 0 0 6px; color: var(--fg); }
    .gm-sub { font-size: 1.05rem; color: var(--fg-muted); margin: 0 0 6px; line-height: 1.5; }
    .gm-counts { font-weight: 800; color: var(--fg); margin: 0 0 22px; }
    .gm-card { background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 20px; margin-bottom: 18px; }
    .gm-card h2 { margin: 0 0 4px; font-size: 1.25rem; color: var(--fg); }
    .gm-card-sub { margin: 0 0 16px; color: var(--fg-muted); line-height: 1.5; }
    .gm-label { display: block; font-weight: 800; color: var(--fg); margin: 16px 0 8px; }
    .gm-label:first-of-type { margin-top: 0; }
    .gm-hint { color: var(--fg-muted); font-size: 0.95rem; line-height: 1.5; margin: 12px 0 0; }

    .gm-seg { display: flex; flex-wrap: wrap; gap: 8px; }
    .gm-seg-btn { flex: 1 1 auto; min-height: 48px; min-width: 72px; padding: 10px 14px;
      font: inherit; font-weight: 800; cursor: pointer;
      background: var(--surface-2); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-md); }
    .gm-seg-btn:hover:not(:disabled) { background: var(--surface-3); }
    .gm-seg-btn[aria-pressed="true"] { background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); }
    .gm-seg-btn:disabled { color: var(--fg-muted); cursor: not-allowed; }

    .gm-input, .gm-textarea { width: 100%; min-height: 52px; padding: 10px 14px; font: inherit;
      background: var(--surface-2); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-md);
      box-sizing: border-box; }
    .gm-input::placeholder, .gm-textarea::placeholder { color: var(--fg-subtle); }
    .gm-textarea { min-height: 110px; resize: vertical; line-height: 1.45; }
    .gm-file { display: block; width: 100%; min-height: 48px; padding: 10px 0; font: inherit;
      color: var(--fg); box-sizing: border-box; }

    .gm-btn { min-height: 52px; padding: 10px 18px; font: inherit; font-weight: 800; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      background: var(--surface-2); color: var(--fg); text-decoration: none;
      border: 2px solid var(--border-strong); border-radius: var(--radius-md);
      box-sizing: border-box; text-align: center; }
    .gm-btn:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
    .gm-btn:disabled { color: var(--fg-muted); cursor: not-allowed; }
    .gm-btn-primary { background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); }
    .gm-btn-primary:hover:not(:disabled) { background: var(--accent-strong-hover); color: var(--on-accent); }
    .gm-btn-primary:disabled { background: var(--surface-3); color: var(--fg-muted);
      border-color: var(--border-strong); }
    .gm-btn-big { width: 100%; min-height: 60px; font-size: 1.08rem; margin-top: 18px; }
    .gm-btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .gm-btn-row .gm-btn { flex: 1 1 180px; }

    .gm-progress-wrap { margin-top: 16px; }
    .gm-progress { height: 14px; border-radius: var(--radius-pill); overflow: hidden;
      background: var(--surface-3); border: 1px solid var(--border-strong); }
    .gm-progress-bar { height: 100%; width: 0; background: var(--accent-strong);
      transition: width 160ms ease; }
    .gm-status { margin: 10px 0 0; color: var(--fg); font-weight: 700; line-height: 1.5;
      overflow-wrap: anywhere; }
    .gm-status-error { color: var(--bad); }
    .gm-status:empty { display: none; }

    .gm-filters { display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; }
    .gm-search-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: end; }
    .gm-search-field { flex: 1 1 220px; min-width: 0; }
    .gm-search-field .gm-label { margin-top: 0; }

    .gm-list { display: flex; flex-direction: column; gap: 12px; }
    .gm-row { display: flex; gap: 0; background: var(--surface); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-lg);
      overflow: hidden; cursor: pointer; }
    .gm-row:hover { background: var(--surface-2); }
    .gm-result-bar { flex: 0 0 10px; background: var(--border-strong); }
    .gm-result-bar.win { background: var(--good-strong); }
    .gm-result-bar.loss { background: var(--bad-strong); }
    .gm-result-bar.draw { background: var(--fg-muted); }
    .gm-row-main { flex: 1 1 auto; min-width: 0; padding: 14px 6px 14px 16px;
      display: flex; flex-direction: column; gap: 4px; }
    .gm-row-top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .gm-opponent { font-size: 1.12rem; font-weight: 900; overflow-wrap: anywhere; }
    .gm-rating { color: var(--fg-muted); font-weight: 700; }
    .gm-outcome { font-size: 0.85rem; font-weight: 900; padding: 3px 9px;
      border-radius: var(--radius-pill); border: 1px solid var(--border-strong);
      background: var(--surface-2); color: var(--fg); }
    .gm-outcome.win { background: var(--good-bg); color: var(--good); border-color: var(--good-border); }
    .gm-outcome.loss { background: var(--bad-bg); color: var(--bad); border-color: var(--bad-border); }
    .gm-outcome.draw { background: var(--surface-3); color: var(--fg); }
    .gm-row-meta { color: var(--fg-muted); line-height: 1.45; overflow-wrap: anywhere; }
    .gm-colour-dot { display: inline-block; width: 13px; height: 13px; border-radius: 50%;
      border: 2px solid var(--fg); vertical-align: -2px; margin-right: 5px;
      background: var(--surface); }
    .gm-colour-dot.black { background: var(--fg); }
    .gm-row-side { flex: 0 0 auto; padding: 14px 14px 14px 8px; display: flex;
      flex-direction: column; align-items: stretch; justify-content: center; gap: 8px;
      min-width: 118px; }
    .gm-accuracy { text-align: center; }
    .gm-accuracy-val { display: block; font-size: 1.55rem; font-weight: 900; line-height: 1.1;
      color: var(--fg); }
    .gm-accuracy-label { display: block; font-size: 0.85rem; font-weight: 700;
      color: var(--fg-muted); }
    .gm-row-side .gm-btn { min-height: 48px; padding: 8px 12px; }
    .gm-delete { min-height: 48px; min-width: 48px; padding: 8px 10px; font: inherit;
      font-weight: 800; cursor: pointer; background: transparent; color: var(--bad);
      border: 2px solid transparent; border-radius: var(--radius-md); }
    .gm-delete:hover:not(:disabled) { background: var(--bad-bg); border-color: var(--bad-border); }
    .gm-delete.confirming { background: var(--bad-strong); color: var(--on-solid);
      border-color: var(--bad-strong); }
    .gm-delete:disabled { color: var(--fg-muted); cursor: not-allowed; }

    .gm-empty { text-align: center; padding: 30px 20px; }
    .gm-empty h2 { margin: 0 0 8px; }
    .gm-empty p { color: var(--fg-muted); line-height: 1.55; max-width: 480px; margin: 0 auto 18px; }
    .gm-batch-note { color: var(--fg-muted); line-height: 1.5; margin: 10px 0 0; }

    .gm-page :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    @media (max-width: 560px) {
      .gm-page { padding: 18px 12px 64px; }
      .gm-card { padding: 16px; }
      .gm-row { flex-wrap: wrap; }
      .gm-row-main { flex-basis: calc(100% - 26px); padding-right: 14px; }
      .gm-row-side { flex: 1 1 100%; flex-direction: row; flex-wrap: wrap; align-items: center;
        padding: 0 14px 14px 26px; min-width: 0; }
      .gm-accuracy { text-align: left; margin-right: auto; }
      .gm-accuracy-val { display: inline; font-size: 1.3rem; }
      .gm-accuracy-label { display: inline; margin-left: 6px; }
      .gm-row-side .gm-btn { flex: 1 1 130px; }
    }
    :root[data-reduce-motion="true"] .gm-page *,
    :root[data-reduce-motion="true"] .gm-page *::before,
    :root[data-reduce-motion="true"] .gm-page *::after {
      transition: none !important; animation: none !important;
    }
  `;
  document.head.appendChild(style);
}

/* ---------- small formatting helpers ---------- */

function presetLabel(preset) {
  let raw = '';
  if (typeof preset === 'string') raw = preset;
  else if (preset && typeof preset === 'object') raw = preset.label || preset.name || preset.id || '';
  raw = String(raw || '').trim();
  if (!raw) return '';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function currentPresetLabel() {
  try {
    const label = presetLabel(currentEnginePreset());
    if (label) return label;
  } catch { /* fall through to the setting */ }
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
  const days = Math.floor((Date.now() - ms) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function formatTimeControl(game) {
  const tc = String(game?.timeControl ?? '').trim();
  const klass = String(game?.timeClass ?? '').trim();
  const klassLabel = klass ? klass.charAt(0).toUpperCase() + klass.slice(1) : '';
  if (!tc) return klassLabel;
  // Already a human label ("Blitz 5+3", "Daily") from the store/fetcher.
  if (/[a-z]/i.test(tc)) return tc;
  // Daily games come through as "1/259200" (one move per N seconds).
  const daily = tc.match(/^1\/(\d+)$/);
  if (daily) {
    const days = Math.round(Number(daily[1]) / 86400);
    return days >= 1 ? `${days} day${days === 1 ? '' : 's'} per move` : tc;
  }
  const base = tc.match(/^(\d+)\+(\d+)$/);
  if (base) {
    const first = Number(base[1]);
    const inc = Number(base[2]);
    // Seconds+increment (chess.com style) vs minutes+increment: a base
    // over 60 can only be seconds.
    const minutes = first > 60 ? Math.round(first / 60) : first;
    const label = `${minutes}+${inc}`;
    return klassLabel && klassLabel.toLowerCase() !== 'daily' ? `${klassLabel} ${label}` : label;
  }
  if (/^\d+$/.test(tc)) {
    const minutes = Math.round(Number(tc) / 60);
    return minutes >= 1 ? `${minutes} min` : tc;
  }
  return klassLabel ? `${klassLabel} ${tc}` : tc;
}

function formatAccuracy(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `${Math.round(n * 10) / 10}%`;
}

/**
 * Normalise the progress callbacks from the fetch/review contracts, which
 * may report (done, total), a bare number, or an object with any of the
 * usual field names. Returns { text, percent|null }.
 */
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
  } else {
    percent = null;
  }
  return { text: String(text || fallbackText || ''), percent, done, total };
}

export function renderGames(containerEl, route) {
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
      <header class="cr-dash-head" style="margin-bottom:14px;">
        <div>
          <div class="cr-card-kicker">Game Analysis</div>
          <h1 class="gm-title" style="margin:2px 0 4px;">My Games</h1>
          <p class="gm-counts" id="gm-counts" style="margin:0;"></p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          ${activePlayerName ? `<button type="button" class="cr-btn-glass" id="gm-quick-sync" style="height:38px;padding:0 14px;font-size:0.84rem;">↻ Sync ${escapeHtml(activePlayerName)}</button>` : ''}
          <button type="button" class="cr-btn-glass" id="gm-toggle-import" aria-expanded="${initialSaved === 0}" style="height:38px;padding:0 14px;font-size:0.84rem;">${initialSaved === 0 ? 'Hide Import' : '+ Import / PGN'}</button>
        </div>
      </header>
      <div id="gm-report-links"></div>

      <div id="gm-import-drawer" ${initialSaved > 0 ? 'hidden' : ''}>
        <section class="gm-card" aria-labelledby="gm-import-title">
          <h2 id="gm-import-title">Import or switch player</h2>
          <p class="gm-card-sub">Games you loaded on the landing page are already saved here. Use this to fetch more or switch accounts.</p>

          <span class="gm-label" id="gm-platform-label">Platform</span>
          <div class="gm-seg" role="group" aria-labelledby="gm-platform-label" id="gm-platform-seg">
            <button type="button" class="gm-seg-btn" data-platform="chesscom" aria-pressed="${platform === 'chesscom'}">Chess.com</button>
            <button type="button" class="gm-seg-btn" data-platform="lichess" aria-pressed="${platform === 'lichess'}">Lichess</button>
          </div>

          <label class="gm-label" for="gm-username">Username</label>
          <input class="gm-input" id="gm-username" type="text" autocomplete="username"
            autocapitalize="none" autocorrect="off" spellcheck="false"
            placeholder="e.g. yourname" value="${escapeHtml(usernames[platform])}" />

          <span class="gm-label" id="gm-count-label">Recent games to fetch</span>
          <div class="gm-seg" role="group" aria-labelledby="gm-count-label" id="gm-count-seg">
            ${IMPORT_COUNTS.map((n) => `
              <button type="button" class="gm-seg-btn" data-count="${n}"
                aria-pressed="${n === importCount}">${n}</button>`).join('')}
          </div>

          <button type="button" class="gm-btn gm-btn-primary gm-btn-big" id="gm-import-btn">
            Import games
          </button>

          <div class="gm-progress-wrap" id="gm-import-progress" hidden>
            <div class="gm-progress" role="progressbar" aria-label="Import progress"
              aria-valuemin="0" aria-valuemax="100" id="gm-import-bar-wrap">
              <div class="gm-progress-bar" id="gm-import-bar"></div>
            </div>
            <p class="gm-status" id="gm-import-status" role="status" aria-live="polite"></p>
            <div class="gm-btn-row">
              <button type="button" class="gm-btn" id="gm-import-cancel">Cancel import</button>
            </div>
          </div>
          <p class="gm-status" id="gm-import-message" role="status" aria-live="polite"></p>

          <p class="gm-hint">Up to ${MAX_SAVED_GAMES} games are kept on this device.
            Oldest unreviewed games are removed first.</p>
        </section>

        <section class="gm-card" aria-labelledby="gm-paste-title">
          <h2 id="gm-paste-title">Paste PGN or upload file</h2>
          <p class="gm-card-sub">Paste one or more PGNs, or pick a .pgn file.</p>
          <label class="gm-label" for="gm-pgn-text">PGN text</label>
          <textarea class="gm-textarea" id="gm-pgn-text"
            placeholder="[White &quot;You&quot;] [Black &quot;Opponent&quot;] 1. e4 e5 ..."></textarea>
          <label class="gm-label" for="gm-pgn-file">Or choose a .pgn file</label>
          <input class="gm-file" id="gm-pgn-file" type="file" accept=".pgn,.txt,text/plain" />
          <button type="button" class="gm-btn gm-btn-primary gm-btn-big" id="gm-paste-btn">
            Save pasted games
          </button>
          <p class="gm-status" id="gm-paste-message" role="status" aria-live="polite"></p>
        </section>
      </div>

      <section aria-labelledby="gm-list-title">
        <h2 id="gm-list-title" style="margin:0 0 12px;font-size:1.25rem;">Saved games</h2>
        <div id="gm-batch"></div>
        <div class="gm-filters" id="gm-filters" hidden>
          <span class="gm-label" id="gm-outcome-label" style="margin:0;">Show</span>
          <div class="gm-seg" role="group" aria-labelledby="gm-outcome-label" id="gm-outcome-seg">
            ${OUTCOME_FILTERS.map((f) => `
              <button type="button" class="gm-seg-btn" data-outcome="${f.id}"
                aria-pressed="${f.id === outcomeFilter}">${f.label}</button>`).join('')}
          </div>
          <div id="gm-timeclass-wrap"></div>
          <div class="gm-search-row">
            <div class="gm-search-field">
              <label class="gm-label" for="gm-search">Search opponent</label>
              <input class="gm-input" id="gm-search" type="search"
                placeholder="Opponent name" autocomplete="off" />
            </div>
          </div>
        </div>
        <div class="gm-list" id="gm-list"></div>
      </section>
    </div>
  `;

  const $ = (sel) => containerEl.querySelector(sel);
  const importDrawerEl = $('#gm-import-drawer');
  const toggleImportBtn = $('#gm-toggle-import');
  const quickSyncBtn = $('#gm-quick-sync');
  toggleImportBtn?.addEventListener('click', () => {
    const isHidden = importDrawerEl.hidden;
    importDrawerEl.hidden = !isHidden;
    toggleImportBtn.setAttribute('aria-expanded', String(isHidden));
    toggleImportBtn.textContent = isHidden ? 'Hide Import' : '+ Import / PGN';
  });
  quickSyncBtn?.addEventListener('click', () => {
    if (importDrawerEl.hidden) {
      importDrawerEl.hidden = false;
      if (toggleImportBtn) {
        toggleImportBtn.setAttribute('aria-expanded', 'true');
        toggleImportBtn.textContent = 'Hide Import';
      }
    }
    $('#gm-import-btn')?.click();
  });
  const countsEl = $('#gm-counts');
  const usernameInput = $('#gm-username');
  const importBtn = $('#gm-import-btn');
  const importProgressEl = $('#gm-import-progress');
  const importBarWrap = $('#gm-import-bar-wrap');
  const importBar = $('#gm-import-bar');
  const importStatusEl = $('#gm-import-status');
  const importMessageEl = $('#gm-import-message');
  const pasteTextEl = $('#gm-pgn-text');
  const pasteFileEl = $('#gm-pgn-file');
  const pasteBtn = $('#gm-paste-btn');
  const pasteMessageEl = $('#gm-paste-message');
  const batchEl = $('#gm-batch');
  const filtersEl = $('#gm-filters');
  const timeClassWrap = $('#gm-timeclass-wrap');
  const searchInput = $('#gm-search');
  const listEl = $('#gm-list');

  function setMessage(el, text, isError = false) {
    el.textContent = text || '';
    el.classList.toggle('gm-status-error', !!isError);
  }

  function busy() {
    return importing || batchRunning;
  }

  /** Import/paste controls lock while either job runs; delete locks in batch. */
  function syncBusyControls() {
    const locked = busy();
    importBtn.disabled = locked;
    pasteBtn.disabled = locked;
    pasteTextEl.disabled = locked;
    pasteFileEl.disabled = locked;
    usernameInput.disabled = locked;
    containerEl.querySelectorAll('#gm-platform-seg .gm-seg-btn, #gm-count-seg .gm-seg-btn')
      .forEach((b) => { b.disabled = locked; });
    listEl.querySelectorAll('.gm-delete').forEach((b) => { b.disabled = batchRunning; });
  }

  function renderCounts() {
    let counts = { total: 0, reviewed: 0, unreviewed: 0 };
    try { counts = savedGamesCounts() || counts; } catch { /* store unavailable */ }
    countsEl.textContent = counts.total
      ? `${counts.total} game${counts.total === 1 ? '' : 's'} saved · ${counts.reviewed} reviewed`
      : 'No games saved yet. Import some below to get started.';
    const linksEl = containerEl.querySelector('#gm-report-links');
    if (linksEl) {
      linksEl.innerHTML = counts.total > 0
        ? `<div class="gm-btn-row" style="margin:0 0 18px;">
             <a class="gm-btn" href="#/player">Player stats</a>
             ${counts.reviewed > 0 ? `<a class="gm-btn" href="#/report">My games report</a>
             <a class="gm-btn" href="#/blunder-puzzles">Blunder puzzles</a>` : ''}
           </div>`
        : '';
    }
    return counts;
  }

  /* ---------- game rows ---------- */

  function rowHtml(game) {
    const outcome = ['win', 'loss', 'draw'].includes(game.outcome) ? game.outcome : null;
    const outcomeLabel = outcome === 'win' ? 'Win' : outcome === 'loss' ? 'Loss' : outcome === 'draw' ? 'Draw' : '';
    const href = `#/analysis?game=${encodeURIComponent(game.id)}&tab=review`;

    let titleHtml;
    let colourHtml = '';
    if (game.userColor === 'w' || game.userColor === 'b') {
      const opponent = game.userColor === 'w' ? game.black : game.white;
      const opponentRating = game.userColor === 'w' ? game.blackRating : game.whiteRating;
      titleHtml = `<span class="gm-opponent">${escapeHtml(opponent || 'Opponent')}</span>` +
        (opponentRating ? `<span class="gm-rating">(${escapeHtml(opponentRating)})</span>` : '');
      const colourName = game.userColor === 'w' ? 'White' : 'Black';
      colourHtml = `<span class="gm-colour-dot${game.userColor === 'b' ? ' black' : ''}" aria-hidden="true"></span>You played ${colourName}`;
    } else {
      const white = game.white || 'White';
      const black = game.black || 'Black';
      const wr = game.whiteRating ? ` (${game.whiteRating})` : '';
      const br = game.blackRating ? ` (${game.blackRating})` : '';
      titleHtml = `<span class="gm-opponent">${escapeHtml(`${white}${wr} vs ${black}${br}`)}</span>`;
    }

    const metaParts = [];
    if (colourHtml) metaParts.push(colourHtml);
    const tc = formatTimeControl(game);
    if (tc) metaParts.push(escapeHtml(tc));
    const opening = [game.openingEco, game.openingName].filter(Boolean).join(' ');
    if (opening) metaParts.push(escapeHtml(opening));
    if (game.result && game.result !== '*') metaParts.push(escapeHtml(game.result));
    const when = relativeDate(game);
    if (when) metaParts.push(escapeHtml(when));

    let sideHtml;
    if (game.review) {
      const userAcc = game.userColor === 'b' ? game.review.blackAcc
        : game.userColor === 'w' ? game.review.whiteAcc : null;
      const shownAcc = userAcc !== null && userAcc !== undefined ? userAcc : game.review.whiteAcc;
      const accLabel = game.userColor ? 'Your accuracy' : 'White accuracy';
      const accText = formatAccuracy(shownAcc);
      sideHtml = `
        <div class="gm-accuracy">
          <span class="gm-accuracy-val">${accText ? escapeHtml(accText) : '—'}</span>
          <span class="gm-accuracy-label">${accLabel}</span>
        </div>
        <a class="gm-btn gm-btn-primary" href="${href}">See review</a>`;
    } else {
      sideHtml = `<a class="gm-btn gm-btn-primary" href="${href}">Review</a>`;
    }

    const confirming = confirmDeleteId === game.id;
    return `
      <article class="gm-row" data-game-id="${escapeHtml(game.id)}">
        <div class="gm-result-bar${outcome ? ` ${outcome}` : ''}" aria-hidden="true"></div>
        <div class="gm-row-main">
          <div class="gm-row-top">
            ${titleHtml}
            ${outcomeLabel ? `<span class="gm-outcome ${outcome}">${outcomeLabel}</span>` : ''}
          </div>
          ${metaParts.length ? `<div class="gm-row-meta">${metaParts.join(' · ')}</div>` : ''}
        </div>
        <div class="gm-row-side">
          ${sideHtml}
          <button type="button" class="gm-delete${confirming ? ' confirming' : ''}"
            data-delete-id="${escapeHtml(game.id)}" ${batchRunning ? 'disabled' : ''}
            aria-label="${confirming ? 'Tap again to delete this game' : 'Delete this game'}">
            ${confirming ? 'Tap again to delete' : 'Delete'}
          </button>
        </div>
      </article>`;
  }

  function filteredGames(games) {
    const needle = searchText.trim().toLowerCase();
    return games.filter((g) => {
      if (outcomeFilter !== 'all' && g.outcome !== outcomeFilter) return false;
      if (timeClassFilter !== 'all' && String(g.timeClass || '') !== timeClassFilter) return false;
      if (needle) {
        const names = [g.white, g.black].filter(Boolean).join(' ').toLowerCase();
        if (!names.includes(needle)) return false;
      }
      return true;
    });
  }

  function renderTimeClassChips(games) {
    const classes = [...new Set(games.map((g) => String(g.timeClass || '')).filter(Boolean))].sort();
    if (!classes.includes(timeClassFilter)) timeClassFilter = 'all';
    if (classes.length < 2) {
      timeClassWrap.innerHTML = '';
      return;
    }
    timeClassWrap.innerHTML = `
      <span class="gm-label" id="gm-timeclass-label" style="margin:0 0 8px;">Time control</span>
      <div class="gm-seg" role="group" aria-labelledby="gm-timeclass-label" id="gm-timeclass-seg">
        <button type="button" class="gm-seg-btn" data-timeclass="all"
          aria-pressed="${timeClassFilter === 'all'}">All speeds</button>
        ${classes.map((c) => `
          <button type="button" class="gm-seg-btn" data-timeclass="${escapeHtml(c)}"
            aria-pressed="${timeClassFilter === c}">${escapeHtml(c.charAt(0).toUpperCase() + c.slice(1))}</button>`).join('')}
      </div>`;
    timeClassWrap.querySelectorAll('[data-timeclass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        timeClassFilter = btn.dataset.timeclass;
        renderList();
      });
    });
  }

  function renderList() {
    const counts = renderCounts();
    let games = [];
    try { games = listSavedGames() || []; } catch { games = []; }

    filtersEl.hidden = games.length === 0;
    renderTimeClassChips(games);
    renderBatchArea(counts);

    if (!games.length) {
      listEl.innerHTML = `
        <div class="gm-card gm-empty">
          <h2>No games yet</h2>
          <p>Import your latest chess.com or lichess games above, or paste a PGN.
            Once a game is saved here you can review it move by move and see
            your accuracy for it.</p>
          <button type="button" class="gm-btn gm-btn-primary" id="gm-empty-focus">
            Import my games
          </button>
        </div>`;
      listEl.querySelector('#gm-empty-focus')?.addEventListener('click', () => {
        usernameInput.scrollIntoView({ block: 'center' });
        usernameInput.focus();
      });
      return;
    }

    const shown = filteredGames(games);
    if (!shown.length) {
      listEl.innerHTML = `
        <div class="gm-card gm-empty">
          <h2>No games match</h2>
          <p>None of your ${games.length} saved games match these filters.
            Games where we do not know which side you played only show under All.</p>
          <button type="button" class="gm-btn gm-btn-primary" id="gm-clear-filters">
            Clear filters
          </button>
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
      btn.addEventListener('click', () => handleDelete(btn.dataset.deleteId));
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
      // Keep keyboard focus on the confirming button after the re-render.
      listEl.querySelector(`[data-delete-id="${CSS.escape(id)}"]`)?.focus();
      return;
    }
    clearTimeout(confirmDeleteTimer);
    confirmDeleteId = null;
    try {
      if (deleteSavedGame(id) === false) {
        showToast('Could not delete that game. Storage may be unavailable.', 'error');
      } else {
        showToast('Game deleted.', 'info');
      }
    } catch (err) {
      showToast(`Could not delete that game: ${errorText(err)}`, 'error');
    }
    renderList();
  }

  /* ---------- batch review ---------- */

  function renderBatchArea(counts) {
    if (batchRunning) return; // the running batch owns this region
    const unreviewed = counts?.unreviewed ?? 0;
    if (!unreviewed) {
      batchEl.innerHTML = '';
      return;
    }
    batchEl.innerHTML = `
      <div class="gm-card">
        <button type="button" class="gm-btn gm-btn-primary gm-btn-big" id="gm-batch-btn"
          style="margin-top:0;" ${importing ? 'disabled' : ''}>
          Review all new games (${unreviewed})
        </button>
        <p class="gm-batch-note">Accuracy is an estimate from the built-in engine
          (${escapeHtml(currentPresetLabel())} preset), not Stockfish. Each game is
          saved as soon as its review finishes, so you can stop any time.</p>
        <p class="gm-status" id="gm-batch-message" role="status" aria-live="polite"></p>
      </div>`;
    batchEl.querySelector('#gm-batch-btn')?.addEventListener('click', runBatchReview);
  }

  async function runBatchReview() {
    if (busy()) return;
    let queue = [];
    try {
      queue = (listSavedGames() || []).filter((g) => !g.review);
    } catch { queue = []; }
    if (!queue.length) return;

    batchRunning = true;
    batchCancelRequested = false;
    const presetName = currentPresetLabel();
    batchEl.innerHTML = `
      <div class="gm-card">
        <h2>Reviewing your games</h2>
        <p class="gm-batch-note">Accuracy is an estimate from the built-in engine
          (${escapeHtml(presetName)} preset), not Stockfish.</p>
        <div class="gm-progress-wrap">
          <div class="gm-progress" role="progressbar" aria-label="Batch review progress"
            aria-valuemin="0" aria-valuemax="100" id="gm-batch-bar-wrap">
            <div class="gm-progress-bar" id="gm-batch-bar"></div>
          </div>
          <p class="gm-status" id="gm-batch-status" role="status" aria-live="polite"></p>
        </div>
        <div class="gm-btn-row">
          <button type="button" class="gm-btn" id="gm-batch-cancel">Cancel</button>
        </div>
      </div>`;
    const statusEl = batchEl.querySelector('#gm-batch-status');
    const barEl = batchEl.querySelector('#gm-batch-bar');
    const barWrap = batchEl.querySelector('#gm-batch-bar-wrap');
    batchEl.querySelector('#gm-batch-cancel')?.addEventListener('click', () => {
      batchCancelRequested = true;
      if (statusEl) statusEl.textContent = 'Stopping after this move…';
    });
    syncBusyControls();
    renderList(); // locks delete buttons; batch region is left alone

    let reviewed = 0;
    let failed = 0;
    let saveError = '';
    for (let i = 0; i < queue.length; i++) {
      if (destroyed || batchCancelRequested) break;
      const game = queue[i];
      const setStatus = (plyText) => {
        if (statusEl) {
          statusEl.textContent =
            `Reviewing game ${i + 1} of ${queue.length}${plyText ? ` · ${plyText}` : ''}`;
        }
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
          if (destroyed || batchCancelRequested) break; // cancelled
          failed++; // no valid moves in that PGN; keep going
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
          // Mistakes/blunders from this review join the puzzle queue.
          try { syncBlunderPuzzlesFromGames([saved.game]); } catch { /* best-effort */ }
        }
        if (!saved?.ok) {
          saveError = errorText(saved?.error) || 'storage is full';
          break;
        }
        reviewed++;
      } catch (err) {
        if (destroyed || batchCancelRequested) break;
        failed++;
      }
      if (!destroyed) renderList();
    }

    batchRunning = false;
    if (destroyed) return;
    syncBusyControls();
    renderList();

    const parts = [];
    if (batchCancelRequested) parts.push('Review stopped.');
    parts.push(`Reviewed ${reviewed} of ${queue.length} game${queue.length === 1 ? '' : 's'}.`);
    if (failed) parts.push(`${failed} could not be reviewed.`);
    if (saveError) parts.push(`Saving stopped: ${saveError}`);
    const message = parts.join(' ');
    showToast(message, saveError || failed ? 'error' : 'success');
    const msgEl = batchEl.querySelector('#gm-batch-message');
    if (msgEl) setMessage(msgEl, message, !!(saveError || failed));
    else if (reviewed) {
      // No unreviewed games left, so the batch card is gone; the toast said it.
    }
  }

  /* ---------- import ---------- */

  function describeAddResult(result, fallbackTotal) {
    const added = Number(result?.added) || 0;
    const updated = Number(result?.updated) || 0;
    const pruned = Number(result?.pruned) || 0;
    const parts = [`Added ${added} game${added === 1 ? '' : 's'} (${updated} already saved).`];
    if (pruned) {
      parts.push(`${pruned} oldest unreviewed game${pruned === 1 ? ' was' : 's were'} removed to stay within ${MAX_SAVED_GAMES}.`);
    }
    if (result?.error) {
      parts.push(`Some games could not be saved: ${errorText(result.error)}`);
    }
    if (!added && !updated && fallbackTotal) {
      parts.push('Nothing new was saved.');
    }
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
        ? { chessComUser: username }
        : { lichessUser: username });
    } catch { /* profile save is best-effort; import still runs */ }

    importing = true;
    importController = new AbortController();
    setMessage(importMessageEl, '');
    importProgressEl.hidden = false;
    importBar.style.width = '0%';
    importBarWrap.removeAttribute('aria-valuenow');
    const platformName = platform === 'chesscom' ? 'Chess.com' : 'Lichess';
    importStatusEl.textContent = `Fetching your latest ${importCount} games from ${platformName}…`;
    syncBusyControls();
    renderBatchArea(renderCounts());

    try {
      const fetchGames = platform === 'chesscom' ? fetchChessComGames : fetchLichessGames;
      const inputs = asGameArray(await fetchGames(username, {
        limit: importCount,
        signal: importController.signal,
        onProgress: (...args) => {
          if (destroyed) return;
          const p = normaliseProgress(args, `Fetching games from ${platformName}…`);
          importStatusEl.textContent = p.done !== null && p.total
            ? `Fetching games from ${platformName}… ${p.done} of ${p.total}`
            : p.text;
          if (p.percent !== null) {
            importBar.style.width = `${p.percent}%`;
            importBarWrap.setAttribute('aria-valuenow', String(p.percent));
          }
        },
      }));
      if (destroyed) return;
      if (!inputs.length) {
        setMessage(importMessageEl,
          `No games found for “${username}” on ${platformName}. Check the username and try again.`, true);
        return;
      }
      const result = addSavedGames(inputs);
      const { text, error } = describeAddResult(result, inputs.length);
      setMessage(importMessageEl, text, !!error);
      showToast(text, error ? 'error' : 'success');
    } catch (err) {
      if (destroyed) return;
      if (err?.name === 'AbortError' || importController.signal.aborted) {
        setMessage(importMessageEl, 'Import cancelled. Nothing was added.');
      } else {
        setMessage(importMessageEl,
          `Import failed: ${errorText(err) || 'could not reach the site. Check your connection and try again.'}`, true);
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
    const username = usernameInput.value.trim()
      || usernames.chesscom || usernames.lichess || '';
    let inputs;
    try {
      inputs = asGameArray(gamesFromPgnText(trimmed, { source: 'pgn', username }));
    } catch (err) {
      setMessage(pasteMessageEl, `Could not read that PGN: ${errorText(err)}`, true);
      return false;
    }
    if (!inputs.length) {
      setMessage(pasteMessageEl,
        'No games found in that text. Paste a full PGN with moves, e.g. 1. e4 e5 2. Nf3 …', true);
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

  containerEl.querySelectorAll('#gm-platform-seg .gm-seg-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.platform === platform));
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
  $('#gm-import-cancel').addEventListener('click', () => {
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

  renderList();

  return function cleanup() {
    destroyed = true;
    batchCancelRequested = true;
    importController?.abort();
    clearTimeout(confirmDeleteTimer);
  };
}
