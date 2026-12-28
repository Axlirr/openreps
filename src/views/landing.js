/**
 * Landing hero (Home, first viewport) — Ono's 2026-12-29 request for a
 * ChessRank-style landing, rebuilt originally: serif headline, a
 * monochrome ring of frosted board tiles, and a glass load card that
 * imports a player's latest 50 chess.com / lichess games and routes to
 * the player stats view (#/player). No copied text, assets or logos;
 * platform marks are generic chess glyphs.
 *
 * The load card is fully wired to the Phase 2 importer
 * (core/lichess-api.js + core/games-store.js): progress + cancel,
 * plain-language errors, PGN paste, and sample-player chips that only
 * fill the form (they never auto-import).
 */

import { fetchChessComGames, fetchLichessGames } from '../core/lichess-api.js?v=20261229-landing2';
import {
  addSavedGames,
  gamesFromPgnText,
  normalizeSavedGame,
} from '../core/games-store.js?v=20261229-landing2';
import { getState, updateProfile } from '../core/storage.js?v=20261229-landing2';
import { navigate } from '../core/router.js?v=20261229-landing2';

const IMPORT_LIMIT = 50;

const SAMPLES = [
  { name: 'Magnus Carlsen', handle: 'MagnusCarlsen', initials: 'MC' },
  { name: 'Hikaru Nakamura', handle: 'Hikaru', initials: 'HN' },
];

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* Deterministic pseudo-random so the starfield is stable between renders. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function starfieldSvg() {
  const rand = seeded(20261229);
  const dots = [];
  for (let i = 0; i < 170; i++) {
    const x = (rand() * 100).toFixed(2);
    const y = (rand() * 100).toFixed(2);
    const r = (0.07 + rand() * 0.16).toFixed(2);
    const o = (0.15 + rand() * 0.55).toFixed(2);
    dots.push(`<circle cx="${x}" cy="${y}" r="${r}" opacity="${o}"/>`);
  }
  return `<svg class="or-landing-stars" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${dots.join('')}</svg>`;
}

/**
 * The central motif: twelve frosted board tiles orbiting an empty
 * centre, each tilted like a piece of sculpture. Some tiles carry a
 * faint 2x2 checker so it reads as chess without clip-art pieces.
 */
function orbitSvg() {
  const tiles = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const rx = 140;
    const ry = 132;
    const x = 240 + Math.cos(angle) * rx;
    const y = 240 + Math.sin(angle) * ry;
    // Tiles swell toward the lower-right and shrink toward the upper-left,
    // echoing a light source rather than a uniform ring of icons.
    const swell = 0.72 + 0.45 * ((Math.cos(angle - 0.7) + 1) / 2);
    const w = Math.round(88 * swell);
    const h = Math.round(88 * swell * (i % 3 === 0 ? 0.6 : 1));
    const rot = Math.round(((angle * 180) / Math.PI + 90) * 0.55 + (i % 2 ? 14 : -10));
    const checker = i % 3 !== 1;
    const cell = w / 2;
    const checkerRects = checker
      ? `<rect x="${-w / 2}" y="${-h / 2}" width="${cell}" height="${h / 2}" class="or-tile-check"/>
         <rect x="0" y="0" width="${cell}" height="${h / 2}" class="or-tile-check"/>`
      : `<rect x="${-w / 2 + 7}" y="${-h / 2 + 7}" width="${w - 14}" height="${h - 14}" rx="6" class="or-tile-inset"/>`;
    tiles.push(`
      <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot})">
        <g class="or-tile-float" style="animation-delay:${(i * -0.9).toFixed(1)}s">
          <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="9" class="or-tile-body"/>
          ${checkerRects}
          <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="9" class="or-tile-sheen"/>
        </g>
      </g>`);
  }
  return `
    <svg class="or-orbit" viewBox="0 0 480 480" role="img"
      aria-label="A ring of frosted chessboard tiles">
      <defs>
        <linearGradient id="or-tile-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--or-tile-a)"/>
          <stop offset="0.55" style="stop-color:var(--or-tile-b)"/>
          <stop offset="1" style="stop-color:var(--or-tile-c)"/>
        </linearGradient>
        <linearGradient id="or-tile-sheen-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color:var(--or-tile-sheen)" stop-opacity="0.55"/>
          <stop offset="0.45" style="stop-color:var(--or-tile-sheen)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <ellipse cx="240" cy="240" rx="140" ry="132" class="or-orbit-guide"/>
      <g class="or-orbit-ring">${tiles.join('')}</g>
    </svg>`;
}

export function landingHeroHtml() {
  const profile = getState().profile || {};
  const usernames = {
    chesscom: profile.chessComUser || '',
    lichess: profile.lichessUser || '',
  };
  const platform = ['chesscom', 'lichess'].includes(profile.lastPlayerPlatform)
    ? profile.lastPlayerPlatform
    : usernames.lichess && !usernames.chesscom
      ? 'lichess'
      : 'chesscom';
  const prefill = usernames[platform] || '';

  return `
  <section class="or-landing" aria-label="Load your games">
    ${starfieldSvg()}
    <div class="or-landing-inner">
      <p class="or-landing-eyebrow">Learn your openings. Fix your blunders.</p>
      <h1 class="or-landing-title">Raise your chess rating.</h1>

      <div class="or-landing-visual" aria-hidden="false">${orbitSvg()}</div>

      <div class="or-load-card">
        <div class="or-load-seg" role="group" aria-label="Where do you play?">
          <button type="button" class="or-load-seg-btn${platform === 'chesscom' ? ' active' : ''}"
            data-platform="chesscom" aria-pressed="${platform === 'chesscom'}">
            <span class="or-platform-mark or-platform-mark-cc" aria-hidden="true">&#9823;</span>
            chess.com
          </button>
          <button type="button" class="or-load-seg-btn${platform === 'lichess' ? ' active' : ''}"
            data-platform="lichess" aria-pressed="${platform === 'lichess'}">
            <span class="or-platform-mark or-platform-mark-li" aria-hidden="true">&#9822;</span>
            lichess.org
          </button>
        </div>

        <form class="or-load-form" id="ld-form" novalidate>
          <div class="or-load-label-row">
            <label class="or-load-label" for="ld-username">Your username</label>
            <span class="or-load-hint">Latest ${IMPORT_LIMIT} games</span>
          </div>
          <div class="or-load-row">
            <input class="or-load-input" id="ld-username" type="text"
              autocomplete="username" autocapitalize="none" autocorrect="off"
              spellcheck="false" placeholder="Enter a username…"
              value="${escapeHtml(prefill)}" />
            <button type="submit" class="or-load-btn" id="ld-load" ${prefill.trim() ? '' : 'disabled'}>
              Load
            </button>
          </div>
        </form>

        <div class="or-load-progress" id="ld-progress" hidden>
          <div class="or-load-bar-wrap" role="progressbar" aria-label="Loading games"
            aria-valuemin="0" aria-valuemax="100" id="ld-bar-wrap">
            <div class="or-load-bar" id="ld-bar"></div>
          </div>
          <p class="or-load-status" id="ld-status" role="status" aria-live="polite"></p>
          <button type="button" class="or-load-cancel" id="ld-cancel">Cancel</button>
        </div>
        <p class="or-load-message" id="ld-message" role="alert" hidden></p>

        <div class="or-load-divider" aria-hidden="true"></div>
        <button type="button" class="or-pgn-toggle" id="ld-pgn-toggle"
          aria-expanded="false" aria-controls="ld-pgn-panel">
          <span>Analyse a single game by PGN</span>
          <span class="or-pgn-chev" aria-hidden="true">&#9662;</span>
        </button>
        <div class="or-pgn-panel" id="ld-pgn-panel" hidden>
          <label class="or-load-label" for="ld-pgn-text">Paste PGN text</label>
          <textarea class="or-pgn-text" id="ld-pgn-text" rows="4"
            placeholder="[White &quot;You&quot;] [Black &quot;Opponent&quot;] 1. e4 e5 2. Nf3 …"></textarea>
          <button type="button" class="or-pgn-save" id="ld-pgn-save">Save and analyse</button>
          <p class="or-load-message" id="ld-pgn-message" role="alert" hidden></p>
        </div>
      </div>

      <p class="or-sample-label" id="ld-sample-label">Try a sample</p>
      <div class="or-sample-row" role="group" aria-labelledby="ld-sample-label">
        ${SAMPLES.map((s) => `
          <button type="button" class="or-sample-chip" data-sample="${escapeHtml(s.handle)}"
            aria-label="Fill in sample player ${escapeHtml(s.name)}, chess.com username ${escapeHtml(s.handle)}">
            <span class="or-sample-avatar" aria-hidden="true">${s.initials}</span>
            <span class="or-sample-text">
              <span class="or-sample-name">${escapeHtml(s.name)}</span>
              <span class="or-sample-handle">@${escapeHtml(s.handle)}</span>
            </span>
          </button>`).join('')}
      </div>

      <p class="or-landing-fineprint">Free forever &middot; No account &middot; Your games stay on this device</p>
      <button type="button" class="or-scroll-cue" id="ld-scroll-cue">
        Opening lessons below <span aria-hidden="true">&#8595;</span>
      </button>
    </div>
  </section>`;
}

function plainImportError(err, username, platform) {
  const site = platform === 'chesscom' ? 'chess.com' : 'lichess.org';
  const raw = String(err?.message || '');
  if (/not found/i.test(raw)) {
    return `We couldn't find “${username}” on ${site}. Check the spelling and try again.`;
  }
  if (/no archived games|no games/i.test(raw)) {
    return `No public games found for “${username}” on ${site} yet.`;
  }
  if (/rate|429/i.test(raw)) {
    return `${site} asked us to slow down. Wait a minute, then tap Load again.`;
  }
  return `Couldn't reach ${site}. Check your connection and try again.`;
}

/** Display name with the platform's own capitalisation, when known. */
function canonicalUsername(games, typed) {
  const mine = typed.trim().toLowerCase();
  for (const g of games) {
    if (String(g.white || '').toLowerCase() === mine) return g.white;
    if (String(g.black || '').toLowerCase() === mine) return g.black;
  }
  return typed.trim();
}

export function wireLandingHero(root) {
  const section = root.querySelector('.or-landing');
  if (!section) return () => {};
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
    : usernames.lichess && !usernames.chesscom
      ? 'lichess'
      : 'chesscom';

  const $ = (sel) => section.querySelector(sel);
  const form = $('#ld-form');
  const input = $('#ld-username');
  const loadBtn = $('#ld-load');
  const progressEl = $('#ld-progress');
  const barWrap = $('#ld-bar-wrap');
  const bar = $('#ld-bar');
  const statusEl = $('#ld-status');
  const cancelBtn = $('#ld-cancel');
  const messageEl = $('#ld-message');
  const segBtns = Array.from(section.querySelectorAll('.or-load-seg-btn'));
  const sampleChips = Array.from(section.querySelectorAll('.or-sample-chip'));
  const pgnToggle = $('#ld-pgn-toggle');
  const pgnPanel = $('#ld-pgn-panel');
  const pgnText = $('#ld-pgn-text');
  const pgnSave = $('#ld-pgn-save');
  const pgnMessage = $('#ld-pgn-message');

  function setMessage(el, text, kind = 'error') {
    el.textContent = text || '';
    el.hidden = !text;
    el.classList.toggle('info', kind === 'info');
  }

  function syncLoadEnabled() {
    loadBtn.disabled = importing || !input.value.trim();
  }

  function setPlatform(next, { keepTyped = true } = {}) {
    if (keepTyped) usernames[platform] = input.value.trim();
    platform = next;
    segBtns.forEach((b) => {
      const active = b.dataset.platform === platform;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
      b.disabled = importing;
    });
    input.value = usernames[platform] || '';
    setMessage(messageEl, '');
    syncLoadEnabled();
  }

  function setImporting(on) {
    importing = on;
    progressEl.hidden = !on;
    input.disabled = on;
    segBtns.forEach((b) => { b.disabled = on; });
    sampleChips.forEach((c) => { c.disabled = on; });
    pgnToggle.disabled = on;
    syncLoadEnabled();
  }

  segBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!importing) setPlatform(btn.dataset.platform);
    });
  });

  input.addEventListener('input', () => {
    setMessage(messageEl, '');
    syncLoadEnabled();
  });

  sampleChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      if (importing) return;
      usernames.chesscom = chip.dataset.sample;
      setPlatform('chesscom', { keepTyped: false });
      input.value = chip.dataset.sample;
      syncLoadEnabled();
      setMessage(messageEl, 'Sample filled in — tap Load to see their stats.', 'info');
      loadBtn.focus();
    });
  });

  cancelBtn.addEventListener('click', () => {
    controller?.abort();
    statusEl.textContent = 'Cancelling…';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (importing) return;
    const username = input.value.trim();
    if (!username) {
      setMessage(messageEl, 'Type your username first.');
      input.focus();
      return;
    }
    if (/\s/.test(username)) {
      setMessage(messageEl, 'Usernames have no spaces. Check it and try again.');
      input.focus();
      return;
    }
    usernames[platform] = username;
    setMessage(messageEl, '');
    setImporting(true);
    bar.style.width = '0%';
    barWrap.removeAttribute('aria-valuenow');
    const site = platform === 'chesscom' ? 'chess.com' : 'lichess.org';
    statusEl.textContent = `Fetching your latest ${IMPORT_LIMIT} games from ${site}…`;
    controller = new AbortController();
    try {
      const fetchGames = platform === 'chesscom' ? fetchChessComGames : fetchLichessGames;
      const games = await fetchGames(username, {
        limit: IMPORT_LIMIT,
        signal: controller.signal,
        onProgress: (p) => {
          if (destroyed || !p) return;
          const fetched = Number(p.fetched) || 0;
          const total = Number(p.total) || IMPORT_LIMIT;
          if (fetched > 0) {
            statusEl.textContent = `Fetching games from ${site}… ${fetched} of ${total}`;
            const pct = Math.min(100, Math.round((fetched / total) * 100));
            bar.style.width = `${pct}%`;
            barWrap.setAttribute('aria-valuenow', String(pct));
          }
        },
      });
      if (destroyed) return;
      if (!games.length) {
        setMessage(messageEl, `No public games found for “${username}” on ${site} yet.`);
        return;
      }
      const result = addSavedGames(games);
      if (result.error && !result.added && !result.updated) {
        setMessage(messageEl, 'Your games loaded, but this device could not save them. Free up space and try again.');
        return;
      }
      const displayName = canonicalUsername(games, username);
      try {
        updateProfile({
          ...(platform === 'chesscom'
            ? { chessComUser: displayName }
            : { lichessUser: displayName }),
          lastPlayerPlatform: platform,
          lastPlayerUser: displayName,
        });
      } catch { /* profile save is best-effort; stats still open */ }
      navigate('#/player');
    } catch (err) {
      if (destroyed) return;
      if (err?.name === 'AbortError' || controller?.signal.aborted) {
        setMessage(messageEl, 'Loading cancelled. Nothing was added.');
      } else {
        setMessage(messageEl, plainImportError(err, username, platform));
      }
    } finally {
      controller = null;
      if (!destroyed) setImporting(false);
    }
  });

  pgnToggle.addEventListener('click', () => {
    const open = pgnPanel.hidden;
    pgnPanel.hidden = !open;
    pgnToggle.setAttribute('aria-expanded', String(open));
    pgnToggle.classList.toggle('open', open);
    if (open) pgnText.focus();
  });

  pgnSave.addEventListener('click', () => {
    const text = pgnText.value.trim();
    if (!text) {
      setMessage(pgnMessage, 'Paste some PGN text first.');
      pgnText.focus();
      return;
    }
    const username = input.value.trim() || usernames.chesscom || usernames.lichess || '';
    let inputs;
    try {
      inputs = gamesFromPgnText(text, { source: 'pgn', username });
    } catch {
      setMessage(pgnMessage, 'We could not read that PGN. Paste a full game with moves, like 1. e4 e5 2. Nf3 …');
      return;
    }
    if (!inputs.length) {
      setMessage(pgnMessage, 'No game found in that text. Paste a full PGN with moves, like 1. e4 e5 2. Nf3 …');
      return;
    }
    const result = addSavedGames(inputs);
    if (result.error && !result.added && !result.updated) {
      setMessage(pgnMessage, 'This device could not save that game. Free up space and try again.');
      return;
    }
    if (inputs.length === 1) {
      const saved = normalizeSavedGame(inputs[0]);
      if (saved) {
        navigate(`#/analysis?game=${encodeURIComponent(saved.id)}&tab=review`);
        return;
      }
    }
    navigate('#/games');
  });

  $('#ld-scroll-cue')?.addEventListener('click', () => {
    document.getElementById('or-below-hero')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  syncLoadEnabled();

  return function cleanup() {
    destroyed = true;
    controller?.abort();
  };
}
