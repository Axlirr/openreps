/**
 * OpenReps Interactive Course Studio & Lichess Study Importer
 * Supports #/course-creator/new and #/course-creator/edit/:id
 * Workflows:
 * - Mode A: Interactive Tree Builder (play moves on board, attach coach notes per ply, branch anywhere, save lines)
 * - Mode B: Fork an Existing Built-in Course (clone all 14 courses' lines + notes into your custom editable repertoire)
 * - Mode C: Import Raw PGN, Drag-and-Drop .pgn file, or Public Lichess Study URL
 * - ManageMy courses (Train, Edit, Export .pgn, Delete)
 */

import { Chess, START_FEN, idxToSq, parsePgnGames } from '../core/chess.js?v=20261229-prismglass1';
import { BUILTIN_COURSES, getCourseBySlug } from '../data/courses.js?v=20261229-prismglass1';
import { fetchLichessStudyPgn } from '../core/lichess-api.js?v=20261229-prismglass1';
import { analyzeFen } from '../engine/engine-client.js?v=20261229-prismglass1';
import { formatEval, evalToWhitePercent } from '../engine/chess-engine.js?v=20261229-prismglass1';
import { getState, getSettings, saveCustomCourse, deleteCustomCourse, subscribe } from '../core/storage.js?v=20261229-prismglass1';
import { Sound } from '../core/sound.js?v=20261229-prismglass1';
import { navigate } from '../core/router.js?v=20261229-prismglass1';
import { Chessboard, renderMiniBoardHtml } from '../components/chessboard.js?v=20261229-prismglass1';
import { showToast, openModal, closeModal } from '../components/modals.js?v=20261229-prismglass1';

const STYLE_ID = 'or-view-course-creator-css';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    :focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
    .cc-page { max-width: 1280px; margin: 0 auto; padding: 20px 20px 64px; color: var(--text-primary); }
    .cc-grid { display: grid; grid-template-columns: minmax(310px, 530px) minmax(350px, 1fr); gap: 22px; align-items: start; }
    @media (max-width: 980px) { .cc-grid { grid-template-columns: 1fr; } }

    .cc-board-col { display: flex; flex-direction: column; gap: 10px; }
    .cc-stage { display: flex; gap: 10px; align-items: stretch; }
    .cc-eval-wrap { width: 28px; min-width: 28px; border-radius: 8px; overflow: hidden; background: var(--eval-black); border: 1.5px solid var(--line-strong); position: relative; display: flex; flex-direction: column; justify-content: flex-end; user-select: none; }
    .cc-eval-wrap.flipped { justify-content: flex-start; }
    .cc-eval-fill { width: 100%; background: var(--eval-white); transition: height 180ms ease; }
    .cc-eval-label { position: absolute; left: 0; right: 0; text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 9.5px; font-weight: 900; padding: 3px 1px; z-index: 2; background: var(--eval-white); color: var(--eval-black); }
    .cc-eval-label:empty { display: none; }
    .cc-eval-label.top { top: 0; border-bottom: 1.5px solid var(--eval-black); }
    .cc-eval-label.bot { bottom: 0; border-top: 1.5px solid var(--eval-black); }
    .cc-board-box { flex: 1; min-width: 0; }

    .cc-breadcrumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; padding: 9px 10px; background: var(--paper-raised); border: 1px solid rgba(var(--ink-rgb), 0.08); border-radius: 10px; min-height: 40px; }
    .cc-crumb { font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; padding: 4px 8px; border-radius: 6px; border: 1px solid rgba(var(--ink-rgb), 0.08); background: var(--paper-raised); color: var(--ink-muted); cursor: pointer; }
    .cc-crumb:hover { background: var(--border); color: var(--ink); }
    .cc-crumb.active { background: var(--accent-strong); border-color: var(--accent-deep); color: var(--on-solid); }
    .cc-crumb.has-note::after { content: ' •'; color: var(--good); }

    .cc-card { background: var(--bg-surface); border: 1px solid rgba(var(--ink-rgb), 0.08); border-radius: 14px; padding: 16px; box-shadow: 0 10px 28px rgba(0,0,0,0.3); }
    .cc-label { display: block; font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-muted); margin-bottom: 5px; }
    .cc-input, .cc-select, .cc-textarea { width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 9px; background: var(--paper); border: 1px solid rgba(var(--ink-rgb), 0.12); color: var(--ink); font-family: inherit; font-size: 13.5px; }
    .cc-input:focus, .cc-select:focus, .cc-textarea:focus { outline: 3px solid var(--focus-ring); outline-offset: 1px; border-color: var(--accent); }
    .cc-textarea { min-height: 70px; resize: vertical; }
    .cc-mono { font-family: 'JetBrains Mono', monospace; }

    .cc-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 13px; border-radius: 9px; border: 1px solid rgba(var(--ink-rgb), 0.1); background: var(--paper-raised); color: var(--ink); font-family: inherit; font-size: 13px; font-weight: 800; cursor: pointer; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease; }
    .cc-btn:hover:not(:disabled) { background: var(--paper-sunk); color: var(--ink); }
    .cc-btn:disabled { opacity: 1; color: var(--ink-muted); background: var(--paper-sunk); border-color: var(--border-strong); box-shadow: none; cursor: not-allowed; }
    .cc-btn.primary { background: var(--accent-strong); border-color: rgba(var(--accent-rgb), 0.5); color: var(--on-solid); }
    .cc-btn.primary:hover { filter: brightness(1.08); }
    .cc-btn.emerald { background: var(--good-strong); border-color: rgba(var(--good-rgb), 0.5); color: var(--on-solid); }
    .cc-btn.emerald:hover { filter: brightness(1.08); }
    .cc-btn.danger { background: rgba(var(--bad-rgb), 0.14); border-color: rgba(var(--bad-rgb), 0.35); color: var(--bad); }
    .cc-btn.danger:hover { background: rgba(var(--bad-rgb), 0.24); }
    .cc-btn.sm { padding: 5px 9px; font-size: 12px; }

    .cc-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; background: var(--paper-raised); border: 1px solid rgba(var(--ink-rgb), 0.08); border-radius: 11px; padding: 5px; margin-bottom: 14px; }
    .cc-tab { padding: 8px 10px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: var(--ink-muted); font-family: inherit; font-size: 12.5px; font-weight: 800; cursor: pointer; text-align: center; }
    .cc-tab:hover { color: var(--ink); }
    .cc-tab.active { background: var(--accent-strong); border-color: var(--accent-deep); color: var(--on-solid); }

    .cc-lines-list { display: flex; flex-direction: column; gap: 7px; max-height: 240px; overflow-y: auto; }
    .cc-line-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 11px; border-radius: 9px; background: var(--paper-raised); border: 1px solid rgba(var(--ink-rgb), 0.07); }
    .cc-line-row.editing { border-color: var(--accent); background: rgba(var(--accent-rgb), 0.1); }

    .cc-dropzone { border: 1.5px dashed rgba(var(--accent-rgb), 0.45); border-radius: 10px; padding: 14px; text-align: center; background: rgba(var(--accent-rgb), 0.06); cursor: pointer; font-size: 12.5px; color: var(--ink-muted); }
    .cc-dropzone.dragover, .cc-dropzone:hover { background: rgba(var(--accent-rgb), 0.15); border-color: var(--accent); }

    .cc-custom-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 14px; margin-top: 12px; }
    .cc-custom-card { background: var(--bg-surface); border: 1px solid rgba(var(--ink-rgb), 0.08); border-radius: 13px; padding: 14px; display: flex; gap: 12px; align-items: start; }
    .cc-mini-wrap { width: 90px; height: 90px; flex-shrink: 0; }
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

function slugify(str) {
  const base = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'custom-course';
}

function buildPreviewFen(course) {
  const g = new Chess();
  const seq = course.previewMoves?.length ? course.previewMoves : (course.lines?.[0]?.moves || []).slice(0, 8);
  for (const s of seq) {
    if (!g.move(s)) break;
  }
  return g.fen();
}

function exportCourseToPgn(course) {
  return (course.lines || [])
    .map((line) => {
      const g = new Chess(line.fen || START_FEN);
      const tokens = [];
      for (let i = 0; i < line.moves.length; i++) {
        const mv = g.move(line.moves[i]);
        if (!mv) break;
        if (i % 2 === 0) tokens.push(`${Math.floor(i / 2) + 1}. ${mv.san}`);
        else tokens.push(mv.san);
        if (line.notes && line.notes[i]) {
          tokens.push(`{${String(line.notes[i]).replace(/[{}]/g, '')}}`);
        }
      }
      const headers = [
        `[Event "${course.title.replace(/"/g, '\\"')} — ${(line.name || 'Line').replace(/"/g, '\\"')}"]`,
        `[Site "OpenReps Course Studio"]`,
        `[White "${course.color === 'w' ? 'Repertoire' : 'Opponent'}"]`,
        `[Black "${course.color === 'b' ? 'Repertoire' : 'Opponent'}"]`,
      ];
      if (line.fen && line.fen !== START_FEN) {
        headers.push(`[SetUp "1"]`, `[FEN "${line.fen}"]`);
      }
      return `${headers.join('\n')}\n\n${tokens.join(' ')} *`;
    })
    .join('\n\n');
}

export function renderCourseCreator(containerEl, route) {
  ensureStyles();
  let destroyed = false;
  let evalSeq = 0;

  // Check edit mode (#/course-creator/edit/:id)
  const isEditRoute = route?.segments?.[1] === 'edit' && route?.segments?.[2];
  const existingCourse = isEditRoute ? getCourseBySlug(route.segments[2]) : null;

  let draft = existingCourse
    ? {
        id: existingCourse.id,
        slug: existingCourse.slug,
        title: existingCourse.title,
        description: existingCourse.description || '',
        color: existingCourse.color || 'w',
        style: existingCourse.style || 'Custom Repertoire',
        lines: (existingCourse.lines || []).map((l) => ({
          ...l,
          moves: [...(l.moves || [])],
          notes: { ...(l.notes || {}) },
        })),
      }
    : {
        id: '',
        slug: '',
        title: '',
        description: '',
        color: 'w',
        style: 'Tactical · Custom',
        lines: [],
      };

  // Active board line builder state
  let lineMoves = []; // array of chess.move() objects
  let currentPly = 0; // 0 .. lineMoves.length
  let lineNotes = {}; // { [plyIdx]: string }
  let lineName = '';
  let linePlan = '';
  let lineTier = 'essentials';
  let editingLineId = null;
  let orientation = draft.color;

  // Right workflow tab ('builder' | 'fork' | 'import')
  let activeMode = 'builder';
  let selectedForkId = BUILTIN_COURSES[0]?.id || '';
  let lichessUrlInput = '';
  let rawPgnInput = '';
  let importPreviewLines = []; // extracted lines from PGN/Lichess
  let importBusy = false;

  function getChessAt(ply = currentPly) {
    const g = new Chess();
    const n = Math.max(0, Math.min(ply, lineMoves.length));
    for (let i = 0; i < n; i++) g.move(lineMoves[i].san);
    return g;
  }

  // Render static outer structure once so Chessboard persists cleanly!
  containerEl.innerHTML = `
    <div class="cc-page">
      <a class="page-back" href="#/more">&larr; Back to More</a>
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
        <div>
          <h1 style="margin:0;font-size:23px;font-weight:900;letter-spacing:-0.02em;">
             ${existingCourse ? `Edit Course: ${escapeHtml(existingCourse.title)}` : 'Make a course'}
          </h1>
          <div style="font-size:13px;color:var(--ink-muted);margin-top:2px;">
            Play moves on the board to build your own set to learn.
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${existingCourse ? `<button class="cc-btn sm" id="cc-new-blank">+ Start a new course</button>` : ''}
          <button class="cc-btn emerald" id="cc-top-save">Save and start learning →</button>
        </div>
      </div>

      <div class="cc-grid">
        <!-- Left Column: Eval Bar + Board + Breadcrumbs -->
        <div class="cc-board-col">
          <div class="cc-stage">
            <div class="cc-eval-wrap" id="cc-eval-bar">
              <div class="cc-eval-label top" id="cc-eval-top"></div>
              <div class="cc-eval-fill" id="cc-eval-fill" style="height:50%;"></div>
              <div class="cc-eval-label bot" id="cc-eval-bot">0.0</div>
            </div>
            <div class="cc-board-box" id="cc-board-mount"></div>
          </div>

          <div class="cc-breadcrumbs" id="cc-breadcrumbs"></div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:8px 10px;background:var(--bg-surface);border:1px solid rgba(var(--ink-rgb), 0.08);border-radius:10px;">
            <div style="display:flex;gap:6px;">
              <button class="cc-btn sm" id="cc-undo">↩ Undo</button>
              <button class="cc-btn sm" id="cc-reset">↺ Reset</button>
              <button class="cc-btn sm" id="cc-flip">⇅ Flip</button>
            </div>
            <span id="cc-branch-hint" style="font-size:11.5px;color:var(--ink-muted);">Click any breadcrumb to branch from that move</span>
          </div>
        </div>

        <!-- Right Column: Metadata + 3 Workflow Tabs -->
        <div style="display:flex;flex-direction:column;gap:14px;">
          <div class="cc-card" id="cc-meta-card"></div>
          <div class="cc-card">
            <div class="cc-tabs">
              <button class="cc-tab active" data-cc-mode="builder">Build moves</button>
              <button class="cc-tab" data-cc-mode="fork">Copy a course</button>
              <button class="cc-tab" data-cc-mode="import">Bring in moves</button>
            </div>
            <div id="cc-mode-body"></div>
          </div>
        </div>
      </div>

      <!-- Bottom:My courses -->
      <div style="margin-top:34px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <h2 style="margin:0;font-size:19px;font-weight:900;">My courses</h2>
          <span style="font-size:12.5px;color:var(--ink-muted);">Saved on this device</span>
        </div>
        <div class="cc-custom-grid" id="cc-custom-list"></div>
      </div>
    </div>
  `;

  const boardMount = containerEl.querySelector('#cc-board-mount');
  const evalBarEl = containerEl.querySelector('#cc-eval-bar');
  const evalFillEl = containerEl.querySelector('#cc-eval-fill');
  const evalTopEl = containerEl.querySelector('#cc-eval-top');
  const evalBotEl = containerEl.querySelector('#cc-eval-bot');
  const breadcrumbsEl = containerEl.querySelector('#cc-breadcrumbs');
  const branchHintEl = containerEl.querySelector('#cc-branch-hint');
  const metaCardEl = containerEl.querySelector('#cc-meta-card');
  const modeBodyEl = containerEl.querySelector('#cc-mode-body');
  const customListEl = containerEl.querySelector('#cc-custom-list');

  const settings = getSettings();
  const board = new Chessboard(boardMount, {
    orientation,
    interactive: true,
    showCoords: settings.coordinates !== false,
    theme: settings.boardTheme || 'default',
    pieceSet: settings.pieceSet || 'lichess',
    onMove(a, b, c) {
      const { from, to, promotion } = parseMoveEvent(a, b, c);
      const g = getChessAt(currentPly);
      const mv = g.move({ from, to, promotion });
      if (!mv) {
        syncBoard();
        return false;
      }
      // If branching from an earlier breadcrumb, start a clean branch!
      if (currentPly < lineMoves.length) {
        lineMoves = lineMoves.slice(0, currentPly);
        const keptNotes = {};
        for (const [k, v] of Object.entries(lineNotes)) {
          if (Number(k) < currentPly) keptNotes[k] = v;
        }
        lineNotes = keptNotes;
        editingLineId = null;
        if (!lineName || lineName.endsWith('(Branch)')) {
          lineName = lineName ? lineName : `Branch ${draft.lines.length + 1}`;
        } else {
          lineName = `${lineName} (Branch)`;
        }
      }
      lineMoves.push(mv);
      currentPly = lineMoves.length;
      playMoveSfx(mv, g);
      onBoardUpdated();
      return true;
    },
  });

  function updateEvalBar(evalCp, mateIn = null) {
    const whitePct = evalToWhitePercent(evalCp, mateIn);
    const label = formatEval(evalCp, mateIn);
    evalBarEl.classList.toggle('flipped', orientation === 'b');
    evalFillEl.style.height = `${whitePct}%`;
    const whiteAdv =
      mateIn !== null && mateIn !== undefined
        ? mateIn === 0
          ? evalCp > 0
          : mateIn > 0
        : evalCp >= 0;
    if (orientation === 'w') {
      evalTopEl.textContent = whiteAdv ? '' : label;
      evalBotEl.textContent = whiteAdv ? label : '';
    } else {
      evalTopEl.textContent = whiteAdv ? label : '';
      evalBotEl.textContent = whiteAdv ? '' : label;
    }
  }

  async function refreshEval() {
    const seq = ++evalSeq;
    try {
      const res = await analyzeFen(getChessAt(currentPly).fen(), { maxDepth: 2, timeLimitMs: 160, multiPv: 1 });
      if (destroyed || seq !== evalSeq) return;
      updateEvalBar(res.evalCp, res.mateIn);
    } catch {
      // ignore
    }
  }

  function syncBoard() {
    const g = getChessAt(currentPly);
    const last = currentPly > 0 ? lineMoves[currentPly - 1] : null;
    board.setOrientation(orientation);
    board.setPosition(g.fen(), {
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSq: getCheckSquare(g),
    });
  }

  function renderBreadcrumbs() {
    const items = [
      `<button class="cc-crumb ${currentPly === 0 ? 'active' : ''}" data-crumb="0">Start</button>`,
    ];
    lineMoves.forEach((mv, idx) => {
      const ply = idx + 1;
      const numPrefix = idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : '';
      const hasNote = !!(lineNotes[idx] && lineNotes[idx].trim());
      items.push(
        `<button class="cc-crumb ${currentPly === ply ? 'active' : ''} ${hasNote ? 'has-note' : ''}" data-crumb="${ply}">${numPrefix}${escapeHtml(mv.san)}</button>`
      );
    });
    breadcrumbsEl.innerHTML = items.join('');
    breadcrumbsEl.querySelectorAll('[data-crumb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentPly = parseInt(btn.dataset.crumb, 10);
        syncBoard();
        renderBreadcrumbs();
        if (activeMode === 'builder') renderModeBody();
        refreshEval();
      });
    });

    if (currentPly < lineMoves.length) {
      branchHintEl.textContent = `Viewing ply ${currentPly} — play a move on the board to branch here!`;
      branchHintEl.style.color = 'var(--accent)';
    } else {
      branchHintEl.textContent = 'Play moves on the board, or click an earlier move to branch';
      branchHintEl.style.color = 'var(--ink-muted)';
    }
  }

  function onBoardUpdated() {
    syncBoard();
    renderBreadcrumbs();
    if (activeMode === 'builder') renderModeBody();
    refreshEval();
  }

  function renderMetaCard() {
    metaCardEl.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr auto;gap:12px;align-items:end;margin-bottom:10px;">
        <div>
          <label class="cc-label">Course Name</label>
          <input class="cc-input" id="cc-meta-title" placeholder="e.g. My Vienna Gambit Weapon" value="${escapeHtml(draft.title)}" />
        </div>
        <div>
          <label class="cc-label">Play As</label>
          <div style="display:flex;gap:6px;">
            <button class="cc-btn sm ${draft.color === 'w' ? 'primary' : ''}" data-side="w"> White</button>
            <button class="cc-btn sm ${draft.color === 'b' ? 'primary' : ''}" data-side="b"> Black</button>
          </div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 180px;gap:10px;">
        <div>
          <label class="cc-label">Description</label>
          <input class="cc-input" id="cc-meta-desc" placeholder="What does this repertoire teach?" value="${escapeHtml(draft.description)}" />
        </div>
        <div>
          <label class="cc-label">Style Tag</label>
          <input class="cc-input" id="cc-meta-style" placeholder="Sharp · Gambit" value="${escapeHtml(draft.style)}" />
        </div>
      </div>
    `;

    metaCardEl.querySelector('#cc-meta-title')?.addEventListener('input', (e) => { draft.title = e.target.value; });
    metaCardEl.querySelector('#cc-meta-desc')?.addEventListener('input', (e) => { draft.description = e.target.value; });
    metaCardEl.querySelector('#cc-meta-style')?.addEventListener('input', (e) => { draft.style = e.target.value; });
    metaCardEl.querySelectorAll('[data-side]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.color = btn.dataset.side;
        orientation = draft.color;
        syncBoard();
        renderMetaCard();
        refreshEval();
      });
    });
  }

  function saveCurrentLineToDraft() {
    if (!lineMoves.length) {
      showToast('Play at least 1 move on the board before saving a line.', 'error');
      return;
    }
    const cleanNotes = {};
    for (const [k, v] of Object.entries(lineNotes)) {
      if (v && v.trim() && Number(k) < lineMoves.length) cleanNotes[k] = v.trim();
    }
    const lineObj = {
      id: editingLineId || `cl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: lineName.trim() || `Line ${draft.lines.length + 1}: ${lineMoves.slice(0, 4).map((m) => m.san).join(' ')}`,
      tier: lineTier,
      moves: lineMoves.map((m) => m.san),
      notes: cleanNotes,
      plan: linePlan.trim() || 'Follow active piece development and central control.',
    };

    if (editingLineId) {
      const idx = draft.lines.findIndex((l) => l.id === editingLineId);
      if (idx >= 0) draft.lines[idx] = lineObj;
      else draft.lines.push(lineObj);
      showToast(`Updated "${lineObj.name}"`, 'success');
    } else {
      draft.lines.push(lineObj);
      showToast(`Added "${lineObj.name}" (${lineObj.moves.length} plies)`, 'success');
    }
    editingLineId = lineObj.id;
    Sound.correct();
    renderModeBody();
  }

  function loadLineIntoBuilder(line) {
    const g = new Chess();
    lineMoves = [];
    for (const s of line.moves || []) {
      const mv = g.move(s);
      if (!mv) break;
      lineMoves.push(mv);
    }
    currentPly = lineMoves.length;
    lineNotes = { ...(line.notes || {}) };
    lineName = line.name || '';
    linePlan = line.plan || '';
    lineTier = line.tier || 'essentials';
    editingLineId = line.id;
    onBoardUpdated();
  }

  function startFreshLine() {
    lineMoves = [];
    currentPly = 0;
    lineNotes = {};
    lineName = '';
    linePlan = '';
    lineTier = 'essentials';
    editingLineId = null;
    onBoardUpdated();
  }

  function saveAndTrainCourse() {
    if (!draft.title.trim()) {
      showToast('Please give your course a name first.', 'error');
      metaCardEl.querySelector('#cc-meta-title')?.focus();
      return;
    }
    if (!draft.lines.length) {
      // Auto-save current moves on board if user forgot to click "+ Save Line to Course"
      if (lineMoves.length) {
        saveCurrentLineToDraft();
      } else {
        showToast('Add at least one line (build on board, fork a course, or import PGN).', 'error');
        return;
      }
    }

    const id = draft.id || `custom-${slugify(draft.title)}-${Date.now().toString(36)}`;
    const slug = draft.slug || id;
    const course = {
      id,
      slug,
      title: draft.title.trim(),
      color: draft.color,
      author: getState().profile.name || 'You',
      badge: 'Custom',
      style: draft.style.trim() || 'Custom Repertoire',
      level: 'Custom',
      isCustom: true,
      sharedPrefix: [],
      previewMoves: draft.lines[0]?.moves?.slice(0, 8) || [],
      description: draft.description.trim() || `Custom ${draft.color === 'w' ? 'White' : 'Black'} repertoire with ${draft.lines.length} trainable lines.`,
      middlegamePlans: draft.lines
        .map((l) => l.plan)
        .filter(Boolean)
        .slice(0, 3),
      lines: draft.lines,
    };

    saveCustomCourse(course);
    draft.id = course.id;
    draft.slug = course.slug;
    Sound.complete();
    showToast(`Saved "${course.title}" (${course.lines.length} lines)!`, 'success');
    navigate(`/opening/${course.slug}`);
  }

  function renderBuilderMode() {
    const activeNoteIdx = currentPly > 0 ? currentPly - 1 : -1;
    const activeMoveLabel =
      activeNoteIdx >= 0
        ? `${Math.floor(activeNoteIdx / 2) + 1}${activeNoteIdx % 2 === 0 ? '.' : '...'} ${lineMoves[activeNoteIdx].san}`
        : 'Starting Position (make a move first)';
    const currentNoteVal = activeNoteIdx >= 0 ? (lineNotes[activeNoteIdx] || '') : '';

    modeBodyEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:grid;grid-template-columns:1fr 130px;gap:10px;">
          <div>
            <label class="cc-label">Line Name</label>
            <input class="cc-input" id="cc-line-name" placeholder="e.g. Mainline with c3 & d4" value="${escapeHtml(lineName)}" />
          </div>
          <div>
            <label class="cc-label">Depth Tier</label>
            <select class="cc-select" id="cc-line-tier">
              <option value="essentials" ${lineTier === 'essentials' ? 'selected' : ''}>Essentials</option>
              <option value="advanced" ${lineTier === 'advanced' ? 'selected' : ''}>Advanced</option>
              <option value="full" ${lineTier === 'full' ? 'selected' : ''}>Full</option>
            </select>
          </div>
        </div>

        <div>
          <label class="cc-label">Coach Note for <span style="color:var(--accent);">${escapeHtml(activeMoveLabel)}</span></label>
          <textarea class="cc-textarea" id="cc-move-note" placeholder="Explain WHY this move is strong (shown during Learn Mode)…" ${activeNoteIdx < 0 ? 'disabled' : ''}>${escapeHtml(currentNoteVal)}</textarea>
        </div>

        <div>
          <label class="cc-label">Middlegame Plan</label>
          <input class="cc-input" id="cc-line-plan" placeholder="Key strategic goal after this line ends…" value="${escapeHtml(linePlan)}" />
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="cc-btn primary" id="cc-save-line">
            ${editingLineId ? '✓ Update Line in Course' : '+ Save Line to Course'}
          </button>
          <button class="cc-btn" id="cc-fresh-line">+ New Blank Line</button>
        </div>

        <div style="border-top:1px solid rgba(var(--ink-rgb), 0.08);padding-top:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <span class="cc-label" style="margin:0;">Lines in Course (${draft.lines.length})</span>
            <button class="cc-btn emerald sm" id="cc-bottom-save">Save and start learning →</button>
          </div>

          ${
            draft.lines.length
              ? `<div class="cc-lines-list">
                  ${draft.lines
                    .map((l) => {
                      const noteCount = Object.keys(l.notes || {}).length;
                      const preview = (l.moves || []).slice(0, 8).join(' ');
                      return `
                        <div class="cc-line-row ${editingLineId === l.id ? 'editing' : ''}">
                          <div style="min-width:0;flex:1;">
                            <div style="font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(l.name)}</div>
                            <div class="cc-mono" style="font-size:11.5px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                              ${escapeHtml(preview)}${l.moves.length > 8 ? ' …' : ''} · ${l.moves.length}p${noteCount ? ` · ${noteCount} notes` : ''}
                            </div>
                          </div>
                          <div style="display:flex;gap:5px;flex-shrink:0;">
                            <button class="cc-btn sm" data-edit-line="${escapeHtml(l.id)}">Edit</button>
                            <button class="cc-btn danger sm" data-del-line="${escapeHtml(l.id)}">✕</button>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
              : `<div style="font-size:12.5px;color:var(--ink-faint);padding:12px;text-align:center;background:var(--paper-raised);border-radius:9px;">
                   No lines added yet. Play moves on the board and click "+ Save Line to Course", or switch to Fork / Import!
                 </div>`
          }
        </div>
      </div>
    `;

    modeBodyEl.querySelector('#cc-line-name')?.addEventListener('input', (e) => { lineName = e.target.value; });
    modeBodyEl.querySelector('#cc-line-tier')?.addEventListener('change', (e) => { lineTier = e.target.value; });
    modeBodyEl.querySelector('#cc-line-plan')?.addEventListener('input', (e) => { linePlan = e.target.value; });
    modeBodyEl.querySelector('#cc-move-note')?.addEventListener('input', (e) => {
      if (activeNoteIdx >= 0) {
        lineNotes[activeNoteIdx] = e.target.value;
        renderBreadcrumbs();
      }
    });

    modeBodyEl.querySelector('#cc-save-line')?.addEventListener('click', saveCurrentLineToDraft);
    modeBodyEl.querySelector('#cc-fresh-line')?.addEventListener('click', startFreshLine);
    modeBodyEl.querySelector('#cc-bottom-save')?.addEventListener('click', saveAndTrainCourse);

    modeBodyEl.querySelectorAll('[data-edit-line]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const line = draft.lines.find((l) => l.id === btn.dataset.editLine);
        if (line) loadLineIntoBuilder(line);
      });
    });

    modeBodyEl.querySelectorAll('[data-del-line]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.lines = draft.lines.filter((l) => l.id !== btn.dataset.delLine);
        if (editingLineId === btn.dataset.delLine) editingLineId = null;
        renderModeBody();
      });
    });
  }

  function renderForkMode() {
    const selected = BUILTIN_COURSES.find((c) => c.id === selectedForkId) || BUILTIN_COURSES[0];
    modeBodyEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <p style="margin:0;font-size:13px;color:var(--ink-muted);line-height:1.5;">
          Clone any of OpenReps’ 14 built-in courses — including every line, variation, coach note, and middlegame plan — so you can customize, trim, or expand it into your personal repertoire!
        </p>

        <div>
          <label class="cc-label">Select Built-in Course to Fork</label>
          <select class="cc-select" id="cc-fork-select">
            ${BUILTIN_COURSES.map(
              (c) => `<option value="${escapeHtml(c.id)}" ${c.id === selected.id ? 'selected' : ''}>${c.color === 'w' ? '' : ''} ${escapeHtml(c.title)} (${c.lines.length} lines · ${escapeHtml(c.style)})</option>`
            ).join('')}
          </select>
        </div>

        ${
          selected
            ? `<div style="background:var(--paper-raised);border:1px solid rgba(var(--ink-rgb), 0.08);border-radius:10px;padding:12px;">
                 <div style="font-size:14.5px;font-weight:900;">${escapeHtml(selected.title)}</div>
                 <div style="font-size:12.5px;color:var(--ink-muted);margin:4px 0 8px;">${escapeHtml(selected.description)}</div>
                 <div style="font-size:12px;color:var(--accent);font-weight:700;">
                   Includes ${selected.lines.length} annotated lines: ${selected.lines.slice(0, 4).map((l) => escapeHtml(l.name)).join(' · ')}…
                 </div>
               </div>`
            : ''
        }

        <button class="cc-btn primary" id="cc-fork-apply"> Fork All ${selected?.lines.length || 0} Lines into Studio</button>
      </div>
    `;

    modeBodyEl.querySelector('#cc-fork-select')?.addEventListener('change', (e) => {
      selectedForkId = e.target.value;
      renderForkMode();
    });

    modeBodyEl.querySelector('#cc-fork-apply')?.addEventListener('click', () => {
      if (!selected) return;
      draft.title = draft.title || `${selected.title} (My Fork)`;
      draft.description = draft.description || selected.description;
      draft.color = selected.color;
      draft.style = selected.style;
      orientation = draft.color;
      const cloned = selected.lines.map((l, idx) => ({
        ...l,
        id: `fork-${Date.now()}-${idx}`,
        moves: [...l.moves],
        notes: { ...(l.notes || {}) },
      }));
      draft.lines = [...draft.lines, ...cloned];
      activeMode = 'builder';
      syncModeTabs();
      renderMetaCard();
      syncBoard();
      renderModeBody();
      if (cloned[0]) loadLineIntoBuilder(cloned[0]);
      showToast(`Forked ${cloned.length} lines from ${selected.title}!`, 'success');
    });
  }

  function parseRawPgnIntoPreview(text) {
    const parsed = parsePgnGames(text);
    const extracted = [];
    for (const game of parsed) {
      for (const l of game.lines || []) {
        extracted.push({
          id: `imp-${Date.now()}-${extracted.length}`,
          name: l.name || game.headers?.ChapterName || game.headers?.Event || `Imported Line ${extracted.length + 1}`,
          tier: 'essentials',
          fen: l.fen,
          moves: l.moves,
          notes: l.notes || {},
          plan: l.notes?.[l.moves.length - 1] || 'Imported variation.',
        });
      }
    }
    importPreviewLines = extracted;
    if (!extracted.length) {
      showToast('No valid chess lines found in that PGN.', 'error');
    } else {
      showToast(`Parsed ${extracted.length} trainable ${extracted.length === 1 ? 'line' : 'lines'} with comments!`, 'success');
    }
    renderImportMode();
  }

  function renderImportMode() {
    modeBodyEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <!-- Lichess Study Fetch -->
        <div>
          <label class="cc-label">Public Lichess Study URL or 8-Char ID</label>
          <div style="display:flex;gap:8px;">
            <input class="cc-input" id="cc-lichess-url" placeholder="https://lichess.org/study/AbCd1234" value="${escapeHtml(lichessUrlInput)}" />
            <button class="cc-btn primary" id="cc-fetch-study" ${importBusy ? 'disabled' : ''}>
              ${importBusy ? 'Fetching…' : 'Fetch Study'}
            </button>
          </div>
        </div>

        <!-- .pgn Drag & Drop / File Upload -->
        <div class="cc-dropzone" id="cc-dropzone">
           Drop a <strong>.pgn</strong> file here, or click to upload (supports multi-chapter & nested variations!)
          <input type="file" id="cc-file-input" accept=".pgn,.txt" style="display:none;" />
        </div>

        <!-- Raw PGN Paste -->
        <div>
          <label class="cc-label">Or Paste Raw PGN (Variations & {Comments} Auto-Extracted)</label>
          <textarea class="cc-textarea cc-mono" id="cc-raw-pgn" style="min-height:110px;font-size:12px;" placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 {Aim at f7!} Bc5 (3... Nf6 4. Ng5 {Fried Liver!}) 4. c3 Nf6 5. d4">${escapeHtml(rawPgnInput)}</textarea>
          <div style="display:flex;justify-content:flex-end;margin-top:8px;">
            <button class="cc-btn" id="cc-parse-pgn">Parse & Preview Lines</button>
          </div>
        </div>

        ${
          importPreviewLines.length
            ? `<div style="background:var(--paper-raised);border:1px solid rgba(var(--good-rgb), 0.35);border-radius:10px;padding:12px;">
                 <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
                   <strong style="color:var(--good);font-size:13px;">✓ Extracted ${importPreviewLines.length} Trainable Lines</strong>
                   <button class="cc-btn emerald sm" id="cc-add-imported">+ Add All ${importPreviewLines.length} Lines to Course</button>
                 </div>
                 <div class="cc-lines-list" style="max-height:170px;">
                   ${importPreviewLines
                     .slice(0, 30)
                     .map(
                       (l) => `
                     <div class="cc-line-row">
                       <div style="min-width:0;">
                         <div style="font-size:12.5px;font-weight:800;">${escapeHtml(l.name)}</div>
                         <div class="cc-mono" style="font-size:11px;color:var(--ink-muted);">${escapeHtml(l.moves.slice(0, 10).join(' '))} (${l.moves.length}p · ${Object.keys(l.notes).length} notes)</div>
                       </div>
                     </div>
                   `
                     )
                     .join('')}
                 </div>
               </div>`
            : ''
        }
      </div>
    `;

    const liInput = modeBodyEl.querySelector('#cc-lichess-url');
    liInput?.addEventListener('input', (e) => { lichessUrlInput = e.target.value; });

    modeBodyEl.querySelector('#cc-fetch-study')?.addEventListener('click', async () => {
      if (!lichessUrlInput.trim()) {
        showToast('Enter a public Lichess Study URL or 8-character ID.', 'error');
        return;
      }
      importBusy = true;
      renderImportMode();
      try {
        const pgnText = await fetchLichessStudyPgn(lichessUrlInput);
        if (destroyed) return;
        rawPgnInput = pgnText;
        importBusy = false;
        parseRawPgnIntoPreview(pgnText);
      } catch (err) {
        if (destroyed) return;
        importBusy = false;
        showToast(err.message || 'Could not load Lichess Study.', 'error');
        renderImportMode();
      }
    });

    const pgnArea = modeBodyEl.querySelector('#cc-raw-pgn');
    pgnArea?.addEventListener('input', (e) => { rawPgnInput = e.target.value; });
    modeBodyEl.querySelector('#cc-parse-pgn')?.addEventListener('click', () => {
      parseRawPgnIntoPreview(rawPgnInput);
    });

    const dz = modeBodyEl.querySelector('#cc-dropzone');
    const fi = modeBodyEl.querySelector('#cc-file-input');
    dz?.addEventListener('click', () => fi?.click());
    dz?.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz?.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz?.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        rawPgnInput = txt;
        parseRawPgnIntoPreview(txt);
      });
    });
    fi?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        rawPgnInput = txt;
        parseRawPgnIntoPreview(txt);
      });
    });

    modeBodyEl.querySelector('#cc-add-imported')?.addEventListener('click', () => {
      if (!importPreviewLines.length) return;
      draft.lines = [...draft.lines, ...importPreviewLines];
      if (!draft.title) draft.title = importPreviewLines[0].name.split('(')[0].trim() || 'Imported Repertoire';
      const added = importPreviewLines.length;
      importPreviewLines = [];
      activeMode = 'builder';
      syncModeTabs();
      renderMetaCard();
      renderModeBody();
      if (draft.lines[0]) loadLineIntoBuilder(draft.lines[0]);
      showToast(`Added ${added} imported lines to your course!`, 'success');
    });
  }

  function renderModeBody() {
    if (activeMode === 'builder') renderBuilderMode();
    else if (activeMode === 'fork') renderForkMode();
    else renderImportMode();
  }

  function syncModeTabs() {
    containerEl.querySelectorAll('[data-cc-mode]').forEach((t) => {
      t.classList.toggle('active', t.dataset.ccMode === activeMode);
    });
  }

  function renderCustomCoursesList() {
    const customs = getState().customCourses || [];
    const s = getSettings();
    if (!customs.length) {
      customListEl.innerHTML = `
        <div class="cc-card" style="grid-column:1 / -1;text-align:center;color:var(--ink-muted);padding:24px;">
          You haven’t created any custom courses yet. Build lines above, fork a course, or import a Lichess Study to get started!
        </div>
      `;
      return;
    }

    customListEl.innerHTML = customs
      .map((c) => {
        const fen = buildPreviewFen(c);
        return `
          <div class="cc-custom-card">
            <div class="cc-mini-wrap">
              ${renderMiniBoardHtml(fen, c.color || 'w', s.boardTheme || 'default', s.pieceSet || 'lichess')}
            </div>
            <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">
              <div style="font-size:15px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.title)}</div>
              <div style="font-size:12px;color:var(--ink-muted);">
                ${c.color === 'w' ? ' White' : ' Black'} · ${c.lines?.length || 0} lines · ${escapeHtml(c.style || 'Custom')}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
                <button class="cc-btn emerald sm" data-c-train="${escapeHtml(c.slug)}">▶ Train</button>
                <button class="cc-btn sm" data-c-edit="${escapeHtml(c.id)}">✎ Edit</button>
                <button class="cc-btn sm" data-c-export="${escapeHtml(c.id)}"> .pgn</button>
                <button class="cc-btn danger sm" title="Delete this course. You will be asked to confirm first." data-c-del="${escapeHtml(c.id)}"> Delete</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    customListEl.querySelectorAll('[data-c-train]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/opening/${btn.dataset.cTrain}`));
    });
    customListEl.querySelectorAll('[data-c-edit]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/course-creator/edit/${btn.dataset.cEdit}`));
    });
    customListEl.querySelectorAll('[data-c-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const course = customs.find((c) => c.id === btn.dataset.cExport);
        if (!course) return;
        const pgn = exportCourseToPgn(course);
        const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slugify(course.title)}.pgn`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Exported ${slugify(course.title)}.pgn`, 'success');
      });
    });
    customListEl.querySelectorAll('[data-c-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const course = customs.find((c) => c.id === btn.dataset.cDel);
        if (!course) return;
        openModal(
          `
            <div style="padding:4px;">
              <h3 style="margin:0 0 8px;font-size:18px;font-weight:900;">Delete Custom Course?</h3>
              <p style="margin:0 0 16px;font-size:13.5px;color:var(--ink-muted);">
                Permanently remove <strong>${escapeHtml(course.title)}</strong> and its training progress?
              </p>
              <div style="display:flex;justify-content:flex-end;gap:8px;">
                <button class="cc-btn" id="cc-modal-cancel">Cancel</button>
                <button class="cc-btn danger" id="cc-modal-confirm">Delete Course</button>
              </div>
            </div>
          `,
          (modalEl) => {
            modalEl.querySelector('#cc-modal-cancel')?.addEventListener('click', closeModal);
            modalEl.querySelector('#cc-modal-confirm')?.addEventListener('click', () => {
              deleteCustomCourse(course.id);
              closeModal();
              showToast(`Deleted "${course.title}"`, 'info');
              if (draft.id === course.id) navigate('/course-creator/new');
              else renderCustomCoursesList();
            });
          }
        );
      });
    });
  }

  // Bind persistent shell controls
  containerEl.querySelector('#cc-top-save')?.addEventListener('click', saveAndTrainCourse);
  containerEl.querySelector('#cc-new-blank')?.addEventListener('click', () => navigate('/course-creator/new'));
  containerEl.querySelector('#cc-undo')?.addEventListener('click', () => {
    if (currentPly > 0) {
      if (currentPly === lineMoves.length) lineMoves.pop();
      currentPly--;
      onBoardUpdated();
    }
  });
  containerEl.querySelector('#cc-reset')?.addEventListener('click', () => {
    lineMoves = [];
    currentPly = 0;
    lineNotes = {};
    onBoardUpdated();
  });
  containerEl.querySelector('#cc-flip')?.addEventListener('click', () => {
    orientation = orientation === 'w' ? 'b' : 'w';
    syncBoard();
    refreshEval();
  });
  containerEl.querySelectorAll('[data-cc-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.ccMode;
      syncModeTabs();
      renderModeBody();
    });
  });

  const unsubscribe = subscribe((st) => {
    if (destroyed) return;
    const s = st.settings || {};
    board.setTheme(s.boardTheme || 'default');
    board.setPieceSet(s.pieceSet || 'lichess');
    board.setShowCoords(s.coordinates !== false);
  });

  // Initial mount
  if (draft.lines.length) {
    loadLineIntoBuilder(draft.lines[0]);
  } else {
    syncBoard();
    renderBreadcrumbs();
    refreshEval();
  }
  renderMetaCard();
  renderModeBody();
  renderCustomCoursesList();

  return () => {
    destroyed = true;
    evalSeq++;
    unsubscribe();
    board.destroy();
  };
}
