/**
 * OpenReps Deterministic Chess Coach & Opening Book Recognizer
 *
 * - Recognizes standard opening theory from the built-in course catalog + offline book
 *   so Game Review tags theory as `Book` instead of grading book moves as inaccuracies.
 * - Explains *why* a move was Book, Brilliant, Best, Good, Inaccuracy, Mistake, or Blunder
 *   by analyzing the before/after board geometry (checkmate, missed mate, forks, hanging pieces,
 *   castling, promotions, captures, checks, and best engine continuations).
 */

import { Chess, START_FEN, sqToIdx, idxToSq, oppositeColor } from './chess.js';
import { evalToWinPercent } from '../engine/chess-engine.js';
import { OFFLINE_BOOK } from './lichess-api.js';
import { BUILTIN_COURSES } from '../data/courses.js';

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const KNIGHT_DIRS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];
const KING_DIRS = QUEEN_DIRS;

let bookIndex = null;

function fenKey4(fen) {
  return String(fen || '').trim().split(/\s+/).slice(0, 4).join(' ');
}

function ensureBookIndex() {
  if (bookIndex) return bookIndex;
  bookIndex = new Map();

  // 1. Seed from OFFLINE_BOOK positions and their book replies
  for (const [k, entry] of Object.entries(OFFLINE_BOOK || {})) {
    const info = { name: entry?.opening?.name || 'Opening Theory', eco: entry?.opening?.eco || '' };
    bookIndex.set(k, info);
    const probe = new Chess(`${k} 0 1`);
    for (const mv of entry?.moves || []) {
      const g = probe.clone();
      if (g.move(mv.san)) {
        const nextKey = fenKey4(g.fen());
        if (!bookIndex.has(nextKey)) bookIndex.set(nextKey, info);
      }
    }
  }

  // 2. Seed first 12 plies of every built-in opening course line
  for (const course of BUILTIN_COURSES || []) {
    const info = { name: course.title || 'Opening Theory', eco: course.eco || '' };
    for (const line of course.lines || []) {
      const g = new Chess(line.fen || START_FEN);
      const maxPlies = Math.min(12, (line.moves || []).length);
      for (let i = 0; i < maxPlies; i++) {
        if (!g.move(line.moves[i])) break;
        const k = fenKey4(g.fen());
        if (!bookIndex.has(k)) {
          bookIndex.set(k, { name: line.name ? `${course.title} — ${line.name}` : info.name, eco: info.eco });
        }
      }
    }
  }
  return bookIndex;
}

/**
 * Look up whether a FEN position belongs to standard opening theory.
 * Returns `{ name, eco }` or `null`.
 */
export function lookupBookOpening(fen) {
  const key = fenKey4(fen);
  if (!key) return null;
  return ensureBookIndex().get(key) || null;
}

/**
 * Boolean check whether a FEN is inside the built-in opening book.
 */
export function isOpeningBookFen(fen) {
  return Boolean(lookupBookOpening(fen));
}

/**
 * Squares directly attacked by the single piece sitting on `sqIdx` in `chess`.
 */
function pieceAttackedSquares(chess, sqIdx) {
  const p = chess.board[sqIdx];
  if (!p) return [];
  const r = Math.floor(sqIdx / 8);
  const f = sqIdx % 8;
  const targets = [];

  if (p.type === 'p') {
    const dr = p.color === 'w' ? -1 : 1;
    const nr = r + dr;
    if (nr >= 0 && nr < 8) {
      if (f > 0) targets.push(nr * 8 + (f - 1));
      if (f < 7) targets.push(nr * 8 + (f + 1));
    }
    return targets;
  }
  if (p.type === 'n') {
    for (const [dr, df] of KNIGHT_DIRS) {
      const nr = r + dr, nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) targets.push(nr * 8 + nf);
    }
    return targets;
  }
  if (p.type === 'k') {
    for (const [dr, df] of KING_DIRS) {
      const nr = r + dr, nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) targets.push(nr * 8 + nf);
    }
    return targets;
  }

  const dirs = p.type === 'b' ? BISHOP_DIRS : p.type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
  for (const [dr, df] of dirs) {
    let nr = r + dr, nf = f + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const idx = nr * 8 + nf;
      targets.push(idx);
      if (chess.board[idx]) break;
      nr += dr;
      nf += df;
    }
  }
  return targets;
}

/**
 * Return the lowest material value (1..100) of any `byColor` piece attacking `sqIdx`,
 * or `Infinity` if not attacked.
 */
function lowestAttackerValue(chess, sqIdx, byColor) {
  let lowest = Infinity;
  for (let i = 0; i < 64; i++) {
    const p = chess.board[i];
    if (!p || p.color !== byColor) continue;
    const val = PIECE_VALUES[p.type] || 1;
    if (val >= lowest) continue;
    const attacks = pieceAttackedSquares(chess, i);
    if (attacks.includes(sqIdx)) {
      lowest = val;
      if (lowest === 1) return 1;
    }
  }
  return lowest;
}

function materialBalance(chess, color) {
  let total = 0;
  for (let i = 0; i < 64; i++) {
    const p = chess.board[i];
    if (!p || p.type === 'k') continue;
    const v = PIECE_VALUES[p.type] || 0;
    total += p.color === color ? v : -v;
  }
  return total;
}

function formatWinDelta(winBefore, winAfter) {
  const delta = Math.round((winAfter - winBefore) * 10) / 10;
  if (Math.abs(delta) < 0.5) return '0%';
  return `${delta > 0 ? '+' : ''}${delta.toFixed(0)}%`;
}

/**
 * Generate a clear, human-readable Chess Coach explanation for a single played move.
 */
export function explainMove({
  beforeFen = '',
  afterFen = '',
  san = '',
  from = '',
  to = '',
  color = 'w',
  bestSan = '',
  bestPv = [],
  beforeCp = 0,
  afterCp = 0,
  classification = null,
  openingName = '',
} = {}) {
  const grade = classification?.key || 'good';
  const gradeLabel = classification?.label || 'Move';
  const mover = color === 'b' ? 'b' : 'w';
  const enemy = oppositeColor(mover);

  const winBeforeW = evalToWinPercent(beforeCp);
  const winAfterW = evalToWinPercent(afterCp);
  const winBefore = mover === 'w' ? winBeforeW : 100 - winBeforeW;
  const winAfter = mover === 'w' ? winAfterW : 100 - winAfterW;
  const winDelta = Math.round((winAfter - winBefore) * 10) / 10;

  const sideBeforeCp = mover === 'w' ? beforeCp : -beforeCp;
  const sideAfterCp = mover === 'w' ? afterCp : -afterCp;
  const motifs = [];

  // 1. Book move
  if (grade === 'book') {
    const bookHit = afterFen ? lookupBookOpening(afterFen) : null;
    const lineTitle = openingName || bookHit?.name || 'opening theory';
    motifs.push('Opening theory');
    return {
      headline: `${san} is a book move.`,
      detail: `Follows established theory in ${lineTitle}.`,
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }

  let beforeChess = null;
  let afterChess = null;
  if (beforeFen) {
    const c = new Chess();
    if (c.load(beforeFen)) beforeChess = c;
  }
  if (afterFen) {
    const c = new Chess();
    if (c.load(afterFen)) afterChess = c;
  } else if (beforeChess && san) {
    const c = beforeChess.clone();
    if (c.move(san)) afterChess = c;
  }

  const pvHint = Array.isArray(bestPv) && bestPv.length > 1
    ? ` (${bestPv.slice(0, 3).join(' ')})`
    : '';
  const altSuggestion = bestSan && bestSan !== san
    ? `${bestSan}${pvHint} was stronger.`
    : '';

  // 2. Checkmate delivered
  if (afterChess?.isCheckmate() || san.endsWith('#')) {
    motifs.push('Checkmate');
    return {
      headline: `${san} delivers checkmate!`,
      detail: 'Game over — the enemy king has no escape.',
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }

  // 3. Missed forced mate / Allowed forced mate
  if (sideBeforeCp >= 1200 && sideAfterCp < 900 && (grade === 'mistake' || grade === 'miss' || grade === 'blunder')) {
    motifs.push('Missed checkmate');
    return {
      headline: `${san} misses a forced checkmate.`,
      detail: altSuggestion || 'There was a winning mating sequence available.',
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }
  if (sideAfterCp <= -1200 && sideBeforeCp > -900 && (grade === 'mistake' || grade === 'miss' || grade === 'blunder')) {
    motifs.push('Allows checkmate');
    return {
      headline: `${san} walks into a forced mating attack.`,
      detail: altSuggestion || 'Defending the king was critical here.',
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }

  // 4. Inspect board geometry for forks, hanging pieces, checks, castling, promotions, captures
  const toIdx = to ? sqToIdx(to) : -1;
  const movedPiece = afterChess && toIdx >= 0 ? afterChess.board[toIdx] : null;
  const isCapture = san.includes('x');
  const isCheck = san.includes('+') || Boolean(afterChess?.inCheck(enemy));
  const isCastle = san === 'O-O' || san === 'O-O-O';
  const isPromotion = san.includes('=');

  let forkTargets = [];
  if (afterChess && movedPiece && toIdx >= 0) {
    const attacked = pieceAttackedSquares(afterChess, toIdx);
    const valuable = attacked
      .map((idx) => ({ idx, p: afterChess.board[idx] }))
      .filter(({ p }) => p && p.color === enemy && (p.type === 'k' || (PIECE_VALUES[p.type] || 0) >= 3));
    if (valuable.length >= 2) {
      forkTargets = valuable.map(({ idx, p }) => `${PIECE_NAMES[p.type]} on ${idxToSq(idx)}`);
      motifs.push('Fork');
    }
  }

  // Detect newly hung / en prise friendly pieces after a mistake or blunder
  let hungPieceDesc = '';
  if (afterChess && (grade === 'inaccuracy' || grade === 'mistake' || grade === 'miss' || grade === 'blunder')) {
    let worstVal = 0;
    for (let i = 0; i < 64; i++) {
      const p = afterChess.board[i];
      if (!p || p.color !== mover || p.type === 'k' || p.type === 'p') continue;
      const myVal = PIECE_VALUES[p.type] || 0;
      const enemyAtk = lowestAttackerValue(afterChess, i, enemy);
      if (enemyAtk === Infinity) continue;
      const defended = afterChess.isSquareAttacked(i, mover);
      if (!defended && myVal > worstVal) {
        worstVal = myVal;
        hungPieceDesc = `leaves your ${PIECE_NAMES[p.type]} on ${idxToSq(i)} undefended`;
      } else if (enemyAtk < myVal && myVal > worstVal) {
        worstVal = myVal;
        hungPieceDesc = `exposes your ${PIECE_NAMES[p.type]} on ${idxToSq(i)} to a lower-value piece`;
      }
    }
    if (hungPieceDesc) motifs.push('Hanging piece');
  }

  if (isCastle) motifs.push('King safety');
  if (isPromotion) motifs.push('Promotion');
  if (isCheck) motifs.push('Check');
  if (isCapture) motifs.push('Capture');

  // 5. Compose natural, concise coach message by grade
  if (grade === 'miss') {
    const swing = formatWinDelta(winBefore, winAfter);
    const reason = `${san} lets a strong winning chance slip (${swing} win chances).`;
    return {
      headline: `${san} is a missed opportunity.`,
      detail: `${reason}${altSuggestion ? ' ' + altSuggestion : ''}`,
      motifs: motifs.length ? motifs : ['Missed tactic'],
      winBefore,
      winAfter,
      winDelta,
    };
  }

  if (grade === 'blunder' || grade === 'mistake') {
    const swing = formatWinDelta(winBefore, winAfter);
    const reason = hungPieceDesc
      ? `${san} ${hungPieceDesc} (${swing} win chances).`
      : `${san} gives away significant advantage (${swing} win chances).`;
    return {
      headline: `${san} is a ${gradeLabel.toLowerCase()}.`,
      detail: `${reason}${altSuggestion ? ' ' + altSuggestion : ''}`,
      motifs: motifs.length ? motifs : ['Tactical oversight'],
      winBefore,
      winAfter,
      winDelta,
    };
  }

  if (grade === 'inaccuracy') {
    const reason = hungPieceDesc
      ? `${san} ${hungPieceDesc}.`
      : `A slight drift (${formatWinDelta(winBefore, winAfter)} win chances).`;
    return {
      headline: `${san} is slightly inaccurate.`,
      detail: `${reason}${altSuggestion ? ' ' + altSuggestion : ''}`,
      motifs: motifs.length ? motifs : ['Precision'],
      winBefore,
      winAfter,
      winDelta,
    };
  }

  if (grade === 'brilliant') {
    const extra = forkTargets.length
      ? `Forks the ${forkTargets.slice(0, 2).join(' and ')}!`
      : isCheck
        ? 'A sharp sacrificial blow with check.'
        : 'A bold material sacrifice that transforms the position.';
    return {
      headline: `${san} is brilliant!`,
      detail: extra,
      motifs: motifs.length ? motifs : ['Sacrifice'],
      winBefore,
      winAfter,
      winDelta,
    };
  }

  if (grade === 'great') {
    const extra = forkTargets.length
      ? `Finds the decisive double attack on ${forkTargets.slice(0, 2).join(' and ')}.`
      : 'Finds the key turning move in a critical moment.';
    return {
      headline: `${san} is a great find!`,
      detail: extra,
      motifs: motifs.length ? motifs : ['Critical find'],
      winBefore,
      winAfter,
      winDelta,
    };
  }

  // Best, Excellent, or Good move
  if (forkTargets.length) {
    return {
      headline: `${san} is ${grade === 'best' ? 'the best move' : grade === 'excellent' ? 'an excellent move' : 'a strong choice'} — double attack!`,
      detail: `Attacks the ${forkTargets.slice(0, 2).join(' and ')} simultaneously.`,
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }
  if (isPromotion) {
    return {
      headline: `${san} promotes a pawn!`,
      detail: 'Creates decisive material advantage on the board.',
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }
  if (isCastle) {
    return {
      headline: `${san} secures your king.`,
      detail: 'Tucks the king to safety and connects the rooks into play.',
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }

  const matGain = beforeChess && afterChess
    ? materialBalance(afterChess, mover) - materialBalance(beforeChess, mover)
    : 0;
  if (isCapture && matGain > 0) {
    return {
      headline: `${san} is ${grade === 'best' ? 'the top move' : 'a solid capture'}.`,
      detail: isCheck
        ? 'Wins material while keeping the initiative with check.'
        : 'Captures material and keeps your position under control.',
      motifs,
      winBefore,
      winAfter,
      winDelta,
    };
  }

  if (grade === 'best') {
    return {
      headline: `${san} is the best move.`,
      detail: isCheck
        ? 'Applies immediate pressure with check and keeps full control.'
        : 'Maintains the strongest pressure and piece coordination here.',
      motifs: motifs.length ? motifs : ['Top engine choice'],
      winBefore,
      winAfter,
      winDelta,
    };
  }

  return {
    headline: `${san} is a solid move.`,
    detail: altSuggestion
      ? `Keeps the position playable; ${altSuggestion}`
      : 'Develops cleanly without creating weaknesses.',
    motifs: motifs.length ? motifs : ['Solid'],
    winBefore,
    winAfter,
    winDelta,
  };
}
