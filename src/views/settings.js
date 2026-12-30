/**
 * Settings — one calm page of grouped cards.
 * Every control saves immediately (updateSettings/updateProfile) and applies
 * immediately: app.js subscribes to storage and re-applies theme, accent,
 * board theme/size, reduce-motion and sound on every change.
 * Original code; colours come from design tokens only. The only literal
 * colours below are swatch data (accent dots and board-theme squares).
 */

import {
  getState,
  getSettings,
  updateSettings,
  updateProfile,
  exportAllData,
  importAllData,
  DEFAULT_CLOUD_ENGINE_URL,
} from '../core/storage.js';
import { Sound } from '../core/sound.js';
import { renderMiniBoardHtml } from '../components/chessboard.js';
import { getPieceSvgMarkup, PIECE_SETS } from '../data/pieces.js';
import { BOARD_THEMES } from '../data/board-themes.js';
import { showToast } from '../components/modals.js';
import { checkCloudHealth, normalizeCloudUrl } from '../engine/cloud-stockfish-client.js';

const STYLE_ID = 'or-view-settings-css';

const ACCENTS = [
  { id: 'blue', label: 'Cobalt', color: '#2563eb' },
  { id: 'violet', label: 'Iris', color: '#7c3aed' },
  { id: 'green', label: 'Emerald', color: '#047857' },
  { id: 'teal', label: 'Teal', color: '#0f766e' },
  { id: 'amber', label: 'Amber', color: '#b45309' },
  { id: 'rose', label: 'Rose', color: '#be123c' },
];


const RATING_BANDS = [
  { id: 'under-800', label: 'Under 800 — just starting' },
  { id: '800-1200', label: '800–1200' },
  { id: '1200-1600', label: '1200–1600' },
  { id: '1600-2000', label: '1600–2000' },
  { id: '2000-2200', label: '2000–2200' },
  { id: '2200+', label: '2200+' },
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
    .set-page { max-width: 820px; margin: 0 auto; padding: 24px 18px 72px; color: var(--fg); }
    .set-back { display: inline-flex; align-items: center; min-height: 48px; font-weight: 800;
      color: var(--accent); text-decoration: none; }
    .set-title { font-size: clamp(1.9rem, 4.5vw, 2.6rem); margin: 0 0 6px; color: var(--fg); }
    .set-sub { font-size: 1.05rem; color: var(--fg-muted); margin: 0 0 24px; line-height: 1.5; }
    .set-card { background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 20px; margin-bottom: 18px; }
    .set-card h2 { margin: 0 0 4px; font-size: 1.25rem; color: var(--fg); }
    .set-card-sub { margin: 0 0 16px; color: var(--fg-muted); line-height: 1.5; }
    .set-group-label { display: block; font-weight: 800; color: var(--fg); margin: 18px 0 8px; }
    .set-group-label:first-of-type { margin-top: 0; }
    .set-hint { color: var(--fg-muted); font-size: 0.95rem; line-height: 1.5; margin: 6px 0 0; }

    .set-seg { display: flex; flex-wrap: wrap; gap: 8px; }
    .set-seg-btn { flex: 1 1 auto; min-height: 52px; min-width: 96px; padding: 10px 16px;
      font: inherit; font-weight: 800; cursor: pointer;
      background: var(--surface-2); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-md); }
    .set-seg-btn:hover { background: var(--surface-3); }
    .set-seg-btn[aria-pressed="true"] { background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); }

    .set-swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(148px, 100%), 1fr)); gap: 10px; }
    .set-piece-swatches { grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr)); }
    .set-swatch { min-height: 64px; min-width: 0; box-sizing: border-box; padding: 10px; font: inherit; font-weight: 700; cursor: pointer;
      display: flex; align-items: center; gap: 10px; text-align: left;
      background: var(--surface-2); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-md); }
    .set-swatch:hover { background: var(--surface-3); }
    .set-swatch[aria-pressed="true"] { background: var(--accent-soft); color: var(--fg);
      border-color: var(--accent); box-shadow: inset 0 0 0 2px var(--accent); }
    .set-accent-dot { width: 30px; height: 30px; flex: 0 0 30px; border-radius: 50%;
      border: 2px solid var(--border-strong); }
    .set-board-grid { width: 40px; height: 40px; flex: 0 0 40px; display: grid;
      grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr;
      border: 2px solid var(--border-strong); border-radius: var(--radius-sm); overflow: hidden; }
    .set-board-swatches { grid-template-columns: repeat(auto-fill, minmax(min(108px, 100%), 1fr)); }
    .set-swatch-stack { flex-direction: column; align-items: stretch; text-align: center; gap: 8px; }
    .set-board-preview { display: block; width: 64px; height: 64px; margin: 0 auto; }
    .set-board-preview .mini-board { width: 64px; height: 64px; border: 1px solid var(--border-strong); }
    .set-piece-preview { display: inline-flex; gap: 2px; flex: 0 0 auto; margin: 0 auto;
      padding: 4px 6px; border-radius: var(--radius-sm); border: 1px solid var(--glass-hairline-strong);
      background: linear-gradient(90deg, var(--sq-light) 0 50%, var(--sq-dark) 50% 100%); }
    .set-piece-preview svg,
    .set-piece-preview img { width: 34px; height: 34px; display: block; object-fit: contain; }
    .set-swatch-label { min-width: 0; overflow-wrap: break-word; line-height: 1.25; font-size: 0.84rem; }

    .set-board-layout { display: grid; grid-template-columns: minmax(0, 260px) minmax(0, 1fr);
      gap: 20px; align-items: start; }
    @media (max-width: 640px) { .set-board-layout { grid-template-columns: 1fr; } }
    .set-preview { width: min(260px, 100%); }
    .set-preview .mini-board { border: 1px solid var(--glass-hairline-strong); border-radius: 12px; overflow: hidden; }

    .set-row { display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 12px 0; border-top: 1px solid var(--glass-hairline); }
    .set-row:first-of-type { border-top: 0; }
    .set-row-text { min-width: 0; }
    .set-row-title { font-weight: 700; font-size: 0.94rem; color: var(--fg); }
    .set-row-line { color: var(--fg-muted); font-size: 0.84rem; line-height: 1.45; margin-top: 2px; }

    .set-field { display: block; margin: 0 0 14px; }
    .set-field > span { display: block; font-weight: 700; font-size: 0.86rem; color: var(--fg); margin-bottom: 6px; }
    .set-input, .set-select { width: 100%; min-height: 44px; padding: 8px 12px; font: inherit; font-size: 0.9rem;
      background: var(--glass-pill-bg); color: var(--fg);
      border: 1px solid var(--glass-hairline-strong); border-radius: 12px;
      box-sizing: border-box; }
    .set-input::placeholder { color: var(--fg-subtle); }

    .set-volume-row { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
    .set-volume { flex: 1 1 220px; min-height: 40px; accent-color: var(--accent-strong); }
    .set-volume-val { font-weight: 700; color: var(--fg); min-width: 48px; text-align: right; font-variant-numeric: tabular-nums; }

    .set-btn { min-height: 42px; padding: 8px 16px; font: inherit; font-size: 0.88rem; font-weight: 600; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      background: var(--glass-pill-bg); color: var(--fg);
      border: 1px solid var(--glass-hairline-strong); border-radius: 11px; }
    .set-btn:hover { background: var(--glass-pill-hover); }
    .set-btn.danger { color: var(--bad); border-color: var(--bad-border); }
    .set-btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }

    .set-engine-url { min-height: 52px; font-size: 1rem; }
    .set-engine-test-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 10px; }
    .set-engine-test { min-height: 52px; padding: 10px 20px; font-size: 0.95rem; font-weight: 700; }
    .set-engine-test[disabled] { background: var(--surface-2); color: var(--fg-muted); cursor: wait; }
    .set-engine-badge[hidden] { display: none; }
    .set-engine-badge { display: inline-flex; align-items: center; min-height: 48px; box-sizing: border-box;
      padding: 8px 14px; border-radius: var(--radius-md); font-weight: 700; line-height: 1.35;
      background: var(--surface-2); color: var(--fg); border: 2px solid var(--border-strong);
      overflow-wrap: anywhere; }
    .set-engine-badge.ok { background: var(--good-bg); color: var(--good); border-color: var(--good-border); }
    .set-engine-badge.err { background: var(--bad-bg); color: var(--bad); border-color: var(--bad-border); }

    .set-page :focus-visible { outline: 2px solid var(--accent-strong); outline-offset: 2px; }
    :root[data-reduce-motion="true"] .set-page *,
    :root[data-reduce-motion="true"] .set-page *::before,
    :root[data-reduce-motion="true"] .set-page *::after {
      transition: none !important; animation: none !important;
    }
  `;
  document.head.appendChild(style);
}

/* ---------- small control builders ---------- */

function segmented(key, options, current) {
  return `
    <div class="set-seg" role="group">
      ${options
        .map(
          (o) => `
        <button type="button" class="set-seg-btn" data-set-key="${key}" data-set-val="${o.id}"
          data-focus-key="${key}-${o.id}" aria-pressed="${current === o.id}">${o.label}</button>`
        )
        .join('')}
    </div>`;
}

function toggleRow(key, title, line, on) {
  return `
    <div class="set-row">
      <div class="set-row-text">
        <div class="set-row-title" id="set-lbl-${key}">${title}</div>
        ${line ? `<div class="set-row-line">${line}</div>` : ''}
      </div>
      <button type="button" class="ios-switch" role="switch" aria-checked="${!!on}"
        aria-labelledby="set-lbl-${key}" data-toggle-key="${key}" data-focus-key="toggle-${key}">
      </button>
    </div>`;
}

export function renderSettings(containerEl) {
  ensureStyles();
  let destroyed = false;

  function pageHtml() {
    const s = getSettings();
    const profile = getState().profile || {};
    const theme = ['light', 'dark', 'system'].includes(s.theme) ? s.theme : 'dark';
    const accent = s.accent || 'blue';
    const boardTheme = s.boardTheme || 'default';
    const pieceSet = s.pieceSet || 'lichess';
    const mobileTabBar = ['full', 'slim', 'hidden'].includes(s.mobileTabBar) ? s.mobileTabBar : 'full';
    const volume = Math.min(100, Math.max(0, Number(s.soundVolume ?? 70) || 0));

    return `
    <div class="set-page">
      <div class="cr-card-kicker">Preferences</div>
      <h1 class="set-title">Settings</h1>
      <p class="set-sub">Customize your theme, board, piece set, Stockfish engine, and controls. Changes save locally and apply immediately.</p>

      <section class="set-card" aria-labelledby="set-h-appearance">
        <h2 id="set-h-appearance">Appearance</h2>
        <p class="set-card-sub">Liquid-glass theme, accent color, and mobile navigation bar.</p>
        <span class="set-group-label" id="set-lbl-theme">Theme</span>
        ${segmented(
          'theme',
          [
            { id: 'system', label: 'System' },
            { id: 'light', label: 'Light' },
            { id: 'dark', label: 'Dark' },
          ],
          theme
        )}
        <span class="set-group-label" id="set-lbl-accent">Accent color</span>
        <div class="set-swatches" role="group" aria-labelledby="set-lbl-accent">
          ${ACCENTS.map(
            (a) => `
            <button type="button" class="set-swatch" data-set-key="accent" data-set-val="${a.id}"
              data-focus-key="accent-${a.id}" aria-pressed="${accent === a.id}">
              <span class="set-accent-dot" style="background:${a.color}" aria-hidden="true"></span>
              <span class="set-swatch-label">${a.label}</span>
            </button>`
          ).join('')}
        </div>
        <span class="set-group-label">Mobile tab bar</span>
        ${segmented(
          'mobileTabBar',
          [
            { id: 'full', label: 'Full bar' },
            { id: 'slim', label: 'Slim icons' },
            { id: 'hidden', label: 'Hidden (drawer only)' },
          ],
          mobileTabBar
        )}
      </section>

      <section class="set-card" aria-labelledby="set-h-board">
        <h2 id="set-h-board">Board &amp; Pieces</h2>
        <p class="set-card-sub">Live preview across 20 board themes and 18 open-source Lichess &amp; custom piece sets.</p>
        <div class="set-board-layout">
          <div class="set-preview" aria-hidden="true">
            ${renderMiniBoardHtml(null, 'w', boardTheme, pieceSet)}
          </div>
          <div>
            ${toggleRow('coordinates', 'Coordinates', 'Show file & rank labels (a–h, 1–8) on the board.', s.coordinates !== false)}
            <span class="set-group-label">Board size</span>
            ${segmented(
              'boardSize',
              [
                { id: 'small', label: 'Small' },
                { id: 'medium', label: 'Medium' },
                { id: 'large', label: 'Large' },
                { id: 'full', label: 'Full' },
              ],
              s.boardSize || 'large'
            )}
            <span class="set-group-label">Coach text size</span>
            ${segmented(
              'coachTextSize',
              [
                { id: 'default', label: 'Default' },
                { id: 'large', label: 'Large' },
                { id: 'xl', label: 'Extra large' },
              ],
              s.coachTextSize || 'default'
            )}
          </div>
        </div>

        <span class="set-group-label" id="set-lbl-board-theme">Board theme</span>
        <div class="set-swatches set-board-swatches" role="group" aria-labelledby="set-lbl-board-theme">
          ${BOARD_THEMES.map(
            (t) => `
            <button type="button" class="set-swatch set-swatch-stack" data-set-key="boardTheme" data-set-val="${t.id}"
              data-focus-key="boardTheme-${t.id}" aria-pressed="${boardTheme === t.id}">
              <span class="set-board-preview" aria-hidden="true">
                ${renderMiniBoardHtml('8/8/3q4/4P3/8/8/8/8', 'w', t.id, pieceSet)}
              </span>
              <span class="set-swatch-label">${t.label}</span>
            </button>`
          ).join('')}
        </div>

        <span class="set-group-label" id="set-lbl-piece-set">Pieces</span>
        <div class="set-swatches set-piece-swatches" role="group" aria-labelledby="set-lbl-piece-set">
          ${PIECE_SETS.map(
            (ps) => `
            <button type="button" class="set-swatch set-swatch-stack" data-set-key="pieceSet" data-set-val="${ps.id}"
              data-focus-key="pieceSet-${ps.id}" aria-pressed="${pieceSet === ps.id}">
              <span class="set-piece-preview" aria-hidden="true">
                ${getPieceSvgMarkup('w', 'n', ps.id)}${getPieceSvgMarkup('b', 'q', ps.id)}
              </span>
              <span class="set-swatch-label">${ps.label}</span>
            </button>`
          ).join('')}
        </div>
      </section>

      <section class="set-card" aria-labelledby="set-h-aids">
        <h2 id="set-h-aids">Board aids</h2>
        <p class="set-card-sub">Helpers shown while you play and learn.</p>
        ${toggleRow('legalDots', 'Legal-move dots', 'Show a dot on every square a piece can move to.', s.legalDots !== false)}
        ${toggleRow('lastMoveHighlight', 'Last-move highlight', 'Colour the squares of the move that was just played.', s.lastMoveHighlight !== false)}
        ${toggleRow('checkHighlight', 'Check highlight', 'Colour the king\u2019s square when it is in check.', s.checkHighlight !== false)}
        ${toggleRow('boardBadges', 'Move badges on board', 'Show compact quality pills (!!, \u2713, ??, B) on reviewed squares.', s.boardBadges !== false)}
        ${toggleRow('autoQueen', 'Auto-promote to Queen', 'Skip the promotion picker and immediately promote pawns to a Queen.', s.autoQueen === 'always' || s.autoQueen === true)}
        ${toggleRow('evalBar', 'Evaluation bar', 'Show who is winning next to the board.', s.evalBar !== false)}
        <span class="set-group-label">Coach arrows</span>
        ${segmented(
          'arrows',
          [
            { id: 'off', label: 'Off' },
            { id: 'with-notes', label: 'With notes' },
            { id: 'always', label: 'Always' },
          ],
          s.arrows || 'with-notes'
        )}
        <p class="set-hint">Arrows point out the important move. &ldquo;With notes&rdquo; shows them only when the coach has something to say.</p>
      </section>

      <section class="set-card" aria-labelledby="set-h-sound">
        <h2 id="set-h-sound">Sound &amp; motion</h2>
        <p class="set-card-sub">Piece sounds, movement, and celebrations.</p>
        ${toggleRow('sound', 'Sound effects', 'Wooden piece sounds when moves are played.', s.sound !== false)}
        <span class="set-group-label" id="set-lbl-volume">Volume</span>
        <div class="set-volume-row">
          <input type="range" class="set-volume" id="set-volume" min="0" max="100" step="1"
            value="${volume}" aria-labelledby="set-lbl-volume" data-focus-key="volume" />
          <span class="set-volume-val" id="set-volume-val">${volume}%</span>
          <button type="button" class="set-btn" id="set-test-sound" data-focus-key="test-sound">Test sound</button>
        </div>
        ${toggleRow('animations', 'Move animation', 'Pieces slide to their new square instead of jumping.', s.animations !== false)}
        <span class="set-group-label">Animation speed</span>
        ${segmented(
          'animationSpeed',
          [
            { id: 'slow', label: 'Slow' },
            { id: 'normal', label: 'Normal' },
            { id: 'fast', label: 'Fast' },
          ],
          s.animationSpeed || 'normal'
        )}
        ${toggleRow('reduceMotion', 'Reduce motion', 'Calm things down: no sliding, fading, or bouncing anywhere.', !!s.reduceMotion)}
        ${toggleRow('confetti', 'Celebration confetti', 'A little confetti when you finish a line or a streak.', s.confetti !== false)}
      </section>

      <section class="set-card" aria-labelledby="set-h-engine">
        <h2 id="set-h-engine">Analysis Engine</h2>
        <p class="set-card-sub">Cloud Stockfish 19 runs natively on a small cloud server for deeper reviews; after idle it can take about a minute to wake. When it cannot be reached, Cavalier silently uses self-hosted <strong>Stockfish 19.0.2 WASM</strong> in your browser. No shallow fallback either way.</p>
        <span class="set-group-label">Engine mode</span>
        ${segmented(
          'engineMode',
          [
            { id: 'cloud-auto', label: 'Cloud + WASM (Auto)' },
            { id: 'wasm-only', label: 'WASM Only (Offline)' },
          ],
          s.engineMode === 'wasm-only' ? 'wasm-only' : 'cloud-auto'
        )}
        <span class="set-group-label">Search strength</span>
        ${segmented(
          'engineStrength',
          s.engineMode === 'wasm-only'
            ? [
                { id: 'fast', label: 'Fast (WASM D12)' },
                { id: 'balanced', label: 'Balanced (WASM D14)' },
                { id: 'deep', label: 'Deep (WASM D16)' },
              ]
            : [
                { id: 'fast', label: 'Fast (Cloud D14)' },
                { id: 'balanced', label: 'Balanced (Cloud D18)' },
                { id: 'deep', label: 'Deep (Cloud D20)' },
              ],
          s.engineStrength || 'balanced'
        )}
        <p class="set-hint">Cloud depths D14/D18/D20; WASM fallback depths D12/D14/D16.</p>
        <span class="set-group-label" id="set-lbl-cloud-url">Cloud Stockfish URL</span>
        <input type="url" class="set-input set-engine-url" id="set-cloud-url" autocomplete="off"
          autocapitalize="off" spellcheck="false" inputmode="url"
          aria-labelledby="set-lbl-cloud-url" data-focus-key="cloud-url"
          placeholder="${DEFAULT_CLOUD_ENGINE_URL}"
          value="${escapeHtml(s.cloudEngineUrl || '')}" />
        <p class="set-hint">Stored on this device. Clearing it restores the default server; choose WASM Only above to opt out of cloud entirely.</p>
        <div class="set-engine-test-row">
          <button type="button" class="set-btn set-engine-test" id="set-test-cloud" data-focus-key="test-cloud">Test Cloud Engine</button>
          <span class="set-engine-badge" id="set-cloud-badge" role="status" aria-live="polite" hidden></span>
        </div>
      </section>

      <section class="set-card" aria-labelledby="set-h-profile">
        <h2 id="set-h-profile">Profile &amp; Backup</h2>
        <p class="set-card-sub">Your Chess.com and Lichess usernames stay strictly on this device.</p>
        <label class="set-field">
          <span>Chess.com username</span>
          <input type="text" class="set-input" id="set-chesscom" autocomplete="off"
            placeholder="e.g. MagnusCarlsen" value="${escapeHtml(profile.chessComUser || '')}" />
        </label>
        <label class="set-field">
          <span>Lichess username</span>
          <input type="text" class="set-input" id="set-lichess" autocomplete="off"
            placeholder="e.g. DrNykterstein" value="${escapeHtml(profile.lichessUser || '')}" />
        </label>
        <label class="set-field">
          <span>Target rating level</span>
          <select class="set-select" id="set-rating-band" data-focus-key="rating-band">
            ${RATING_BANDS.map(
              (b) =>
                `<option value="${b.id}" ${(profile.ratingBand || '800-1200') === b.id ? 'selected' : ''}>${b.label}</option>`
            ).join('')}
          </select>
        </label>

        <span class="set-group-label">Backup &amp; Reset</span>
        <p class="set-hint">Export all courses, progress, streaks, saved games, and settings as JSON, or restore a previous backup.</p>
        <div class="set-btn-row">
          <button type="button" class="set-btn" id="set-export" data-focus-key="export">Download backup</button>
          <label class="set-btn" for="set-import-file">Import backup</label>
          <input type="file" id="set-import-file" accept=".json,application/json" hidden />
          <button type="button" class="set-btn danger" id="set-reset-defaults" data-focus-key="reset-defaults">Reset defaults</button>
        </div>
      </section>
    </div>`;
  }

  function render({ keepScroll = false, focusKey = null } = {}) {
    if (destroyed) return;
    const scrollY = keepScroll ? window.scrollY : 0;
    containerEl.innerHTML = pageHtml();
    bind();
    if (keepScroll) window.scrollTo({ top: scrollY, behavior: 'instant' });
    if (focusKey) {
      containerEl.querySelector(`[data-focus-key="${focusKey}"]`)?.focus({ preventScroll: true });
      if (keepScroll) window.scrollTo({ top: scrollY, behavior: 'instant' });
    }
  }

  function bind() {
    // Segmented buttons + swatches: one generic handler.
    containerEl.querySelectorAll('[data-set-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        updateSettings({ [btn.dataset.setKey]: btn.dataset.setVal });
        render({ keepScroll: true, focusKey: btn.dataset.focusKey });
      });
    });

    containerEl.querySelectorAll('[data-toggle-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggleKey;
        const on = btn.getAttribute('aria-checked') === 'true';
        const nextVal = key === 'autoQueen' ? (on ? 'never' : 'always') : !on;
        updateSettings({ [key]: nextVal });
        render({ keepScroll: true, focusKey: btn.dataset.focusKey });
      });
    });

    // Volume: save live while dragging, update the label in place so the
    // slider never loses the pointer to a re-render.
    const volumeEl = containerEl.querySelector('#set-volume');
    volumeEl?.addEventListener('input', () => {
      const value = Math.min(100, Math.max(0, Number(volumeEl.value) || 0));
      updateSettings({ soundVolume: value });
      const label = containerEl.querySelector('#set-volume-val');
      if (label) label.textContent = `${value}%`;
    });

    containerEl.querySelector('#set-test-sound')?.addEventListener('click', () => {
      const s = getSettings();
      if (s.sound === false) {
        showToast('Sound effects are off — turn them on above to hear the test.', 'warning');
        return;
      }
      Sound.enabled = true;
      Sound.volume = Math.min(100, Math.max(0, Number(s.soundVolume ?? 70) || 0)) / 100;
      Sound.move();
      setTimeout(() => Sound.capture(), 220);
    });

    // Usernames save as you type, without re-rendering under the caret.
    const chessComEl = containerEl.querySelector('#set-chesscom');
    chessComEl?.addEventListener('input', () => {
      updateProfile({ chessComUser: chessComEl.value.trim() });
    });
    const lichessEl = containerEl.querySelector('#set-lichess');
    lichessEl?.addEventListener('input', () => {
      updateProfile({ lichessUser: lichessEl.value.trim() });
    });

    containerEl.querySelector('#set-rating-band')?.addEventListener('change', (e) => {
      updateProfile({ ratingBand: e.target.value });
      render({ keepScroll: true, focusKey: 'rating-band' });
    });

    // Cloud URL saves on change (trimmed, no trailing slash) without
    // re-rendering under the caret.
    const cloudUrlEl = containerEl.querySelector('#set-cloud-url');
    cloudUrlEl?.addEventListener('change', () => {
      const clean = cloudUrlEl.value.trim().replace(/\/+$/, '');
      cloudUrlEl.value = clean;
      updateSettings({ cloudEngineUrl: clean });
    });

    containerEl.querySelector('#set-test-cloud')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const badge = containerEl.querySelector('#set-cloud-badge');
      const clean = (cloudUrlEl?.value || '').trim().replace(/\/+$/, '');
      if (cloudUrlEl) cloudUrlEl.value = clean;
      updateSettings({ cloudEngineUrl: clean });
      if (!badge) return;
      badge.hidden = false;
      if (!clean) {
        badge.className = 'set-engine-badge err';
        badge.textContent = 'No URL set — the default cloud server will be restored. Use WASM Only to opt out.';
        return;
      }
      if (!normalizeCloudUrl(clean)) {
        badge.className = 'set-engine-badge err';
        badge.textContent = `That URL does not look valid — e.g. ${DEFAULT_CLOUD_ENGINE_URL}`;
        return;
      }
      btn.disabled = true;
      badge.className = 'set-engine-badge';
      badge.textContent = 'Testing… waking the server can take up to a minute after idle.';
      const health = await checkCloudHealth(clean, 90000);
      if (destroyed) return;
      btn.disabled = false;
      if (health.ok) {
        badge.className = 'set-engine-badge ok';
        badge.textContent = `Connected · Stockfish 19 Native · ${health.threads || 1} thread${health.threads === 1 ? '' : 's'} · ${health.latencyMs}ms`;
      } else {
        badge.className = 'set-engine-badge err';
        badge.textContent = `Could not connect — ${health.error}. WASM fallback stays on.`;
      }
    });

    containerEl.querySelector('#set-reset-defaults')?.addEventListener('click', () => {
      updateSettings({
        theme: 'dark',
        accent: 'blue',
        boardTheme: 'default',
        pieceSet: 'lichess',
        boardSize: 'large',
        mobileTabBar: 'full',
        engineBackend: 'auto',
        engineStrength: 'balanced',
        engineMode: 'cloud-auto',
        cloudEngineUrl: DEFAULT_CLOUD_ENGINE_URL,
        sound: true,
        soundVolume: 70,
        coordinates: true,
        legalDots: true,
        lastMoveHighlight: true,
        checkHighlight: true,
        boardBadges: true,
        autoQueen: 'never',
        evalBar: true,
        animations: true,
        animationSpeed: 'normal',
        reduceMotion: false,
        arrows: 'with-notes',
      });
      showToast('Appearance and preferences reset to defaults.', 'info');
      render({ keepScroll: true });
    });

    containerEl.querySelector('#set-export')?.addEventListener('click', () => {
      try {
        const blob = new Blob([exportAllData()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cavalier-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Backup downloaded.', 'success');
      } catch (err) {
        showToast(err?.message || 'Could not download the backup.', 'error');
      }
    });

    const importEl = containerEl.querySelector('#set-import-file');
    importEl?.addEventListener('change', async () => {
      const file = importEl.files?.[0];
      if (!file) return;
      try {
        importAllData(await file.text());
        showToast('Backup imported. Everything is restored.', 'success');
        render({ keepScroll: true });
      } catch (err) {
        showToast(err?.message || 'That file is not a Cavalier backup.', 'error');
      } finally {
        importEl.value = '';
      }
    });
  }

  render();

  return function cleanup() {
    destroyed = true;
  };
}
