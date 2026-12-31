/**
 * Cavalier Endgame Arena
 * 30 Stockfish-19-verified theoretical endgames (600–2050 Elo) across 5 categories,
 * with calibrated Stockfish 19 sparring, live move-quality coaching, key-square concept highlights,
 * takeback, clean-solve badges, and category progress tracking.
 */

import { Chess, idxToSq } from '../core/chess.js';
import { ENDGAMES, ENDGAME_CATEGORIES } from '../data/endgames.js';
import { analyzeFen, chooseBotMove } from '../engine/engine-client.js';
import { formatEval, evalToWhitePercent, classifyMove } from '../engine/chess-engine.js';
import { getState, getSettings, recordEndgameResult, subscribe } from '../core/storage.js';
import { Sound } from '../core/sound.js';
import { fireStarConfetti } from '../core/confetti.js';
import { navigate } from '../core/router.js';
import { getMiniPieceIcon } from '../data/pieces.js';
import { Chessboard } from '../components/chessboard.js';
import { showToast } from '../components/modals.js';
import { renderGradeIconSvg } from '../components/match-review-stage.js';

const STYLE_ID = 'or-view-endgames-css';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    :focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
    .eg-page { max-width: 1240px; margin: 0 auto; padding: 20px 20px 64px; color: var(--text-primary); }
    .eg-top-grid { display: grid; grid-template-columns: minmax(0, 560px) minmax(0, 1fr); gap: 22px; align-items: start; }
    @media (max-width: 960px) { .eg-top-grid { grid-template-columns: minmax(0, 1fr); gap: 16px; } }
    @media (max-width: 600px) { .eg-page { padding: 14px 12px 56px; } }

    .eg-board-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
    .eg-stage { display: flex; gap: 10px; align-items: stretch; min-width: 0; }
    .eg-eval-wrap { width: 30px; min-width: 30px; border-radius: 8px; overflow: hidden; background: var(--eval-black); border: 1.5px solid var(--line-strong); position: relative; display: flex; flex-direction: column; justify-content: flex-end; user-select: none; }
    .eg-eval-wrap.flipped { justify-content: flex-start; }
    .eg-eval-fill { width: 100%; background: var(--eval-white); transition: height 200ms ease; }
    .eg-eval-label { position: absolute; left: 0; right: 0; text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 9.5px; font-weight: 900; padding: 3px 1px; z-index: 2; background: var(--eval-white); color: var(--eval-black); }
    .eg-eval-label:empty { display: none; }
    .eg-eval-label.top { top: 0; border-bottom: 1.5px solid var(--eval-black); }
    .eg-eval-label.bot { bottom: 0; border-top: 1.5px solid var(--eval-black); }
    .eg-board-box { flex: 1; min-width: 0; }

    .eg-cap-bar { display: flex; align-items: center; justify-content: space-between; min-height: 30px; padding: 5px 11px; background: color-mix(in srgb, var(--surface) 82%, transparent); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border: 1px solid rgba(var(--ink-rgb), 0.08); border-radius: 10px; font-size: 12px; color: var(--ink-muted); gap: 8px; }
    .eg-cap-pieces { display: flex; align-items: center; gap: 1px; flex-wrap: wrap; }
    .eg-cap-pieces .mini-piece-icon { width: 17px; height: 17px; display: inline-block; }
    .eg-cap-adv { font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 800; color: var(--good); background: rgba(var(--good-rgb), 0.16); padding: 1px 6px; border-radius: 999px; }

    .eg-panel { background: color-mix(in srgb, var(--surface) 84%, transparent); backdrop-filter: blur(20px) saturate(150%); -webkit-backdrop-filter: blur(20px) saturate(150%); border: 1px solid rgba(var(--ink-rgb), 0.09); border-radius: 18px; padding: 18px; display: flex; flex-direction: column; gap: 13px; box-shadow: 0 14px 36px rgba(0,0,0,0.22); min-width: 0; }
    .eg-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid rgba(var(--ink-rgb), 0.08); }
    .eg-elo-pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; font-family: 'JetBrains Mono', monospace; font-size: 12.5px; font-weight: 800; background: rgba(var(--accent-rgb), 0.18); border: 1px solid rgba(var(--accent-rgb), 0.42); color: var(--accent); }
    .eg-solved-pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 800; background: rgba(var(--good-rgb), 0.14); border: 1px solid rgba(var(--good-rgb), 0.35); color: var(--good); }

    .eg-diff-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 7px 10px; border-radius: 11px; background: rgba(var(--ink-rgb), 0.04); border: 1px solid rgba(var(--ink-rgb), 0.07); font-size: 12px; }
    .eg-seg { display: inline-flex; gap: 4px; background: rgba(var(--ink-rgb), 0.06); padding: 3px; border-radius: 9px; }
    .eg-seg-btn { border: none; background: transparent; color: var(--ink-muted); font-family: inherit; font-size: 11.5px; font-weight: 800; padding: 5px 10px; border-radius: 7px; cursor: pointer; touch-action: manipulation; transition: background-color 140ms ease, color 140ms ease; }
    .eg-seg-btn.active { background: var(--accent-strong); color: var(--on-solid); }

    .eg-obj-card { background: var(--paper-raised); border: 1px solid rgba(var(--ink-rgb), 0.08); border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .eg-goal-badge { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
    .eg-goal-badge.win { background: rgba(var(--warn-rgb), 0.12); border: 1px solid rgba(var(--warn-rgb), 0.42); color: var(--warn); }
    .eg-goal-badge.draw { background: rgba(var(--info-rgb), 0.15); border: 1px solid rgba(var(--info-rgb), 0.42); color: var(--info); }
    .eg-principle-tag { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: rgba(var(--ink-rgb), 0.06); color: var(--ink-soft); }

    .eg-coach-strip { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 11px; border: 1px solid rgba(var(--ink-rgb), 0.09); background: rgba(var(--ink-rgb), 0.04); font-size: 12.5px; font-weight: 700; }
    .eg-coach-strip.good { background: rgba(var(--good-rgb), 0.12); border-color: rgba(var(--good-rgb), 0.36); color: var(--good); }
    .eg-coach-strip.warn { background: rgba(var(--warn-rgb), 0.13); border-color: rgba(var(--warn-rgb), 0.4); color: var(--warn); }
    .eg-coach-strip.bad { background: rgba(var(--bad-rgb), 0.14); border-color: rgba(var(--bad-rgb), 0.45); color: var(--bad); }
    .eg-coach-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .eg-coach-icon { width: 22px; height: 22px; flex: 0 0 22px; display: inline-flex; }
    .eg-coach-icon svg { width: 100%; height: 100%; }

    .eg-status { padding: 10px 12px; border-radius: 11px; font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: space-between; gap: 8px; border: 1px solid rgba(var(--ink-rgb), 0.08); background: rgba(var(--ink-rgb), 0.04); }
    .eg-status.win { background: rgba(var(--good-rgb), 0.16); border-color: rgba(var(--good-rgb), 0.45); color: var(--good); }
    .eg-status.loss { background: rgba(var(--bad-rgb), 0.15); border-color: rgba(var(--bad-rgb), 0.45); color: var(--bad); }
    .eg-status.thinking { background: rgba(var(--accent-rgb), 0.14); border-color: rgba(var(--accent-rgb), 0.4); color: var(--accent); }

    .eg-hint-box { padding: 10px 12px; border-radius: 10px; background: rgba(var(--cyan-rgb), 0.1); border: 1px solid rgba(var(--cyan-rgb), 0.35); color: var(--cyan); font-size: 12.5px; line-height: 1.5; }
    .eg-moves { max-height: 98px; overflow-y: auto; padding: 8px 10px; border-radius: 9px; background: var(--paper); border: 1px solid rgba(var(--ink-rgb), 0.07); font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--ink-soft); line-height: 1.7; }

    .eg-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .eg-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 12px; min-height: 40px; border-radius: 10px; border: 1px solid rgba(var(--ink-rgb), 0.11); background: var(--paper-raised); color: var(--ink); font-family: inherit; font-size: 12.5px; font-weight: 800; cursor: pointer; touch-action: manipulation; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease; }
    .eg-btn:hover:not(:disabled) { background: var(--paper-sunk); color: var(--ink); }
    .eg-btn:disabled { opacity: 0.55; color: var(--ink-muted); background: var(--paper-sunk); border-color: var(--border-strong); cursor: not-allowed; }
    .eg-btn.cyan { background: rgba(var(--cyan-rgb), 0.14); border-color: rgba(var(--cyan-rgb), 0.4); color: var(--cyan); }
    .eg-btn.cyan:hover:not(:disabled) { background: rgba(var(--cyan-rgb), 0.24); }
    .eg-btn.amber { background: rgba(var(--warn-rgb), 0.14); border-color: rgba(var(--warn-rgb), 0.42); color: var(--warn); }
    .eg-btn.primary { background: var(--accent-strong); border-color: rgba(var(--accent-rgb), 0.45); color: var(--on-solid); }
    .eg-btn.primary:hover:not(:disabled) { filter: brightness(1.08); }
    .eg-btn.sm { padding: 5px 10px; min-height: 30px; font-size: 11.5px; border-radius: 8px; }

    .eg-library { margin-top: 28px; }
    .eg-cat-tabs { display: flex; flex-wrap: wrap; gap: 7px; margin: 12px 0 14px; }
    .eg-cat-tab { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px; border: 1px solid rgba(var(--ink-rgb), 0.11); background: var(--bg-surface); color: var(--ink-muted); font-family: inherit; font-size: 12.5px; font-weight: 800; cursor: pointer; touch-action: manipulation; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease; }
    .eg-cat-tab:hover { color: var(--ink); border-color: rgba(var(--accent-rgb), 0.4); }
    .eg-cat-tab.active { background: var(--accent-strong); border-color: var(--accent-strong); color: var(--on-solid); }
    .eg-cat-count { font-family: 'JetBrains Mono', monospace; font-size: 11px; opacity: 0.85; }

    .eg-lib-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 12px; }
    .eg-lib-card { text-align: left; width: 100%; font-family: inherit; color: inherit; background: color-mix(in srgb, var(--surface) 82%, transparent); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(var(--ink-rgb), 0.08); border-radius: 14px; padding: 13px 14px; cursor: pointer; touch-action: manipulation; transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease; display: flex; flex-direction: column; gap: 6px; }
    .eg-lib-card:hover { border-color: rgba(var(--accent-rgb), 0.5); background: var(--paper-sunk); transform: translateY(-1px); }
    .eg-lib-card.active { border-color: var(--accent); background: rgba(var(--accent-rgb), 0.12); box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.2); }
    .eg-lib-card.solved { border-color: rgba(var(--good-rgb), 0.35); }
    .eg-star { color: #f59e0b; font-size: 13px; }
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

function renderCapturedHtml(chess, sideColor, label) {
  const mat = chess.getMaterialInfo();
  const captured = sideColor === 'w' ? mat.capturedByWhite : mat.capturedByBlack;
  const victimColor = sideColor === 'w' ? 'b' : 'w';
  const adv = sideColor === 'w' ? mat.balance : -mat.balance;
  const icons = captured.map((t) => getMiniPieceIcon(victimColor, t, getSettings().pieceSet || 'lichess')).join('');
  return `
    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
      <span style="font-weight:800;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(label)}</span>
      <div class="eg-cap-pieces">${icons}</div>
    </div>
    ${adv > 0 ? `<span class="eg-cap-adv">+${adv}</span>` : '<span></span>'}
  `;
}

function formatEndgameMoveList(startFen, moveList) {
  if (!moveList.length) {
    const start = new Chess(startFen);
    const prefix = start.turn === 'b' ? `${start.fullmove}. ...` : `${start.fullmove}.`;
    return `<span style="color:var(--ink-faint);">${prefix} Make your first move on the board.</span>`;
  }
  const start = new Chess(startFen);
  const startIsBlack = start.turn === 'b';
  const startNum = start.fullmove;
  const parts = [];
  for (let i = 0; i < moveList.length; i++) {
    const mv = moveList[i];
    const moveNum = startNum + Math.floor((i + (startIsBlack ? 1 : 0)) / 2);
    if (mv.color === 'w') {
      parts.push(`<span style="color:var(--ink-faint);">${moveNum}.</span> <strong>${escapeHtml(mv.san)}</strong>`);
    } else if (i === 0) {
      parts.push(`<span style="color:var(--ink-faint);">${moveNum}. ...</span> <strong>${escapeHtml(mv.san)}</strong>`);
    } else {
      parts.push(`<strong>${escapeHtml(mv.san)}</strong>`);
    }
  }
  return parts.join(' ');
}

export function renderEndgames(containerEl, route) {
  ensureStyles();
  let destroyed = false;
  let opSeq = 0;
  let botTimer = null;

  const requestedId = route?.params?.get('id');
  const initState = getState();
  let activeIdx = ENDGAMES.findIndex((e) => e.id === requestedId);
  if (activeIdx < 0) {
    activeIdx = ENDGAMES.findIndex((e) => !initState.endgames?.solved?.[e.id]);
    if (activeIdx < 0) activeIdx = 0;
  }

  let activeCategory = 'all';
  let defenseMode = 'calibrated'; // 'calibrated' | 'master'
  let endgame = ENDGAMES[activeIdx];
  let chess = new Chess(endgame.fen);
  let playedMoves = [];
  let playerMoveCount = 0;
  let status = 'playing'; // 'playing' | 'thinking' | 'won' | 'lost'
  let statusMsg = '';
  let lastDelta = null;
  let hintUsed = false;
  let takebackUsed = false;
  let conceptShown = false;
  let hintBannerText = '';
  let lastEvalCp = 0;
  let lastMateIn = null;
  let prevTurnEvalCp = null;
  let prevTurnBestUci = null;
  let lastCoachFeedback = null; // { gradeKey, tone, text, allowTakeback }

  containerEl.innerHTML = `
    <div class="eg-page">
      <div class="page-intro">
        <div class="cr-card-kicker">Endgame Arena &middot; Stockfish 19</div>
        <h1 class="page-intro-title">Endgames</h1>
        <p class="page-intro-line">30 essential endgames from checkmate patterns to Lucena, Philidor, and Vancura — spar live against Stockfish 19.</p>
      </div>
      <div class="eg-top-grid">
        <div class="eg-board-col">
          <div class="eg-cap-bar" id="eg-cap-top"></div>
          <div class="eg-stage">
            <div class="eg-eval-wrap" id="eg-eval-bar">
              <div class="eg-eval-label top" id="eg-eval-top"></div>
              <div class="eg-eval-fill" id="eg-eval-fill" style="height:50%;"></div>
              <div class="eg-eval-label bot" id="eg-eval-bot">0.0</div>
            </div>
            <div class="eg-board-box" id="eg-board-mount"></div>
          </div>
          <div class="eg-cap-bar" id="eg-cap-bot"></div>
        </div>

        <div class="eg-panel" id="eg-panel"></div>
      </div>

      <div class="eg-library">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <h2 style="margin:0;font-size:18px;font-weight:900;">Endgame Curriculum</h2>
          <span style="font-size:12.5px;color:var(--ink-muted);" id="eg-lib-subtitle">${ENDGAMES.length} Stockfish-verified positions</span>
        </div>
        <div class="eg-cat-tabs" id="eg-cat-tabs"></div>
        <div class="eg-lib-grid" id="eg-lib-grid"></div>
      </div>
    </div>
  `;

  const boardMount = containerEl.querySelector('#eg-board-mount');
  const capTopEl = containerEl.querySelector('#eg-cap-top');
  const capBotEl = containerEl.querySelector('#eg-cap-bot');
  const evalBarEl = containerEl.querySelector('#eg-eval-bar');
  const evalFillEl = containerEl.querySelector('#eg-eval-fill');
  const evalTopEl = containerEl.querySelector('#eg-eval-top');
  const evalBotEl = containerEl.querySelector('#eg-eval-bot');
  const panelEl = containerEl.querySelector('#eg-panel');
  const catTabsEl = containerEl.querySelector('#eg-cat-tabs');
  const libGridEl = containerEl.querySelector('#eg-lib-grid');

  const settings = getSettings();
  const board = new Chessboard(boardMount, {
    orientation: endgame.color,
    interactive: true,
    allowPremove: true,
    premoveColor: endgame.color,
    showCoords: settings.coordinates !== false,
    theme: settings.boardTheme || 'default',
    pieceSet: settings.pieceSet || 'lichess',
    onMove(a, b, c) {
      if (status !== 'playing') {
        syncBoard();
        return false;
      }
      if (chess.turn !== endgame.color) {
        syncBoard();
        return false;
      }
      const { from, to, promotion } = parseMoveEvent(a, b, c);
      const mv = chess.move({ from, to, promotion });
      if (!mv) {
        syncBoard();
        return false;
      }
      handlePlayerMove(mv);
      return true;
    },
  });

  function effectiveBotElo() {
    return defenseMode === 'master' ? 2500 : Math.max(700, endgame.elo);
  }

  function updateEvalBar(evalCp, mateIn = null) {
    lastEvalCp = evalCp;
    lastMateIn = mateIn;
    const showBar = getSettings().evalBar !== false;
    evalBarEl.style.display = showBar ? 'flex' : 'none';
    const whitePct = evalToWhitePercent(evalCp, mateIn);
    const label = formatEval(evalCp, mateIn);
    evalBarEl.classList.toggle('flipped', endgame.color === 'b');
    evalFillEl.style.height = `${whitePct}%`;
    const whiteAdv =
      mateIn !== null && mateIn !== undefined
        ? mateIn === 0
          ? evalCp > 0
          : mateIn > 0
        : evalCp >= 0;
    if (endgame.color === 'w') {
      evalTopEl.textContent = whiteAdv ? '' : label;
      evalBotEl.textContent = whiteAdv ? label : '';
    } else {
      evalTopEl.textContent = whiteAdv ? label : '';
      evalBotEl.textContent = whiteAdv ? '' : label;
    }
  }

  function syncBoard() {
    const last = playedMoves.length ? playedMoves[playedMoves.length - 1] : null;
    const canPlay = status === 'playing' && chess.turn === endgame.color;
    board.setAllowPremove(status === 'thinking', endgame.color);
    board.setState({
      orientation: endgame.color,
      fen: chess.fen(),
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSq: getCheckSquare(chess),
      interactive: canPlay,
      announceText: last ? `${last.san}${chess.inCheck() ? ', Check' : ''}` : undefined,
    });
    const oppColor = endgame.color === 'w' ? 'b' : 'w';
    const oppLabel = `Stockfish 19 (${effectiveBotElo()} Elo)`;
    const meLabel = `You (${endgame.color === 'w' ? 'White' : 'Black'})`;
    capTopEl.innerHTML = renderCapturedHtml(chess, oppColor, oppLabel);
    capBotEl.innerHTML = renderCapturedHtml(chess, endgame.color, meLabel);
  }

  function finishEndgame(won, message) {
    status = won ? 'won' : 'lost';
    statusMsg = message;
    board.clearPremove();
    const playerElo = getState().endgames?.elo || 800;
    const targetElo = effectiveBotElo();
    const expected = 1 / (1 + Math.pow(10, (targetElo - playerElo) / 400));
    let delta;
    const clean = won && !hintUsed && !takebackUsed;
    if (won) {
      delta = Math.max(8, Math.round(32 * (1 - expected)));
      if (hintUsed || takebackUsed) delta = Math.max(4, Math.round(delta * 0.6));
      if (defenseMode === 'master') delta += 4;
    } else {
      delta = -Math.max(6, Math.round(24 * expected));
    }
    lastDelta = delta;
    recordEndgameResult(endgame.id, won, delta, { clean });

    if (won) {
      Sound.complete();
      if (getSettings().confetti !== false) fireStarConfetti();
      showToast(`Endgame solved${clean ? ' ★ Clean' : ''}! +${delta} Elo`, 'success');
    } else {
      Sound.wrong();
      showToast(`Endgame failed (${delta} Elo) — click Retry or Takeback!`, 'error');
    }

    syncBoard();
    renderPanel();
    renderLibrary();
  }

  async function refreshEvalAndCheckGoal({ justPromoted = false, movedPlayerSan = '', movedPlayerUci = '' } = {}) {
    const seq = ++opSeq;
    try {
      const res = await analyzeFen(chess.fen(), {
        sfDepth: 14,
        cloudSfDepth: 16,
        timeLimitMs: 360,
        cloudTimeLimitMs: 520,
        multiPv: 1,
        latestOnly: true,
      });
      if (destroyed || seq !== opSeq) return false;
      updateEvalBar(res.evalCp, res.mateIn);

      // Evaluate player's just-played move quality
      if (movedPlayerSan && prevTurnEvalCp !== null) {
        const isBest = prevTurnBestUci && movedPlayerUci && prevTurnBestUci === movedPlayerUci;
        const cls = classifyMove(prevTurnEvalCp, res.evalCp, endgame.color, !!isBest);
        const playerAfter = endgame.color === 'w' ? res.evalCp : -res.evalCp;
        const playerMateAfter = res.mateIn !== null ? (endgame.color === 'w' ? res.mateIn : -res.mateIn) : null;

        const threwWin = endgame.goal === 'win' && (playerMateAfter === null || playerMateAfter <= 0) && playerAfter < 110;
        const threwDraw = endgame.goal === 'draw' && (playerAfter < -175 || (playerMateAfter !== null && playerMateAfter < 0));

        if (threwWin) {
          lastCoachFeedback = {
            gradeKey: 'blunder',
            tone: 'bad',
            text: `${movedPlayerSan} let the win slip (${formatEval(res.evalCp, res.mateIn)}).`,
            allowTakeback: true,
          };
        } else if (threwDraw) {
          lastCoachFeedback = {
            gradeKey: 'blunder',
            tone: 'bad',
            text: `${movedPlayerSan} allowed a winning attack (${formatEval(res.evalCp, res.mateIn)}).`,
            allowTakeback: true,
          };
        } else if (['mistake', 'blunder', 'miss'].includes(cls.key)) {
          lastCoachFeedback = {
            gradeKey: cls.key,
            tone: 'warn',
            text: `${movedPlayerSan} (${cls.label}) — still ${endgame.goal === 'draw' ? 'holding' : 'winning'}, keep tightening!`,
            allowTakeback: true,
          };
        } else if (cls.key === 'inaccuracy') {
          lastCoachFeedback = {
            gradeKey: 'inaccuracy',
            tone: 'warn',
            text: `${movedPlayerSan} — slight inaccuracy, still on track.`,
            allowTakeback: false,
          };
        } else {
          lastCoachFeedback = {
            gradeKey: cls.key === 'best' || cls.key === 'great' ? 'best' : 'good',
            tone: 'good',
            text: `${movedPlayerSan} — ${cls.key === 'best' ? 'Best technique!' : 'Accurate move.'}`,
            allowTakeback: false,
          };
        }
        renderPanel();
      } else if (chess.turn === endgame.color) {
        prevTurnEvalCp = res.evalCp;
        prevTurnBestUci = res.lines?.[0]?.uci || res.bestMove || null;
      }

      if (status !== 'playing' && status !== 'thinking') return false;
      const playerEval = endgame.color === 'w' ? res.evalCp : -res.evalCp;
      const playerMate = res.mateIn !== null ? (endgame.color === 'w' ? res.mateIn : -res.mateIn) : null;

      // Hold Draw goal: 12 solid moves without losing evaluation
      if (endgame.goal === 'draw' && playerMoveCount >= 12 && playerEval >= -120 && (playerMate === null || playerMate >= 0)) {
        finishEndgame(true, `Fortress held! ${playerMoveCount} rock-solid moves without slipping.`);
        return true;
      }

      // Win goal on conversion endgames: promotion with decisive winning material
      if (
        endgame.goal === 'win' &&
        justPromoted &&
        !endgame.pureCheckmate &&
        (playerEval >= 850 || (playerMate !== null && playerMate > 0))
      ) {
        finishEndgame(true, 'Decisive pawn promotion & winning conversion! Checkmate is unstoppable.');
        return true;
      }
    } catch {
      // Ignore transient engine errors
    }
    return false;
  }

  async function handlePlayerMove(mv) {
    board.clearAnnotations();
    conceptShown = false;
    playedMoves.push(mv);
    playerMoveCount++;
    playMoveSfx(mv, chess);
    syncBoard();

    if (chess.isCheckmate()) {
      finishEndgame(true, 'Checkmate! Crisp endgame technique.');
      return;
    }
    if (chess.isDraw()) {
      const drawReason = chess.getDrawReason() || 'Draw';
      if (endgame.goal === 'draw') {
        finishEndgame(true, `${drawReason} — theoretical draw achieved!`);
      } else {
        const reason = chess.isStalemate()
          ? 'Stalemate! Watch out for trapping the enemy king without check.'
          : `${drawReason} — try again to convert the win!`;
        finishEndgame(false, reason);
      }
      return;
    }

    status = 'thinking';
    statusMsg = 'Stockfish 19 is thinking…';
    syncBoard();
    renderPanel();

    const endedByEval = await refreshEvalAndCheckGoal({
      justPromoted: !!mv.promotion,
      movedPlayerSan: mv.san,
      movedPlayerUci: mv.uci || `${mv.from}${mv.to}${mv.promotion || ''}`,
    });
    if (endedByEval || destroyed) return;

    const seq = opSeq;
    botTimer = setTimeout(async () => {
      if (destroyed || seq !== opSeq) return;
      try {
        const botChoice = await chooseBotMove(chess.fen(), effectiveBotElo());
        if (destroyed || seq !== opSeq) return;

        let botMove = null;
        if (botChoice?.uci) botMove = chess.move(botChoice.uci);
        if (!botMove && botChoice?.san) botMove = chess.move(botChoice.san);
        if (!botMove) {
          const fallbackLegal = chess.moves({ verbose: true });
          if (fallbackLegal.length) botMove = chess.move(fallbackLegal[0].san);
        }

        if (botMove) {
          playedMoves.push(botMove);
          playMoveSfx(botMove, chess);
          syncBoard();
        }

        if (chess.isCheckmate()) {
          finishEndgame(false, 'You got checkmated! Click Retry and watch out for counterplay.');
          return;
        }
        if (chess.isDraw()) {
          const drawReason = chess.getDrawReason() || 'Draw';
          if (endgame.goal === 'draw') {
            finishEndgame(true, `${drawReason} secured! Solid defensive technique.`);
          } else {
            finishEndgame(false, `Game ended in a draw (${drawReason}) — retry to convert the win!`);
          }
          return;
        }

        status = 'playing';
        statusMsg = '';
        syncBoard();
        renderPanel();
        await refreshEvalAndCheckGoal();

        const pm = board.consumePremove();
        if (pm && !destroyed && status === 'playing' && chess.turn === endgame.color) {
          const preMv = chess.move({ from: pm.from, to: pm.to, promotion: 'q' });
          if (preMv) handlePlayerMove(preMv);
        }
      } catch {
        if (!destroyed) {
          status = 'playing';
          statusMsg = '';
          syncBoard();
          renderPanel();
        }
      }
    }, 240);
  }

  function handleTakeback() {
    if (!playedMoves.length || status === 'won') return;
    if (botTimer) { clearTimeout(botTimer); botTimer = null; }
    opSeq++;
    takebackUsed = true;
    const pops = chess.turn === endgame.color && playedMoves.length >= 2 ? 2 : 1;
    for (let i = 0; i < pops; i++) {
      const popped = playedMoves.pop();
      chess.undo();
      if (popped && popped.color === endgame.color) {
        playerMoveCount = Math.max(0, playerMoveCount - 1);
      }
    }
    status = 'playing';
    statusMsg = '';
    lastDelta = null;
    lastCoachFeedback = null;
    hintBannerText = '';
    board.clearAnnotations();
    Sound.move();
    syncBoard();
    renderPanel();
    refreshEvalAndCheckGoal();
  }

  function toggleConceptSquares() {
    conceptShown = !conceptShown;
    board.clearAnnotations();
    if (conceptShown && Array.isArray(endgame.keySquares) && endgame.keySquares.length) {
      const hl = {};
      for (const sq of endgame.keySquares) hl[sq] = 'hint';
      board.setHighlights(hl);
      hintBannerText = `<strong>Concept (${escapeHtml(endgame.principle || 'Key Squares')}):</strong> ${escapeHtml(endgame.hintNote)}`;
    } else {
      hintBannerText = '';
    }
    renderPanel();
  }

  async function requestHint() {
    if (status !== 'playing') return;
    hintUsed = true;
    conceptShown = false;
    const seq = ++opSeq;
    try {
      const res = await analyzeFen(chess.fen(), {
        sfDepth: 15,
        cloudSfDepth: 18,
        timeLimitMs: 420,
        cloudTimeLimitMs: 650,
        multiPv: 1,
        latestOnly: true,
      });
      if (destroyed || seq !== opSeq) return;
      const top = res.lines[0];
      if (top?.uci && top.uci.length >= 4) {
        const from = top.uci.slice(0, 2);
        const to = top.uci.slice(2, 4);
        board.clearAnnotations();
        board.setArrows([{ from, to, color: 'cyan' }]);
        board.setHighlights({ [from]: 'hint' });
        hintBannerText = `<strong>Stockfish 19 Hint (${escapeHtml(top.san)}):</strong> ${escapeHtml(endgame.hintNote)}`;
      } else {
        hintBannerText = `<strong>Coach Tip:</strong> ${escapeHtml(endgame.hintNote)}`;
      }
      renderPanel();
    } catch {
      hintBannerText = `<strong>Coach Tip:</strong> ${escapeHtml(endgame.hintNote)}`;
      renderPanel();
    }
  }

  function loadEndgame(idx) {
    if (botTimer) { clearTimeout(botTimer); botTimer = null; }
    opSeq++;
    activeIdx = ((idx % ENDGAMES.length) + ENDGAMES.length) % ENDGAMES.length;
    endgame = ENDGAMES[activeIdx];
    chess = new Chess(endgame.fen);
    playedMoves = [];
    playerMoveCount = 0;
    status = 'playing';
    statusMsg = '';
    lastDelta = null;
    hintUsed = false;
    takebackUsed = false;
    conceptShown = false;
    hintBannerText = '';
    prevTurnEvalCp = null;
    prevTurnBestUci = null;
    lastCoachFeedback = null;
    board.clearAnnotations();
    syncBoard();
    renderPanel();
    renderLibrary();
    refreshEvalAndCheckGoal();
  }

  function nextEndgame() {
    const solvedMap = getState().endgames?.solved || {};
    const pool = activeCategory === 'all'
      ? ENDGAMES
      : ENDGAMES.filter((e) => e.category === activeCategory);
    const curPoolIdx = pool.findIndex((e) => e.id === endgame.id);
    for (let offset = 1; offset <= pool.length; offset++) {
      const cand = pool[(curPoolIdx + offset + pool.length) % pool.length];
      if (!solvedMap[cand.id]) {
        loadEndgame(ENDGAMES.findIndex((e) => e.id === cand.id));
        return;
      }
    }
    const nextInPool = pool[(curPoolIdx + 1) % pool.length] || ENDGAMES[(activeIdx + 1) % ENDGAMES.length];
    loadEndgame(ENDGAMES.findIndex((e) => e.id === nextInPool.id));
  }

  function renderPanel() {
    const egState = getState().endgames || { elo: 800, solved: {}, cleanSolved: {} };
    const solvedCount = ENDGAMES.filter((e) => egState.solved?.[e.id]).length;
    const isSolved = !!egState.solved?.[endgame.id];
    const isClean = !!egState.cleanSolved?.[endgame.id];

    let statusClass = '';
    let statusText =
      endgame.goal === 'draw'
        ? `Your turn (${endgame.color === 'w' ? 'White' : 'Black'}) · Hold ${Math.max(0, 12 - playerMoveCount)} more moves or force a draw`
        : `Your turn (${endgame.color === 'w' ? 'White' : 'Black'}) · Convert the winning endgame!`;

    if (status === 'thinking') {
      statusClass = 'thinking';
      statusText = `Stockfish 19 (${effectiveBotElo()} Elo) is responding…`;
    } else if (status === 'won') {
      statusClass = 'win';
      statusText = statusMsg;
    } else if (status === 'lost') {
      statusClass = 'loss';
      statusText = statusMsg;
    }

    const posRepCount = chess.positionCounts.get(chess.positionKey()) || 0;
    const drawWarnMsg =
      status === 'playing' || status === 'thinking'
        ? posRepCount >= 2
          ? 'Watch out: this position has occurred twice — repeating once more triggers a threefold draw.'
          : chess.halfmove >= 80
            ? `50-move rule alert: ${Math.ceil((100 - chess.halfmove) / 2)} moves left without a capture or pawn push.`
            : ''
        : '';

    panelEl.innerHTML = `
      <div class="eg-header">
        <div style="display:flex;align-items:center;gap:8px;">
          <h2 style="margin:0;font-size:19px;font-weight:900;">Arena Control</h2>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="eg-elo-pill">${egState.elo} Elo</span>
          <span class="eg-solved-pill">&#10003; ${solvedCount} / ${ENDGAMES.length}</span>
        </div>
      </div>

      <div class="eg-diff-row">
        <span style="font-weight:800;color:var(--ink-soft);">Stockfish 19 Defense</span>
        <div class="eg-seg" role="group" aria-label="Opponent strength">
          <button type="button" class="eg-seg-btn ${defenseMode === 'calibrated' ? 'active' : ''}" data-def="calibrated">Puzzle (${endgame.elo})</button>
          <button type="button" class="eg-seg-btn ${defenseMode === 'master' ? 'active' : ''}" data-def="master">Master (2500)</button>
        </div>
      </div>

      <div class="eg-obj-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="eg-goal-badge ${endgame.goal === 'draw' ? 'draw' : 'win'}">${escapeHtml(endgame.subtitle)}</span>
            <span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--ink-muted);background:rgba(var(--ink-rgb), 0.06);padding:3px 8px;border-radius:999px;">${endgame.elo} Elo</span>
            ${endgame.principle ? `<span class="eg-principle-tag">${escapeHtml(endgame.principle)}</span>` : ''}
            ${isSolved ? `<span style="font-size:11.5px;font-weight:800;color:var(--good);">${isClean ? '★ Clean' : '✓ Solved'}</span>` : ''}
          </div>
          <span style="font-size:11.5px;color:var(--ink-faint);">#${activeIdx + 1} / ${ENDGAMES.length}</span>
        </div>

        <h3 style="margin:0;font-size:18px;font-weight:900;">${escapeHtml(endgame.title)}</h3>
        <p style="margin:0;font-size:13px;color:var(--ink-muted);line-height:1.5;">${escapeHtml(endgame.description)}</p>

        <div class="eg-moves">${formatEndgameMoveList(endgame.fen, playedMoves)}</div>

        ${lastCoachFeedback ? `
          <div class="eg-coach-strip ${lastCoachFeedback.tone}">
            <div class="eg-coach-left">
              <span class="eg-coach-icon">${renderGradeIconSvg(lastCoachFeedback.gradeKey, 22)}</span>
              <span>${escapeHtml(lastCoachFeedback.text)}</span>
            </div>
            ${lastCoachFeedback.allowTakeback && status !== 'won' ? `<button type="button" class="eg-btn sm amber" id="eg-coach-undo">Undo</button>` : ''}
          </div>
        ` : ''}

        <div class="eg-status ${statusClass}">
          <span>${escapeHtml(statusText)}</span>
          ${
            lastDelta !== null
              ? `<span style="font-family:'JetBrains Mono',monospace;font-weight:900;white-space:nowrap;">${lastDelta > 0 ? `+${lastDelta}` : lastDelta} Elo</span>`
              : ''
          }
        </div>

        ${drawWarnMsg ? `<div class="eg-hint-box" style="background:rgba(150,105,15,0.14);border-color:rgba(150,105,15,0.42);color:var(--warn);"><strong>Draw Alert:</strong> ${escapeHtml(drawWarnMsg)}</div>` : ''}
        ${hintBannerText ? `<div class="eg-hint-box">${hintBannerText}</div>` : ''}
      </div>

      <div class="eg-actions">
        <button type="button" class="eg-btn amber" id="eg-btn-concept" ${status !== 'playing' ? 'disabled' : ''}>${conceptShown ? 'Hide Key Squares' : 'Key Squares'}</button>
        <button type="button" class="eg-btn cyan" id="eg-btn-hint" ${status !== 'playing' ? 'disabled' : ''}>SF19 Hint</button>
        <button type="button" class="eg-btn" id="eg-btn-undo" ${!playedMoves.length || status === 'won' ? 'disabled' : ''}>↩ Undo</button>
        <button type="button" class="eg-btn" id="eg-btn-retry">↻ Retry</button>
        <button type="button" class="eg-btn" id="eg-btn-analyze" title="Inspect position in Analysis Board">Analyze</button>
        <button type="button" class="eg-btn primary" id="eg-btn-next" style="margin-left:auto;">Next &rarr;</button>
      </div>
    `;

    panelEl.querySelectorAll('[data-def]').forEach((btn) => {
      btn.addEventListener('click', () => {
        defenseMode = btn.dataset.def;
        syncBoard();
        renderPanel();
      });
    });
    panelEl.querySelector('#eg-btn-concept')?.addEventListener('click', toggleConceptSquares);
    panelEl.querySelector('#eg-btn-hint')?.addEventListener('click', requestHint);
    panelEl.querySelector('#eg-btn-undo')?.addEventListener('click', handleTakeback);
    panelEl.querySelector('#eg-coach-undo')?.addEventListener('click', handleTakeback);
    panelEl.querySelector('#eg-btn-retry')?.addEventListener('click', () => loadEndgame(activeIdx));
    panelEl.querySelector('#eg-btn-next')?.addEventListener('click', nextEndgame);
    panelEl.querySelector('#eg-btn-analyze')?.addEventListener('click', () => {
      navigate(`/analysis?fen=${encodeURIComponent(chess.fen())}`);
    });
  }

  function renderLibrary() {
    const solvedMap = getState().endgames?.solved || {};
    const cleanMap = getState().endgames?.cleanSolved || {};

    catTabsEl.innerHTML = ENDGAME_CATEGORIES.map((cat) => {
      const items = cat.id === 'all' ? ENDGAMES : ENDGAMES.filter((e) => e.category === cat.id);
      const done = items.filter((e) => solvedMap[e.id]).length;
      return `
        <button type="button" class="eg-cat-tab ${activeCategory === cat.id ? 'active' : ''}" data-cat="${cat.id}">
          <span>${escapeHtml(cat.label)}</span>
          <span class="eg-cat-count">${done}/${items.length}</span>
        </button>
      `;
    }).join('');

    catTabsEl.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.cat;
        renderLibrary();
      });
    });

    const visible = activeCategory === 'all'
      ? ENDGAMES
      : ENDGAMES.filter((e) => e.category === activeCategory);

    libGridEl.innerHTML = visible.map((eg) => {
      const idx = ENDGAMES.findIndex((x) => x.id === eg.id);
      const solved = !!solvedMap[eg.id];
      const clean = !!cleanMap[eg.id];
      const isCurrent = idx === activeIdx;
      return `
        <button type="button" class="eg-lib-card ${isCurrent ? 'active' : ''} ${solved ? 'solved' : ''}" data-eg-idx="${idx}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span class="eg-goal-badge ${eg.goal === 'draw' ? 'draw' : 'win'}" style="font-size:10.5px;padding:2px 7px;">${escapeHtml(eg.subtitle)}</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:var(--ink-muted);">${eg.elo}</span>
              ${clean ? `<span class="eg-star" title="Clean solve (no hint or undo)">★</span>` : solved ? `<span style="color:var(--good);font-weight:900;font-size:13px;" title="Solved">✓</span>` : ''}
            </div>
          </div>
          <div style="font-size:14px;font-weight:800;color:var(--ink);">${escapeHtml(eg.title)}</div>
          <div style="font-size:11.5px;color:var(--accent);font-weight:700;">${escapeHtml(eg.principle || '')}</div>
          <div style="font-size:12px;color:var(--ink-muted);line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(eg.description)}</div>
        </button>
      `;
    }).join('');

    libGridEl.querySelectorAll('[data-eg-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadEndgame(parseInt(btn.dataset.egIdx, 10));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  const unsubscribe = subscribe((st) => {
    if (destroyed) return;
    const s = st.settings || {};
    board.setTheme(s.boardTheme || 'default');
    board.setPieceSet(s.pieceSet || 'lichess');
    board.setShowCoords(s.coordinates !== false);
    evalBarEl.style.display = s.evalBar !== false ? 'flex' : 'none';
  });

  syncBoard();
  renderPanel();
  renderLibrary();
  refreshEvalAndCheckGoal();

  return () => {
    destroyed = true;
    opSeq++;
    unsubscribe();
    if (botTimer) clearTimeout(botTimer);
    board.destroy();
  };
}
