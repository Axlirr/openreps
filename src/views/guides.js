/**
 * OpenReps Opening Encyclopedia, Detailed Opening Guides, & Interactive "Guess-the-Master's-Move" Model Games!
 * Handles:
 * - #/openings        -> Searchable encyclopedia of all 14 built-in openings grouped by White & Black
 * - #/openings/:slug  -> Rich guide with Quick Try Board, Rating-Band W/D/L chart, Plans, Traps,
 *                        Interactive Model Game Player ("Guess-the-Master's-Move" Quiz), & Variations directory.
 */

import { Chess, idxToSq } from '../core/chess.js';
import { BUILTIN_COURSES, getCourseBySlug } from '../data/courses.js';
import { getGuideForCourse } from '../data/guides.js';
import { getModelGamesForCourse } from '../data/model-games.js';
import { getSettings, subscribe } from '../core/storage.js';
import { Sound } from '../core/sound.js';
import { fireStarConfetti } from '../core/confetti.js';
import { navigate } from '../core/router.js';
import { Chessboard, renderMiniBoardHtml } from '../components/chessboard.js';
import { showToast } from '../components/modals.js';

const STYLE_ID = 'or-view-guides-css';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .gd-page { max-width: 1220px; margin: 0 auto; padding: 20px 20px 64px; color: var(--text-primary, #f4f4f5); }
    .gd-card { background: var(--bg-surface, #18181b); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 18px; box-shadow: 0 10px 28px rgba(0,0,0,0.3); }
    .gd-search-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 16px 0 24px; }
    .gd-input { flex: 1; min-width: 220px; padding: 10px 14px; border-radius: 10px; background: #111114; border: 1px solid rgba(255,255,255,0.12); color: #f4f4f5; font-family: inherit; font-size: 14px; }
    .gd-input:focus { outline: none; border-color: #8b5cf6; }

    .gd-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 13px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.1); background: #27272a; color: #f4f4f5; font-family: inherit; font-size: 13px; font-weight: 800; cursor: pointer; transition: all 140ms ease; text-decoration: none; }
    .gd-btn:hover { background: #3f3f46; }
    .gd-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .gd-btn.primary { background: linear-gradient(135deg, #8b5cf6, #7c3aed); border-color: rgba(167,139,250,0.5); color: #fff; }
    .gd-btn.primary:hover { filter: brightness(1.08); }
    .gd-btn.emerald { background: linear-gradient(135deg, #10b981, #059669); border-color: rgba(52,211,153,0.5); color: #fff; }
    .gd-btn.cyan { background: rgba(34,211,238,0.15); border-color: rgba(34,211,238,0.4); color: #67e8f9; }
    .gd-btn.active { background: rgba(139,92,246,0.25); border-color: rgba(167,139,250,0.6); color: #ddd6fe; }
    .gd-btn.sm { padding: 5px 10px; font-size: 12px; }

    .gd-group-title { font-size: 18px; font-weight: 900; margin: 22px 0 12px; display: flex; align-items: center; gap: 8px; }
    .gd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; }
    .gd-dir-card { background: var(--bg-surface, #18181b); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 14px; display: grid; grid-template-columns: 104px 1fr; gap: 14px; align-items: start; transition: border-color 140ms ease, transform 140ms ease; }
    .gd-dir-card:hover { border-color: rgba(139,92,246,0.45); transform: translateY(-1px); }
    .gd-mini-box { width: 104px; height: 104px; cursor: pointer; }

    .gd-badge { display: inline-flex; align-items: center; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 800; padding: 2px 7px; border-radius: 6px; background: rgba(139,92,246,0.2); border: 1px solid rgba(167,139,250,0.35); color: #c4b5fd; }
    .gd-badge.neutral { background: rgba(255,255,255,0.06); border-color: rgba(255,255,255,0.1); color: #d4d4d8; }
    .gd-badge.gold { background: rgba(250,204,21,0.15); border-color: rgba(250,204,21,0.4); color: #fde047; }

    /* Guide detail layout */
    .gd-breadcrumb { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #a1a1aa; margin-bottom: 14px; }
    .gd-breadcrumb a { color: #c4b5fd; text-decoration: none; font-weight: 700; cursor: pointer; }
    .gd-breadcrumb a:hover { text-decoration: underline; }

    .gd-hero-grid { display: grid; grid-template-columns: 1fr minmax(290px, 380px); gap: 22px; align-items: start; }
    @media (max-width: 920px) { .gd-hero-grid { grid-template-columns: 1fr; } }
    .gd-try-board { width: 100%; }

    .gd-band-row { display: grid; grid-template-columns: 96px 1fr; gap: 12px; align-items: center; margin-bottom: 9px; }
    .gd-wdl-bar { display: flex; height: 24px; border-radius: 7px; overflow: hidden; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 800; border: 1px solid rgba(255,255,255,0.1); }
    .gd-wdl-w { background: #f4f4f5; color: #09090b; display: flex; align-items: center; justify-content: center; }
    .gd-wdl-d { background: #71717a; color: #fff; display: flex; align-items: center; justify-content: center; }
    .gd-wdl-b { background: #27272a; color: #f4f4f5; display: flex; align-items: center; justify-content: center; }

    .gd-two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 20px; }
    @media (max-width: 820px) { .gd-two-col { grid-template-columns: 1fr; } }

    .gd-trap-item { padding: 11px 12px; border-radius: 10px; background: #111114; border: 1px solid rgba(255,255,255,0.07); margin-bottom: 10px; }
    .gd-trap-item:last-child { margin-bottom: 0; }

    /* Model Games section */
    .gd-mg-grid { display: grid; grid-template-columns: minmax(290px, 430px) 1fr; gap: 20px; align-items: start; margin-top: 14px; }
    @media (max-width: 900px) { .gd-mg-grid { grid-template-columns: 1fr; } }
    .gd-mg-board { width: 100%; }
    .gd-mg-moves { display: flex; flex-wrap: wrap; gap: 4px; padding: 8px; background: #09090b; border: 1px solid rgba(255,255,255,0.07); border-radius: 9px; max-height: 150px; overflow-y: auto; }
    .gd-mg-chip { font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; padding: 3px 7px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: #d4d4d8; cursor: pointer; }
    .gd-mg-chip:hover { background: rgba(255,255,255,0.08); }
    .gd-mg-chip.active { background: rgba(139,92,246,0.3); border-color: rgba(167,139,250,0.6); color: #fff; }
    .gd-mg-chip.quiz { color: #fde047; }
    .gd-mg-chip.solved { color: #6ee7b7; }

    .gd-var-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 11px; margin-top: 12px; }
    .gd-var-card { background: #111114; border: 1px solid rgba(255,255,255,0.08); border-radius: 11px; padding: 13px; display: flex; flex-direction: column; gap: 7px; }
    .gd-mono { font-family: 'JetBrains Mono', monospace; }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseMoveEvent(a, b, c) {
  if (a && typeof a === 'object') {
    return { from: a.from, to: a.to, promotion: a.promotion || 'q' };
  }
  return { from: a, to: b, promotion: c || 'q' };
}

function getCheckSquare(chess) {
  if (!chess.inCheck()) return null;
  const idx = chess.findKing(chess.turn);
  return idx >= 0 ? idxToSq(idx) : null;
}

function playMoveSfx(mv, chess) {
  if (!mv) return;
  if (chess.inCheck()) Sound.check();
  else if (mv.flags === 'k' || mv.flags === 'q') Sound.castle();
  else if (mv.captured) Sound.capture();
  else Sound.move();
}

function previewFenForCourse(course) {
  const g = new Chess();
  const seq = course.previewMoves?.length ? course.previewMoves : (course.lines?.[0]?.moves || []).slice(0, 8);
  for (const s of seq) {
    if (!g.move(s)) break;
  }
  return g.fen();
}

/* ============================================================================
 * VIEW A: OPENING ENCYCLOPEDIA DIRECTORY (#/openings)
 * ============================================================================ */
function renderDirectory(containerEl) {
  let query = '';
  let sideFilter = 'all'; // 'all' | 'w' | 'b'
  const settings = getSettings();

  function matches(course) {
    if (sideFilter !== 'all' && course.color !== sideFilter) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    const g = getGuideForCourse(course);
    return (
      course.title.toLowerCase().includes(q) ||
      (course.style || '').toLowerCase().includes(q) ||
      (course.description || '').toLowerCase().includes(q) ||
      (g.eco || '').toLowerCase().includes(q)
    );
  }

  function renderCard(c) {
    const guide = getGuideForCourse(c);
    const fen = previewFenForCourse(c);
    return `
      <div class="gd-dir-card">
        <div class="gd-mini-box" data-go-guide="${escapeHtml(c.slug)}" title="Read ${escapeHtml(c.title)} Guide">
          ${renderMiniBoardHtml(fen, c.color, settings.boardTheme || 'default', settings.pieceSet || 'lichess')}
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="gd-badge">${escapeHtml(guide.eco)}</span>
            <span class="gd-badge neutral">${c.lines.length} lines</span>
          </div>
          <div style="font-size:16px;font-weight:900;cursor:pointer;" data-go-guide="${escapeHtml(c.slug)}">${escapeHtml(c.title)}</div>
          <div style="font-size:11.5px;color:#c4b5fd;font-weight:700;">${escapeHtml(c.style || '')}</div>
          <div style="font-size:12.5px;color:#a1a1aa;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
            ${escapeHtml(c.description)}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
            <button class="gd-btn primary sm" data-go-guide="${escapeHtml(c.slug)}">📖 Guide</button>
            <button class="gd-btn emerald sm" data-go-train="${escapeHtml(c.slug)}">▶ Train</button>
            <button class="gd-btn sm" data-go-tree="${escapeHtml(c.slug)}">🌳 Tree</button>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    const filtered = BUILTIN_COURSES.filter(matches);
    const whites = filtered.filter((c) => c.color === 'w');
    const blacks = filtered.filter((c) => c.color === 'b');

    containerEl.innerHTML = `
      <div class="gd-page">
        <div>
          <h1 style="margin:0;font-size:26px;font-weight:900;letter-spacing:-0.02em;">📚 Opening Encyclopedia & Master Guides</h1>
          <p style="margin:5px 0 0;font-size:14px;color:#a1a1aa;">
            Explore all 14 openings with interactive try-it boards, rating-band statistics, traps, and Guess-the-Master’s-Move model games.
          </p>
        </div>

        <div class="gd-search-bar">
          <input class="gd-input" id="gd-search" placeholder="Search openings by name, ECO code (e.g. C50, B10), or style (Gambit, Solid)…" value="${escapeHtml(query)}" />
          <div style="display:flex;gap:6px;">
            <button class="gd-btn sm ${sideFilter === 'all' ? 'active' : ''}" data-sf="all">All (14)</button>
            <button class="gd-btn sm ${sideFilter === 'w' ? 'active' : ''}" data-sf="w">⬜ White (7)</button>
            <button class="gd-btn sm ${sideFilter === 'b' ? 'active' : ''}" data-sf="b">⬛ Black (7)</button>
          </div>
        </div>

        ${
          whites.length
            ? `<div class="gd-group-title">⬜ White Opening Repertoires <span class="gd-badge neutral">${whites.length}</span></div>
               <div class="gd-grid">${whites.map(renderCard).join('')}</div>`
            : ''
        }

        ${
          blacks.length
            ? `<div class="gd-group-title" style="margin-top:28px;">⬛ Black Defenses & Counterattacks <span class="gd-badge neutral">${blacks.length}</span></div>
               <div class="gd-grid">${blacks.map(renderCard).join('')}</div>`
            : ''
        }

        ${
          !filtered.length
            ? `<div class="gd-card" style="text-align:center;color:#a1a1aa;padding:32px;">No openings matched "${escapeHtml(query)}".</div>`
            : ''
        }
      </div>
    `;

    const inputEl = containerEl.querySelector('#gd-search');
    inputEl?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      query = e.target.value;
      render();
      const refreshed = containerEl.querySelector('#gd-search');
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });

    containerEl.querySelectorAll('[data-sf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sideFilter = btn.dataset.sf;
        render();
      });
    });

    containerEl.querySelectorAll('[data-go-guide]').forEach((el) => {
      el.addEventListener('click', () => navigate(`/openings/${el.dataset.goGuide}`));
    });
    containerEl.querySelectorAll('[data-go-train]').forEach((el) => {
      el.addEventListener('click', () => navigate(`/opening/${el.dataset.goTrain}`));
    });
    containerEl.querySelectorAll('[data-go-tree]').forEach((el) => {
      el.addEventListener('click', () => navigate(`/tree/${el.dataset.goTree}`));
    });
  }

  render();
  return () => {};
}

/* ============================================================================
 * VIEW B: RICH OPENING GUIDE + MODEL GAMES (#/openings/:slug)
 * ============================================================================ */
function renderGuideDetail(containerEl, slug) {
  const course = getCourseBySlug(slug);
  if (!course) {
    containerEl.innerHTML = `
      <div class="gd-page">
        <div class="gd-card" style="text-align:center;padding:36px;">
          <h2 style="margin:0 0 8px;">Opening Guide Not Found</h2>
          <p style="color:#a1a1aa;margin:0 0 16px;">We couldn’t find an opening matching "${escapeHtml(slug)}".</p>
          <button class="gd-btn primary" id="gd-back-dir">← Back to Opening Encyclopedia</button>
        </div>
      </div>
    `;
    containerEl.querySelector('#gd-back-dir')?.addEventListener('click', () => navigate('/openings'));
    return () => {};
  }

  const guide = getGuideForCourse(course);
  const modelGames = getModelGamesForCourse(course.id);
  const settings = getSettings();
  let destroyed = false;
  const timers = new Set();

  function safeTimeout(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, ms);
    timers.add(id);
    return id;
  }

  // --- Quick Try Board State ---
  const firstLine = course.lines[0] || { name: 'Mainline', moves: ['e4', 'e5'], notes: {} };
  let tryChess = new Chess();
  let tryPly = 0;
  let tryDone = false;
  let tryLastMove = null;
  let tryMsg = `Play the first line (${firstLine.name}) as ${course.color === 'w' ? 'White' : 'Black'}!`;

  // --- Model Game Player State ---
  let mgIdx = 0;
  let mgPly = 0;
  let mgQuizMode = false;
  let mgSolvedPlies = new Set();
  let mgHintLevel = 0;
  let mgFeedback = '';

  containerEl.innerHTML = `
    <div class="gd-page">
      <div class="gd-breadcrumb">
        <a id="gd-crumb-home">Openings</a>
        <span>/</span>
        <span style="color:#f4f4f5;font-weight:800;">${escapeHtml(course.title)}</span>
      </div>

      <!-- Hero + Quick Try Board -->
      <div class="gd-card">
        <div class="gd-hero-grid">
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="gd-badge">${escapeHtml(guide.eco)}</span>
              <span class="gd-badge neutral">${course.color === 'w' ? '⬜ White Repertoire' : '⬛ Black Defense'}</span>
              <span class="gd-badge neutral">${escapeHtml(course.style || '')}</span>
              <span class="gd-badge neutral">${course.lines.length} Lines</span>
            </div>
            <h1 style="margin:0;font-size:26px;font-weight:900;letter-spacing:-0.02em;line-height:1.2;">${escapeHtml(guide.headline)}</h1>
            <p style="margin:0;font-size:14.5px;color:#e4e4e7;line-height:1.6;">${escapeHtml(guide.intro)}</p>
            <div style="padding:12px 14px;border-radius:10px;background:#111114;border:1px solid rgba(255,255,255,0.07);font-size:13.5px;color:#d4d4d8;line-height:1.55;">
              <strong style="color:#c4b5fd;">Why Play It:</strong> ${escapeHtml(guide.whyPlay)}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:9px;margin-top:4px;">
              <button class="gd-btn primary" id="gd-open-trainer">▶ Open Full Trainer →</button>
              <button class="gd-btn" id="gd-open-tree">🌳 Open Visual Tree</button>
            </div>
          </div>

          <!-- Interactive Quick Try Board -->
          <div style="background:#111114;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:9px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span style="font-size:12.5px;font-weight:900;color:#c4b5fd;">⚡ Quick Try: ${escapeHtml(firstLine.name)}</span>
              <span class="gd-mono" id="gd-try-progress" style="font-size:11.5px;color:#a1a1aa;">0/${firstLine.moves.length}</span>
            </div>
            <div class="gd-try-board" id="gd-try-board-mount"></div>
            <div id="gd-try-msg" style="font-size:12.5px;color:#e4e4e7;background:#18181b;border:1px solid rgba(255,255,255,0.07);border-radius:8px;padding:8px 10px;line-height:1.45;">
              ${escapeHtml(tryMsg)}
            </div>
            <div style="display:flex;gap:7px;">
              <button class="gd-btn cyan sm" id="gd-try-hint" style="flex:1;">💡 Hint</button>
              <button class="gd-btn sm" id="gd-try-reset">↻ Reset</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Rating-Band Win / Draw / Loss Chart -->
      <div class="gd-card" style="margin-top:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div>
            <h2 style="margin:0;font-size:18px;font-weight:900;">📊 Rating-Band Win / Draw / Loss Statistics</h2>
            <div style="font-size:12.5px;color:#a1a1aa;margin-top:2px;">How ${escapeHtml(course.title)} performs from 800 Elo up to Master level</div>
          </div>
          <div style="display:flex;align-items:center;gap:12px;font-size:12px;font-weight:700;">
            <span>⬜ White Win</span>
            <span style="color:#a1a1aa;">▫️ Draw</span>
            <span style="color:#d4d4d8;">⬛ Black Win</span>
          </div>
        </div>
        <div>
          ${(guide.ratingBands || [])
            .map(
              (rb) => `
            <div class="gd-band-row">
              <span class="gd-mono" style="font-size:12.5px;font-weight:800;color:#d4d4d8;">${escapeHtml(rb.band)}</span>
              <div class="gd-wdl-bar" title="${escapeHtml(rb.band)}: White ${rb.white}% · Draw ${rb.draw}% · Black ${rb.black}%">
                <div class="gd-wdl-w" style="width:${rb.white}%;">${rb.white}%</div>
                <div class="gd-wdl-d" style="width:${rb.draw}%;">${rb.draw >= 8 ? `${rb.draw}%` : ''}</div>
                <div class="gd-wdl-b" style="width:${rb.black}%;">${rb.black}%</div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <!-- Middlegame Plans & Common Traps -->
      <div class="gd-two-col">
        <div class="gd-card">
          <h2 style="margin:0 0 12px;font-size:18px;font-weight:900;">🧭 Key Middlegame Plans</h2>
          <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:9px;font-size:13.5px;color:#e4e4e7;line-height:1.55;">
            ${(course.middlegamePlans || []).map((p) => `<li>${escapeHtml(p)}</li>`).join('')}
          </ul>
          <div style="margin-top:14px;padding:11px 13px;border-radius:10px;background:#111114;border:1px solid rgba(255,255,255,0.07);font-size:13px;color:#d4d4d8;line-height:1.5;">
            <strong style="color:#fbbf24;">🛡️ How to Counter:</strong> ${escapeHtml(guide.howToCounter)}
          </div>
        </div>

        <div class="gd-card">
          <h2 style="margin:0 0 12px;font-size:18px;font-weight:900;">⚡ Common Traps & Refutations</h2>
          ${(guide.traps || [])
            .map(
              (t, idx) => `
            <div class="gd-trap-item">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">
                <strong style="font-size:14px;color:#fde047;">${escapeHtml(t.name)}</strong>
                <button class="gd-btn sm" data-trap-idx="${idx}">🔬 Inspect</button>
              </div>
              <div class="gd-mono" style="font-size:12px;color:#c4b5fd;margin-bottom:5px;">${escapeHtml(t.moves)}</div>
              <div style="font-size:12.5px;color:#a1a1aa;line-height:1.45;">${escapeHtml(t.tip)}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <!-- Interactive "Guess-the-Master's-Move" Model Game Player -->
      <div class="gd-card" style="margin-top:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div>
            <h2 style="margin:0;font-size:19px;font-weight:900;">👑 Interactive Grandmaster Model Games</h2>
            <div style="font-size:13px;color:#a1a1aa;margin-top:2px;">Step through legendary games or toggle Guess-the-Move Quiz to find the Master’s winning ideas!</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;" id="gd-mg-selector"></div>
        </div>

        <div class="gd-mg-grid">
          <div style="display:flex;flex-direction:column;gap:9px;">
            <div class="gd-mg-board" id="gd-mg-board-mount"></div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
              <div style="display:flex;gap:5px;">
                <button class="gd-btn sm" id="gd-mg-start">|&lt;</button>
                <button class="gd-btn sm" id="gd-mg-prev">&lt;</button>
                <button class="gd-btn sm" id="gd-mg-next">&gt;</button>
                <button class="gd-btn sm" id="gd-mg-end">&gt;|</button>
              </div>
              <button class="gd-btn sm" id="gd-mg-quiz-toggle">🎯 Guess-the-Move Quiz: OFF</button>
            </div>
          </div>
          <div id="gd-mg-info" style="display:flex;flex-direction:column;gap:12px;"></div>
        </div>
      </div>

      <!-- All Variations Directory -->
      <div class="gd-card" style="margin-top:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <h2 style="margin:0;font-size:19px;font-weight:900;">🗂️ All Variations in ${escapeHtml(course.title)} (${course.lines.length})</h2>
          <button class="gd-btn emerald sm" id="gd-train-all-vars">Train Full Course →</button>
        </div>
        <div class="gd-var-list">
          ${course.lines
            .map(
              (line) => `
            <div class="gd-var-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <strong style="font-size:14px;">${escapeHtml(line.name)}</strong>
                <span class="gd-badge neutral" style="text-transform:capitalize;">${escapeHtml(line.tier || 'essentials')}</span>
              </div>
              <div class="gd-mono" style="font-size:11.5px;color:#c4b5fd;line-height:1.5;">
                ${escapeHtml(line.moves.map((m, i) => (i % 2 === 0 ? `${Math.floor(i / 2) + 1}.${m}` : m)).join(' '))}
              </div>
              <div style="font-size:12.5px;color:#a1a1aa;line-height:1.45;flex:1;">${escapeHtml(line.plan || '')}</div>
              <div style="margin-top:4px;">
                <button class="gd-btn sm primary" data-practice-line="${escapeHtml(line.id)}">Practice this line →</button>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  // --- Mount Quick Try Board ---
  const tryMount = containerEl.querySelector('#gd-try-board-mount');
  const tryMsgEl = containerEl.querySelector('#gd-try-msg');
  const tryProgEl = containerEl.querySelector('#gd-try-progress');

  const tryBoard = new Chessboard(tryMount, {
    orientation: course.color,
    interactive: true,
    showCoords: settings.coordinates !== false,
    theme: settings.boardTheme || 'default',
    pieceSet: settings.pieceSet || 'lichess',
    onMove(a, b, c) {
      if (tryDone || tryChess.turn !== course.color) {
        syncTryBoard();
        return false;
      }
      const { from, to, promotion } = parseMoveEvent(a, b, c);
      const expectedSan = firstLine.moves[tryPly];
      const probe = tryChess.clone();
      const mv = probe.move({ from, to, promotion });
      if (!mv) {
        syncTryBoard();
        return false;
      }
      if (mv.san !== expectedSan) {
        Sound.wrong();
        tryMsgEl.innerHTML = `<span style="color:#fca5a5;">Not quite (${escapeHtml(mv.san)}). Try again or click <strong>💡 Hint</strong>!</span>`;
        syncTryBoard();
        return false;
      }

      const played = tryChess.move(expectedSan);
      tryLastMove = played;
      tryBoard.clearAnnotations();
      const note = firstLine.notes?.[tryPly];
      tryPly++;
      Sound.correct();
      playMoveSfx(played, tryChess);
      syncTryBoard();
      tryMsgEl.innerHTML = note
        ? `<strong style="color:#6ee7b7;">✓ ${escapeHtml(played.san)}</strong> — ${escapeHtml(note)}`
        : `<strong style="color:#6ee7b7;">✓ ${escapeHtml(played.san)}!</strong> Great move.`;

      advanceTryOpponent();
      return true;
    },
  });

  function syncTryBoard() {
    tryBoard.setPosition(tryChess.fen(), {
      lastMove: tryLastMove ? { from: tryLastMove.from, to: tryLastMove.to } : null,
      checkSq: getCheckSquare(tryChess),
    });
    tryProgEl.textContent = `${tryPly}/${firstLine.moves.length}`;
  }

  function advanceTryOpponent() {
    if (tryPly >= firstLine.moves.length) {
      tryDone = true;
      Sound.complete();
      tryMsgEl.innerHTML = `<strong style="color:#fde047;">🎉 Mainline complete!</strong> Ready to master all ${course.lines.length} lines in the full FSRS Trainer?`;
      return;
    }
    if (tryChess.turn !== course.color) {
      safeTimeout(() => {
        if (tryPly >= firstLine.moves.length) return;
        const oppSan = firstLine.moves[tryPly];
        const played = tryChess.move(oppSan);
        if (played) {
          tryLastMove = played;
          tryPly++;
          playMoveSfx(played, tryChess);
          syncTryBoard();
          if (tryPly >= firstLine.moves.length) {
            advanceTryOpponent();
          } else {
            tryMsgEl.textContent = `Opponent played ${played.san}. Find the best reply!`;
          }
        }
      }, 360);
    }
  }

  function resetTryBoard() {
    tryChess = new Chess();
    tryPly = 0;
    tryDone = false;
    tryLastMove = null;
    tryBoard.clearAnnotations();
    tryMsgEl.textContent = `Play the first line (${firstLine.name}) as ${course.color === 'w' ? 'White' : 'Black'}!`;
    syncTryBoard();
    advanceTryOpponent();
  }

  function showTryHint() {
    if (tryDone || tryPly >= firstLine.moves.length) return;
    const expectedSan = firstLine.moves[tryPly];
    const probe = tryChess.clone();
    const mv = probe.move(expectedSan);
    if (!mv) return;
    tryBoard.clearAnnotations();
    tryBoard.setArrows([{ from: mv.from, to: mv.to, color: 'cyan' }]);
    tryBoard.setHighlights({ [mv.from]: 'hint' });
    tryMsgEl.innerHTML = `<span style="color:#67e8f9;">💡 Hint: Try <strong>${escapeHtml(mv.san)}</strong>!</span>`;
  }

  // --- Mount Model Game Player Board ---
  const mgMount = containerEl.querySelector('#gd-mg-board-mount');
  const mgSelectorEl = containerEl.querySelector('#gd-mg-selector');
  const mgInfoEl = containerEl.querySelector('#gd-mg-info');
  const mgQuizBtn = containerEl.querySelector('#gd-mg-quiz-toggle');

  function activeMg() {
    return modelGames[mgIdx] || modelGames[0];
  }

  function getMgChess(ply = mgPly) {
    const g = new Chess();
    const game = activeMg();
    const limit = Math.max(0, Math.min(ply, game.moves.length));
    let last = null;
    for (let i = 0; i < limit; i++) {
      last = g.move(game.moves[i]);
      if (!last) break;
    }
    return { chess: g, last };
  }

  function isAwaitingQuizAnswer() {
    const game = activeMg();
    return mgQuizMode && game.quizPlies.includes(mgPly) && !mgSolvedPlies.has(mgPly);
  }

  const mgBoard = new Chessboard(mgMount, {
    orientation: activeMg().playAs || 'w',
    interactive: true,
    showCoords: settings.coordinates !== false,
    theme: settings.boardTheme || 'default',
    pieceSet: settings.pieceSet || 'lichess',
    onMove(a, b, c) {
      const game = activeMg();
      if (!isAwaitingQuizAnswer()) {
        syncMgBoard();
        return false;
      }
      const { from, to, promotion } = parseMoveEvent(a, b, c);
      const { chess } = getMgChess(mgPly);
      const expectedSan = game.moves[mgPly];
      const probe = chess.clone();
      const mv = probe.move({ from, to, promotion });
      if (!mv) {
        syncMgBoard();
        return false;
      }
      if (mv.san !== expectedSan) {
        Sound.wrong();
        mgFeedback = `❌ You tried ${mv.san} — not the Master’s move! Try again or click 💡 Hint.`;
        syncMgBoard();
        renderMgInfo();
        return false;
      }

      // Correct Grandmaster Move!
      mgSolvedPlies.add(mgPly);
      mgHintLevel = 0;
      const masterNote = game.notes?.[mgPly] || `Brilliant! You matched ${game.playAs === 'w' ? game.white : game.black}’s ${expectedSan}!`;
      mgFeedback = `✅ Master Move Found! ${masterNote}`;
      mgPly++;
      mgBoard.clearAnnotations();
      Sound.correct();
      playMoveSfx(mv, probe);
      syncMgBoard();
      renderMgInfo();

      if (mgSolvedPlies.size === game.quizPlies.length) {
        Sound.complete();
        if (getSettings().confetti !== false) fireStarConfetti();
        showToast(`Master Quiz Complete! You found all ${game.quizPlies.length} GM moves!`, 'success');
      }
      return true;
    },
  });

  function syncMgBoard() {
    const game = activeMg();
    const { chess, last } = getMgChess(mgPly);
    mgBoard.setOrientation(game.playAs || 'w');
    mgBoard.setPosition(chess.fen(), {
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSq: getCheckSquare(chess),
    });
  }

  function jumpToNextQuizPly() {
    const game = activeMg();
    const nextQ = game.quizPlies.find((p) => p >= mgPly && !mgSolvedPlies.has(p)) ?? game.quizPlies.find((p) => !mgSolvedPlies.has(p));
    if (nextQ !== undefined) {
      mgPly = nextQ;
      mgHintLevel = 0;
      mgFeedback = `🎯 Your turn! Find ${game.playAs === 'w' ? game.white : game.black}’s winning move on move ${Math.floor(mgPly / 2) + 1}!`;
      mgBoard.clearAnnotations();
      syncMgBoard();
      renderMgInfo();
    }
  }

  function showMgQuizHint() {
    const game = activeMg();
    if (!isAwaitingQuizAnswer()) return;
    const { chess } = getMgChess(mgPly);
    const probe = chess.clone();
    const mv = probe.move(game.moves[mgPly]);
    if (!mv) return;

    mgHintLevel++;
    mgBoard.clearAnnotations();
    if (mgHintLevel === 1) {
      mgBoard.setHighlights({ [mv.from]: 'hint' });
      mgFeedback = `💡 Hint 1: Look at the piece on ${mv.from.toUpperCase()}! (Click Hint again for the full arrow)`;
    } else {
      mgBoard.setArrows([{ from: mv.from, to: mv.to, color: 'cyan' }]);
      mgBoard.setHighlights({ [mv.from]: 'hint' });
      mgFeedback = `💡 Hint 2: The Master played ${mv.san}! Play it on the board.`;
    }
    renderMgInfo();
  }

  function renderMgSelector() {
    mgSelectorEl.innerHTML = modelGames
      .map(
        (g, idx) => `
      <button class="gd-btn sm ${idx === mgIdx ? 'active' : ''}" data-mg-idx="${idx}">
        ${escapeHtml(g.white.split(' ').pop())} vs ${escapeHtml(g.black.split(' ').pop())} (${g.year})
      </button>
    `
      )
      .join('');
    mgSelectorEl.querySelectorAll('[data-mg-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mgIdx = parseInt(btn.dataset.mgIdx, 10);
        mgPly = 0;
        mgSolvedPlies = new Set();
        mgHintLevel = 0;
        mgFeedback = '';
        mgBoard.clearAnnotations();
        if (mgQuizMode) jumpToNextQuizPly();
        else {
          syncMgBoard();
          renderMgSelector();
          renderMgInfo();
        }
        renderMgSelector();
      });
    });
  }

  function renderMgInfo() {
    const game = activeMg();
    const awaiting = isAwaitingQuizAnswer();
    const currentNote = mgPly > 0 ? game.notes?.[mgPly - 1] : null;

    mgQuizBtn.classList.toggle('active', mgQuizMode);
    mgQuizBtn.textContent = `🎯 Guess-the-Move Quiz: ${mgQuizMode ? 'ON' : 'OFF'}`;

    mgInfoEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div>
          <div style="font-size:17px;font-weight:900;">${escapeHtml(game.title)}</div>
          <div style="font-size:12.5px;color:#a1a1aa;">
            ⬜ ${escapeHtml(game.white)} vs ⬛ ${escapeHtml(game.black)} · ${game.year} · <strong>${escapeHtml(game.result)}</strong>
          </div>
        </div>
        ${
          mgQuizMode
            ? `<span class="gd-badge gold">Score: ${mgSolvedPlies.size} / ${game.quizPlies.length} GM Moves</span>`
            : `<span class="gd-badge neutral">Play as ${game.playAs === 'w' ? 'White' : 'Black'}</span>`
        }
      </div>

      <p style="margin:0;font-size:13px;color:#d4d4d8;line-height:1.5;">${escapeHtml(game.summary)}</p>

      ${
        mgQuizMode
          ? `<div style="padding:11px 13px;border-radius:10px;background:${awaiting ? 'rgba(250,204,21,0.12)' : 'rgba(16,185,129,0.14)'};border:1px solid ${awaiting ? 'rgba(250,204,21,0.4)' : 'rgba(52,211,153,0.4)'};font-size:13px;line-height:1.5;">
               <div>${escapeHtml(mgFeedback || 'Click "Next Quiz Moment" to test yourself!')}</div>
               <div style="display:flex;gap:8px;margin-top:9px;flex-wrap:wrap;">
                 ${awaiting ? `<button class="gd-btn cyan sm" id="gd-mg-hint">💡 Hint</button>` : ''}
                 ${
                   mgSolvedPlies.size < game.quizPlies.length
                     ? `<button class="gd-btn primary sm" id="gd-mg-next-q">${awaiting ? 'Skip / Next Quiz' : 'Next Quiz Moment →'}</button>`
                     : `<span style="color:#6ee7b7;font-weight:800;font-size:12.5px;">🏆 All ${game.quizPlies.length} key GM moves mastered!</span>`
                 }
               </div>
             </div>`
          : currentNote
            ? `<div style="padding:11px 13px;border-radius:10px;background:rgba(139,92,246,0.14);border:1px solid rgba(167,139,250,0.4);font-size:13px;color:#ede9fe;line-height:1.5;">
                 <strong>👑 Master Note:</strong> ${escapeHtml(currentNote)}
               </div>`
            : `<div style="padding:10px 12px;border-radius:10px;background:#111114;border:1px solid rgba(255,255,255,0.07);font-size:12.5px;color:#a1a1aa;">
                 Step through the moves below (starred ★ moves have Master Notes) or switch on <strong>🎯 Guess-the-Move Quiz</strong>!
               </div>`
      }

      <div class="gd-mg-moves">
        ${game.moves
          .map((san, i) => {
            const ply = i + 1;
            const isQuiz = game.quizPlies.includes(i);
            const isSolved = mgSolvedPlies.has(i);
            const hiddenInQuiz = mgQuizMode && isQuiz && !isSolved && i >= mgPly;
            const label = hiddenInQuiz ? '???' : san;
            const numHtml = i % 2 === 0 ? `<span style="color:#71717a;font-family:'JetBrains Mono',monospace;font-size:11px;padding:3px 2px;">${Math.floor(i / 2) + 1}.</span>` : '';
            const cls = `${mgPly === ply ? 'active' : ''} ${isSolved ? 'solved' : isQuiz ? 'quiz' : ''}`;
            return `${numHtml}<button class="gd-mg-chip ${cls}" data-mg-ply="${ply}">${escapeHtml(label)}${isQuiz ? '★' : ''}</button>`;
          })
          .join('')}
      </div>
    `;

    mgInfoEl.querySelector('#gd-mg-hint')?.addEventListener('click', showMgQuizHint);
    mgInfoEl.querySelector('#gd-mg-next-q')?.addEventListener('click', () => {
      if (awaiting) {
        // Reveal and move to next
        mgPly++;
      }
      jumpToNextQuizPly();
    });
    mgInfoEl.querySelectorAll('[data-mg-ply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = parseInt(btn.dataset.mgPly, 10);
        // In quiz mode, stop right before unsolved quiz move if clicked directly
        mgPly = target;
        mgHintLevel = 0;
        mgBoard.clearAnnotations();
        syncMgBoard();
        renderMgInfo();
      });
    });
  }

  // Bind controls
  containerEl.querySelector('#gd-crumb-home')?.addEventListener('click', () => navigate('/openings'));
  containerEl.querySelector('#gd-open-trainer')?.addEventListener('click', () => navigate(`/opening/${course.slug}`));
  containerEl.querySelector('#gd-train-all-vars')?.addEventListener('click', () => navigate(`/opening/${course.slug}`));
  containerEl.querySelector('#gd-open-tree')?.addEventListener('click', () => navigate(`/tree/${course.slug}`));
  containerEl.querySelector('#gd-try-hint')?.addEventListener('click', showTryHint);
  containerEl.querySelector('#gd-try-reset')?.addEventListener('click', resetTryBoard);

  containerEl.querySelectorAll('[data-trap-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const trap = guide.traps[parseInt(btn.dataset.trapIdx, 10)];
      if (trap?.moves) navigate(`/analysis?pgn=${encodeURIComponent(trap.moves)}`);
    });
  });

  containerEl.querySelectorAll('[data-practice-line]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigate(`/opening/${course.slug}?line=${encodeURIComponent(btn.dataset.practiceLine)}`);
    });
  });

  containerEl.querySelector('#gd-mg-start')?.addEventListener('click', () => { mgPly = 0; mgBoard.clearAnnotations(); syncMgBoard(); renderMgInfo(); });
  containerEl.querySelector('#gd-mg-prev')?.addEventListener('click', () => { mgPly = Math.max(0, mgPly - 1); mgBoard.clearAnnotations(); syncMgBoard(); renderMgInfo(); });
  containerEl.querySelector('#gd-mg-next')?.addEventListener('click', () => {
    const game = activeMg();
    if (isAwaitingQuizAnswer()) {
      showToast('Guess the Master’s move on the board (or click Hint / Skip)!', 'info');
      return;
    }
    mgPly = Math.min(game.moves.length, mgPly + 1);
    mgBoard.clearAnnotations();
    syncMgBoard();
    renderMgInfo();
  });
  containerEl.querySelector('#gd-mg-end')?.addEventListener('click', () => {
    mgPly = activeMg().moves.length;
    mgBoard.clearAnnotations();
    syncMgBoard();
    renderMgInfo();
  });
  mgQuizBtn?.addEventListener('click', () => {
    mgQuizMode = !mgQuizMode;
    mgBoard.clearAnnotations();
    if (mgQuizMode) {
      mgSolvedPlies = new Set();
      mgPly = 0;
      jumpToNextQuizPly();
    } else {
      mgFeedback = '';
      syncMgBoard();
      renderMgInfo();
    }
  });

  const unsubscribe = subscribe((st) => {
    if (destroyed) return;
    const s = st.settings || {};
    [tryBoard, mgBoard].forEach((b) => {
      b.setTheme(s.boardTheme || 'default');
      b.setPieceSet(s.pieceSet || 'lichess');
      b.setShowCoords(s.coordinates !== false);
    });
  });

  // Init both interactive boards
  resetTryBoard();
  renderMgSelector();
  syncMgBoard();
  renderMgInfo();

  return () => {
    destroyed = true;
    unsubscribe();
    timers.forEach((id) => clearTimeout(id));
    timers.clear();
    tryBoard.destroy();
    mgBoard.destroy();
  };
}

export function renderGuides(containerEl, route) {
  ensureStyles();
  const slug = route?.segments?.[1];
  if (slug) return renderGuideDetail(containerEl, slug);
  return renderDirectory(containerEl);
}
