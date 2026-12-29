/**
 * OpenReps Full-Bleed 3D Liquid-Glass Landing Page (#/ when guest, or #/landing)
 * Seamless cinematic canvas featuring our bespoke 3D smoked-glass & crystal
 * Knight/King sculpture with smooth 3D pointer tilt, a single floating
 * Spotlight-style liquid-glass command capsule that imports all user games
 * in one step, and an airy open editorial showcase below.
 */

import { Chess, idxToSq } from '../core/chess.js';
import { fetchChessComGames, fetchLichessGames } from '../core/lichess-api.js';
import { addSavedGames, gamesFromPgnText, normalizeSavedGame, listSavedGames } from '../core/games-store.js';
import { syncBlunderPuzzlesFromGames } from '../core/blunder-puzzles.js';
import { getState, getSettings, updateProfile } from '../core/storage.js';
import { Sound } from '../core/sound.js';
import { getAllCourses, searchCoursesByPosition } from '../data/courses.js';
import { Chessboard } from '../components/chessboard.js';
import { getBrandLogoSvg } from '../components/brand.js';
import { navigate } from '../core/router.js';

const IMPORT_LIMIT = 50;

const SAMPLES = [
  { name: 'MagnusCarlsen', handle: 'MagnusCarlsen' },
  { name: 'Hikaru', handle: 'Hikaru' },
  { name: 'GothamChess', handle: 'GothamChess' },
];

const STYLE_ID = 'or-fluid-landing-css';

function ensureLandingStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .fl-root {
      width: 100%;
      overflow-x: clip;
    }

    /* Full-Bleed Sculptural 3D Hero Stage */
    .fl-hero {
      position: relative;
      min-height: calc(100svh - var(--navbar-h, 56px));
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      padding: 28px 20px 56px;
      box-sizing: border-box;
      overflow: hidden;
    }

    /* Seamless 3D Crystal Sculpture Backdrop with interactive perspective tilt */
    .fl-art-stage {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      pointer-events: none;
      overflow: hidden;
    }
    .fl-art-glow {
      position: absolute;
      top: 4%;
      left: 50%;
      width: min(920px, 120vw);
      height: 520px;
      transform: translateX(-50%);
      background: radial-gradient(ellipse at 50% 42%, rgba(var(--accent-strong-rgb), 0.22), rgba(var(--accent-strong-rgb), 0.04) 48%, transparent 72%);
      filter: blur(24px);
    }
    .fl-art-tilt {
      position: relative;
      width: min(1080px, 100vw);
      margin-top: -12px;
      transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
      will-change: transform;
    }
    .fl-art-img {
      width: 100%;
      height: auto;
      max-height: 62svh;
      object-fit: contain;
      display: block;
      margin: 0 auto;
      -webkit-mask-image: radial-gradient(ellipse 76% 74% at 50% 44%, #000 50%, transparent 94%);
      mask-image: radial-gradient(ellipse 76% 74% at 50% 44%, #000 50%, transparent 94%);
      mix-blend-mode: lighten;
      opacity: 0.96;
    }
    .fl-art-scrim {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: linear-gradient(to bottom, transparent 22%, rgba(0, 0, 0, 0.55) 58%, rgba(0, 0, 0, 0.92) 82%, #000000 100%);
    }
    :root[data-theme="light"] .fl-art-scrim {
      background: linear-gradient(to bottom, transparent 20%, rgba(245, 245, 247, 0.58) 58%, rgba(245, 245, 247, 0.94) 82%, #f5f5f7 100%);
    }
    :root[data-theme="light"] .fl-art-img {
      mix-blend-mode: normal;
      border-radius: 28px;
      opacity: 0.92;
      filter: contrast(1.04) saturate(1.06);
      -webkit-mask-image: radial-gradient(ellipse 74% 72% at 50% 44%, #000 44%, transparent 92%);
      mask-image: radial-gradient(ellipse 74% 72% at 50% 44%, #000 44%, transparent 92%);
    }

    /* Foreground Editorial Copy + Floating Glass Command Capsule */
    .fl-hero-content {
      position: relative;
      z-index: 3;
      width: 100%;
      max-width: 720px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 14px;
      margin-top: min(37svh, 320px);
    }

    .fl-brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      padding: 5px 14px 5px 6px;
      border-radius: 999px;
      background: var(--glass-frosted);
      -webkit-backdrop-filter: blur(22px) saturate(180%);
      backdrop-filter: blur(22px) saturate(180%);
      border: 1px solid var(--glass-hairline-strong);
      box-shadow: var(--glass-rim);
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--ink-soft);
      letter-spacing: 0.01em;
    }

    .fl-headline {
      font-family: var(--font-serif);
      font-weight: 400;
      font-size: clamp(3rem, 7.2vw, 5.2rem);
      line-height: 0.97;
      letter-spacing: -0.03em;
      margin: 0;
      color: var(--ink);
      text-shadow: 0 10px 36px rgba(0, 0, 0, 0.55);
    }
    :root[data-theme="light"] .fl-headline {
      text-shadow: 0 6px 24px rgba(255, 255, 255, 0.85);
    }
    .fl-headline em {
      font-style: italic;
      opacity: 0.72;
    }

    .fl-sub {
      font-size: clamp(0.95rem, 1.7vw, 1.06rem);
      line-height: 1.55;
      color: var(--ink-muted);
      max-width: 510px;
      margin: 0;
    }

    /* Single Fluid Spotlight Liquid-Glass Command Capsule */
    .fl-capsule {
      width: 100%;
      max-width: 620px;
      padding: 7px;
      border-radius: 999px;
      background: var(--glass-frosted);
      -webkit-backdrop-filter: blur(28px) saturate(190%);
      backdrop-filter: blur(28px) saturate(190%);
      border: 1px solid var(--glass-hairline-strong);
      box-shadow: var(--glass-rim), 0 18px 50px rgba(0, 0, 0, 0.42);
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 6px;
      transition: border-color 160ms ease, box-shadow 160ms ease;
    }
    .fl-capsule:focus-within {
      border-color: rgba(var(--accent-strong-rgb), 0.72);
      box-shadow: var(--glass-rim), 0 0 0 3px rgba(var(--accent-strong-rgb), 0.18), 0 20px 54px rgba(0, 0, 0, 0.48);
    }

    .fl-plat-pill {
      display: inline-flex;
      padding: 3px;
      border-radius: 999px;
      background: var(--glass-pill-bg);
      border: 1px solid var(--glass-hairline);
      flex-shrink: 0;
    }
    .fl-plat-btn {
      height: 36px;
      padding: 0 12px;
      border: none;
      border-radius: 999px;
      background: transparent;
      color: var(--ink-muted);
      font-family: inherit;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 140ms ease, color 140ms ease;
    }
    .fl-plat-btn.active {
      background: var(--paper-raised);
      color: var(--ink);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
    }

    .fl-capsule-input {
      flex: 1 1 auto;
      min-width: 0;
      height: 42px;
      padding: 0 12px !important;
      border: none !important;
      background: transparent !important;
      box-shadow: none !important;
      color: var(--ink);
      font-family: inherit;
      font-size: 0.96rem;
      outline: none !important;
    }
    .fl-capsule-input::placeholder {
      color: var(--ink-faint);
    }

    .fl-capsule-go {
      height: 42px;
      padding: 0 22px;
      border-radius: 999px;
      border: none;
      background: var(--accent-strong);
      color: #ffffff;
      font-family: inherit;
      font-size: 0.9rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      box-shadow: 0 4px 18px rgba(var(--accent-strong-rgb), 0.36);
      transition: background-color 140ms ease, transform 120ms ease;
    }
    .fl-capsule-go:hover {
      background: var(--accent-strong-hover);
    }
    .fl-capsule-go:disabled {
      background: rgba(var(--accent-strong-rgb), 0.34);
      color: rgba(255, 255, 255, 0.72);
      cursor: not-allowed;
      box-shadow: none;
    }

    @media (max-width: 640px) {
      .fl-hero {
        min-height: calc(100svh - 110px);
        padding: 18px 14px 36px;
      }
      .fl-hero-content {
        margin-top: min(29svh, 225px);
      }
      .fl-capsule {
        border-radius: 22px;
        flex-wrap: wrap;
        padding: 10px;
        gap: 8px;
      }
      .fl-plat-pill {
        width: 100%;
        display: grid;
        grid-template-columns: 1fr 1fr;
      }
      .fl-capsule-input {
        width: 100%;
        flex: 1 1 160px;
        padding: 0 8px !important;
      }
      .fl-capsule-go {
        padding: 0 18px;
      }
    }

    /* Subtle Inline Quick Links (no stacked pill boxes!) */
    .fl-quick-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 6px 12px;
      font-size: 0.83rem;
      line-height: 1.4;
      color: var(--ink-faint);
    }
    .fl-text-btn {
      display: inline-flex;
      align-items: center;
      min-height: auto !important;
      background: none;
      border: none;
      padding: 4px 0;
      color: var(--ink-soft);
      font-family: inherit;
      font-size: inherit;
      line-height: 1.4;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      transition: color 140ms ease;
    }
    .fl-text-btn:hover {
      color: var(--accent);
    }

    .fl-inline-panel {
      width: 100%;
      max-width: 560px;
      padding: 14px 16px;
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .fl-inline-panel[hidden] {
      display: none !important;
    }

    /* Airy Open Editorial Showcase Below the Fold */
    .fl-below {
      max-width: 1080px;
      margin: 0 auto;
      padding: 16px 24px 72px;
      display: flex;
      flex-direction: column;
      gap: 56px;
    }

    .fl-pillars {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 28px;
      padding-top: 32px;
      border-top: 1px solid var(--glass-hairline);
    }
    @media (max-width: 820px) {
      .fl-pillars { grid-template-columns: 1fr; gap: 22px; }
    }
    .fl-pillar {
      display: flex;
      flex-direction: column;
      gap: 8px;
      text-decoration: none;
      color: var(--ink);
    }
    .fl-pillar-num {
      font-family: var(--font-mono);
      font-size: 0.74rem;
      color: var(--accent);
      font-weight: 600;
    }
    .fl-pillar h2 {
      font-size: 1.18rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0;
    }
    .fl-pillar p {
      font-size: 0.9rem;
      line-height: 1.58;
      color: var(--ink-muted);
      margin: 0;
    }
    .fl-pillar span.fl-pillar-link {
      font-size: 0.84rem;
      font-weight: 600;
      color: var(--ink-soft);
      margin-top: 4px;
    }
    .fl-pillar:hover span.fl-pillar-link {
      color: var(--accent);
    }

    /* Seamless Interactive Board Section (no nested chunks) */
    .fl-sandbox {
      display: grid;
      grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
      gap: 36px;
      align-items: center;
      padding-top: 40px;
      border-top: 1px solid var(--glass-hairline);
    }
    @media (max-width: 820px) {
      .fl-sandbox { grid-template-columns: 1fr; gap: 22px; }
    }
    .fl-sandbox-copy {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 14px;
    }
    .fl-sandbox-title {
      font-family: var(--font-serif);
      font-weight: 400;
      font-size: clamp(1.9rem, 3.6vw, 2.7rem);
      line-height: 1.06;
      margin: 0;
    }
    .fl-sandbox-moves {
      font-family: var(--font-mono);
      font-size: 0.86rem;
      color: var(--accent);
    }

    .fl-footer {
      padding-top: 28px;
      border-top: 1px solid var(--glass-hairline);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      font-size: 0.82rem;
      color: var(--ink-muted);
    }
    .fl-footer-brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--ink);
      font-weight: 600;
    }
    .fl-footer-links {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
    }
    .fl-footer-links a {
      color: var(--ink-muted);
      text-decoration: none;
      font-weight: 500;
    }
    .fl-footer-links a:hover {
      color: var(--ink);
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
  if (!sans.length) return 'Play 1. e4, 1. d4, or 1. c4 directly on the board';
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
    <div class="fl-root">
      <!-- FULL-BLEED 3D SCULPTURAL HERO -->
      <section class="fl-hero" id="fl-hero" aria-label="Welcome to OpenReps">
        <div class="fl-art-stage" aria-hidden="true">
          <div class="fl-art-glow"></div>
          <div class="fl-art-tilt" id="fl-art-tilt">
            <img class="fl-art-img" src="./assets/hero-sculpture.jpg" alt="" />
          </div>
          <div class="fl-art-scrim"></div>
        </div>

        <div class="fl-hero-content">
          <div class="fl-brand-pill">
            ${getBrandLogoSvg(22)}
            <span>OpenReps · Stockfish 19 WASM &amp; FSRS-5</span>
          </div>

          <h1 class="fl-headline">Chess, <em>refined.</em></h1>
          <p class="fl-sub">
            Enter your username once to load your games, run unlimited Stockfish review, and master your openings — free and local-first.
          </p>

          <form class="fl-capsule" id="ld-form" novalidate>
            <div class="fl-plat-pill" role="group" aria-label="Chess platform">
              <button type="button" class="fl-plat-btn${platform === 'chesscom' ? ' active' : ''}" data-platform="chesscom" aria-pressed="${platform === 'chesscom'}">chess.com</button>
              <button type="button" class="fl-plat-btn${platform === 'lichess' ? ' active' : ''}" data-platform="lichess" aria-pressed="${platform === 'lichess'}">lichess.org</button>
            </div>
            <input id="ld-username" class="fl-capsule-input" type="text"
              autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"
              placeholder="Enter your username…" value="${escapeHtml(prefill)}" aria-label="Chess username" />
            <button type="submit" id="ld-load" class="fl-capsule-go" ${prefill.trim() ? '' : 'disabled'}>Start &rarr;</button>
          </form>

          <div id="ld-progress" class="cr-glass fl-inline-panel" hidden>
            <div style="height:4px;border-radius:999px;background:var(--glass-pill-bg);overflow:hidden;">
              <div id="ld-bar" style="height:100%;width:18%;background:var(--accent-strong);transition:width 180ms ease;"></div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:0.82rem;color:var(--ink-muted);">
              <span id="ld-status" role="status" aria-live="polite"></span>
              <button type="button" id="ld-cancel" class="fl-text-btn">Cancel</button>
            </div>
          </div>
          <p id="ld-message" role="alert" style="margin:0;font-size:0.84rem;color:var(--bad);font-weight:600;" hidden></p>

          <div class="fl-quick-line">
            <span>Try:</span>
            ${SAMPLES.map((s) => `<button type="button" class="fl-text-btn" data-sample="${escapeHtml(s.handle)}">@${escapeHtml(s.name)}</button>`).join('<span>·</span>')}
            <span>·</span>
            <button type="button" class="fl-text-btn" id="ld-pgn-toggle" aria-expanded="false" aria-controls="ld-pgn-panel">Paste PGN</button>
            <span>·</span>
            <a class="fl-text-btn" href="#/learn">Browse ${courseCount} courses &rarr;</a>
          </div>

          <div id="ld-pgn-panel" class="cr-glass fl-inline-panel" hidden>
            <textarea id="ld-pgn-text" rows="3" placeholder='[White "You"] [Black "Opponent"] 1. e4 e5 2. Nf3 Nc6 …'
              style="width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--glass-hairline-strong);background:var(--glass-pill-bg);color:var(--ink);font-family:var(--font-mono);font-size:0.84rem;box-sizing:border-box;resize:vertical;"></textarea>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <span id="ld-pgn-message" role="alert" style="font-size:0.8rem;color:var(--bad);font-weight:600;" hidden></span>
              <button type="button" id="ld-pgn-save" class="cr-btn-primary" style="height:36px;padding:0 16px;font-size:0.84rem;margin-left:auto;">Analyze PGN &rarr;</button>
            </div>
          </div>
        </div>
      </section>

      <!-- AIRY OPEN EDITORIAL SHOWCASE -->
      <div class="fl-below">
        <section class="fl-pillars" aria-label="Core capabilities">
          <a class="fl-pillar" href="#/games">
            <span class="fl-pillar-num">01 / ANALYZE</span>
            <h2>Unlimited Stockfish Review</h2>
            <p>Your games load automatically from your username. Grade every move locally with Stockfish 19 WASM and instant PeSTO fallback.</p>
            <span class="fl-pillar-link">Open Game Analysis &rarr;</span>
          </a>
          <a class="fl-pillar" href="#/learn">
            <span class="fl-pillar-num">02 / MEMORIZE</span>
            <h2>FSRS-5 Opening Repertoires</h2>
            <p>Drill ${courseCount} curated courses or import your own PGN studies with scientific spaced repetition and transposition gap detection.</p>
            <span class="fl-pillar-link">Explore Opening Courses &rarr;</span>
          </a>
          <a class="fl-pillar" href="#/report">
            <span class="fl-pillar-num">03 / IMPROVE</span>
            <h2>Performance Report &amp; Blunders</h2>
            <p>Spot rating trends, weakest openings, and phase-by-phase mistakes—then turn your own blunders into a daily puzzle queue.</p>
            <span class="fl-pillar-link">View Performance Report &rarr;</span>
          </a>
        </section>

        <!-- SEAMLESS INTERACTIVE BOARD SANDBOX -->
        <section class="fl-sandbox" aria-label="Interactive opening board">
          <div id="ol-sandbox-board" style="width:100%;"></div>
          <div class="fl-sandbox-copy">
            <span class="fl-pillar-num">INSTANT PLAY · ZERO LOGIN</span>
            <h2 class="fl-sandbox-title">Play a move right now.</h2>
            <p class="fl-sub" id="ol-sandbox-status" style="text-align:left;">
              Drag or tap any piece on the board to match OpenReps courses live or launch Stockfish analysis.
            </p>
            <div class="fl-sandbox-moves" id="ol-sandbox-moves">Play 1. e4, 1. d4, or 1. c4 directly on the board</div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px;">
              <a id="ol-sandbox-cta" class="cr-btn-primary" href="#/opening/italian-game" style="height:40px;padding:0 18px;font-size:0.86rem;">Train Italian Game &rarr;</a>
              <button type="button" id="ol-sandbox-reset" class="cr-btn-glass" style="height:40px;padding:0 14px;font-size:0.84rem;">Reset</button>
              <a class="cr-btn-glass" href="#/analysis" style="height:40px;padding:0 14px;font-size:0.84rem;">Analysis Board</a>
            </div>
          </div>
        </section>

        <footer class="fl-footer">
          <div class="fl-footer-brand">
            ${getBrandLogoSvg(24)}
            <span>OpenReps</span>
            <span style="color:var(--ink-faint);font-weight:400;">· MIT Open Source</span>
          </div>
          <div class="fl-footer-links">
            <a href="#/learn">Courses</a>
            <a href="#/analysis">Analysis</a>
            <a href="#/settings">Settings</a>
            <a href="https://github.com/Axlirr/openreps" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a href="https://github.com/Axlirr/openreps/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer">Contribute</a>
            <a href="https://github.com/Axlirr/openreps/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">License</a>
          </div>
        </footer>
      </div>
    </div>
  `;

  // Smooth subtle 3D pointer tilt on the crystal sculpture
  const heroEl = containerEl.querySelector('#fl-hero');
  const tiltEl = containerEl.querySelector('#fl-art-tilt');
  const onHeroMove = (e) => {
    if (!tiltEl || document.documentElement.dataset.reduceMotion === 'true') return;
    const rect = heroEl.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / (rect.width || 1) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / (rect.height || 1) - 0.5) * 2;
    tiltEl.style.transform = `perspective(1200px) rotateY(${(nx * 5.5).toFixed(2)}deg) rotateX(${(-ny * 3.8).toFixed(2)}deg) translate3d(${(nx * -8).toFixed(1)}px, ${(ny * -5).toFixed(1)}px, 0)`;
  };
  const onHeroLeave = () => {
    if (tiltEl) tiltEl.style.transform = 'perspective(1200px) rotateY(0deg) rotateX(0deg)';
  };
  heroEl?.addEventListener('pointermove', onHeroMove);
  heroEl?.addEventListener('pointerleave', onHeroLeave);

  // Wire unified one-shot game importer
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
    if (statusEl) statusEl.textContent = `Importing your latest ${IMPORT_LIMIT} games from ${site}…`;

    try {
      const fetcher = platform === 'chesscom' ? fetchChessComGames : fetchLichessGames;
      const rawGames = await fetcher(username, {
        limit: IMPORT_LIMIT,
        signal: controller.signal,
        onProgress: ({ fetched, total }) => {
          if (destroyed) return;
          const pct = total ? Math.min(95, Math.round((fetched / total) * 100)) : 55;
          if (barEl) barEl.style.width = `${Math.max(22, pct)}%`;
          if (statusEl) statusEl.textContent = `Imported ${fetched} games from ${site}…`;
        },
      });
      if (destroyed) return;
      const normalized = (rawGames || []).map((g) => normalizeSavedGame(g, { source: platform, username })).filter(Boolean);
      if (!normalized.length) {
        setError(`No public games found for "${username}" on ${site}.`);
        return;
      }
      addSavedGames(normalized);
      try { syncBlunderPuzzlesFromGames(listSavedGames()); } catch { /* ignore */ }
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

  // Wire collapsible PGN paste drawer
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
    const raw = (pgnText?.value || '').trim().replace(/\]\s+(?=\[|\d+\.)/g, ']\n');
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

  // Wire interactive sandbox board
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
      if (sandboxStatusEl) sandboxStatusEl.textContent = 'Drag or tap any piece on the board to match OpenReps courses live or launch Stockfish analysis.';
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
      if (sandboxStatusEl) sandboxStatusEl.textContent = 'Novel line — inspect it with Stockfish 19 WASM / PeSTO.';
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
    heroEl?.removeEventListener('pointermove', onHeroMove);
    heroEl?.removeEventListener('pointerleave', onHeroLeave);
    if (sandboxBoard) {
      try { sandboxBoard.destroy(); } catch { /* ignore */ }
      sandboxBoard = null;
    }
  };
}
