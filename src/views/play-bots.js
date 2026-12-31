/**
 * OpenReps Play vs Bots Arena
 * Challenge 8 calibrated local bots (400–2200 Elo) with live clocks,
 * premoves, hints, takebacks, local win/loss records, and instant 1-click
 * Full Game Review after every match.
 */

import { Chess, START_FEN, idxToSq } from '../core/chess.js';
import { chooseBotMove, analyzeFen } from '../engine/engine-client.js';
import { getSettings, getState, subscribe } from '../core/storage.js';
import { Sound } from '../core/sound.js';
import { navigate } from '../core/router.js';
import { getMiniPieceIcon } from '../data/pieces.js';
import { Chessboard } from '../components/chessboard.js';
import { showToast } from '../components/modals.js';
import { addSavedGames, normalizeSavedGame } from '../core/games-store.js';

const STYLE_ID = 'or-view-play-bots-css';
const BOT_RECORDS_KEY = 'openreps_bot_records_v1';

const BOTS = [
  { id: 'pip', name: 'Pip', elo: 400, tier: 'Beginner', glyph: '♙', accent: '#34c759', bio: 'Learning the ropes and occasionally leaves pieces undefended.' },
  { id: 'milo', name: 'Milo', elo: 700, tier: 'Novice', glyph: '♘', accent: '#30b0c7', bio: 'Enjoys early attacks and sharp gambits, misses quiet defenses.' },
  { id: 'clara', name: 'Clara', elo: 1000, tier: 'Casual', glyph: '♗', accent: '#0a84ff', bio: 'Develops cleanly and spots one-move tactics consistently.' },
  { id: 'viktor', name: 'Viktor', elo: 1300, tier: 'Club', glyph: '♖', accent: '#5e5ce6', bio: 'Solid center control who punishes hanging pawns and loose knights.' },
  { id: 'elena', name: 'Elena', elo: 1600, tier: 'Tactical', glyph: '♕', accent: '#bf5af2', bio: 'Calculates active piece play and sharp middlegame combinations.' },
  { id: 'atlas', name: 'Atlas', elo: 1900, tier: 'Expert', glyph: '♔', accent: '#ff9f0a', bio: 'Patient positional squeeze backed by accurate endgame conversion.' },
  { id: 'vega', name: 'Vega', elo: 2100, tier: 'Master', glyph: '♛', accent: '#ff6482', bio: 'Relentless tactical vision with crisp counterattacking instincts.' },
  { id: 'kronos', name: 'Kronos', elo: 2300, tier: 'Grandmaster', glyph: '♚', accent: '#ff453a', bio: 'Calibrated Stockfish 19 Grandmaster strength — bring your sharpest repertoire.' },
  { id: 'titan', name: 'Titan', elo: 2550, tier: 'Super-GM', glyph: '★', accent: '#d97706', bio: 'Near-unbeatable Stockfish 19 sparring partner for serious opening & endgame prep.' },
];

const TIME_CONTROLS = [
  { id: 'untimed', label: 'Untimed', seconds: 0, increment: 0, timeClass: 'rapid' },
  { id: '3+0', label: '3+0', seconds: 180, increment: 0, timeClass: 'blitz' },
  { id: '5+0', label: '5+0', seconds: 300, increment: 0, timeClass: 'blitz' },
  { id: '10+0', label: '10+0', seconds: 600, increment: 0, timeClass: 'rapid' },
];

function readBotRecords() {
  try {
    const raw = localStorage.getItem(BOT_RECORDS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function recordBotOutcome(botId, outcome) {
  try {
    const map = readBotRecords();
    const cur = map[botId] || { w: 0, d: 0, l: 0 };
    if (outcome === 'win') cur.w++;
    else if (outcome === 'draw') cur.d++;
    else if (outcome === 'loss') cur.l++;
    map[botId] = cur;
    localStorage.setItem(BOT_RECORDS_KEY, JSON.stringify(map));
  } catch { /* ignore */ }
}

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .pb-page { max-width: 1180px; margin: 0 auto; padding: 20px 20px 64px; color: var(--fg); }
    .pb-header { margin-bottom: 18px; }
    .pb-title { margin: 4px 0 0; font-size: clamp(24px, 3vw, 32px); font-weight: 900; letter-spacing: -0.025em; }
    .pb-sub { margin: 4px 0 0; font-size: 13.5px; color: var(--fg-muted); max-width: 60ch; }

    /* Setup Grid */
    .pb-bot-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .pb-bot-card {
      position: relative; display: flex; flex-direction: column; gap: 10px;
      padding: 15px 16px; border-radius: 18px; text-align: left;
      background: color-mix(in srgb, var(--surface) 78%, transparent);
      backdrop-filter: blur(18px) saturate(150%); -webkit-backdrop-filter: blur(18px) saturate(150%);
      border: 1.5px solid color-mix(in srgb, var(--fg) 9%, transparent);
      color: var(--fg); font-family: inherit; cursor: pointer;
      transition: transform 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
      touch-action: manipulation;
    }
    .pb-bot-card:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--fg) 22%, transparent); }
    .pb-bot-card.selected {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 20%, transparent), 0 14px 32px rgba(0, 0, 0, 0.24);
    }
    .pb-bot-top { display: flex; align-items: center; gap: 12px; }
    .pb-bot-avatar {
      width: 44px; height: 44px; border-radius: 13px; flex: 0 0 auto;
      display: grid; place-items: center; font-size: 22px; font-weight: 800; color: #fff;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.32), 0 6px 16px rgba(0,0,0,0.22);
    }
    .pb-bot-name { font-size: 16px; font-weight: 800; line-height: 1.2; }
    .pb-bot-meta { display: flex; align-items: center; gap: 6px; margin-top: 3px; font-size: 11.5px; color: var(--fg-muted); }
    .pb-elo-pill { font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 11px; padding: 1px 7px; border-radius: 999px; background: color-mix(in srgb, var(--fg) 7%, transparent); color: var(--fg); }
    .pb-bot-bio { font-size: 12.5px; color: var(--fg-muted); line-height: 1.45; margin: 0; }
    .pb-bot-rec { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--fg-muted); display: flex; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 4px; }
    .pb-beaten { color: var(--good); font-weight: 800; }

    /* Setup Dock */
    .pb-setup-dock {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px;
      padding: 16px 18px; border-radius: 20px;
      background: color-mix(in srgb, var(--surface) 84%, transparent);
      backdrop-filter: blur(22px) saturate(165%); -webkit-backdrop-filter: blur(22px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.22);
    }
    .pb-opt-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .pb-opt-label { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--fg-muted); }
    .pb-seg { display: inline-flex; padding: 3px; gap: 3px; border-radius: 11px; background: color-mix(in srgb, var(--fg) 6%, transparent); }
    .pb-seg-btn {
      padding: 7px 12px; border: none; border-radius: 8px; background: transparent;
      color: var(--fg-muted); font-family: inherit; font-size: 12.5px; font-weight: 800; cursor: pointer;
      touch-action: manipulation;
    }
    .pb-seg-btn.active { background: var(--accent-strong); color: #fff; box-shadow: 0 3px 10px color-mix(in srgb, var(--accent) 35%, transparent); }
    .pb-start-btn {
      padding: 11px 22px; border-radius: 12px; border: none;
      background: var(--accent-strong); color: #fff; font-family: inherit; font-size: 14px; font-weight: 800;
      cursor: pointer; box-shadow: 0 8px 24px color-mix(in srgb, var(--accent) 36%, transparent);
      transition: transform 140ms ease, filter 140ms ease; touch-action: manipulation;
    }
    .pb-start-btn:hover { filter: brightness(1.08); transform: translateY(-1px); }

    /* Live Match Layout */
    .pb-match-layout { display: grid; grid-template-columns: minmax(300px, 580px) minmax(300px, 1fr); gap: 22px; align-items: start; }
    @media (max-width: 960px) { .pb-match-layout { grid-template-columns: 1fr; } }

    .pb-board-col { display: flex; flex-direction: column; gap: 10px; }
    .pb-player-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 9px 12px; border-radius: 13px;
      background: color-mix(in srgb, var(--surface) 82%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
    }
    .pb-player-id { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .pb-mini-avatar { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; font-size: 16px; color: #fff; flex: 0 0 auto; }
    .pb-player-name { font-size: 14px; font-weight: 800; display: flex; align-items: center; gap: 6px; }
    .pb-cap-row { display: flex; align-items: center; gap: 2px; min-height: 18px; margin-top: 2px; }
    .pb-cap-row .mini-piece-icon { width: 15px; height: 15px; display: inline-block; }
    .pb-cap-adv { font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 800; color: var(--good); margin-left: 4px; }

    .pb-clock {
      font-family: 'JetBrains Mono', monospace; font-size: 17px; font-weight: 900;
      padding: 5px 11px; border-radius: 9px; min-width: 68px; text-align: center;
      background: color-mix(in srgb, var(--fg) 7%, transparent); color: var(--fg);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
    }
    .pb-clock.active { background: var(--accent-strong); color: #fff; border-color: transparent; }
    .pb-clock.low { background: #dc2626; color: #fff; border-color: transparent; animation: pbPulse 900ms infinite; }
    @keyframes pbPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.72; } }

    .pb-panel {
      display: flex; flex-direction: column; gap: 12px;
      padding: 16px; border-radius: 18px;
      background: color-mix(in srgb, var(--surface) 80%, transparent);
      backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
      border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.2);
    }
    .pb-status-card {
      padding: 14px; border-radius: 13px;
      background: color-mix(in srgb, var(--fg) 4%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
    }
    .pb-status-card.win { border-color: rgba(52, 199, 89, 0.45); background: rgba(52, 199, 89, 0.1); }
    .pb-status-card.loss { border-color: rgba(255, 69, 58, 0.45); background: rgba(255, 69, 58, 0.1); }
    .pb-status-title { font-size: 16px; font-weight: 900; }
    .pb-status-sub { font-size: 12.5px; color: var(--fg-muted); margin-top: 3px; }
    .pb-end-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }

    .pb-moves-box {
      max-height: 280px; overflow-y: auto; padding: 8px; border-radius: 11px;
      background: color-mix(in srgb, var(--surface-2) 85%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 7%, transparent);
      font-family: 'JetBrains Mono', monospace; font-size: 12.5px;
      display: grid; grid-template-columns: 36px 1fr 1fr; gap: 4px 8px; align-content: start;
    }
    .pb-mv-num { color: var(--fg-muted); font-weight: 700; }
    .pb-mv-san { font-weight: 700; color: var(--fg); padding: 2px 6px; border-radius: 5px; }
    .pb-mv-san.latest { background: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }

    .pb-controls { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .pb-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 9px 12px; border-radius: 10px;
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      background: color-mix(in srgb, var(--fg) 5%, transparent);
      color: var(--fg); font-family: inherit; font-size: 12.5px; font-weight: 800;
      cursor: pointer; touch-action: manipulation;
    }
    .pb-btn:hover { background: color-mix(in srgb, var(--fg) 10%, transparent); }
    .pb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .pb-btn.primary { background: var(--accent-strong); border-color: transparent; color: #fff; }
    .pb-btn.danger { color: #ff453a; border-color: rgba(255, 69, 58, 0.35); }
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

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function renderCaptured(chess, sideColor) {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const vals = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const onBoard = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  let wMat = 0, bMat = 0;
  for (let i = 0; i < 64; i++) {
    const p = chess.board[i];
    if (!p || p.type === 'k') continue;
    onBoard[p.color][p.type]++;
    if (p.color === 'w') wMat += vals[p.type];
    else bMat += vals[p.type];
  }
  const enemy = sideColor === 'w' ? 'b' : 'w';
  const icons = [];
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const lost = Math.max(0, start[t] - onBoard[enemy][t]);
    for (let k = 0; k < lost; k++) icons.push(getMiniPieceIcon(enemy, t));
  }
  const adv = sideColor === 'w' ? wMat - bMat : bMat - wMat;
  return `${icons.join('')}${adv > 0 ? `<span class="pb-cap-adv">+${adv}</span>` : ''}`;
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

export function renderPlayBots(containerEl, route) {
  ensureStyles();
  const settings = getSettings();

  const paramFen = route?.params?.get('fen') || '';
  const paramColor = route?.params?.get('color') || '';
  const paramTitle = route?.params?.get('title') || '';
  const paramElo = parseInt(route?.params?.get('elo') || '', 10);

  let customStartFen = '';
  if (paramFen) {
    try {
      const probe = new Chess(paramFen);
      if (probe.fen()) customStartFen = probe.fen();
    } catch { /* ignore invalid FEN */ }
  }
  let customStartTitle = paramTitle || (customStartFen ? 'Custom Position' : '');

  let destroyed = false;
  let mode = 'setup'; // 'setup' | 'playing' | 'finished'
  let selectedBot = BOTS[2]; // Clara 1000 default
  if (Number.isFinite(paramElo)) {
    selectedBot = BOTS.reduce((best, b) => (Math.abs(b.elo - paramElo) < Math.abs(best.elo - paramElo) ? b : best), BOTS[2]);
  }
  let sideChoice = paramColor === 'w' || paramColor === 'b' ? paramColor : 'w'; // 'w' | 'random' | 'b'
  let tcChoice = customStartFen ? TIME_CONTROLS[0] : TIME_CONTROLS[2]; // Untimed for sparring, 5+0 default

  let chess = new Chess(customStartFen || START_FEN);
  let playerColor = 'w';
  let orientation = 'w';
  let movesLog = []; // { san, from, to, color }
  let botThinking = false;
  let botSeq = 0;
  let hintArrows = [];
  let gameOutcome = null; // { result: '1-0'|'0-1'|'1/2-1/2', outcome: 'win'|'loss'|'draw', title, reason }
  let savedGameId = null;

  let whiteSec = 0;
  let blackSec = 0;
  let clockInterval = null;
  let lastTickTs = 0;

  let board = null;

  function stopClock() {
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  }

  function buildPgn() {
    const profile = getState().profile || {};
    const me = profile.lastPlayerUser || 'You';
    const whiteName = playerColor === 'w' ? me : `${selectedBot.name} (Bot ${selectedBot.elo})`;
    const blackName = playerColor === 'b' ? me : `${selectedBot.name} (Bot ${selectedBot.elo})`;
    const res = gameOutcome?.result || '*';
    const today = new Date();
    const dateStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`;
    const headers = [
      `[Event "${customStartTitle ? `Cavalier Sparring: ${customStartTitle}` : 'Cavalier Bot Match'}"]`,
      `[Site "Cavalier"]`,
      `[Date "${dateStr}"]`,
      `[White "${whiteName}"]`,
      `[Black "${blackName}"]`,
      `[Result "${res}"]`,
    ];
    if (playerColor === 'w') headers.push(`[BlackElo "${selectedBot.elo}"]`);
    else headers.push(`[WhiteElo "${selectedBot.elo}"]`);
    if (tcChoice.seconds > 0) headers.push(`[TimeControl "${tcChoice.seconds}+${tcChoice.increment}"]`);
    if (customStartFen && customStartFen !== START_FEN) {
      headers.push(`[SetUp "1"]`);
      headers.push(`[FEN "${customStartFen}"]`);
    }

    const tokens = [];
    const startChess = new Chess(customStartFen || START_FEN);
    let moveNum = startChess.fullmove || 1;
    const startBlack = startChess.turn === 'b';
    for (let i = 0; i < movesLog.length; i++) {
      const mv = movesLog[i];
      if (mv.color === 'w') {
        tokens.push(`${moveNum}.`);
        tokens.push(mv.san);
      } else {
        if (i === 0 && startBlack) tokens.push(`${moveNum}...`);
        tokens.push(mv.san);
        moveNum++;
      }
    }
    if (res !== '*') tokens.push(res);
    return `${headers.join('\n')}\n\n${tokens.join(' ')}`.trim();
  }

  function finishGame(result, title, reason) {
    if (mode === 'finished') return;
    mode = 'finished';
    stopClock();
    botSeq++;
    botThinking = false;
    hintArrows = [];

    let outcome = 'draw';
    if (result === '1-0') outcome = playerColor === 'w' ? 'win' : 'loss';
    else if (result === '0-1') outcome = playerColor === 'b' ? 'win' : 'loss';

    gameOutcome = { result, outcome, title, reason };
    recordBotOutcome(selectedBot.id, outcome);

    if (outcome === 'win') Sound.complete();
    else Sound.move();

    // Auto-save played game if at least 2 plies were played
    savedGameId = null;
    if (movesLog.length >= 2) {
      try {
        const profile = getState().profile || {};
        const me = profile.lastPlayerUser || 'You';
        const pgn = buildPgn();
        const normalized = normalizeSavedGame({
          id: `bot-${selectedBot.id}-${Date.now()}`,
          source: 'pgn',
          white: playerColor === 'w' ? me : `${selectedBot.name} (Bot)`,
          black: playerColor === 'b' ? me : `${selectedBot.name} (Bot)`,
          whiteRating: playerColor === 'w' ? null : selectedBot.elo,
          blackRating: playerColor === 'b' ? null : selectedBot.elo,
          userColor: playerColor,
          result,
          outcome,
          timeControl: tcChoice.seconds > 0 ? `${tcChoice.seconds}+${tcChoice.increment}` : 'Untimed',
          timeClass: tcChoice.timeClass,
          dateTs: Date.now(),
          pgn,
        });
        if (normalized) {
          addSavedGames([normalized]);
          savedGameId = normalized.id;
        }
      } catch { /* best effort */ }
    }

    updateMatchUi();
  }

  function checkGameOver() {
    if (chess.isCheckmate()) {
      const winner = chess.turn === 'w' ? 'b' : 'w';
      const res = winner === 'w' ? '1-0' : '0-1';
      finishGame(
        res,
        winner === playerColor ? 'Victory by Checkmate!' : `${selectedBot.name} wins by Checkmate`,
        `${winner === 'w' ? 'White' : 'Black'} delivered checkmate in ${Math.ceil(movesLog.length / 2)} moves.`,
      );
      return true;
    }
    if (chess.isDraw()) {
      const reason = chess.getDrawReason() || 'Draw';
      finishGame('1/2-1/2', 'Draw', `Game drawn by ${reason.toLowerCase()}.`);
      return true;
    }
    return false;
  }

  function startClockIfNeeded() {
    stopClock();
    if (tcChoice.seconds <= 0) return;
    lastTickTs = performance.now();
    clockInterval = setInterval(() => {
      if (destroyed || mode !== 'playing') return;
      const now = performance.now();
      const dt = (now - lastTickTs) / 1000;
      lastTickTs = now;
      if (chess.turn === 'w') {
        const prev = Math.ceil(whiteSec);
        whiteSec = Math.max(0, whiteSec - dt);
        if (whiteSec <= 10 && Math.ceil(whiteSec) < prev && playerColor === 'w') Sound.tick();
        if (whiteSec <= 0) {
          finishGame('0-1', playerColor === 'w' ? 'Time Out' : 'Victory on Time!', 'White ran out of time.');
          return;
        }
      } else {
        const prev = Math.ceil(blackSec);
        blackSec = Math.max(0, blackSec - dt);
        if (blackSec <= 10 && Math.ceil(blackSec) < prev && playerColor === 'b') Sound.tick();
        if (blackSec <= 0) {
          finishGame('1-0', playerColor === 'b' ? 'Time Out' : 'Victory on Time!', 'Black ran out of time.');
          return;
        }
      }
      syncClocksDom();
    }, 200);
  }

  async function triggerBotMove() {
    if (destroyed || mode !== 'playing' || chess.turn === playerColor) return;
    const mySeq = ++botSeq;
    botThinking = true;
    updateMatchUi();

    const startMs = performance.now();
    try {
      const chosen = await chooseBotMove(chess.fen(), selectedBot.elo);
      if (destroyed || mySeq !== botSeq || mode !== 'playing') return;

      // Natural pacing so the bot feels responsive, not jarring
      const elapsed = performance.now() - startMs;
      const waitMs = Math.max(0, 260 - elapsed);
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      if (destroyed || mySeq !== botSeq || mode !== 'playing') return;

      let played = null;
      if (chosen?.uci && chosen.uci.length >= 4) {
        played = chess.move({
          from: chosen.uci.slice(0, 2),
          to: chosen.uci.slice(2, 4),
          promotion: chosen.uci[4] || 'q',
        });
      }
      if (!played && chosen?.san) played = chess.move(chosen.san);
      if (!played) {
        const legal = chess.moves();
        if (legal.length) played = chess.move(legal[0]);
      }

      botThinking = false;
      if (!played) {
        checkGameOver();
        updateMatchUi();
        return;
      }

      movesLog.push({ san: played.san, from: played.from, to: played.to, color: played.color });
      hintArrows = [];
      playMoveSfx(played, chess);
      if (checkGameOver()) return;

      updateMatchUi();
      board?.tryExecutePremove?.();
    } catch {
      if (destroyed || mySeq !== botSeq) return;
      botThinking = false;
      const legal = chess.moves();
      if (legal.length) {
        const played = chess.move(legal[0]);
        if (played) {
          movesLog.push({ san: played.san, from: played.from, to: played.to, color: played.color });
          playMoveSfx(played, chess);
        }
      }
      checkGameOver();
      updateMatchUi();
    }
  }

  function startMatch() {
    chess = new Chess(customStartFen || START_FEN);
    playerColor = sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;
    orientation = playerColor;
    movesLog = [];
    botThinking = false;
    botSeq++;
    hintArrows = [];
    gameOutcome = null;
    savedGameId = null;
    whiteSec = tcChoice.seconds;
    blackSec = tcChoice.seconds;
    mode = 'playing';

    renderMatchShell();
    startClockIfNeeded();
    if (chess.turn !== playerColor) {
      triggerBotMove();
    }
  }

  function renderSetupView() {
    stopClock();
    if (board) {
      board.destroy();
      board = null;
    }
    const records = readBotRecords();

    containerEl.innerHTML = `
      <div class="pb-page">
        <div class="pb-header">
          <div class="cr-card-kicker">Stockfish 19 Calibrated Bots &middot; Offline Ready</div>
          <h1 class="pb-title">Play vs Bots</h1>
          <p class="pb-sub">Challenge Stockfish 19 calibrated opponents from 400 to 2550 Elo. Every completed match saves automatically for 1-click Full Game Review.</p>
          ${customStartFen ? `
            <div style="margin-top:12px;display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 14px;border-radius:12px;background:color-mix(in srgb,var(--accent) 14%,var(--surface));border:1px solid color-mix(in srgb,var(--accent) 36%,transparent);font-size:13px;font-weight:700;">
              <span>Starting position: <strong>${escapeHtml(customStartTitle)}</strong></span>
              <button type="button" class="pb-seg-btn" id="pb-clear-custom-fen" style="padding:4px 10px;font-size:12px;">Use standard start</button>
            </div>
          ` : ''}
        </div>

        <div class="pb-bot-grid" id="pb-bot-grid">
          ${BOTS.map((bot) => {
            const rec = records[bot.id] || { w: 0, d: 0, l: 0 };
            const total = rec.w + rec.d + rec.l;
            const isSel = bot.id === selectedBot.id;
            return `
              <button type="button" class="pb-bot-card${isSel ? ' selected' : ''}" data-bot-id="${bot.id}">
                <div class="pb-bot-top">
                  <div class="pb-bot-avatar" style="background:linear-gradient(135deg, ${bot.accent}, color-mix(in srgb, ${bot.accent} 55%, #000));">${bot.glyph}</div>
                  <div>
                    <div class="pb-bot-name">${escapeHtml(bot.name)}</div>
                    <div class="pb-bot-meta">
                      <span class="pb-elo-pill">${bot.elo}</span>
                      <span>${escapeHtml(bot.tier)}</span>
                    </div>
                  </div>
                </div>
                <p class="pb-bot-bio">${escapeHtml(bot.bio)}</p>
                <div class="pb-bot-rec">
                  <span>${total ? `${rec.w}W &middot; ${rec.d}D &middot; ${rec.l}L` : 'Unplayed'}</span>
                  ${rec.w > 0 ? '<span class="pb-beaten">&#10003; Defeated</span>' : ''}
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="pb-setup-dock">
          <div class="pb-opt-group">
            <span class="pb-opt-label">Play as</span>
            <div class="pb-seg" role="group" aria-label="Side">
              <button type="button" class="pb-seg-btn${sideChoice === 'w' ? ' active' : ''}" data-side="w">White</button>
              <button type="button" class="pb-seg-btn${sideChoice === 'random' ? ' active' : ''}" data-side="random">Random</button>
              <button type="button" class="pb-seg-btn${sideChoice === 'b' ? ' active' : ''}" data-side="b">Black</button>
            </div>
          </div>

          <div class="pb-opt-group">
            <span class="pb-opt-label">Clock</span>
            <div class="pb-seg" role="group" aria-label="Time control">
              ${TIME_CONTROLS.map((tc) => `
                <button type="button" class="pb-seg-btn${tc.id === tcChoice.id ? ' active' : ''}" data-tc="${tc.id}">${escapeHtml(tc.label)}</button>
              `).join('')}
            </div>
          </div>

          <button type="button" class="pb-start-btn" id="pb-start-btn">Start Match vs ${escapeHtml(selectedBot.name)} (${selectedBot.elo})</button>
        </div>
      </div>
    `;

    containerEl.querySelectorAll('[data-bot-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hit = BOTS.find((b) => b.id === btn.dataset.botId);
        if (!hit) return;
        selectedBot = hit;
        containerEl.querySelectorAll('[data-bot-id]').forEach((c) => c.classList.toggle('selected', c === btn));
        const startBtn = containerEl.querySelector('#pb-start-btn');
        if (startBtn) startBtn.textContent = `Start Match vs ${selectedBot.name} (${selectedBot.elo})`;
      });
    });

    containerEl.querySelectorAll('[data-side]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sideChoice = btn.dataset.side;
        containerEl.querySelectorAll('[data-side]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    containerEl.querySelectorAll('[data-tc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hit = TIME_CONTROLS.find((t) => t.id === btn.dataset.tc);
        if (!hit) return;
        tcChoice = hit;
        containerEl.querySelectorAll('[data-tc]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    containerEl.querySelector('#pb-start-btn')?.addEventListener('click', startMatch);
    containerEl.querySelector('#pb-clear-custom-fen')?.addEventListener('click', () => {
      customStartFen = '';
      customStartTitle = '';
      renderSetupView();
    });
  }

  function syncClocksDom() {
    const topClock = containerEl.querySelector('#pb-clock-top');
    const botClock = containerEl.querySelector('#pb-clock-bot');
    if (!topClock || !botClock) return;
    if (tcChoice.seconds <= 0) {
      topClock.hidden = true;
      botClock.hidden = true;
      return;
    }
    const topColor = orientation === 'w' ? 'b' : 'w';
    const botColor = orientation === 'w' ? 'w' : 'b';
    const topVal = topColor === 'w' ? whiteSec : blackSec;
    const botVal = botColor === 'w' ? whiteSec : blackSec;

    topClock.hidden = false;
    botClock.hidden = false;
    topClock.textContent = formatClock(topVal);
    botClock.textContent = formatClock(botVal);
    topClock.className = `pb-clock${mode === 'playing' && chess.turn === topColor ? ' active' : ''}${topVal <= 10 ? ' low' : ''}`;
    botClock.className = `pb-clock${mode === 'playing' && chess.turn === botColor ? ' active' : ''}${botVal <= 10 ? ' low' : ''}`;
  }

  function updateMatchUi() {
    if (!board) return;
    const last = movesLog[movesLog.length - 1] || null;
    board.setState({
      orientation,
      fen: chess.fen(),
      interactive: mode === 'playing',
      allowedColor: playerColor,
      allowPremove: mode === 'playing',
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSq: getCheckSquare(chess),
      arrows: hintArrows,
    });

    const topColor = orientation === 'w' ? 'b' : 'w';
    const botColor = orientation === 'w' ? 'w' : 'b';
    const topIsBot = topColor !== playerColor;
    const botIsBot = botColor !== playerColor;

    const topBar = containerEl.querySelector('#pb-bar-top');
    const botBar = containerEl.querySelector('#pb-bar-bot');
    const profile = getState().profile || {};
    const meName = profile.lastPlayerUser || 'You';

    const renderBar = (isBot, color, clockId) => `
      <div class="pb-player-id">
        <div class="pb-mini-avatar" style="background:${isBot ? `linear-gradient(135deg, ${selectedBot.accent}, color-mix(in srgb, ${selectedBot.accent} 55%, #000))` : 'linear-gradient(135deg, #0a84ff, #5e5ce6)'};">
          ${isBot ? selectedBot.glyph : '&#9812;'}
        </div>
        <div>
          <div class="pb-player-name">
            <span>${escapeHtml(isBot ? selectedBot.name : meName)}</span>
            ${isBot ? `<span class="pb-elo-pill">${selectedBot.elo}</span>` : `<span class="pb-elo-pill">${color === 'w' ? 'White' : 'Black'}</span>`}
          </div>
          <div class="pb-cap-row">${renderCaptured(chess, color)}</div>
        </div>
      </div>
      <div class="pb-clock" id="${clockId}" ${tcChoice.seconds <= 0 ? 'hidden' : ''}></div>
    `;

    if (topBar) topBar.innerHTML = renderBar(topIsBot, topColor, 'pb-clock-top');
    if (botBar) botBar.innerHTML = renderBar(botIsBot, botColor, 'pb-clock-bot');
    syncClocksDom();

    // Status card
    const statusEl = containerEl.querySelector('#pb-status-card');
    if (statusEl) {
      if (mode === 'finished' && gameOutcome) {
        statusEl.className = `pb-status-card ${gameOutcome.outcome}`;
        statusEl.innerHTML = `
          <div class="pb-status-title">${escapeHtml(gameOutcome.title)}</div>
          <div class="pb-status-sub">${escapeHtml(gameOutcome.reason)}</div>
          <div class="pb-end-actions">
            ${savedGameId
              ? `<button type="button" class="pb-btn primary" id="pb-review-btn">Review This Game &rarr;</button>`
              : ''}
            <button type="button" class="pb-btn" id="pb-rematch-btn">Rematch</button>
            <button type="button" class="pb-btn" id="pb-change-bot-btn">Change Bot</button>
          </div>
        `;
        statusEl.querySelector('#pb-review-btn')?.addEventListener('click', () => {
          navigate(`/analysis?game=${encodeURIComponent(savedGameId)}&tab=review`);
        });
        statusEl.querySelector('#pb-rematch-btn')?.addEventListener('click', startMatch);
        statusEl.querySelector('#pb-change-bot-btn')?.addEventListener('click', () => {
          mode = 'setup';
          renderSetupView();
        });
      } else {
        statusEl.className = 'pb-status-card';
        const turnTitle = botThinking
          ? `${selectedBot.name} is thinking…`
          : chess.turn === playerColor
            ? 'Your turn to move'
            : `${selectedBot.name}'s turn`;
        const turnSub = chess.inCheck()
          ? 'Check! Defend your king.'
          : `Move ${Math.floor(movesLog.length / 2) + 1} · ${tcChoice.label}`;
        statusEl.innerHTML = `
          <div class="pb-status-title">${escapeHtml(turnTitle)}</div>
          <div class="pb-status-sub">${escapeHtml(turnSub)}</div>
        `;
      }
    }

    // Move list
    const movesEl = containerEl.querySelector('#pb-moves-box');
    if (movesEl) {
      if (!movesLog.length) {
        movesEl.innerHTML = `<div style="grid-column:1/-1;color:var(--fg-muted);font-family:inherit;font-size:12.5px;padding:6px 4px;">Play your opening move on the board.</div>`;
      } else {
        const rows = [];
        for (let i = 0; i < movesLog.length; i += 2) {
          const wMv = movesLog[i];
          const bMv = movesLog[i + 1];
          rows.push(`<span class="pb-mv-num">${i / 2 + 1}.</span>`);
          rows.push(`<span class="pb-mv-san${i === movesLog.length - 1 ? ' latest' : ''}">${escapeHtml(wMv.san)}</span>`);
          rows.push(bMv ? `<span class="pb-mv-san${i + 1 === movesLog.length - 1 ? ' latest' : ''}">${escapeHtml(bMv.san)}</span>` : '<span></span>');
        }
        movesEl.innerHTML = rows.join('');
        movesEl.scrollTop = movesEl.scrollHeight;
      }
    }

    const takebackBtn = containerEl.querySelector('#pb-takeback');
    const hintBtn = containerEl.querySelector('#pb-hint');
    const resignBtn = containerEl.querySelector('#pb-resign');
    if (takebackBtn) takebackBtn.disabled = mode !== 'playing' || movesLog.length < 1;
    if (hintBtn) hintBtn.disabled = mode !== 'playing' || botThinking || chess.turn !== playerColor;
    if (resignBtn) {
      resignBtn.textContent = mode === 'finished' ? 'New Match' : 'Resign';
      resignBtn.classList.toggle('danger', mode === 'playing');
    }
  }

  function renderMatchShell() {
    if (board) {
      board.destroy();
      board = null;
    }

    containerEl.innerHTML = `
      <div class="pb-page">
        <div class="pb-match-layout">
          <div class="pb-board-col">
            <div class="pb-player-bar" id="pb-bar-top"></div>
            <div id="pb-board-mount"></div>
            <div class="pb-player-bar" id="pb-bar-bot"></div>
          </div>

          <div class="pb-panel">
            <div class="pb-status-card" id="pb-status-card"></div>
            <div class="pb-moves-box" id="pb-moves-box" aria-label="Move history"></div>
            <div class="pb-controls">
              <button type="button" class="pb-btn" id="pb-takeback">Takeback</button>
              <button type="button" class="pb-btn" id="pb-hint">Hint</button>
              <button type="button" class="pb-btn" id="pb-flip">&#8645; Flip</button>
              <button type="button" class="pb-btn danger" id="pb-resign">Resign</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const s = getSettings();
    board = new Chessboard(containerEl.querySelector('#pb-board-mount'), {
      orientation,
      fen: chess.fen(),
      interactive: true,
      allowedColor: playerColor,
      allowPremove: true,
      showCoords: s.coordinates !== false,
      theme: s.boardTheme || 'default',
      pieceSet: s.pieceSet || 'lichess',
      onMove(from, to, promotion) {
        if (mode !== 'playing' || chess.turn !== playerColor) return false;
        const played = chess.move({ from, to, promotion: promotion || 'q' });
        if (!played) return false;
        movesLog.push({ san: played.san, from: played.from, to: played.to, color: played.color });
        hintArrows = [];
        playMoveSfx(played, chess);
        if (checkGameOver()) return true;
        updateMatchUi();
        triggerBotMove();
        return true;
      },
    });

    containerEl.querySelector('#pb-takeback')?.addEventListener('click', () => {
      if (mode !== 'playing' || !movesLog.length) return;
      botSeq++;
      botThinking = false;
      hintArrows = [];
      // Undo back to player's turn
      const pops = chess.turn === playerColor && movesLog.length >= 2 ? 2 : 1;
      for (let i = 0; i < pops; i++) {
        chess.undo();
        movesLog.pop();
      }
      Sound.move();
      updateMatchUi();
      if (chess.turn !== playerColor) triggerBotMove();
    });

    containerEl.querySelector('#pb-hint')?.addEventListener('click', async () => {
      if (mode !== 'playing' || chess.turn !== playerColor) return;
      const hintBtn = containerEl.querySelector('#pb-hint');
      if (hintBtn) { hintBtn.disabled = true; hintBtn.textContent = '…'; }
      try {
        const res = await analyzeFen(chess.fen(), { sfDepth: 14, cloudSfDepth: 16, timeLimitMs: 420, cloudTimeLimitMs: 550, multiPv: 1, latestOnly: true });
        if (destroyed || mode !== 'playing') return;
        const top = res?.lines?.[0];
        if (top?.uci && top.uci.length >= 4) {
          hintArrows = [{ from: top.uci.slice(0, 2), to: top.uci.slice(2, 4), color: 'emerald' }];
          showToast(`Hint: Try ${top.san}`, 'info');
          updateMatchUi();
        }
      } catch { /* ignore */ }
      if (hintBtn && !destroyed) { hintBtn.disabled = false; hintBtn.textContent = 'Hint'; }
    });

    containerEl.querySelector('#pb-flip')?.addEventListener('click', () => {
      orientation = orientation === 'w' ? 'b' : 'w';
      updateMatchUi();
    });

    containerEl.querySelector('#pb-resign')?.addEventListener('click', () => {
      if (mode === 'finished') {
        mode = 'setup';
        renderSetupView();
        return;
      }
      const res = playerColor === 'w' ? '0-1' : '1-0';
      finishGame(res, 'You Resigned', `${selectedBot.name} (${selectedBot.elo}) wins by resignation.`);
    });

    updateMatchUi();
  }

  const unsubscribe = subscribe((st) => {
    if (destroyed || !board) return;
    const s = st.settings || {};
    board.setTheme(s.boardTheme || 'default');
    board.setPieceSet(s.pieceSet || 'lichess');
    board.setShowCoords(s.coordinates !== false);
    board.refreshAids();
  });

  renderSetupView();

  return () => {
    destroyed = true;
    botSeq++;
    stopClock();
    unsubscribe();
    if (board) {
      board.destroy();
      board = null;
    }
  };
}
