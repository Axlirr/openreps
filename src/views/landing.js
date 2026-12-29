/**
 * OpenReps Unique 3D Liquid-Glass Landing View (#/ when guest, or #/landing)
 * Original asymmetric editorial split-hero pairing a real-time interactive 3D
 * crystalline chess sculpture with a frosted glass Chess.com / Lichess game
 * importer, an instant playable opening board sandbox, and a liquid-glass
 * feature Bento. Zero login walls, 100% local-first & open source.
 */

import { Chess, idxToSq } from '../core/chess.js';
import { fetchChessComGames, fetchLichessGames } from '../core/lichess-api.js';
import { addSavedGames, gamesFromPgnText, normalizeSavedGame } from '../core/games-store.js';
import { getState, getSettings, updateProfile } from '../core/storage.js';
import { Sound } from '../core/sound.js';
import { getAllCourses, searchCoursesByPosition } from '../data/courses.js';
import { Chessboard } from '../components/chessboard.js';
import { mountHero3D } from '../components/hero-3d.js';
import { navigate } from '../core/router.js';

const IMPORT_LIMIT = 50;

const SAMPLES = [
  { name: 'Magnus Carlsen', handle: 'MagnusCarlsen', initials: 'MC' },
  { name: 'Hikaru Nakamura', handle: 'Hikaru', initials: 'HN' },
  { name: 'GothamChess', handle: 'GothamChess', initials: 'GC' },
];

const LANDING_STYLE_ID = 'or-unique-landing-css';

function ensureLandingStyles() {
  if (document.getElementById(LANDING_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = LANDING_STYLE_ID;
  style.textContent = `
    .ol-wrap {
      max-width: 1160px;
      margin: 0 auto;
      padding: 24px 22px 72px;
      display: flex;
      flex-direction: column;
      gap: 28px;
    }
    @media (max-width: 720px) {
      .ol-wrap { padding: 14px 14px 56px; gap: 20px; }
    }

    /* Unique Asymmetric Split Hero */
    .ol-hero {
      display: grid;
      grid-template-columns: minmax(0, 1.08fr) minmax(300px, 0.92fr);
      gap: 28px;
      align-items: center;
      padding: 12px 0 6px;
    }
    @media (max-width: 960px) {
      .ol-hero { grid-template-columns: 1fr; gap: 20px; }
    }

    .ol-hero-left {
      display: flex;
      flex-direction: column;
      gap: 16px;
      align-items: flex-start;
    }
    .ol-title {
      font-family: var(--font-serif);
      font-weight: 400;
      font-size: clamp(2.55rem, 5.2vw, 4.15rem);
      line-height: 1.02;
      letter-spacing: -0.025em;
      margin: 0;
      color: var(--ink);
    }
    .ol-title em {
      font-style: italic;
      color: var(--ink-muted);
    }
    .ol-lead {
      font-size: 1rem;
      line-height: 1.58;
      color: var(--ink-muted);
      margin: 0;
      max-width: 510px;
    }

    /* Frosted Import Command Card */
    .ol-cmd-card {
      width: 100%;
      max-width: 520px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .ol-pgn-toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      background: transparent;
      border: none;
      border-top: 1px solid var(--glass-hairline);
      padding: 10px 2px 2px;
      color: var(--ink-muted);
      font-family: inherit;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
    }
    .ol-pgn-toggle:hover { color: var(--ink); }
    .ol-pgn-area {
      width: 100%;
      min-height: 82px;
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px solid var(--glass-hairline-strong);
      background: var(--glass-pill-bg);
      color: var(--ink);
      font-family: var(--font-mono);
      font-size: 0.78rem;
      resize: vertical;
      box-sizing: border-box;
    }
    .ol-progress-bar {
      height: 5px;
      border-radius: 999px;
      background: var(--glass-pill-bg);
      overflow: hidden;
    }
    .ol-progress-fill {
      height: 100%;
      width: 18%;
      border-radius: 999px;
      background: var(--accent-strong);
      transition: width 180ms ease;
    }
    .ol-status-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 0.8rem;
      color: var(--ink-muted);
    }
    .ol-err {
      margin: 0;
      font-size: 0.82rem;
      color: var(--bad);
      font-weight: 600;
    }
    .ol-actions-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
    }

    /* Interactive 3D Art Stage */
    .ol-stage {
      position: relative;
      min-height: 410px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      padding: 16px;
    }
    @media (max-width: 960px) {
      .ol-stage { min-height: 330px; }
    }
    .ol-stage-canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      cursor: grab;
      touch-action: none;
    }
    .ol-stage-canvas:active { cursor: grabbing; }
    .ol-stage-top,
    .ol-stage-bottom {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      pointer-events: none;
    }
    .ol-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      background: var(--glass-frosted);
      -webkit-backdrop-filter: blur(16px);
      backdrop-filter: blur(16px);
      border: 1px solid var(--glass-hairline-strong);
      font-size: 0.74rem;
      font-weight: 600;
      color: var(--ink-soft);
      font-variant-numeric: tabular-nums;
    }
    .ol-chip-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: var(--ios-green);
    }

    /* Interactive Sandbox + Feature Bento */
    .ol-sandbox-copy {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .ol-sandbox-moves {
      font-family: var(--font-mono);
      font-size: 0.84rem;
      color: var(--accent);
      background: var(--accent-soft);
      border: 1px solid var(--accent-border);
      padding: 6px 10px;
      border-radius: 10px;
    }

    /* Clean OSS Footer */
    .ol-footer {
      padding: 20px 22px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      font-size: 0.82rem;
      color: var(--ink-muted);
    }
    .ol-footer-links {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      align-items: center;
    }
    .ol-footer-links a {
      color: var(--ink-soft);
      text-decoration: none;
      font-weight: 600;
    }
    .ol-footer-links a:hover {
      color: var(--accent);
    }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatMoves(sans) {
  if (!sans.length) return 'Play 1. e4, 1. d4, or 1. c4 on the board';
  const out = [];
  for (let i = 0; i < sans.length; i += 2) {
    const n = Math.floor(i / 2) + 1;
    out.push(sans[i + 1] ? `${n}. ${sans[i]} ${sans[i + 1]}` : `${n}. ${sans[i]}`);
  }
  return out.join(' ');
}

function plainImportError(err, username, platform) {
  const site = platform === 'chesscom' ? 'chess.com' : 'lichess.org';
  const raw = String(err?.message || '');
  if (/not found/i.test(raw)) return `Could not find "${username}" on ${site}. Check the spelling.`;
  if (/no archived games|no games/i.test(raw)) return `No public games found for "${username}" on ${site}.`;
  if (/rate|429/i.test(raw)) return `${site} rate limit hit. Wait a moment and try again.`;
  return `Could not reach ${site}. Check your connection and try again.`;
}

function canonicalUsername(games, typed) {
  const mine = typed.trim().toLowerCase();
  for (const g of games) {
    if (String(g.white || '').toLowerCase() === mine) return g.white;
    if (String(g.black || '').toLowerCase() === mine) return g.black;
  }
  return typed.trim();
}

export function renderLandingView(containerEl) {
  ensureLandingStyles();
  let destroyed = false;
  let controller = null;
  let importing = false;

  const profile = getState().profile || {};
  const usernames = {
    chesscom: profile.chessComUser || '',
    lichess: profile.lichessUser || '',
  };
  let platform = ['chesscom', 'lichess'].includes(profile.lastPlayerPlatform)
    ? profile.lastPlayerPlatform
    : (usernames.lichess && !usernames.chesscom ? 'lichess' : 'chesscom');
  const prefill = usernames[platform] || '';
  const courseCount = getAllCourses().length;

  containerEl.innerHTML = `
    <div class="ol-wrap">
      <!-- UNIQUE ASYMMETRIC SPLIT HERO + 3D GLASS SCULPTURE -->
      <section class="ol-hero" aria-label="Welcome to OpenReps">
        <div class="ol-hero-left">
          <h1 class="ol-title">Master the board.<br /><em>Own every move.</em></h1>
          <p class="ol-lead">
            Open-source game review, FSRS-5 opening mastery, and browser-native Stockfish analysis — zero accounts, zero paywalls, 100% local-first.
          </p>

          <div class="cr-glass ol-cmd-card">
            <div class="cr-seg-control" role="group" aria-label="Chess platform">
              <button type="button" class="cr-seg-btn${platform === 'chesscom' ? ' active' : ''}" data-platform="chesscom" aria-pressed="${platform === 'chesscom'}">chess.com</button>
              <button type="button" class="cr-seg-btn${platform === 'lichess' ? ' active' : ''}" data-platform="lichess" aria-pressed="${platform === 'lichess'}">lichess.org</button>
            </div>

            <form id="ld-form" class="cr-input-row" novalidate>
              <input id="ld-username" class="cr-input" type="text" autocomplete="username"
                autocapitalize="none" autocorrect="off" spellcheck="false"
                placeholder="Enter username to import ${IMPORT_LIMIT} games…"
                value="${escapeHtml(prefill)}" aria-label="Chess username" />
              <button type="submit" id="ld-load" class="cr-btn-primary" ${prefill.trim() ? '' : 'disabled'}>Load</button>
            </form>

            <div id="ld-progress" hidden>
              <div class="ol-progress-bar"><div class="ol-progress-fill" id="ld-bar"></div></div>
              <div class="ol-status-row" style="margin-top:6px;">
                <span id="ld-status" role="status" aria-live="polite"></span>
                <button type="button" id="ld-cancel" class="cr-btn-glass" style="height:28px;padding:0 10px;font-size:0.76rem;">Cancel</button>
              </div>
            </div>
            <p class="ol-err" id="ld-message" role="alert" hidden></p>

            <div class="cr-sample-strip" style="justify-content:flex-start;">
              ${SAMPLES.map((s) => `
                <button type="button" class="cr-sample-pill" data-sample="${escapeHtml(s.handle)}">
                  <span class="cr-sample-badge" aria-hidden="true">${s.initials}</span>
                  <span>${escapeHtml(s.name)}</span>
                  <span class="cr-sample-handle">@${escapeHtml(s.handle)}</span>
                </button>
              `).join('')}
            </div>

            <button type="button" class="ol-pgn-toggle" id="ld-pgn-toggle" aria-expanded="false" aria-controls="ld-pgn-panel">
              <span>Or analyze a single game by PGN</span>
              <span aria-hidden="true">▾</span>
            </button>
            <div id="ld-pgn-panel" hidden style="display:flex;flex-direction:column;gap:8px;">
              <textarea id="ld-pgn-text" class="ol-pgn-area" placeholder='[White "You"] [Black "Opponent"] 1. e4 e5 2. Nf3 Nc6 …'></textarea>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <p class="ol-err" id="ld-pgn-message" role="alert" hidden></p>
                <button type="button" id="ld-pgn-save" class="cr-btn-primary" style="height:36px;padding:0 16px;font-size:0.84rem;margin-left:auto;">Analyze PGN</button>
              </div>
            </div>
          </div>

          <div class="ol-actions-row">
            <a class="cr-btn-glass" href="#/learn">Browse ${courseCount} Opening Courses &rarr;</a>
            <a class="cr-btn-glass" href="#/analysis">Open Analysis Board</a>
          </div>
        </div>

        <!-- INTERACTIVE 3D GLASS SCULPTURE -->
        <div class="cr-glass ol-stage" aria-label="Interactive 3D glass chess sculpture">
          <canvas id="or-hero-3d-canvas" class="ol-stage-canvas"></canvas>
          <div class="ol-stage-top">
            <span class="ol-chip"><span class="ol-chip-dot" aria-hidden="true"></span>Stockfish 19 WASM + PeSTO</span>
            <span class="ol-chip">Drag to orbit 3D</span>
          </div>
          <div class="ol-stage-bottom">
            <span class="ol-chip">FSRS-5 Spaced Repetition</span>
            <span class="ol-chip">MIT Open Source · Local-First</span>
          </div>
        </div>
      </section>

      <!-- INTERACTIVE LIQUID-GLASS BENTO -->
      <section class="cr-landing-bento" aria-label="Try OpenReps tools">
        <div class="cr-glass cr-bento-board-card">
          <div id="ol-sandbox-board" style="width:100%;"></div>
          <div class="ol-sandbox-copy">
            <span class="cr-feature-kicker">Instant Play · No Login</span>
            <h2 class="cr-feature-title" style="font-size:1.25rem;">Interactive Opening Sandbox</h2>
            <p class="cr-feature-desc" id="ol-sandbox-status">
              Move pieces right here to discover matching FSRS-5 opening courses or launch deep engine analysis.
            </p>
            <div class="ol-sandbox-moves" id="ol-sandbox-moves">Play 1. e4, 1. d4, or 1. c4 on the board</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
              <a id="ol-sandbox-cta" class="cr-btn-primary" href="#/opening/italian-game" style="height:38px;padding:0 15px;font-size:0.84rem;">Train Italian Game &rarr;</a>
              <button type="button" id="ol-sandbox-reset" class="cr-btn-glass" style="height:38px;padding:0 13px;font-size:0.82rem;">↺ Reset</button>
            </div>
          </div>
        </div>

        <div class="cr-bento-stack">
          <a class="cr-glass cr-glass-interactive cr-feature-tile" href="#/games">
            <span class="cr-feature-kicker">Analysis</span>
            <h3 class="cr-feature-title">Unlimited Game Review</h3>
            <p class="cr-feature-desc">Move-by-move accuracy, centipawn graph, and blunder grades running locally in your browser.</p>
            <span class="cr-feature-cta">Open Game Analysis &rarr;</span>
          </a>
          <a class="cr-glass cr-glass-interactive cr-feature-tile" href="#/report">
            <span class="cr-feature-kicker">Insights</span>
            <h3 class="cr-feature-title">Performance Report</h3>
            <p class="cr-feature-desc">Track rating trends, best &amp; weakest openings, and phase-by-phase error patterns across your games.</p>
            <span class="cr-feature-cta">View Report &rarr;</span>
          </a>
          <a class="cr-glass cr-glass-interactive cr-feature-tile" href="#/blunder-puzzles">
            <span class="cr-feature-kicker">Tactics</span>
            <h3 class="cr-feature-title">Blunder Puzzles</h3>
            <p class="cr-feature-desc">Turn your own missed tactics and blunders into FSRS-scheduled puzzles until they stick.</p>
            <span class="cr-feature-cta">Practice Blunders &rarr;</span>
          </a>
          <a class="cr-glass cr-glass-interactive cr-feature-tile" href="#/settings">
            <span class="cr-feature-kicker">Customize</span>
            <h3 class="cr-feature-title">20 Boards &amp; Lichess Pieces</h3>
            <p class="cr-feature-desc">Liquid-glass dark &amp; light themes, 6 accents, 20 boards, and iconic open-source Lichess piece sets.</p>
            <span class="cr-feature-cta">Customize Setup &rarr;</span>
          </a>
        </div>
      </section>

      <!-- OPEN-SOURCE FOOTER -->
      <footer class="cr-glass ol-footer">
        <div>
          <strong style="color:var(--ink);">OpenReps</strong> · MIT Open Source · Built with open chess standards (Stockfish WASM, Lichess pieces, FSRS-5).
        </div>
        <div class="ol-footer-links">
          <a href="#/learn">Courses</a>
          <a href="#/analysis">Analysis</a>
          <a href="#/settings">Settings</a>
          <a href="https://github.com/Axlirr/openreps" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href="https://github.com/Axlirr/openreps/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer">Contribute</a>
          <a href="https://github.com/Axlirr/openreps/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">MIT License</a>
        </div>
      </footer>
    </div>
  `;

  // Mount interactive 3D glass sculpture
  const destroy3D = mountHero3D(containerEl.querySelector('#or-hero-3d-canvas'));

  // Wire game importer form
  const form = containerEl.querySelector('#ld-form');
  const input = containerEl.querySelector('#ld-username');
  const loadBtn = containerEl.querySelector('#ld-load');
  const progEl = containerEl.querySelector('#ld-progress');
  const barEl = containerEl.querySelector('#ld-bar');
  const statusEl = containerEl.querySelector('#ld-status');
  const cancelBtn = containerEl.querySelector('#ld-cancel');
  const msgEl = containerEl.querySelector('#ld-message');

  function setError(text) {
    if (!msgEl) return;
    msgEl.textContent = text || '';
    msgEl.hidden = !text;
  }

  function syncBtn() {
    if (loadBtn) loadBtn.disabled = importing || !(input?.value || '').trim();
  }

  containerEl.querySelectorAll('[data-platform]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (importing) return;
      platform = btn.dataset.platform;
      containerEl.querySelectorAll('[data-platform]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (input) input.value = usernames[platform] || '';
      setError('');
      syncBtn();
    });
  });

  input?.addEventListener('input', () => {
    usernames[platform] = input.value;
    setError('');
    syncBtn();
  });

  containerEl.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (importing) return;
      platform = 'chesscom';
      containerEl.querySelectorAll('[data-platform]').forEach((b) => {
        const active = b.dataset.platform === 'chesscom';
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      if (input) {
        input.value = btn.dataset.sample;
        usernames.chesscom = btn.dataset.sample;
      }
      setError('');
      syncBtn();
      form?.requestSubmit();
    });
  });

  cancelBtn?.addEventListener('click', () => {
    if (controller) controller.abort();
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (importing) return;
    const username = (input?.value || '').trim();
    if (!username) return;
    importing = true;
    controller = new AbortController();
    setError('');
    syncBtn();
    if (progEl) progEl.hidden = false;
    if (barEl) barEl.style.width = '18%';
    const site = platform === 'chesscom' ? 'chess.com' : 'lichess.org';
    if (statusEl) statusEl.textContent = `Fetching latest ${IMPORT_LIMIT} games from ${site}…`;

    try {
      const fetcher = platform === 'chesscom' ? fetchChessComGames : fetchLichessGames;
      const rawGames = await fetcher(username, {
        limit: IMPORT_LIMIT,
        signal: controller.signal,
        onProgress: ({ fetched, total }) => {
          if (destroyed) return;
          const pct = total ? Math.min(95, Math.round((fetched / total) * 100)) : 50;
          if (barEl) barEl.style.width = `${Math.max(20, pct)}%`;
          if (statusEl) statusEl.textContent = `Fetched ${fetched} games from ${site}…`;
        },
      });
      if (destroyed) return;
      const normalized = (rawGames || []).map((g) => normalizeSavedGame(g, { source: platform, username })).filter(Boolean);
      if (!normalized.length) {
        setError(`No public games found for "${username}" on ${site}.`);
        return;
      }
      addSavedGames(normalized);
      const displayUser = canonicalUsername(normalized, username);
      const patch = { lastPlayerUser: displayUser, lastPlayerPlatform: platform };
      if (platform === 'chesscom') patch.chessComUser = displayUser;
      else patch.lichessUser = displayUser;
      updateProfile(patch);
      if (barEl) barEl.style.width = '100%';
      navigate('/');
    } catch (err) {
      if (err?.name === 'AbortError' || destroyed) return;
      setError(plainImportError(err, username, platform));
    } finally {
      importing = false;
      controller = null;
      if (progEl) progEl.hidden = true;
      syncBtn();
    }
  });

  // Wire PGN drawer
  const pgnToggle = containerEl.querySelector('#ld-pgn-toggle');
  const pgnPanel = containerEl.querySelector('#ld-pgn-panel');
  const pgnText = containerEl.querySelector('#ld-pgn-text');
  const pgnSaveBtn = containerEl.querySelector('#ld-pgn-save');
  const pgnMsg = containerEl.querySelector('#ld-pgn-message');
  if (pgnPanel) pgnPanel.style.display = 'none';
  pgnToggle?.addEventListener('click', () => {
    const open = pgnPanel.hidden;
    pgnPanel.hidden = !open;
    pgnPanel.style.display = open ? 'flex' : 'none';
    pgnToggle.setAttribute('aria-expanded', String(open));
  });
  pgnSaveBtn?.addEventListener('click', () => {
    const raw = (pgnText?.value || '').trim();
    if (!raw) {
      if (pgnMsg) { pgnMsg.textContent = 'Paste a PGN first.'; pgnMsg.hidden = false; }
      return;
    }
    const parsed = gamesFromPgnText(raw, {});
    if (!parsed.length) {
      if (pgnMsg) { pgnMsg.textContent = 'Could not read moves from that PGN.'; pgnMsg.hidden = false; }
      return;
    }
    addSavedGames(parsed);
    navigate(`/analysis?game=${encodeURIComponent(parsed[0].id)}&tab=review`);
  });

  // Wire instant playable sandbox board
  const sandboxMount = containerEl.querySelector('#ol-sandbox-board');
  const sandboxMovesEl = containerEl.querySelector('#ol-sandbox-moves');
  const sandboxStatusEl = containerEl.querySelector('#ol-sandbox-status');
  const sandboxCtaEl = containerEl.querySelector('#ol-sandbox-cta');
  const sandboxResetBtn = containerEl.querySelector('#ol-sandbox-reset');
  const sandboxChess = new Chess();
  const sandboxSans = [];
  let sandboxBoard = null;

  function syncSandbox() {
    if (!sandboxBoard) return;
    const last = sandboxChess.history[sandboxChess.history.length - 1];
    const checkSq = sandboxChess.inCheck() ? idxToSq(sandboxChess.findKing(sandboxChess.turn)) : null;
    sandboxBoard.setState({
      fen: sandboxChess.fen(),
      lastMove: last ? { from: last.fromSq, to: last.toSq } : null,
      checkSq,
    });
    if (sandboxMovesEl) sandboxMovesEl.textContent = formatMoves(sandboxSans);
    if (!sandboxSans.length) {
      if (sandboxStatusEl) sandboxStatusEl.textContent = 'Move pieces right here to discover matching FSRS-5 opening courses or launch deep engine analysis.';
      if (sandboxCtaEl) {
        sandboxCtaEl.href = '#/opening/italian-game';
        sandboxCtaEl.innerHTML = 'Train Italian Game &rarr;';
      }
      return;
    }
    const { matchingCourses } = searchCoursesByPosition(sandboxSans);
    if (matchingCourses.length) {
      const top = matchingCourses[0];
      if (sandboxStatusEl) sandboxStatusEl.textContent = `${matchingCourses.length} matching ${matchingCourses.length === 1 ? 'course' : 'courses'} found in OpenReps.`;
      if (sandboxCtaEl) {
        sandboxCtaEl.href = `#/opening/${encodeURIComponent(top.slug)}`;
        sandboxCtaEl.innerHTML = `Train ${escapeHtml(top.title)} &rarr;`;
      }
    } else {
      if (sandboxStatusEl) sandboxStatusEl.textContent = 'Novel line — inspect it with Stockfish WASM / PeSTO.';
      if (sandboxCtaEl) {
        sandboxCtaEl.href = `#/analysis?fen=${encodeURIComponent(sandboxChess.fen())}`;
        sandboxCtaEl.innerHTML = 'Analyze position &rarr;';
      }
    }
  }

  if (sandboxMount) {
    const s = getSettings();
    sandboxBoard = new Chessboard(sandboxMount, {
      orientation: 'w',
      interactive: true,
      showCoords: s.coordinates !== false,
      theme: s.boardTheme || 'default',
      pieceSet: s.pieceSet || 'lichess',
      onMove: (a, b, c) => {
        const mv = typeof a === 'object' && a !== null ? a : { from: a, to: b, promotion: c || undefined };
        const played = sandboxChess.move(mv);
        if (!played) {
          syncSandbox();
          return false;
        }
        sandboxSans.push(played.san);
        if (played.captured) Sound.capture();
        else Sound.move();
        syncSandbox();
        return true;
      },
    });
    syncSandbox();
  }

  sandboxResetBtn?.addEventListener('click', () => {
    sandboxChess.reset();
    sandboxSans.length = 0;
    syncSandbox();
  });

  return function cleanup() {
    destroyed = true;
    if (controller) controller.abort();
    destroy3D();
    if (sandboxBoard) {
      try { sandboxBoard.destroy(); } catch { /* ignore */ }
      sandboxBoard = null;
    }
  };
}
