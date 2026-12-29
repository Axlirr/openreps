/**
 * Full-Game Review Runner (Phase 2 core data layer).
 *
 * Extracts the analysis view's review sweep into a reusable core module:
 * replay a PGN mainline, analyze every position with the engine at the
 * user's strength preset, classify each move, and produce both the rich
 * `reviewData` the UI renders and the compact `storedReview` that
 * games-store persists. Stored reviews can be rehydrated back into
 * reviewData without re-running the engine.
 */

import { Chess, START_FEN, parsePgnGames } from './chess.js';
import { analyzeFen } from '../engine/engine-client.js';
import { classifyMove, evalToWinPercent, moveWinAccuracy } from '../engine/chess-engine.js';
import { analyzeOptions, ENGINE_PRESETS } from './engine-presets.js';
import { getSettings } from './storage.js';
import { isOpeningBookFen } from './coach-explainer.js';

const PRESETS = new Set(['fast', 'balanced', 'deep']);

// Mirrors classifyMove's palette in chess-engine.js exactly, so a
// rehydrated review is visually identical to a fresh one.
const GRADE_STYLE = {
  book: { symbol: 'B', label: 'Book', color: '#8b5cf6' },
  brilliant: { symbol: '!!', label: 'Brilliant', color: '#0891b2' },
  best: { symbol: '✓', label: 'Best', color: '#248a3d' },
  good: { symbol: '+', label: 'Good', color: '#2563eb' },
  inaccuracy: { symbol: '?!', label: 'Inaccuracy', color: '#d97706' },
  mistake: { symbol: '?', label: 'Mistake', color: '#ea580c' },
  blunder: { symbol: '??', label: 'Blunder', color: '#dc2626' },
};

function emptyCounts() {
  return {
    w: { book: 0, brilliant: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    b: { book: 0, brilliant: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
  };
}

/** Legacy CPL accuracy helper kept for compatibility. Null when no moves. */
export function computeAccuracy(cpls) {
  if (!Array.isArray(cpls) || !cpls.length) return null;
  const capped = cpls.map((c) => Math.min(600, Math.max(0, Number.isFinite(c) ? c : 0)));
  const avg = capped.reduce((a, b) => a + b, 0) / capped.length;
  const acc = 103.1668 * Math.exp(-0.004 * avg) - 3.1669;
  return Math.max(5, Math.min(100, Math.round(acc * 10) / 10));
}

/**
 * Lichess expected-points (Win%) game accuracy for a side ('w' or 'b').
 * Book moves score 100%; winning-position drift (+10 -> +8) stays high (~95%+).
 */
export function computeWinPctAccuracy(reviewedMoves, color) {
  if (!Array.isArray(reviewedMoves) || !reviewedMoves.length) return null;
  const sideMoves = reviewedMoves.filter((m) => m && m.color === color);
  if (!sideMoves.length) return null;
  let sum = 0;
  for (const m of sideMoves) {
    if (m.classification?.key === 'book') {
      sum += 100;
      continue;
    }
    const wbW = evalToWinPercent(m.beforeCp);
    const waW = evalToWinPercent(m.afterCp);
    const wb = color === 'w' ? wbW : 100 - wbW;
    const wa = color === 'w' ? waW : 100 - waW;
    sum += moveWinAccuracy(wb, wa);
  }
  const avg = sum / sideMoves.length;
  return Math.max(5, Math.min(100, Math.round(avg * 10) / 10));
}

/** The user's engineStrength setting, validated ('balanced' fallback). */
export function currentEnginePreset() {
  try {
    const strength = getSettings()?.engineStrength;
    return PRESETS.has(strength) ? strength : 'balanced';
  } catch {
    return 'balanced';
  }
}

/**
 * Compact a rich reviewData into the storedReview schema games-store
 * persists. Returns null for unusable input.
 */
export function storedReviewFromData(reviewData, preset) {
  if (!reviewData || !Array.isArray(reviewData.moves) || !Array.isArray(reviewData.evals)) return null;
  const counts = emptyCounts();
  for (const color of ['w', 'b']) {
    const src = reviewData.counts?.[color] || {};
    for (const grade of Object.keys(counts[color])) {
      counts[color][grade] = Math.max(0, Math.round(Number(src[grade]) || 0));
    }
  }
  return {
    whiteAcc: Number.isFinite(reviewData.whiteAcc) ? reviewData.whiteAcc : null,
    blackAcc: Number.isFinite(reviewData.blackAcc) ? reviewData.blackAcc : null,
    counts,
    reviewedAt: Date.now(),
    preset: PRESETS.has(preset) ? preset : currentEnginePreset(),
    evals: reviewData.evals.map((e) => Math.round(Number.isFinite(e) ? e : 0)),
    moves: reviewData.moves.map((mv) => ({
      san: mv.san || '',
      bestSan: mv.bestSan || mv.san || '',
      bestUci: mv.bestUci || '',
      bestPv: Array.isArray(mv.bestPv) ? [...mv.bestPv] : [],
      grade: GRADE_STYLE[mv.classification?.key] ? mv.classification.key : 'good',
      cpl: Math.max(0, Math.round(Number(mv.classification?.cpl) || 0)),
    })),
  };
}

function sanKey(san) {
  return String(san || '').replace(/[+#]+$/g, '');
}

/**
 * Rehydrate a storedReview into rich reviewData for the UI.
 * `mainlineMoves` items are {san, from, to, uci, color} from replaying
 * the game's PGN. Returns null when the stored review is invalid or
 * does not match the mainline (length or SAN mismatch).
 */
export function reviewDataFromStored(stored, mainlineMoves) {
  if (!stored || typeof stored !== 'object') return null;
  if (!Array.isArray(mainlineMoves) || !mainlineMoves.length) return null;
  if (!Array.isArray(stored.moves) || !Array.isArray(stored.evals)) return null;
  if (stored.moves.length !== mainlineMoves.length) return null;
  if (stored.evals.length !== mainlineMoves.length + 1) return null;
  if (!stored.evals.every((e) => Number.isFinite(e))) return null;

  const counts = emptyCounts();
  const moves = [];

  for (let i = 0; i < mainlineMoves.length; i++) {
    const main = mainlineMoves[i];
    const saved = stored.moves[i];
    if (!main || !saved || typeof saved !== 'object') return null;
    if (sanKey(saved.san) !== sanKey(main.san)) return null;
    const style = GRADE_STYLE[saved.grade];
    if (!style) return null;
    const cpl = Math.max(0, Math.round(Number(saved.cpl) || 0));
    const color = main.color === 'b' ? 'b' : 'w';
    counts[color][saved.grade] += 1;
    moves.push({
      ply: i + 1,
      san: main.san,
      from: main.from || '',
      to: main.to || '',
      uci: main.uci || '',
      color,
      beforeCp: stored.evals[i],
      afterCp: stored.evals[i + 1],
      bestSan: saved.bestSan || main.san,
      bestUci: saved.bestUci || '',
      bestPv: Array.isArray(saved.bestPv) && saved.bestPv.length
        ? [...saved.bestPv]
        : [saved.bestSan || main.san],
      classification: { key: saved.grade, symbol: style.symbol, label: style.label, color: style.color, cpl },
    });
  }

  return {
    evals: [...stored.evals],
    moves,
    whiteAcc: Number.isFinite(stored.whiteAcc) ? stored.whiteAcc : computeWinPctAccuracy(moves, 'w'),
    blackAcc: Number.isFinite(stored.blackAcc) ? stored.blackAcc : computeWinPctAccuracy(moves, 'b'),
    counts,
  };
}

/**
 * Run a full engine review over a PGN's mainline (first game in the
 * text; FEN header respected). Analyzes the start position plus every
 * ply at the 'scan' budget of the chosen preset (default: the user's
 * engineStrength setting).
 *
 * onProgress({ply, total}) fires after each position, ply = positions
 * completed so far, total = mainline length + 1.
 * Returns {reviewData, storedReview}, or null when cancelled via
 * shouldCancel() or the PGN has no valid moves.
 */
export async function reviewPgnGame(pgn, { onProgress, shouldCancel, preset } = {}) {
  if (!pgn || typeof pgn !== 'string' || !pgn.trim()) return null;
  const parsed = parsePgnGames(pgn)[0];
  const sans = parsed?.lines?.[0]?.moves || [];
  if (!sans.length) return null;

  let startFen = START_FEN;
  if (parsed.headers?.FEN) {
    const probe = new Chess();
    if (probe.load(parsed.headers.FEN)) startFen = parsed.headers.FEN;
  }

  // Replay once to lock the mainline move records and pre-compute book flags.
  const replay = new Chess(startFen);
  const mainline = [];
  let inBook = startFen === START_FEN;
  for (let i = 0; i < sans.length; i++) {
    const mv = replay.move(sans[i]);
    if (!mv) break;
    let isBook = false;
    if (inBook && i < 14) {
      if (isOpeningBookFen(replay.fen())) {
        isBook = true;
      } else {
        inBook = false;
      }
    } else {
      inBook = false;
    }
    mainline.push({ san: mv.san, from: mv.from, to: mv.to, uci: mv.uci, color: mv.color, isBook });
  }
  if (!mainline.length) return null;

  const effectivePreset = PRESETS.has(preset) ? preset : currentEnginePreset();
  const scanOptions = PRESETS.has(preset)
    ? { ...ENGINE_PRESETS[preset].scan }
    : analyzeOptions('scan');

  const total = mainline.length + 1;
  const evals = [];
  const bestMoves = [];
  const game = new Chess(startFen);

  for (let ply = 0; ply <= mainline.length; ply++) {
    if (shouldCancel?.()) return null;
    const res = await analyzeFen(game.fen(), { ...scanOptions, latestOnly: false });
    if (shouldCancel?.()) return null;

    // Clamp mate scores cleanly for the eval graph (same as analysis.js;
    // mateIn === 0 means the side to move is already mated, sign from cp).
    let cp = res?.evalCp || 0;
    if (res && res.mateIn !== null && res.mateIn !== undefined) {
      const whiteWinning = res.mateIn === 0 ? res.evalCp > 0 : res.mateIn > 0;
      cp = whiteWinning ? 1500 : -1500;
    }
    evals.push(cp);
    bestMoves.push(res?.lines?.[0] || null);
    onProgress?.({ ply: ply + 1, total });

    if (ply < mainline.length) game.move(mainline[ply].san);
    // Phone-safe: let the UI breathe periodically during long sweeps.
    if (ply > 0 && ply % 8 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (shouldCancel?.()) return null;
    }
  }

  const counts = emptyCounts();
  const reviewedMoves = mainline.map((mv, i) => {
    const beforeCp = evals[i];
    const afterCp = evals[i + 1];
    const best = bestMoves[i];
    const isTopMove = Boolean(best && (best.san === mv.san || best.uci === mv.uci));
    const classification = classifyMove(beforeCp, afterCp, mv.color, isTopMove, { isBook: mv.isBook });
    counts[mv.color][classification.key] += 1;
    const bestPvList = best?.pvSan?.length ? [...best.pvSan] : (best?.pv?.length ? [...best.pv] : [best?.san || mv.san]);
    return {
      ply: i + 1,
      san: mv.san,
      from: mv.from,
      to: mv.to,
      uci: mv.uci,
      color: mv.color,
      beforeCp,
      afterCp,
      bestSan: best?.san || mv.san,
      bestUci: best?.uci || '',
      bestPv: bestPvList,
      classification,
    };
  });

  const reviewData = {
    evals,
    moves: reviewedMoves,
    whiteAcc: computeWinPctAccuracy(reviewedMoves, 'w'),
    blackAcc: computeWinPctAccuracy(reviewedMoves, 'b'),
    counts,
  };
  return { reviewData, storedReview: storedReviewFromData(reviewData, effectivePreset) };
}
