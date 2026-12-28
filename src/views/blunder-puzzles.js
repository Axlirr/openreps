/**
 * "Blunder puzzles" (Phase 3) — find the best move in positions from
 * your own reviewed games where you played a mistake or blunder.
 *
 * Queue and scheduling live in core/blunder-puzzles.js (FSRS). Opening
 * this page backfills the queue from any reviewed saved games, so older
 * reviews join without a manual step. Grading: clean solve = Good (Easy
 * when fast), solve after a hint or wrong try = Hard, reveal = Again.
 * Token colours only; board follows the user's theme/piece settings.
 */

import { Chess } from '../core/chess.js?v=20261229-prismglass1';
import { Chessboard } from '../components/chessboard.js?v=20261229-prismglass1';
import { getSettings } from '../core/storage.js?v=20261229-prismglass1';
import { Sound } from '../core/sound.js?v=20261229-prismglass1';
import { Rating } from '../core/fsrs.js?v=20261229-prismglass1';
import { savedGamesCounts } from '../core/games-store.js?v=20261229-prismglass1';
import {
  syncBlunderPuzzlesFromGames,
  listBlunderPuzzles,
  dueBlunderPuzzles,
  blunderPuzzleCounts,
  gradeBlunderPuzzle,
} from '../core/blunder-puzzles.js?v=20261229-prismglass1';

const STYLE_ID = 'or-view-blunder-css';
const SESSION_CAP = 20;
const PIECE_NAMES = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .bp-page { max-width: 760px; margin: 0 auto; padding: 24px 18px 72px; color: var(--fg); }
    .bp-back { display: inline-flex; align-items: center; min-height: 48px; font-weight: 800;
      color: var(--accent); text-decoration: none; }
    .bp-title { font-size: clamp(1.9rem, 4.5vw, 2.6rem); margin: 0 0 6px; color: var(--fg); }
    .bp-sub { font-size: 1.05rem; color: var(--fg-muted); margin: 0 0 20px; line-height: 1.5; }
    .bp-card { background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 20px; margin-bottom: 18px; }
    .bp-card h2 { margin: 0 0 4px; font-size: 1.25rem; color: var(--fg); }
    .bp-card p { color: var(--fg-muted); line-height: 1.55; margin: 0 0 6px; }
    .bp-page :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

    .bp-progress { font-weight: 900; color: var(--fg); margin: 0 0 6px; }
    .bp-context { color: var(--fg-muted); line-height: 1.55; margin: 0 0 14px; }
    .bp-context strong { color: var(--fg); }
    .bp-board-wrap { max-width: min(560px, 100%); margin: 0 auto; }
    .bp-feedback { min-height: 52px; display: flex; align-items: center;
      font-weight: 800; color: var(--fg); line-height: 1.5; margin: 14px 0 0; }
    .bp-feedback:empty { display: none; }
    .bp-feedback-good { color: var(--good); }
    .bp-feedback-bad { color: var(--bad); }
    .bp-pv { color: var(--fg-muted); line-height: 1.55; margin: 6px 0 0; overflow-wrap: anywhere; }
    .bp-pv:empty { display: none; }

    .bp-btn { min-height: 52px; padding: 10px 18px; font: inherit; font-weight: 800; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      background: var(--surface-2); color: var(--fg); text-decoration: none;
      border: 2px solid var(--border-strong); border-radius: var(--radius-md);
      box-sizing: border-box; text-align: center; }
    .bp-btn:hover:not(:disabled) { background: var(--surface-3); color: var(--fg); }
    .bp-btn:disabled { color: var(--fg-muted); cursor: not-allowed; }
    .bp-btn-primary { background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); }
    .bp-btn-primary:hover:not(:disabled) { background: var(--accent-strong-hover); color: var(--on-accent); }
    .bp-btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .bp-btn-row .bp-btn { flex: 1 1 150px; }
    .bp-btn-big { width: 100%; min-height: 60px; font-size: 1.08rem; }
    @media (max-width: 560px) { .bp-card { padding: 16px; } }
    :root[data-reduce-motion="true"] .bp-page * { transition: none !important; animation: none !important; }
  `;
  document.head.appendChild(style);
}

export function renderBlunderPuzzles(containerEl) {
  ensureStyles();
  let destroyed = false;
  let board = null;
  let chess = null;
  let queue = [];
  let index = 0;
  let solvedCount = 0;
  let attemptedCount = 0;
  let wrongTries = 0;
  let hintUsed = false;
  let finished = false; // current puzzle graded
  let puzzleStartedAt = 0;
  let practiceMode = false;

  // Backfill from reviewed games (also covers reviews saved before
  // Phase 3 existed). Best-effort: the page still renders without it.
  try { syncBlunderPuzzlesFromGames(); } catch { /* ignore */ }

  const header = `
    <a class="bp-back" href="#/more">‹ More</a>
    <h1 class="bp-title">Blunder puzzles</h1>
    <p class="bp-sub">Positions from your own games where you played a mistake
      or blunder. Find the best move this time.</p>`;

  function destroyBoard() {
    if (board) {
      try { board.destroy(); } catch { /* ignore */ }
      board = null;
    }
  }

  function renderEmpty() {
    destroyBoard();
    let counts = { total: 0, reviewed: 0 };
    try { counts = savedGamesCounts() || counts; } catch { /* ignore */ }
    const puzzleCounts = blunderPuzzleCounts();
    if (!puzzleCounts.total) {
      containerEl.innerHTML = `<div class="bp-page">${header}
        <section class="bp-card">
          <h2>${counts.reviewed ? 'No blunders found yet' : 'Review some games first'}</h2>
          <p>${counts.reviewed
            ? 'Your reviewed games had no mistakes or blunders to drill. Clean chess — review more games and any slips will land here.'
            : 'Import your games and review them. Every mistake and blunder you played becomes a puzzle here, scheduled so you see it again before you forget.'}</p>
          <div class="bp-btn-row">
            <a class="bp-btn bp-btn-primary" href="#/games">${counts.total ? 'Review my games' : 'Import my games'}</a>
          </div>
        </section>
      </div>`;
      return;
    }
    // Puzzles exist but none due.
    containerEl.innerHTML = `<div class="bp-page">${header}
      <section class="bp-card">
        <h2>All caught up</h2>
        <p>${puzzleCounts.total} puzzle${puzzleCounts.total === 1 ? '' : 's'} in your queue,
          none due right now.${puzzleCounts.nextDue
            ? ` The next one is due ${escapeHtml(fmtDate(puzzleCounts.nextDue))}.`
            : ''}</p>
        <div class="bp-btn-row">
          <button type="button" class="bp-btn bp-btn-primary" id="bp-practice">Practice anyway</button>
          <a class="bp-btn" href="#/report">See my games report</a>
        </div>
      </section>
    </div>`;
    containerEl.querySelector('#bp-practice')?.addEventListener('click', () => {
      practiceMode = true;
      startSession(listBlunderPuzzles().slice(0, SESSION_CAP));
    });
  }

  function startSession(puzzles) {
    queue = puzzles;
    index = 0;
    solvedCount = 0;
    attemptedCount = 0;
    if (!queue.length) {
      renderEmpty();
      return;
    }
    renderPuzzle();
  }

  function renderSummary() {
    destroyBoard();
    const counts = blunderPuzzleCounts();
    containerEl.innerHTML = `<div class="bp-page">${header}
      <section class="bp-card">
        <h2>Session done</h2>
        <p>You solved ${solvedCount} of ${attemptedCount} puzzle${attemptedCount === 1 ? '' : 's'}.
          ${counts.due
            ? `${counts.due} more ${counts.due === 1 ? 'is' : 'are'} due now.`
            : counts.nextDue
              ? `Next puzzle due ${escapeHtml(fmtDate(counts.nextDue))}.`
              : ''}</p>
        <div class="bp-btn-row">
          ${counts.due ? '<button type="button" class="bp-btn bp-btn-primary" id="bp-more">Keep going</button>' : ''}
          <a class="bp-btn${counts.due ? '' : ' bp-btn-primary'}" href="#/report">See my games report</a>
          <a class="bp-btn" href="#/more">Back to More</a>
        </div>
      </section>
    </div>`;
    containerEl.querySelector('#bp-more')?.addEventListener('click', () => {
      practiceMode = false;
      startSession(dueBlunderPuzzles().slice(0, SESSION_CAP));
    });
    try { Sound.complete(); } catch { /* ignore */ }
  }

  function currentPuzzle() {
    return queue[index] || null;
  }

  function contextLine(puzzle) {
    const colour = puzzle.userColor === 'w' ? 'White' : 'Black';
    const opening = puzzle.openingName
      ? ` · ${escapeHtml(puzzle.openingName)}${puzzle.openingEco ? ` (${escapeHtml(puzzle.openingEco)})` : ''}`
      : '';
    const date = puzzle.gameDateTs ? ` · ${escapeHtml(fmtDate(puzzle.gameDateTs))}` : '';
    const cost = puzzle.cpl >= 50
      ? ` It cost about ${(puzzle.cpl / 100).toFixed(1)} pawns of advantage.`
      : '';
    return `Move ${puzzle.moveNumber} as ${colour} vs <strong>${escapeHtml(puzzle.opponent)}</strong>${opening}${date}.<br>
      In the game you played <strong>${escapeHtml(puzzle.playedSan)}</strong> — a ${puzzle.grade}.${cost}`;
  }

  function renderPuzzle() {
    const puzzle = currentPuzzle();
    if (!puzzle) {
      renderSummary();
      return;
    }
    destroyBoard();
    chess = new Chess(puzzle.fen);
    wrongTries = 0;
    hintUsed = false;
    finished = false;
    puzzleStartedAt = Date.now();

    containerEl.innerHTML = `<div class="bp-page">${header}
      <p class="bp-progress">Puzzle ${index + 1} of ${queue.length}${practiceMode ? ' · practice' : ''} · ${solvedCount} solved</p>
      <p class="bp-context">${contextLine(puzzle)}</p>
      <div class="bp-board-wrap"><div id="bp-board"></div></div>
      <p class="bp-feedback" id="bp-feedback" role="status" aria-live="polite">
        Find the best move for ${puzzle.userColor === 'w' ? 'White' : 'Black'}.</p>
      <p class="bp-pv" id="bp-pv"></p>
      <div class="bp-btn-row" id="bp-actions">
        <button type="button" class="bp-btn" id="bp-hint">Hint</button>
        <button type="button" class="bp-btn" id="bp-reveal">Show best move</button>
      </div>
    </div>`;

    const settings = getSettings();
    board = new Chessboard(containerEl.querySelector('#bp-board'), {
      orientation: puzzle.userColor,
      interactive: true,
      showCoords: settings.coordinates !== false,
      theme: settings.boardTheme || 'default',
      pieceSet: settings.pieceSet || 'lichess',
      getLegalMoves: (sq) => (chess && !finished
        ? chess.moves({ square: sq, verbose: true })
        : []),
      onMove: (from, to, promotion) => handleMove(from, to, promotion),
    });
    board.setState({
      fen: puzzle.fen,
      orientation: puzzle.userColor,
      interactive: true,
      arrows: [],
      highlights: {},
    });

    containerEl.querySelector('#bp-hint')?.addEventListener('click', showHint);
    containerEl.querySelector('#bp-reveal')?.addEventListener('click', reveal);
  }

  function setFeedback(text, kind = '') {
    const el = containerEl.querySelector('#bp-feedback');
    if (!el) return;
    el.textContent = text;
    el.className = `bp-feedback${kind ? ` bp-feedback-${kind}` : ''}`;
  }

  function showPv(puzzle) {
    const el = containerEl.querySelector('#bp-pv');
    if (!el) return;
    const pv = puzzle.bestPv?.length ? puzzle.bestPv.join(' ') : puzzle.bestSan;
    el.textContent = pv ? `Best line: ${pv}` : '';
  }

  function finishPuzzle({ solved, rating, message }) {
    const puzzle = currentPuzzle();
    if (!puzzle || finished) return;
    finished = true;
    attemptedCount += 1;
    if (solved) solvedCount += 1;
    try {
      gradeBlunderPuzzle(puzzle.id, rating, { solved });
    } catch { /* scheduling is best-effort; session continues */ }
    setFeedback(message, solved ? 'good' : 'bad');
    showPv(puzzle);
    const from = puzzle.bestUci.slice(0, 2);
    const to = puzzle.bestUci.slice(2, 4);
    board?.setState({
      fen: puzzle.fen,
      orientation: puzzle.userColor,
      interactive: false,
      arrows: [{ from, to, color: 'emerald' }],
      highlights: { [from]: 'correct', [to]: 'correct' },
    });
    const actions = containerEl.querySelector('#bp-actions');
    if (actions) {
      const last = index + 1 >= queue.length;
      actions.innerHTML = `
        <button type="button" class="bp-btn bp-btn-primary bp-btn-big" id="bp-next">
          ${last ? 'See session summary' : 'Next puzzle'}</button>`;
      actions.querySelector('#bp-next')?.addEventListener('click', () => {
        index += 1;
        if (index >= queue.length) renderSummary();
        else renderPuzzle();
      });
      actions.querySelector('#bp-next')?.focus();
    }
  }

  function handleMove(from, to, promotion) {
    const puzzle = currentPuzzle();
    if (!puzzle || finished || destroyed) return false;
    const probe = new Chess(puzzle.fen);
    const mv = probe.move({ from, to, promotion: promotion || undefined });
    if (!mv) return false;

    if (mv.uci === puzzle.bestUci || mv.san.replace(/[+#]+$/, '') === puzzle.bestSan.replace(/[+#]+$/, '')) {
      try { Sound.correct(); } catch { /* ignore */ }
      const elapsedMs = Date.now() - puzzleStartedAt;
      const rating = wrongTries || hintUsed
        ? Rating.Hard
        : elapsedMs < 10000
          ? Rating.Easy
          : Rating.Good;
      finishPuzzle({
        solved: true,
        rating,
        message: wrongTries || hintUsed
          ? `Yes — ${puzzle.bestSan} was the move. It will come back soon so it sticks.`
          : `Exactly. ${puzzle.bestSan} — much better than ${puzzle.playedSan}.`,
      });
      return true;
    }

    wrongTries += 1;
    try { Sound.wrong(); } catch { /* ignore */ }
    board?.setState({
      fen: puzzle.fen,
      orientation: puzzle.userColor,
      interactive: true,
      highlights: { [to]: 'wrong' },
    });
    setFeedback(
      mv.san.replace(/[+#]+$/, '') === puzzle.playedSan.replace(/[+#]+$/, '')
        ? `That is ${puzzle.playedSan} again — the move from the game. Look for something better.`
        : `${mv.san} is not it. ${wrongTries >= 2 ? 'Try the Hint button.' : 'Look again — what did the position need?'}`,
      'bad'
    );
    return false;
  }

  function showHint() {
    const puzzle = currentPuzzle();
    if (!puzzle || finished) return;
    hintUsed = true;
    const from = puzzle.bestUci.slice(0, 2);
    const piece = chess?.get(from);
    const name = piece ? PIECE_NAMES[piece.type] || 'piece' : 'piece';
    board?.setState({
      fen: puzzle.fen,
      orientation: puzzle.userColor,
      interactive: true,
      highlights: { [from]: 'hint' },
    });
    setFeedback(`Hint: the best move starts with your ${name} on ${from}.`);
  }

  function reveal() {
    const puzzle = currentPuzzle();
    if (!puzzle || finished) return;
    finishPuzzle({
      solved: false,
      rating: Rating.Again,
      message: `The best move was ${puzzle.bestSan}. You will see this position again soon.`,
    });
  }

  const due = dueBlunderPuzzles();
  if (due.length) startSession(due.slice(0, SESSION_CAP));
  else renderEmpty();

  return function cleanup() {
    destroyed = true;
    destroyBoard();
  };
}
