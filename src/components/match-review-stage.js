/**
 * Cavalier Match Playback Scan & Match Report Stage
 *
 * Original chess debrief experience for Cavalier:
 * 1. Live Match Playback Scan — animates pieces across a live Chessboard while
 *    evaluating each ply (or plays a snappy ~1.4s highlight sweep for already-reviewed
 *    games), streaming the evaluation graph and eval bar in real time.
 * 2. Cavalier Match Report — Cavalier Coach summary with key moments, realistic
 *    White/Black evaluation advantage graph, unified aligned Player Accuracy &
 *    Move Breakdown scorecard with handcrafted circular vector medallions, and a
 *    clean Start Review dock that glides into the interactive Board Review.
 */

import { Chess, START_FEN } from '../core/chess.js';
import { formatEval, evalToWhitePercent } from '../engine/chess-engine.js';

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
 * Handcrafted circular move-classification medallion specs.
 * Uses pure geometric paths (zero <defs> IDs, zero system font drift) so hidden
 * stages never shadow visible SVGs and every symbol renders identically across
 * iOS Safari, Android Chrome, and Desktop.
 */
export const GRADE_MEDALLIONS = {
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

export const GRADE_ORDER = ['book', 'brilliant', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'];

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
    // Count non-pawn, non-king material on board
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

  // Phase dividers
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

  // Turning point markers using authentic medallion colors
  const markers = (moves || [])
    .filter((m) => m && ['blunder', 'mistake', 'brilliant'].includes(m.classification?.key))
    .map((m) => {
      const pt = pts[m.ply];
      if (!pt) return '';
      const spec = GRADE_MEDALLIONS[m.classification.key];
      const fill = spec ? spec.color : m.classification.color;
      const r = m.classification.key === 'blunder' ? 4.3 : 3.6;
      return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${r}" fill="${fill}" stroke="#16181c" stroke-width="1.5"/>`;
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
    if (!['blunder', 'mistake', 'inaccuracy'].includes(m.classification?.key)) continue;
    if (m.ply < midStart) phaseIssues.opening.push(m);
    else if (m.ply < endStart) phaseIssues.middlegame.push(m);
    else phaseIssues.endgame.push(m);
  }

  const totalBlunders = sideMoves.filter((m) => m.classification?.key === 'blunder').length;
  const totalMistakes = sideMoves.filter((m) => m.classification?.key === 'mistake').length;
  const totalBrilliants = sideMoves.filter((m) => m.classification?.key === 'brilliant').length;

  const outcome = savedGame?.outcome;
  let headline;
  if (outcome === 'win') {
    headline = totalBlunders === 0
      ? `Commanding victory in ${fullMoves} moves.`
      : `Resilient win in ${fullMoves} moves — with ${totalBlunders} sharp swing${totalBlunders === 1 ? '' : 's'} to tighten up.`;
  } else if (outcome === 'loss') {
    headline = totalBlunders + totalMistakes > 0
      ? `Tough defeat — ${totalBlunders + totalMistakes} turning point${totalBlunders + totalMistakes === 1 ? '' : 's'} decided the match.`
      : `Hard-fought defeat over ${fullMoves} moves despite solid play.`;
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
    const mi = arr.filter((m) => m.classification.key === 'mistake').length;
    const inacc = arr.filter((m) => m.classification.key === 'inaccuracy').length;
    const chips = [];
    if (b) chips.push(`<span class="cv-inline-stat">${renderGradeIconSvg('blunder', 15)}<span>${b}</span></span>`);
    if (mi) chips.push(`<span class="cv-inline-stat">${renderGradeIconSvg('mistake', 15)}<span>${mi}</span></span>`);
    if (inacc) chips.push(`<span class="cv-inline-stat">${renderGradeIconSvg('inaccuracy', 15)}<span>${inacc}</span></span>`);
    phaseParts.push(`<span class="cv-phase-note"><strong>${label}:</strong> ${chips.join(' ')}</span>`);
  }

  let subHtml;
  if (phaseParts.length) {
    subHtml = phaseParts.join(' <span class="cv-sep">·</span> ');
  } else if (totalBrilliants > 0) {
    subHtml = `Sharp precision with <strong>${totalBrilliants}</strong> brilliant find${totalBrilliants === 1 ? '' : 's'} and zero major errors.`;
  } else {
    subHtml = `Clean, disciplined chess across every phase. Step through the board to inspect top lines.`;
  }

  const candidates = sideMoves.filter((m) => ['blunder', 'mistake', 'brilliant'].includes(m.classification?.key));
  const pool = candidates.length
    ? candidates
    : reviewData.moves.filter((m) => ['blunder', 'mistake', 'brilliant'].includes(m.classification?.key));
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

  const phases = detectGamePhases(mainlineNodes, baseFen);
  const narrative = buildMatchNarrative({ savedGame, reviewData, phases });
  const wAcpl = computeSideAcpl(reviewData.moves, 'w');
  const bAcpl = computeSideAcpl(reviewData.moves, 'b');

  const mistakes = reviewData.moves.filter((m) =>
    ['mistake', 'blunder'].includes(m.classification?.key)
  );
  const allIssues = reviewData.moves.filter((m) =>
    ['inaccuracy', 'mistake', 'blunder'].includes(m.classification?.key)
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

      <!-- Unified Realistic Scorecard: Players + Accuracy Pills + Aligned Move Breakdown -->
      <section class="cv-report-card cv-scorecard">
        <!-- Players Header aligned directly over White & Black columns -->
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

        <!-- Accuracy Score Tiles Row -->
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

        <!-- Symmetrical Move Breakdown Rows (dead-straight vertical medallion spine) -->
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

        <!-- Avg. Centipawn Loss & Engine Metadata Footer -->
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
