/**
 * Cavalier Match Playback Scan & Match Report Stage
 *
 * Original liquid-glass match debrief experience for Cavalier:
 * 1. Live Match Playback Scan — animates pieces across a live Chessboard while
 *    evaluating each ply (or plays a snappy ~1.4s highlight sweep for already-reviewed
 *    games), streaming the advantage wave and eval pulse in real time.
 * 2. Cavalier Match Report — Knight Coach narrative, circular Win% precision rings,
 *    phase-annotated interactive advantage wave (Opening / Middlegame / Endgame),
 *    symmetrical move-quality ledger, and a prominent "Start Review" dock that glides
 *    directly into the interactive Board Review.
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
            <stop offset="0%" stop-color="#1e293b"/>
            <stop offset="55%" stop-color="#0f172a"/>
            <stop offset="100%" stop-color="#020617"/>
          </linearGradient>
          <linearGradient id="${fillId}" x1="15" y1="10" x2="34" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f8fafc"/>
            <stop offset="60%" stop-color="#cbd5e1"/>
            <stop offset="100%" stop-color="#94a3b8"/>
          </linearGradient>
          <linearGradient id="${rimId}" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.72"/>
            <stop offset="50%" stop-color="#ffffff" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#818cf8" stop-opacity="0.58"/>
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="14" fill="url(#${bgId})" stroke="url(#${rimId})" stroke-width="1.5"/>
        <path d="M16 36.5H33.5V33.2H16V36.5Z" fill="url(#${fillId})"/>
        <path d="M18 32C18.4 27 21.8 25.4 23.2 22.8C20.9 23.5 18.6 24.7 16.4 24.3C14.7 24 13.7 22.4 14.3 20.6C15.1 18.2 18.2 14.3 20.2 12.6L19.6 9.8C21.5 9.8 23.2 10.9 24.1 12.1C28.8 12.8 33.4 17.5 33 27.6L32.8 32H18Z" fill="url(#${fillId})"/>
        <circle cx="20.4" cy="16.5" r="1.35" fill="#0f172a"/>
        <path d="M25.5 14.5C28.4 15.8 30.5 19.2 30.6 25.4" stroke="#38bdf8" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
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
 * Render an original circular SVG precision ring for White or Black accuracy.
 */
function renderPrecisionRingHtml({ label, rating, acc, acpl, isUser, accentColor, sideColor }) {
  const pct = Number.isFinite(acc) ? Math.max(0, Math.min(100, acc)) : 0;
  const radius = 32;
  const circ = 2 * Math.PI * radius;
  const dashOffset = circ * (1 - pct / 100);
  const accText = Number.isFinite(acc) ? `${acc.toFixed(1)}%` : '—';
  const swatchCls = sideColor === 'w' ? 'white' : 'black';

  return `
    <div class="cv-ring-card${isUser ? ' is-you' : ''}">
      <div class="cv-ring-top">
        <span class="cv-side-swatch ${swatchCls}" aria-hidden="true"></span>
        <span class="cv-ring-name" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
        ${isUser ? '<span class="cv-you-pill">YOU</span>' : ''}
      </div>
      ${rating ? `<div class="cv-ring-elo">${escapeHtml(rating)} Elo</div>` : '<div class="cv-ring-elo">&nbsp;</div>'}
      <div class="cv-ring-visual">
        <svg viewBox="0 0 80 80" class="cv-ring-svg" aria-hidden="true">
          <circle cx="40" cy="40" r="${radius}" fill="none" stroke="color-mix(in srgb, var(--fg) 10%, transparent)" stroke-width="6.5"/>
          <circle cx="40" cy="40" r="${radius}" fill="none" stroke="${accentColor}" stroke-width="6.5"
            stroke-linecap="round"
            stroke-dasharray="${circ.toFixed(1)}"
            stroke-dashoffset="${dashOffset.toFixed(1)}"
            transform="rotate(-90 40 40)"/>
        </svg>
        <div class="cv-ring-center">
          <div class="cv-ring-pct">${escapeHtml(accText)}</div>
          <div class="cv-ring-lbl">Accuracy</div>
        </div>
      </div>
      <div class="cv-ring-acpl">ACPL <strong>${acpl !== null ? acpl : '—'}</strong></div>
    </div>
  `;
}

/**
 * Render the interactive Momentum Wave SVG graph (used both live during scan
 * and interactively inside the Match Report).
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
  const H = 136;
  const midY = H / 2;
  const n = Math.max(2, totalPlies + 1, evals.length);
  const stepX = W / (n - 1);

  const pts = evals.map((cp, i) => {
    const clamped = Math.max(-700, Math.min(700, Number(cp) || 0));
    const y = midY - (clamped / 700) * (midY - 14);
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
      <line x1="${px.toFixed(1)}" y1="6" x2="${px.toFixed(1)}" y2="${H - 6}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${(px + 5).toFixed(1)}" y="15" fill="rgba(203,213,225,0.72)" font-size="9" font-weight="700" font-family="Inter,system-ui,sans-serif" letter-spacing="0.08em">MIDDLEGAME</text>
    `);
  }
  if (phases?.endgamePly && phases.endgamePly < n - 1) {
    const px = phases.endgamePly * stepX;
    phaseLines.push(`
      <line x1="${px.toFixed(1)}" y1="6" x2="${px.toFixed(1)}" y2="${H - 6}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${(px + 5).toFixed(1)}" y="15" fill="rgba(203,213,225,0.72)" font-size="9" font-weight="700" font-family="Inter,system-ui,sans-serif" letter-spacing="0.08em">ENDGAME</text>
    `);
  }

  // Turning point markers
  const markers = (moves || [])
    .filter((m) => m && ['blunder', 'mistake', 'brilliant'].includes(m.classification?.key))
    .map((m) => {
      const pt = pts[m.ply];
      if (!pt) return '';
      const r = m.classification.key === 'blunder' ? 4.4 : 3.7;
      return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${r}" fill="${m.classification.color}" stroke="#090d16" stroke-width="1.5"/>`;
    })
    .join('');

  const curPt = activePly !== null && activePly !== undefined && pts[activePly]
    ? pts[activePly]
    : (pts.length ? lastPt : null);

  return `
    <svg viewBox="0 0 ${W} ${H}" class="cv-wave-svg${interactive ? ' interactive' : ''}" id="${svgId}" preserveAspectRatio="none" role="img" aria-label="Evaluation advantage graph">
      <defs>
        <linearGradient id="${svgId}-wfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f8fafc" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="#f8fafc" stop-opacity="0.04"/>
        </linearGradient>
        <linearGradient id="${svgId}-stroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#818cf8"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#090d16"/>
      <rect x="0" y="0" width="${W}" height="${midY}" rx="0" fill="rgba(255,255,255,0.02)"/>
      <line x1="0" y1="${midY}" x2="${W}" y2="${midY}" stroke="rgba(148,163,184,0.28)" stroke-dasharray="3,4" stroke-width="1"/>
      ${phaseLines.join('')}
      ${areaWhitePath ? `<path d="${areaWhitePath}" fill="url(#${svgId}-wfill)"/>` : ''}
      <path d="${linePath}" fill="none" stroke="url(#${svgId}-stroke)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
      ${markers}
      ${
        curPt
          ? `<line x1="${curPt.x.toFixed(1)}" y1="4" x2="${curPt.x.toFixed(1)}" y2="${H - 4}" stroke="#38bdf8" stroke-width="1.5" opacity="0.85"/>
             <circle cx="${curPt.x.toFixed(1)}" cy="${curPt.y.toFixed(1)}" r="4.5" fill="#38bdf8" stroke="#ffffff" stroke-width="1.6"/>`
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

  // Count critical issues by phase for the user's side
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
    headline = `Balanced draw across ${fullMoves} moves${Number.isFinite(userAcc) ? ` (${userAcc.toFixed(1)}% precision)` : ''}.`;
  } else {
    headline = `Full ${fullMoves}-move engine audit complete.`;
  }

  const phaseParts = [];
  for (const [key, label] of [['opening', 'Opening'], ['middlegame', 'Middlegame'], ['endgame', 'Endgame']]) {
    const arr = phaseIssues[key];
    if (!arr.length) continue;
    const b = arr.filter((m) => m.classification.key === 'blunder').length;
    const mi = arr.filter((m) => m.classification.key === 'mistake').length;
    const inacc = arr.filter((m) => m.classification.key === 'inaccuracy').length;
    const chips = [];
    if (b) chips.push(`<span class="cv-inline-tag bad">${b} ??</span>`);
    if (mi) chips.push(`<span class="cv-inline-tag warn">${mi} ?</span>`);
    if (inacc) chips.push(`<span class="cv-inline-tag amber">${inacc} ?!</span>`);
    phaseParts.push(`<span><strong>${label}:</strong> ${chips.join(' ')}</span>`);
  }

  let subHtml;
  if (phaseParts.length) {
    subHtml = phaseParts.join(' <span class="cv-sep">·</span> ');
  } else if (totalBrilliants > 0) {
    subHtml = `Sparkling precision with <strong>${totalBrilliants}</strong> brilliant find${totalBrilliants === 1 ? '' : 's'} and zero major errors.`;
  } else {
    subHtml = `Clean, disciplined chess across every phase. Step through the board to inspect top continuations.`;
  }

  // Pick up to 3 highest-impact turning points (prefer user's moves, fallback to all moves)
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
            ${escapeHtml(footText || (isHighlightReplay ? 'Replaying match highlights & loading your Match Report…' : 'Initializing Stockfish 19 WASM…'))}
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

  const qualDefs = [
    { key: 'book', symbol: 'B', label: 'Theory Book', color: '#8b5cf6' },
    { key: 'brilliant', symbol: '!!', label: 'Brilliant', color: '#06b6d4' },
    { key: 'best', symbol: '✓', label: 'Best', color: '#22c55e' },
    { key: 'good', symbol: '+', label: 'Solid', color: '#3b82f6' },
    { key: 'inaccuracy', symbol: '?!', label: 'Inaccuracy', color: '#f59e0b' },
    { key: 'mistake', symbol: '?', label: 'Mistake', color: '#f97316' },
    { key: 'blunder', symbol: '??', label: 'Blunder', color: '#ef4444' },
  ];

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
          ${renderCavalierCoachCrest(48)}
          <div class="cv-debrief-body">
            <div class="cv-debrief-kicker">
              <span>CAVALIER COACH</span>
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
                        <span class="cv-tp-dot" style="background:${m.classification.color};">${escapeHtml(m.classification.symbol)}</span>
                        <span class="an-mono">${mn}${dot} ${escapeHtml(m.san)}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>`
            : ''
        }
      </section>

      <!-- Advantage Momentum Wave -->
      <section class="cv-report-card cv-wave-card">
        <div class="cv-card-top">
          <span class="cv-card-kicker">MOMENTUM WAVE</span>
          <span class="cv-card-hint">Tap wave to inspect on board</span>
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

      <!-- Dual Precision Rings -->
      <section class="cv-rings-grid">
        ${renderPrecisionRingHtml({
          label: whiteName,
          rating: whiteRating,
          acc: reviewData.whiteAcc,
          acpl: wAcpl,
          isUser: userColor === 'w',
          accentColor: '#38bdf8',
          sideColor: 'w',
        })}
        ${renderPrecisionRingHtml({
          label: blackName,
          rating: blackRating,
          acc: reviewData.blackAcc,
          acpl: bAcpl,
          isUser: userColor === 'b',
          accentColor: '#818cf8',
          sideColor: 'b',
        })}
      </section>

      <!-- Symmetrical Move Breakdown Ledger -->
      <section class="cv-report-card cv-ledger-card">
        <div class="cv-card-top">
          <span class="cv-card-kicker">MOVE BREAKDOWN</span>
          <span class="cv-card-hint">${mainlineNodes.length} plies · ${escapeHtml(engineLabel)}</span>
        </div>
        <div class="cv-ledger-rows">
          ${qualDefs.map((q) => {
            const wCount = reviewData.counts?.w?.[q.key] || 0;
            const bCount = reviewData.counts?.b?.[q.key] || 0;
            return `
              <div class="cv-ledger-row">
                <span class="cv-ledger-num${wCount ? ' has-val' : ''}">${wCount}</span>
                <span class="cv-ledger-mid">
                  <span class="cv-tier-badge" style="background:${q.color};">${escapeHtml(q.symbol)}</span>
                  <span class="cv-tier-lbl">${escapeHtml(q.label)}</span>
                </span>
                <span class="cv-ledger-num right${bCount ? ' has-val' : ''}">${bCount}</span>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Floating Glass Action Dock -->
      <div class="cv-report-dock">
        <button type="button" class="cv-start-review-btn" id="cv-start-board-review">
          <span>Start Review</span>
          <span aria-hidden="true">→</span>
        </button>
        <div class="cv-dock-secondary">
          <button type="button" class="cv-dock-link" id="cv-report-replay-anim">↻ Replay animation</button>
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
