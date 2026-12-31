/**
 * Cavalier Match Playback Scan & Match Report Stage
 *
 * Original chess debrief experience for Cavalier:
 * 1. Live Match Playback Scan — animates pieces across a live Chessboard while
 *    evaluating each ply (or plays a snappy ~1.4s highlight sweep for already-reviewed
 *    games), streaming the evaluation graph and eval bar in real time.
 * 2. Cavalier Match Report — Cavalier Coach summary with key moments, realistic
 *    White/Black evaluation advantage graph, unified aligned 10-tier Player Accuracy
 *    & Move Breakdown scorecard with handcrafted circular vector medallions,
 *    Estimated Performance Elo, Phase Mastery & 4-Pillar Match DNA, Tempo & Clock
 *    Rhythm telemetry (parsed from PGN %clk tags), and a clean Start Review dock.
 */

import { Chess, START_FEN } from '../core/chess.js';
import { formatEval, evalToWhitePercent, evalToWinPercent, moveWinAccuracy } from '../engine/chess-engine.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let crestUid = 0;

/**
 * Handcrafted circular move-classification medallion specs (10 calibrated tiers).
 * Uses pure geometric paths (zero <defs> IDs, zero system font drift) so hidden
 * stages never shadow visible SVGs and every symbol renders identically across
 * iOS Safari, Android Chrome, and Desktop.
 */
export const GRADE_MEDALLIONS = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilliant',
    color: '#1baca6',
    shade: '#127c78',
    textColor: '#2dd4bf',
    glyph: (color) => `
      <path d="M8.05 5.45H10.55L10.05 12.85H8.55L8.05 5.45Z" fill="${color}"/>
      <circle cx="9.3" cy="15.85" r="1.35" fill="${color}"/>
      <path d="M13.45 5.45H15.95L15.45 12.85H13.95L13.45 5.45Z" fill="${color}"/>
      <circle cx="14.7" cy="15.85" r="1.35" fill="${color}"/>
    `,
  },
  great: {
    key: 'great',
    label: 'Great',
    color: '#5c8bb0',
    shade: '#3f6787',
    textColor: '#7db4df',
    glyph: (color) => `
      <path d="M10.55 5.15H13.45L12.95 13.05H11.05L10.55 5.15Z" fill="${color}"/>
      <circle cx="12" cy="16.2" r="1.5" fill="${color}"/>
    `,
  },
  best: {
    key: 'best',
    label: 'Best',
    color: '#81b64c',
    shade: '#5c8a31',
    textColor: '#96cc5c',
    glyph: (color) => `
      <path d="M12 4.75L13.98 8.76L18.4 9.4L15.2 12.52L15.96 16.92L12 14.84L8.04 16.92L8.8 12.52L5.6 9.4L10.02 8.76L12 4.75Z" fill="${color}" stroke="${color}" stroke-width="0.6" stroke-linejoin="round"/>
    `,
  },
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    color: '#8cc34b',
    shade: '#64922e',
    textColor: '#a3d962',
    glyph: (color) => `
      <rect x="6.2" y="10.55" width="2.65" height="6.15" rx="0.95" fill="${color}"/>
      <path d="M9.9 10.6L11.75 6.4C12.05 5.75 12.9 5.65 13.35 6.15C13.65 6.5 13.75 7.05 13.55 7.65L13.05 9.35H16.25C17.2 9.35 17.85 10.2 17.65 11.15L16.85 15.2C16.65 16.1 15.9 16.7 15.0 16.7H10.55C10.05 16.7 9.75 16.3 9.75 15.8V11.2C9.75 10.95 9.8 10.78 9.9 10.6Z" fill="${color}"/>
    `,
  },
  good: {
    key: 'good',
    label: 'Good',
    color: '#95b37c',
    shade: '#6e8a57',
    textColor: '#a8c68e',
    glyph: (color) => `
      <path d="M6.85 11.75L10.25 15.15L17.25 8.05" fill="none" stroke="${color}" stroke-width="2.65" stroke-linecap="round" stroke-linejoin="round"/>
    `,
  },
  book: {
    key: 'book',
    label: 'Book',
    color: '#a88865',
    shade: '#7c5f42',
    textColor: '#d4b48c',
    glyph: (color) => `
      <path d="M12 7.5C10.35 6.45 8.15 6.25 6.1 6.85V15.35C8.15 14.75 10.35 14.95 12 16.05C13.65 14.95 15.85 14.75 17.9 15.35V6.85C15.85 6.25 13.65 6.45 12 7.5Z" fill="${color}"/>
      <path d="M12 7.5V16.05" stroke="#7c5f42" stroke-width="1.15" stroke-linecap="round"/>
      <path d="M7.7 9.25C8.8 9.05 9.85 9.15 10.65 9.55M7.7 11.45C8.8 11.25 9.85 11.35 10.65 11.75M16.3 9.25C15.2 9.05 14.15 9.15 13.35 9.55M16.3 11.45C15.2 11.25 14.15 11.35 13.35 11.75" stroke="#7c5f42" stroke-width="0.95" stroke-linecap="round" opacity="0.65"/>
    `,
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    color: '#e5a922',
    shade: '#b17e10',
    textColor: '#f5be3e',
    glyph: (color) => `
      <path d="M5.85 8.2C5.85 6.55 7.2 5.45 9.05 5.45C10.9 5.45 12.1 6.5 12.1 8.0C12.1 9.15 11.35 9.85 10.35 10.45C9.65 10.85 9.25 11.25 9.25 12.1V12.55" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="9.25" cy="15.6" r="1.25" fill="${color}"/>
      <path d="M14.95 5.55H17.25L16.78 12.6H15.42L14.95 5.55Z" fill="${color}"/>
      <circle cx="16.1" cy="15.6" r="1.25" fill="${color}"/>
    `,
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    color: '#e58f2a',
    shade: '#b36814',
    textColor: '#f4a340',
    glyph: (color) => `
      <path d="M8.55 8.25C8.55 6.4 10.05 5.25 12.05 5.25C14.1 5.25 15.55 6.4 15.55 8.15C15.55 9.45 14.7 10.25 13.45 10.95C12.6 11.42 12.05 11.9 12.05 12.85V13.3" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="12.05" cy="16.45" r="1.4" fill="${color}"/>
    `,
  },
  miss: {
    key: 'miss',
    label: 'Miss',
    color: '#e06256',
    shade: '#ad3e34',
    textColor: '#f47e73',
    glyph: (color) => `
      <path d="M8.1 7.6L15.9 15.4M15.9 7.6L8.1 15.4" fill="none" stroke="${color}" stroke-width="2.75" stroke-linecap="round"/>
    `,
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    color: '#ca3431',
    shade: '#961f1d',
    textColor: '#ef5350',
    glyph: (color) => `
      <path d="M5.45 8.35C5.45 6.75 6.7 5.65 8.4 5.65C10.05 5.65 11.15 6.65 11.15 8.05C11.15 9.15 10.45 9.8 9.55 10.35C8.9 10.75 8.55 11.15 8.55 11.95V12.35" fill="none" stroke="${color}" stroke-width="2.15" stroke-linecap="round"/>
      <circle cx="8.55" cy="15.4" r="1.2" fill="${color}"/>
      <path d="M12.85 8.35C12.85 6.75 14.1 5.65 15.8 5.65C17.45 5.65 18.55 6.65 18.55 8.05C18.55 9.15 17.85 9.8 16.95 10.35C16.3 10.75 15.95 11.15 15.95 11.95V12.35" fill="none" stroke="${color}" stroke-width="2.15" stroke-linecap="round"/>
      <circle cx="15.95" cy="15.4" r="1.2" fill="${color}"/>
    `,
  },
};

export const GRADE_ORDER = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

/**
 * Render a crisp, dimensional circular SVG medallion for a move classification key.
 */
export function renderGradeIconSvg(gradeKey, size = 24) {
  const spec = GRADE_MEDALLIONS[gradeKey] || GRADE_MEDALLIONS.good;
  return `
    <span class="cv-grade-icon" style="width:${size}px;height:${size}px;" title="${escapeHtml(spec.label)}" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="12.65" r="10.65" fill="${spec.shade}"/>
        <circle cx="12" cy="11.35" r="10.55" fill="${spec.color}"/>
        <path d="M4.1 8.15A9.3 9.3 0 0 1 19.9 8.15A10.4 10.4 0 0 0 4.1 8.15Z" fill="#ffffff" opacity="0.22"/>
        <g transform="translate(0, 0.7)" opacity="0.26">${spec.glyph('#0b0f14')}</g>
        <g>${spec.glyph('#ffffff')}</g>
      </svg>
    </span>
  `;
}

/**
 * Render a compact, realistic White or Black player side crest (minimal King silhouette tile).
 */
function renderSidePieceBadge(sideColor) {
  const isWhite = sideColor === 'w';
  const bg = isWhite ? '#f2efe9' : '#26292e';
  const border = isWhite ? '#d5cfc4' : '#434852';
  const fg = isWhite ? '#22262b' : '#ebe8e0';
  return `
    <span class="cv-side-king" style="background:${bg};border-color:${border};" aria-hidden="true">
      <svg viewBox="0 0 20 20" width="14" height="14" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M10 3.2V6.3M8.4 4.75H11.6" stroke="${fg}" stroke-width="1.45" stroke-linecap="round"/>
        <path d="M6.4 14.3H13.6L14.5 9.1C14.65 8.15 13.85 7.35 12.9 7.55C11.95 7.75 11.15 8.4 10 8.4C8.85 8.4 8.05 7.75 7.1 7.55C6.15 7.35 5.35 8.15 5.5 9.1L6.4 14.3Z" fill="${fg}"/>
        <rect x="5.4" y="15.2" width="9.2" height="1.75" rx="0.85" fill="${fg}"/>
      </svg>
    </span>
  `;
}

/**
 * Original Cavalier Knight Crest medallion for Coach debrief & move coaching.
 */
export function renderCavalierCoachCrest(size = 44) {
  const id = ++crestUid;
  const bgId = `cvCrestBg-${id}`;
  const fillId = `cvKnightFill-${id}`;
  const rimId = `cvCrestRim-${id}`;
  return `
    <span class="cv-coach-crest" style="width:${size}px;height:${size}px;" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="${bgId}" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#272c34"/>
            <stop offset="55%" stop-color="#181c22"/>
            <stop offset="100%" stop-color="#0e1116"/>
          </linearGradient>
          <linearGradient id="${fillId}" x1="15" y1="10" x2="34" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f8fafc"/>
            <stop offset="65%" stop-color="#d6d9df"/>
            <stop offset="100%" stop-color="#a1a8b3"/>
          </linearGradient>
          <linearGradient id="${rimId}" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#81b64c" stop-opacity="0.48"/>
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#${bgId})" stroke="url(#${rimId})" stroke-width="1.4"/>
        <path d="M16 36.5H33.5V33.2H16V36.5Z" fill="url(#${fillId})"/>
        <path d="M18 32C18.4 27 21.8 25.4 23.2 22.8C20.9 23.5 18.6 24.7 16.4 24.3C14.7 24 13.7 22.4 14.3 20.6C15.1 18.2 18.2 14.3 20.2 12.6L19.6 9.8C21.5 9.8 23.2 10.9 24.1 12.1C28.8 12.8 33.4 17.5 33 27.6L32.8 32H18Z" fill="url(#${fillId})"/>
        <circle cx="20.4" cy="16.5" r="1.35" fill="#11151b"/>
        <path d="M25.5 14.5C28.4 15.8 30.5 19.2 30.6 25.4" stroke="#81b64c" stroke-width="1.35" stroke-linecap="round" opacity="0.82"/>
      </svg>
    </span>
  `;
}

/**
 * Compute phase boundaries (Opening -> Middlegame -> Endgame) from mainline positions.
 */
export function detectGamePhases(mainlineNodes, baseFen = START_FEN) {
  const total = mainlineNodes.length;
  if (!total) return { middlegamePly: null, endgamePly: null };

  let middlegamePly = Math.min(total, Math.max(10, Math.round(total * 0.25)));
  let endgamePly = null;

  const g = new Chess(baseFen);
  let sawMiddlegame = false;
  for (let i = 0; i < total; i++) {
    const mv = g.move(mainlineNodes[i].san);
    if (!mv) break;
    const ply = i + 1;
    let minorMajorPts = 0;
    let queens = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = g.board[sq];
      if (!p || p.type === 'k' || p.type === 'p') continue;
      if (p.type === 'q') { minorMajorPts += 9; queens++; }
      else if (p.type === 'r') minorMajorPts += 5;
      else minorMajorPts += 3;
    }
    if (!sawMiddlegame && (ply >= 14 || minorMajorPts <= 52)) {
      middlegamePly = ply;
      sawMiddlegame = true;
    }
    if (endgamePly === null && ply > middlegamePly + 4 && (minorMajorPts <= 26 || (queens === 0 && minorMajorPts <= 32))) {
      endgamePly = ply;
    }
  }

  if (total < 14) middlegamePly = null;
  if (endgamePly !== null && endgamePly >= total - 1) endgamePly = null;
  return { middlegamePly, endgamePly };
}

/**
 * Average Centipawn Loss (ACPL) for a side, capped at 500cp per move.
 */
export function computeSideAcpl(moves, color) {
  const side = (moves || []).filter((m) => m && m.color === color);
  if (!side.length) return null;
  let total = 0;
  for (const m of side) {
    total += Math.min(500, Math.max(0, Number(m.classification?.cpl) || 0));
  }
  return Math.round(total / side.length);
}

/**
 * Estimate a player's single-game Performance Elo (rounded to nearest 50)
 * from game accuracy + ACPL + opponent rating anchor when rated.
 */
function estimatePerformanceElo({ acc, acpl, ownRating, oppRating }) {
  if (!Number.isFinite(acc)) return null;
  const clampedAcc = Math.max(25, Math.min(100, acc));
  // Smooth piecewise performance curve calibrated to club-to-GM benchmarks
  let pureElo;
  if (clampedAcc <= 55) pureElo = 300 + ((clampedAcc - 25) / 30) * 400;
  else if (clampedAcc <= 70) pureElo = 700 + ((clampedAcc - 55) / 15) * 350;
  else if (clampedAcc <= 82) pureElo = 1050 + ((clampedAcc - 70) / 12) * 500;
  else if (clampedAcc <= 92) pureElo = 1550 + ((clampedAcc - 82) / 10) * 650;
  else pureElo = 2200 + ((clampedAcc - 92) / 8) * 650;

  // Mild ACPL penalty/bonus refinement
  if (Number.isFinite(acpl)) {
    pureElo += Math.max(-140, Math.min(120, (55 - acpl) * 1.4));
  }

  const opp = Number(oppRating);
  const own = Number(ownRating);
  let blended = pureElo;
  if (Number.isFinite(opp) && opp >= 200 && opp <= 3200) {
    const anchor = Number.isFinite(own) && own >= 200 ? (own * 0.4 + opp * 0.6) : opp;
    // Blend 68% pure accuracy performance with 32% rating pool context
    blended = pureElo * 0.68 + (anchor + (clampedAcc - 66) * 24) * 0.32;
  }

  const rounded = Math.round(blended / 50) * 50;
  return Math.max(250, Math.min(2900, rounded));
}

function gradeForScore(score) {
  if (!Number.isFinite(score)) return 'good';
  if (score >= 90) return 'best';
  if (score >= 80) return 'excellent';
  if (score >= 68) return 'good';
  if (score >= 55) return 'inaccuracy';
  if (score >= 42) return 'mistake';
  return 'blunder';
}

function meanMoveAccuracy(movesSlice) {
  if (!movesSlice || !movesSlice.length) return null;
  let sum = 0;
  for (const m of movesSlice) {
    if (m.classification?.key === 'book') {
      sum += 100;
    } else {
      const wbW = evalToWinPercent(m.beforeCp);
      const waW = evalToWinPercent(m.afterCp);
      const wb = m.color === 'w' ? wbW : 100 - wbW;
      const wa = m.color === 'w' ? waW : 100 - waW;
      sum += moveWinAccuracy(wb, wa);
    }
  }
  return Math.round((sum / movesSlice.length) * 10) / 10;
}

/**
 * Compute deep original Cavalier Match Telemetry:
 * - Phase accuracy (Opening / Middlegame / Endgame) for White & Black
 * - 4-Pillar Match DNA (Opening Prep, Tactics, Strategy, Endgame) per side
 * - Combat highlights (Best Streak, Biggest Eval Swing, Checks, Captures)
 * - Clock & Tempo telemetry parsed from PGN `[%clk ...]` tags when available
 */
function computeMatchTelemetry({ savedGame, reviewData, phases }) {
  const moves = reviewData?.moves || [];
  const midStart = phases?.middlegamePly || (moves.length + 1);
  const endStart = phases?.endgamePly || (moves.length + 1);

  const byPhase = {
    opening: { w: [], b: [] },
    middlegame: { w: [], b: [] },
    endgame: { w: [], b: [] },
  };

  let checks = 0;
  let captures = 0;
  let biggestSwing = null;

  const streaks = { w: { cur: 0, best: 0 }, b: { cur: 0, best: 0 } };
  const strongSet = new Set(['brilliant', 'great', 'best', 'excellent', 'book']);

  for (const m of moves) {
    if (!m) continue;
    const c = m.color === 'b' ? 'b' : 'w';
    if (m.ply < midStart) byPhase.opening[c].push(m);
    else if (m.ply < endStart) byPhase.middlegame[c].push(m);
    else byPhase.endgame[c].push(m);

    if (m.san?.includes('+') || m.san?.includes('#')) checks++;
    if (m.san?.includes('x')) captures++;

    if (strongSet.has(m.classification?.key)) {
      streaks[c].cur++;
      if (streaks[c].cur > streaks[c].best) streaks[c].best = streaks[c].cur;
    } else {
      streaks[c].cur = 0;
    }

    const winSwing = Math.abs(evalToWinPercent(m.afterCp) - evalToWinPercent(m.beforeCp));
    if (!biggestSwing || winSwing > biggestSwing.winSwing) {
      biggestSwing = {
        ply: m.ply,
        san: m.san,
        color: c,
        winSwing: Math.round(winSwing),
        gradeKey: m.classification?.key || 'mistake',
      };
    }
  }

  const phaseAcc = {
    opening: { w: meanMoveAccuracy(byPhase.opening.w), b: meanMoveAccuracy(byPhase.opening.b) },
    middlegame: { w: meanMoveAccuracy(byPhase.middlegame.w), b: meanMoveAccuracy(byPhase.middlegame.b) },
    endgame: { w: meanMoveAccuracy(byPhase.endgame.w), b: meanMoveAccuracy(byPhase.endgame.b) },
  };

  function buildDnaFor(color) {
    const sideMoves = moves.filter((m) => m.color === color);
    const tacticalMoves = sideMoves.filter((m) => {
      const forcing = m.san?.includes('x') || m.san?.includes('+') || m.san?.includes('=');
      const sharp = Math.abs((m.afterCp || 0) - (m.beforeCp || 0)) >= 75;
      return forcing || sharp;
    });
    const positionalMoves = sideMoves.filter((m) => !tacticalMoves.includes(m) && m.classification?.key !== 'book');

    const opScore = phaseAcc.opening[color];
    const tacScore = meanMoveAccuracy(tacticalMoves.length ? tacticalMoves : sideMoves);
    const posScore = meanMoveAccuracy(positionalMoves.length ? positionalMoves : sideMoves);
    const endScore = phaseAcc.endgame[color];

    const bookCount = reviewData.counts?.[color]?.book || 0;
    const tactFinds = (reviewData.counts?.[color]?.brilliant || 0) + (reviewData.counts?.[color]?.great || 0);
    const quietAcpl = positionalMoves.length ? computeSideAcpl(positionalMoves, color) : computeSideAcpl(sideMoves, color);

    return [
      {
        id: 'opening',
        label: 'Opening',
        score: opScore,
        grade: gradeForScore(opScore),
        note: bookCount > 0 ? `${bookCount} theory move${bookCount === 1 ? '' : 's'} played` : `${byPhase.opening[color].length} opening moves`,
      },
      {
        id: 'tactics',
        label: 'Tactics',
        score: tacScore,
        grade: gradeForScore(tacScore),
        note: tactFinds > 0
          ? `${tactFinds} sharp find${tactFinds === 1 ? '' : 's'} · ${tacticalMoves.length} forcing`
          : `${tacticalMoves.length} forcing position${tacticalMoves.length === 1 ? '' : 's'}`,
      },
      {
        id: 'strategy',
        label: 'Strategy',
        score: posScore,
        grade: gradeForScore(posScore),
        note: quietAcpl !== null ? `${quietAcpl} avg cp drift on quiet moves` : 'Balanced maneuvering',
      },
      {
        id: 'endgame',
        label: 'Endgame',
        score: endScore,
        grade: endScore !== null ? gradeForScore(endScore) : 'good',
        note: endScore !== null ? `${byPhase.endgame[color].length} endgame moves` : 'Decided before endgame',
      },
    ];
  }

  // Parse optional `[%clk H:MM:SS.d]` clock timestamps from savedGame.pgn
  const clockTelemetry = parsePgnClockTelemetry(savedGame?.pgn, savedGame?.timeControl, moves.length, phases);

  return {
    phaseAcc,
    dna: { w: buildDnaFor('w'), b: buildDnaFor('b') },
    streaks: { w: streaks.w.best, b: streaks.b.best },
    checks,
    captures,
    biggestSwing,
    clock: clockTelemetry,
  };
}

function parseClockSeconds(str) {
  const parts = String(str || '').trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

function parseTimeControlInfo(tcStr) {
  const raw = String(tcStr || '').trim();
  const m = raw.match(/(\d+)(?:\+(\d+))?/);
  if (!m) return { baseSec: null, incSec: 0 };
  const base = Number(m[1]);
  const inc = Number(m[2] || 0);
  // Chess.com sends raw seconds (e.g. "600", "180+2"); short labels might be minutes ("10+0")
  const baseSec = base >= 30 ? base : base * 60;
  return { baseSec, incSec: Number.isFinite(inc) ? inc : 0 };
}

function formatDurationCompact(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

function parsePgnClockTelemetry(pgn, timeControl, totalPlies, phases) {
  if (!pgn || typeof pgn !== 'string' || !pgn.includes('%clk')) return null;
  const clkMatches = [...pgn.matchAll(/\[%clk\s+([0-9:.]+)\]/g)];
  if (clkMatches.length < 4) return null;

  const { baseSec, incSec } = parseTimeControlInfo(timeControl);
  const midStart = phases?.middlegamePly || (totalPlies + 1);
  const endStart = phases?.endgamePly || (totalPlies + 1);

  const prevClk = { w: baseSec, b: baseSec };
  const perPly = [];
  const phaseTime = {
    opening: { w: 0, b: 0 },
    middlegame: { w: 0, b: 0 },
    endgame: { w: 0, b: 0 },
  };
  const totals = { w: 0, b: 0, wMoves: 0, bMoves: 0 };
  let deepest = null;

  const count = Math.min(clkMatches.length, totalPlies || clkMatches.length);
  for (let i = 0; i < count; i++) {
    const ply = i + 1;
    const color = i % 2 === 0 ? 'w' : 'b';
    const remSec = parseClockSeconds(clkMatches[i][1]);
    if (remSec === null) {
      perPly.push({ ply, color, spent: 0 });
      continue;
    }
    let spent = 0;
    if (prevClk[color] !== null && prevClk[color] !== undefined) {
      spent = Math.max(0, prevClk[color] - remSec + incSec);
      // Guard against first-move baseSec mismatch if header omitted base time
      if (i < 2 && baseSec === null) spent = 0;
    }
    prevClk[color] = remSec;
    perPly.push({ ply, color, spent });

    if (ply < midStart) phaseTime.opening[color] += spent;
    else if (ply < endStart) phaseTime.middlegame[color] += spent;
    else phaseTime.endgame[color] += spent;

    totals[color] += spent;
    totals[color === 'w' ? 'wMoves' : 'bMoves'] += 1;

    if (!deepest || spent > deepest.spent) {
      deepest = { ply, color, spent };
    }
  }

  if (totals.w + totals.b < 3) return null;

  return {
    perPly,
    phaseTime,
    avgSec: {
      w: totals.wMoves ? (totals.w / totals.wMoves).toFixed(1) : '—',
      b: totals.bMoves ? (totals.b / totals.bMoves).toFixed(1) : '—',
    },
    deepest,
  };
}

function renderTempoPulseSvg(clock, phases) {
  if (!clock?.perPly?.length) return '';
  const W = 520;
  const H = 88;
  const midY = H / 2;
  const list = clock.perPly;
  const maxSpent = Math.max(6, ...list.map((d) => d.spent));
  const fullPairs = Math.max(1, Math.ceil(list.length / 2));
  const slotW = W / fullPairs;
  const barW = Math.max(2.2, Math.min(8, slotW * 0.68));

  const bars = list.map((d) => {
    const pairIdx = Math.floor((d.ply - 1) / 2);
    const x = pairIdx * slotW + (slotW - barW) / 2;
    const h = Math.max(2, (d.spent / maxSpent) * (midY - 8));
    const isPeak = clock.deepest && clock.deepest.ply === d.ply;
    if (d.color === 'w') {
      const fill = isPeak ? '#e5a922' : '#e6e2d8';
      return `<rect x="${x.toFixed(1)}" y="${(midY - h - 1).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.2" fill="${fill}"/>`;
    }
    const fill = isPeak ? '#e5a922' : '#64748b';
    return `<rect x="${x.toFixed(1)}" y="${(midY + 1).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.2" fill="${fill}"/>`;
  }).join('');

  const phaseLines = [];
  if (phases?.middlegamePly && phases.middlegamePly < list.length) {
    const px = Math.floor((phases.middlegamePly - 1) / 2) * slotW;
    phaseLines.push(`<line x1="${px.toFixed(1)}" y1="4" x2="${px.toFixed(1)}" y2="${H - 4}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="2,3" stroke-width="1"/>`);
  }
  if (phases?.endgamePly && phases.endgamePly < list.length) {
    const px = Math.floor((phases.endgamePly - 1) / 2) * slotW;
    phaseLines.push(`<line x1="${px.toFixed(1)}" y1="4" x2="${px.toFixed(1)}" y2="${H - 4}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="2,3" stroke-width="1"/>`);
  }

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cv-tempo-svg" preserveAspectRatio="none" role="img" aria-label="Move thinking time chart">
      <rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#16191e"/>
      <line x1="0" y1="${midY}" x2="${W}" y2="${midY}" stroke="rgba(148,163,184,0.28)" stroke-width="1"/>
      ${phaseLines.join('')}
      ${bars}
    </svg>
  `;
}

/**
 * Render the interactive White/Black Evaluation Advantage Graph (used both live
 * during scan and interactively inside the Match Report).
 */
export function renderMomentumWaveSvg({
  evals,
  moves = [],
  totalPlies = 0,
  activePly = null,
  phases = {},
  interactive = true,
  svgId = 'cv-report-wave-svg',
}) {
  const W = 520;
  const H = 128;
  const midY = H / 2;
  const n = Math.max(2, totalPlies + 1, evals.length);
  const stepX = W / (n - 1);

  const pts = evals.map((cp, i) => {
    const clamped = Math.max(-700, Math.min(700, Number(cp) || 0));
    const y = midY - (clamped / 700) * (midY - 12);
    const x = i * stepX;
    return { x, y, i, cp: clamped };
  });

  const linePath = pts.length
    ? pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    : `M0,${midY} L${W},${midY}`;

  const lastPt = pts[pts.length - 1] || { x: 0, y: midY };
  const areaWhitePath = pts.length > 1
    ? `${linePath} L${lastPt.x.toFixed(1)},${H} L0,${H} Z`
    : '';

  const phaseLines = [];
  if (phases?.middlegamePly && phases.middlegamePly < n - 1) {
    const px = phases.middlegamePly * stepX;
    phaseLines.push(`
      <line x1="${px.toFixed(1)}" y1="5" x2="${px.toFixed(1)}" y2="${H - 5}" stroke="rgba(161,168,179,0.34)" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${(px + 5).toFixed(1)}" y="14" fill="rgba(226,232,240,0.68)" font-size="8.5" font-weight="700" font-family="Inter,system-ui,sans-serif" letter-spacing="0.08em">MIDDLEGAME</text>
    `);
  }
  if (phases?.endgamePly && phases.endgamePly < n - 1) {
    const px = phases.endgamePly * stepX;
    phaseLines.push(`
      <line x1="${px.toFixed(1)}" y1="5" x2="${px.toFixed(1)}" y2="${H - 5}" stroke="rgba(161,168,179,0.34)" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${(px + 5).toFixed(1)}" y="14" fill="rgba(226,232,240,0.68)" font-size="8.5" font-weight="700" font-family="Inter,system-ui,sans-serif" letter-spacing="0.08em">ENDGAME</text>
    `);
  }

  const markers = (moves || [])
    .filter((m) => m && ['blunder', 'miss', 'mistake', 'brilliant', 'great'].includes(m.classification?.key))
    .map((m) => {
      const pt = pts[m.ply];
      if (!pt) return '';
      const spec = GRADE_MEDALLIONS[m.classification.key];
      const fill = spec ? spec.color : m.classification.color;
      const r = m.classification.key === 'blunder' ? 4.3 : 3.5;
      return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${r}" fill="${fill}" stroke="#16181c" stroke-width="1.4"/>`;
    })
    .join('');

  const curPt = activePly !== null && activePly !== undefined && pts[activePly]
    ? pts[activePly]
    : (pts.length ? lastPt : null);

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cv-wave-svg${interactive ? ' interactive' : ''}" id="${svgId}" preserveAspectRatio="none" role="img" aria-label="Evaluation advantage graph">
      <rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#1b1e23"/>
      ${areaWhitePath ? `<path d="${areaWhitePath}" fill="#dcd7cd" opacity="0.9"/>` : ''}
      <line x1="0" y1="${midY}" x2="${W}" y2="${midY}" stroke="rgba(128,134,145,0.45)" stroke-dasharray="3,3" stroke-width="1"/>
      ${phaseLines.join('')}
      <path d="${linePath}" fill="none" stroke="#9ea6b2" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      ${markers}
      ${
        curPt
          ? `<line x1="${curPt.x.toFixed(1)}" y1="4" x2="${curPt.x.toFixed(1)}" y2="${H - 4}" stroke="#81b64c" stroke-width="1.5" opacity="0.9"/>
             <circle cx="${curPt.x.toFixed(1)}" cy="${curPt.y.toFixed(1)}" r="4.2" fill="#81b64c" stroke="#ffffff" stroke-width="1.5"/>`
          : ''
      }
    </svg>
  `;
}

/**
 * Build Cavalier's original deterministic Coach Match Narrative + clickable turning points.
 */
function buildMatchNarrative({ savedGame, reviewData, phases }) {
  const userColor = savedGame?.userColor === 'b' ? 'b' : 'w';
  const sideMoves = reviewData.moves.filter((m) => m.color === userColor);
  const fullMoves = Math.ceil(reviewData.moves.length / 2);
  const userAcc = userColor === 'w' ? reviewData.whiteAcc : reviewData.blackAcc;

  const midStart = phases?.middlegamePly || 15;
  const endStart = phases?.endgamePly || 9999;

  const phaseIssues = { opening: [], middlegame: [], endgame: [] };
  for (const m of sideMoves) {
    if (!['blunder', 'miss', 'mistake', 'inaccuracy'].includes(m.classification?.key)) continue;
    if (m.ply < midStart) phaseIssues.opening.push(m);
    else if (m.ply < endStart) phaseIssues.middlegame.push(m);
    else phaseIssues.endgame.push(m);
  }

  const totalBlunders = sideMoves.filter((m) => m.classification?.key === 'blunder').length;
  const totalMisses = sideMoves.filter((m) => m.classification?.key === 'miss').length;
  const totalMistakes = sideMoves.filter((m) => m.classification?.key === 'mistake').length;
  const totalBrilliants = sideMoves.filter((m) => ['brilliant', 'great'].includes(m.classification?.key)).length;

  const outcome = savedGame?.outcome;
  let headline;
  if (outcome === 'win') {
    headline = totalBlunders === 0
      ? `Commanding victory in ${fullMoves} moves.`
      : `Resilient win in ${fullMoves} moves — with ${totalBlunders} sharp swing${totalBlunders === 1 ? '' : 's'} to tighten up.`;
  } else if (outcome === 'loss') {
    const major = totalBlunders + totalMisses + totalMistakes;
    headline = major > 0
      ? `Tough defeat — ${major} critical moment${major === 1 ? '' : 's'} swung the balance.`
      : `Hard-fought defeat over ${fullMoves} moves despite disciplined play.`;
  } else if (outcome === 'draw') {
    headline = `Balanced draw across ${fullMoves} moves${Number.isFinite(userAcc) ? ` (${userAcc.toFixed(1)}% accuracy)` : ''}.`;
  } else {
    headline = `Full ${fullMoves}-move Stockfish 19 review complete.`;
  }

  const phaseParts = [];
  for (const [key, label] of [['opening', 'Opening'], ['middlegame', 'Middlegame'], ['endgame', 'Endgame']]) {
    const arr = phaseIssues[key];
    if (!arr.length) continue;
    const b = arr.filter((m) => m.classification.key === 'blunder').length;
    const ms = arr.filter((m) => m.classification.key === 'miss').length;
    const mi = arr.filter((m) => m.classification.key === 'mistake').length;
    const inacc = arr.filter((m) => m.classification.key === 'inaccuracy').length;
    const chips = [];
    if (b) chips.push(`<span class="cv-inline-stat">${renderGradeIconSvg('blunder', 15)}<span>${b}</span></span>`);
    if (ms) chips.push(`<span class="cv-inline-stat">${renderGradeIconSvg('miss', 15)}<span>${ms}</span></span>`);
    if (mi) chips.push(`<span class="cv-inline-stat">${renderGradeIconSvg('mistake', 15)}<span>${mi}</span></span>`);
    if (inacc) chips.push(`<span class="cv-inline-stat">${renderGradeIconSvg('inaccuracy', 15)}<span>${inacc}</span></span>`);
    phaseParts.push(`<span class="cv-phase-note"><strong>${label}:</strong> ${chips.join(' ')}</span>`);
  }

  let subHtml;
  if (phaseParts.length) {
    subHtml = phaseParts.join(' <span class="cv-sep">·</span> ');
  } else if (totalBrilliants > 0) {
    subHtml = `Sharp precision with <strong>${totalBrilliants}</strong> key tactical find${totalBrilliants === 1 ? '' : 's'} and zero major errors.`;
  } else {
    subHtml = `Clean, disciplined chess across every phase. Step through the board to inspect top lines.`;
  }

  const candidates = sideMoves.filter((m) => ['blunder', 'miss', 'mistake', 'brilliant', 'great'].includes(m.classification?.key));
  const pool = candidates.length
    ? candidates
    : reviewData.moves.filter((m) => ['blunder', 'miss', 'mistake', 'brilliant', 'great'].includes(m.classification?.key));
  const turningPoints = [...pool]
    .sort((a, b) => (b.classification?.cpl || 0) - (a.classification?.cpl || 0))
    .slice(0, 3)
    .sort((a, b) => a.ply - b.ply);

  return { headline, subHtml, turningPoints };
}

/**
 * Render the Live Match Playback Scan shell HTML.
 */
export function renderPlaybackScanHtml({
  title,
  subtitle,
  isHighlightReplay,
  totalPlies,
  kickerText = '',
  footText = '',
}) {
  const kicker = kickerText || (isHighlightReplay ? 'CAVALIER MATCH REPLAY' : 'STOCKFISH 19 WASM · LIVE SCAN');
  return `
    <div class="cv-scan-shell">
      <div class="cv-scan-card">
        <div class="cv-scan-head">
          <div class="cv-scan-head-copy">
            <div class="cv-scan-kicker">
              <span class="cv-scan-pulse-dot" aria-hidden="true"></span>
              <span id="cv-scan-kicker-text">${escapeHtml(kicker)}</span>
            </div>
            <h2 class="cv-scan-title">${escapeHtml(title)}</h2>
            ${subtitle ? `<div class="cv-scan-sub">${escapeHtml(subtitle)}</div>` : ''}
          </div>
          <button type="button" class="cv-glass-pill-btn" id="cv-scan-skip">
            ${isHighlightReplay ? 'Skip →' : 'Cancel'}
          </button>
        </div>

        <div class="cv-scan-stage">
          <div class="cv-scan-eval" aria-hidden="true">
            <div class="cv-scan-eval-fill" id="cv-scan-eval-fill" style="height:50%;"></div>
            <span class="cv-scan-eval-tag" id="cv-scan-eval-tag">0.0</span>
          </div>
          <div class="cv-scan-board-wrap">
            <div id="cv-scan-board-mount"></div>
            <div class="cv-scan-sweep-glow" aria-hidden="true"></div>
          </div>
        </div>

        <div class="cv-scan-telemetry">
          <div class="cv-scan-telem-row">
            <span class="cv-scan-move-pill" id="cv-scan-move-pill">Starting position</span>
            <span class="cv-scan-counter" id="cv-scan-counter">0 / ${totalPlies} plies</span>
          </div>
          <div class="cv-scan-wave-box" id="cv-scan-wave-box">
            ${renderMomentumWaveSvg({ evals: [0], totalPlies, interactive: false, svgId: 'cv-scan-wave-svg' })}
          </div>
          <div class="cv-scan-bar-track">
            <div class="cv-scan-bar-fill" id="cv-scan-bar-fill" style="width:4%;"></div>
          </div>
          <div class="cv-scan-foot" id="cv-scan-foot">
            ${escapeHtml(footText || (isHighlightReplay ? 'Replaying match highlights & loading your Match Report…' : 'Initializing Stockfish 19…'))}
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Update the live playback scan widgets during warmup playback, replay, or engine sweep.
 */
export function updatePlaybackScanUi(rootEl, {
  ply,
  totalPlies,
  san,
  color,
  evalCp,
  evals,
  orientation = 'w',
  statusText = '',
  kickerText = '',
  progressPct = null,
  counterText = '',
  moveText = '',
}) {
  if (!rootEl) return;
  const pct = Number.isFinite(progressPct)
    ? Math.min(100, Math.max(3, Math.round(progressPct)))
    : (totalPlies > 0 ? Math.min(100, Math.max(4, Math.round((ply / totalPlies) * 100))) : 100);

  if (kickerText) {
    const kickerEl = rootEl.querySelector('#cv-scan-kicker-text');
    if (kickerEl) kickerEl.textContent = kickerText;
  }

  const bar = rootEl.querySelector('#cv-scan-bar-fill');
  if (bar) bar.style.width = `${pct}%`;

  const counter = rootEl.querySelector('#cv-scan-counter');
  if (counter) {
    counter.textContent = counterText || `${ply} / ${totalPlies} plies · ${pct}%`;
  }

  const movePill = rootEl.querySelector('#cv-scan-move-pill');
  if (movePill) {
    if (moveText) {
      movePill.textContent = moveText;
    } else if (ply > 0 && san) {
      const mn = Math.floor((ply - 1) / 2) + 1;
      const dot = color === 'w' ? '.' : '...';
      const evalTxt = formatEval(evalCp || 0, null);
      movePill.textContent = `${mn}${dot} ${san}  ·  ${evalTxt}`;
    } else {
      movePill.textContent = 'Starting position';
    }
  }

  if (evalCp !== null && evalCp !== undefined) {
    const whitePct = evalToWhitePercent(evalCp || 0, null);
    const evalFill = rootEl.querySelector('#cv-scan-eval-fill');
    if (evalFill) {
      evalFill.style.height = `${orientation === 'b' ? 100 - whitePct : whitePct}%`;
    }
    const evalTag = rootEl.querySelector('#cv-scan-eval-tag');
    if (evalTag) evalTag.textContent = formatEval(evalCp || 0, null);
  }

  if (statusText) {
    const foot = rootEl.querySelector('#cv-scan-foot');
    if (foot) foot.textContent = statusText;
  }

  const waveBox = rootEl.querySelector('#cv-scan-wave-box');
  if (waveBox && evals && evals.length) {
    waveBox.innerHTML = renderMomentumWaveSvg({
      evals,
      totalPlies,
      activePly: evals.length - 1,
      interactive: false,
      svgId: 'cv-scan-wave-svg',
    });
  }
}

function renderDnaGridHtml(pillars) {
  return pillars.map((p) => {
    const pct = Number.isFinite(p.score) ? Math.max(0, Math.min(100, Math.round(p.score))) : null;
    const spec = GRADE_MEDALLIONS[p.grade] || GRADE_MEDALLIONS.good;
    return `
      <div class="cv-dna-tile">
        <div class="cv-dna-top">
          <span class="cv-dna-name">${escapeHtml(p.label)}</span>
          ${pct !== null ? renderGradeIconSvg(p.grade, 20) : '<span class="cv-dna-na">—</span>'}
        </div>
        <div class="cv-dna-score-row">
          <span class="cv-dna-val">${pct !== null ? `${pct}%` : 'N/A'}</span>
          <span class="cv-dna-bar-track">
            <span class="cv-dna-bar-fill" style="width:${pct !== null ? pct : 0}%;background:${spec.color};"></span>
          </span>
        </div>
        <div class="cv-dna-note">${escapeHtml(p.note)}</div>
      </div>
    `;
  }).join('');
}

function renderEloMeterHtml(elo) {
  const totalBars = 14;
  const ratio = Number.isFinite(elo) ? Math.max(0, Math.min(1, (elo - 300) / 2500)) : 0;
  const lit = Math.max(1, Math.round(ratio * totalBars));
  const bars = [];
  for (let i = 0; i < totalBars; i++) {
    bars.push(`<span class="cv-elo-seg${i < lit ? ' on' : ''}"></span>`);
  }
  return `<div class="cv-elo-meter" aria-hidden="true">${bars.join('')}</div>`;
}

/**
 * Render the complete Cavalier Match Report view (Stage 2).
 */
export function renderMatchReportHtml({
  savedGame,
  reviewData,
  mainlineNodes,
  baseFen = START_FEN,
  savedReviewMeta = null,
}) {
  const whiteName = savedGame?.white || 'White';
  const blackName = savedGame?.black || 'Black';
  const whiteRating = savedGame?.whiteRating || '';
  const blackRating = savedGame?.blackRating || '';
  const userColor = savedGame?.userColor || null;
  const defaultDnaSide = userColor === 'b' ? 'b' : 'w';

  const phases = detectGamePhases(mainlineNodes, baseFen);
  const narrative = buildMatchNarrative({ savedGame, reviewData, phases });
  const wAcpl = computeSideAcpl(reviewData.moves, 'w');
  const bAcpl = computeSideAcpl(reviewData.moves, 'b');
  const telemetry = computeMatchTelemetry({ savedGame, reviewData, phases });

  const wPerfElo = estimatePerformanceElo({
    acc: reviewData.whiteAcc,
    acpl: wAcpl,
    ownRating: whiteRating,
    oppRating: blackRating,
  });
  const bPerfElo = estimatePerformanceElo({
    acc: reviewData.blackAcc,
    acpl: bAcpl,
    ownRating: blackRating,
    oppRating: whiteRating,
  });

  const wDelta = wPerfElo && Number(whiteRating) > 0 ? wPerfElo - Number(whiteRating) : null;
  const bDelta = bPerfElo && Number(blackRating) > 0 ? bPerfElo - Number(blackRating) : null;

  const mistakes = reviewData.moves.filter((m) =>
    ['mistake', 'miss', 'blunder'].includes(m.classification?.key)
  );
  const allIssues = reviewData.moves.filter((m) =>
    ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(m.classification?.key)
  );

  const whiteAccText = Number.isFinite(reviewData.whiteAcc) ? reviewData.whiteAcc.toFixed(1) : '—';
  const blackAccText = Number.isFinite(reviewData.blackAcc) ? reviewData.blackAcc.toFixed(1) : '—';

  const openingTitle = [savedGame?.openingEco, savedGame?.openingName].filter(Boolean).join(' · ');
  const engineId = reviewData?.engine || savedReviewMeta?.engine;
  const engineLabel = engineId === 'stockfish19-cloud'
    ? 'Stockfish 19 Cloud'
    : (engineId === 'stockfish19' || !savedReviewMeta?.preset
      ? 'Stockfish 19 WASM'
      : `${savedReviewMeta.preset} engine`);

  const swingMove = telemetry.biggestSwing;
  const swingLabel = swingMove
    ? `${Math.floor((swingMove.ply - 1) / 2) + 1}${swingMove.color === 'w' ? '.' : '...'} ${swingMove.san}`
    : '—';

  return `
    <div class="cv-report-shell">
      <!-- Cavalier Coach Debrief Card -->
      <section class="cv-report-card cv-coach-debrief">
        <div class="cv-debrief-row">
          ${renderCavalierCoachCrest(44)}
          <div class="cv-debrief-body">
            <div class="cv-debrief-kicker">
              <span>GAME REVIEW</span>
              ${openingTitle ? `<span class="cv-opening-chip">${escapeHtml(openingTitle)}</span>` : ''}
            </div>
            <h2 class="cv-debrief-head">${escapeHtml(narrative.headline)}</h2>
            <div class="cv-debrief-sub">${narrative.subHtml}</div>
          </div>
        </div>

        ${
          narrative.turningPoints.length
            ? `<div class="cv-turning-strip">
                <span class="cv-turning-lbl">Key moments</span>
                <div class="cv-turning-chips">
                  ${narrative.turningPoints.map((m) => {
                    const mn = Math.floor((m.ply - 1) / 2) + 1;
                    const dot = m.color === 'w' ? '.' : '...';
                    return `
                      <button type="button" class="cv-tp-chip" data-report-jump-ply="${m.ply}">
                        ${renderGradeIconSvg(m.classification.key, 18)}
                        <span class="an-mono">${mn}${dot} ${escapeHtml(m.san)}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>`
            : ''
        }
      </section>

      <!-- Evaluation Advantage Graph -->
      <section class="cv-report-card cv-wave-card">
        <div class="cv-card-top">
          <span class="cv-card-kicker">EVALUATION GRAPH</span>
          <span class="cv-card-hint">Tap to inspect position</span>
        </div>
        ${renderMomentumWaveSvg({
          evals: reviewData.evals,
          moves: reviewData.moves,
          totalPlies: mainlineNodes.length,
          activePly: mainlineNodes.length,
          phases,
          interactive: true,
          svgId: 'cv-report-wave-svg',
        })}
      </section>

      <!-- Unified Realistic 10-Tier Scorecard -->
      <section class="cv-report-card cv-scorecard">
        <div class="cv-sc-grid cv-sc-players">
          <div class="cv-sc-col-title">Players</div>
          <div class="cv-sc-player${userColor === 'w' ? ' is-you' : ''}">
            ${renderSidePieceBadge('w')}
            <div class="cv-sc-player-name" title="${escapeHtml(whiteName)}">${escapeHtml(whiteName)}</div>
            <div class="cv-sc-player-meta">
              ${whiteRating ? `<span>${escapeHtml(whiteRating)}</span>` : ''}
              ${userColor === 'w' ? '<span class="cv-you-pill">YOU</span>' : ''}
            </div>
          </div>
          <div class="cv-sc-vs" aria-hidden="true"></div>
          <div class="cv-sc-player${userColor === 'b' ? ' is-you' : ''}">
            ${renderSidePieceBadge('b')}
            <div class="cv-sc-player-name" title="${escapeHtml(blackName)}">${escapeHtml(blackName)}</div>
            <div class="cv-sc-player-meta">
              ${blackRating ? `<span>${escapeHtml(blackRating)}</span>` : ''}
              ${userColor === 'b' ? '<span class="cv-you-pill">YOU</span>' : ''}
            </div>
          </div>
        </div>

        <div class="cv-sc-grid cv-sc-acc-row">
          <div class="cv-sc-acc-label">Accuracy</div>
          <div class="cv-sc-acc-cell">
            <span class="cv-acc-tile white">${escapeHtml(whiteAccText)}</span>
          </div>
          <div class="cv-sc-spine" aria-hidden="true"></div>
          <div class="cv-sc-acc-cell">
            <span class="cv-acc-tile black">${escapeHtml(blackAccText)}</span>
          </div>
        </div>

        <div class="cv-sc-ledger">
          ${GRADE_ORDER.map((key) => {
            const spec = GRADE_MEDALLIONS[key];
            const wCount = reviewData.counts?.w?.[key] || 0;
            const bCount = reviewData.counts?.b?.[key] || 0;
            return `
              <div class="cv-sc-grid cv-sc-row">
                <span class="cv-sc-row-label">${escapeHtml(spec.label)}</span>
                <span class="cv-sc-count${wCount ? ' has-val' : ''}"${wCount ? ` style="color:${spec.textColor};"` : ''}>${wCount}</span>
                <span class="cv-sc-spine">${renderGradeIconSvg(key, 24)}</span>
                <span class="cv-sc-count${bCount ? ' has-val' : ''}"${bCount ? ` style="color:${spec.textColor};"` : ''}>${bCount}</span>
              </div>
            `;
          }).join('')}
        </div>

        <div class="cv-sc-grid cv-sc-acpl-row">
          <span class="cv-sc-acpl-label">Avg. Loss (ACPL)</span>
          <span class="cv-sc-acpl-val">${wAcpl !== null ? wAcpl : '—'}</span>
          <span class="cv-sc-spine cv-sc-acpl-dot" aria-hidden="true">·</span>
          <span class="cv-sc-acpl-val">${bAcpl !== null ? bAcpl : '—'}</span>
        </div>

        <div class="cv-sc-footnote">
          <span>${mainlineNodes.length} plies · ${escapeHtml(engineLabel)}</span>
          <span>Fixed-node deterministic</span>
        </div>
      </section>

      <!-- Cavalier Performance Rating Card (Original Match Elo Gauge) -->
      <section class="cv-report-card cv-perf-card">
        <div class="cv-card-top">
          <span class="cv-card-kicker">MATCH PERFORMANCE RATING</span>
          <span class="cv-card-hint">Estimated strength</span>
        </div>
        <div class="cv-perf-grid">
          <div class="cv-perf-side">
            <div class="cv-perf-head">
              <span class="cv-perf-name">${escapeHtml(whiteName)}</span>
              ${wDelta !== null ? `<span class="cv-perf-delta ${wDelta >= 0 ? 'pos' : 'neg'}">${wDelta >= 0 ? '+' : ''}${wDelta}</span>` : ''}
            </div>
            <div class="cv-perf-elo-row">
              <span class="cv-acc-tile white cv-elo-tile">${wPerfElo || '—'}</span>
            </div>
            ${renderEloMeterHtml(wPerfElo)}
          </div>
          <div class="cv-perf-side">
            <div class="cv-perf-head">
              <span class="cv-perf-name">${escapeHtml(blackName)}</span>
              ${bDelta !== null ? `<span class="cv-perf-delta ${bDelta >= 0 ? 'pos' : 'neg'}">${bDelta >= 0 ? '+' : ''}${bDelta}</span>` : ''}
            </div>
            <div class="cv-perf-elo-row">
              <span class="cv-acc-tile black cv-elo-tile">${bPerfElo || '—'}</span>
            </div>
            ${renderEloMeterHtml(bPerfElo)}
          </div>
        </div>
        <div class="cv-elo-scale" aria-hidden="true">
          <span>400</span><span>1200</span><span>2000</span><span>2800</span>
        </div>
      </section>

      <!-- Phase Mastery & 4-Pillar Match DNA Card -->
      <section class="cv-report-card cv-dna-card">
        <div class="cv-card-top">
          <span class="cv-card-kicker">PHASE MASTERY &amp; MATCH DNA</span>
          <div class="cv-dna-switch" role="tablist" aria-label="Player DNA side">
            <button type="button" class="cv-dna-tab${defaultDnaSide === 'w' ? ' active' : ''}" data-dna-side="w">White</button>
            <button type="button" class="cv-dna-tab${defaultDnaSide === 'b' ? ' active' : ''}" data-dna-side="b">Black</button>
          </div>
        </div>

        <div class="cv-dna-grid" data-dna-panel="w"${defaultDnaSide === 'w' ? '' : ' hidden'}>
          ${renderDnaGridHtml(telemetry.dna.w)}
        </div>
        <div class="cv-dna-grid" data-dna-panel="b"${defaultDnaSide === 'b' ? '' : ' hidden'}>
          ${renderDnaGridHtml(telemetry.dna.b)}
        </div>

        <div class="cv-phase-bars">
          ${[
            ['Opening', telemetry.phaseAcc.opening],
            ['Middlegame', telemetry.phaseAcc.middlegame],
            ['Endgame', telemetry.phaseAcc.endgame],
          ].map(([label, vals]) => {
            const wP = Number.isFinite(vals.w) ? Math.round(vals.w) : null;
            const bP = Number.isFinite(vals.b) ? Math.round(vals.b) : null;
            return `
              <div class="cv-phase-row">
                <span class="cv-phase-pct">${wP !== null ? `${vals.w.toFixed(0)}%` : '—'}</span>
                <span class="cv-phase-track left"><span class="cv-phase-fill white" style="width:${wP ?? 0}%;"></span></span>
                <span class="cv-phase-mid">${label}</span>
                <span class="cv-phase-track right"><span class="cv-phase-fill black" style="width:${bP ?? 0}%;"></span></span>
                <span class="cv-phase-pct right">${bP !== null ? `${vals.b.toFixed(0)}%` : '—'}</span>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Tempo Pulse (Clock Telemetry) & Match Combat Highlights -->
      <section class="cv-report-card cv-telemetry-card">
        <div class="cv-card-top">
          <span class="cv-card-kicker">${telemetry.clock ? 'CLOCK TEMPO &amp; MATCH STATS' : 'COMBAT TELEMETRY'}</span>
          <span class="cv-card-hint">${telemetry.clock ? `Avg ${telemetry.clock.avgSec.w}s / ${telemetry.clock.avgSec.b}s per move` : `${telemetry.captures} captures · ${telemetry.checks} checks`}</span>
        </div>

        ${
          telemetry.clock
            ? `
              ${renderTempoPulseSvg(telemetry.clock, phases)}
              <div class="cv-clock-phases">
                ${[
                  ['Opening', telemetry.clock.phaseTime.opening],
                  ['Middlegame', telemetry.clock.phaseTime.middlegame],
                  ['Endgame', telemetry.clock.phaseTime.endgame],
                ].map(([label, t]) => `
                  <div class="cv-clock-row">
                    <span class="cv-clock-val">${formatDurationCompact(t.w)}</span>
                    <span class="cv-clock-lbl">${label}</span>
                    <span class="cv-clock-val right">${formatDurationCompact(t.b)}</span>
                  </div>
                `).join('')}
              </div>
            `
            : ''
        }

        <div class="cv-combat-strip">
          <div class="cv-combat-stat">
            <span class="cv-combat-lbl">Best Streak</span>
            <span class="cv-combat-val">${telemetry.streaks.w} <span class="cv-combat-sep">/</span> ${telemetry.streaks.b}</span>
          </div>
          <div class="cv-combat-stat">
            <span class="cv-combat-lbl">Forcing Moves</span>
            <span class="cv-combat-val">${telemetry.captures}x · ${telemetry.checks}+</span>
          </div>
          ${
            telemetry.clock?.deepest
              ? `<button type="button" class="cv-combat-stat clickable" data-report-jump-ply="${telemetry.clock.deepest.ply}">
                   <span class="cv-combat-lbl">Deepest Think</span>
                   <span class="cv-combat-val accent">${formatDurationCompact(telemetry.clock.deepest.spent)} →</span>
                 </button>`
              : `<button type="button" class="cv-combat-stat clickable" data-report-jump-ply="${swingMove?.ply || 1}">
                   <span class="cv-combat-lbl">Biggest Swing</span>
                   <span class="cv-combat-val accent">${escapeHtml(swingLabel)} →</span>
                 </button>`
          }
        </div>
      </section>

      <!-- Clean Action Dock (in-flow so it never collides with mobile tab bar) -->
      <div class="cv-report-dock">
        <button type="button" class="cv-start-review-btn" id="cv-start-board-review">
          <span>Start Review</span>
          <span aria-hidden="true">→</span>
        </button>
        <div class="cv-dock-secondary">
          <button type="button" class="cv-dock-link" id="cv-report-replay-anim">↻ Replay scan</button>
          <button type="button" class="cv-dock-link" id="cv-report-rescan">Re-scan engine</button>
          ${
            allIssues.length
              ? `<button type="button" class="cv-dock-link accent" id="cv-report-drills">
                   Practice mistakes <span class="cv-pill-count">${mistakes.length || allIssues.length}</span>
                 </button>`
              : ''
          }
        </div>
      </div>
    </div>
  `;
}
