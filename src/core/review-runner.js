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
import { analyzeBatchFens } from '../engine/engine-client.js';
import { classifyMove, detectMaterialSacrifice, evalToWinPercent, moveWinAccuracy } from '../engine/chess-engine.js';
import { analyzeOptions, ENGINE_PRESETS } from './engine-presets.js';
import { getSettings } from './storage.js';
import { isOpeningBookFen } from './coach-explainer.js';

const PRESETS = new Set(['fast', 'balanced', 'deep']);

// Mirrors classifyMove's palette in chess-engine.js exactly, so a
// rehydrated review is visually identical to a fresh one.
const GRADE_STYLE = {
  book: { symbol: 'B', label: 'Book', color: '#a88865' },
  brilliant: { symbol: '!!', label: 'Brilliant', color: '#1baca6' },
  great: { symbol: '!', label: 'Great', color: '#5c8bb0' },
  best: { symbol: '★', label: 'Best', color: '#81b64c' },
  excellent: { symbol: '👍', label: 'Excellent', color: '#8cc34b' },
  good: { symbol: '✓', label: 'Good', color: '#95b37c' },
  inaccuracy: { symbol: '?!', label: 'Inaccuracy', color: '#e5a922' },
  mistake: { symbol: '?', label: 'Mistake', color: '#e58f2a' },
  miss: { symbol: '×', label: 'Miss', color: '#e06256' },
  blunder: { symbol: '??', label: 'Blunder', color: '#ca3431' },
};

function emptyCounts() {
  return {
    w: { book: 0, brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
    b: { book: 0, brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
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

function stdDev(values) {
  if (!values || values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  let sq = 0;
  for (const v of values) sq += (v - mean) * (v - mean);
  return Math.sqrt(sq / values.length);
}

/**
 * Calibrated expected-points (Win%) game accuracy for a side ('w' or 'b').
 * Uses bounded volatility weighting ([1.0, 4.5]) plus a gentle 15% harmonic
 * blend floored at 16% so a single blunder in a short 20-move game cannot
 * catastrophically collapse an otherwise accurate game (unlike raw 1/1.0
 * harmonic mean) while multi-blunder games still score realistically.
 */
export function computeWinPctAccuracy(reviewedMoves, color) {
  if (!Array.isArray(reviewedMoves) || !reviewedMoves.length) return null;

  // Build White Win% series across all plies for sliding-window volatility weights
  const winSeries = [];
  for (let i = 0; i < reviewedMoves.length; i++) {
    const m = reviewedMoves[i];
    if (i === 0) winSeries.push(evalToWinPercent(m?.beforeCp));
    winSeries.push(evalToWinPercent(m?.afterCp));
  }

  const windowSize = Math.max(2, Math.min(8, Math.round(reviewedMoves.length / 10)));
  const weightedPairs = [];
  const rawAccs = [];

  for (let i = 0; i < reviewedMoves.length; i++) {
    const m = reviewedMoves[i];
    if (!m || m.color !== color) continue;

    let acc;
    if (m.classification?.key === 'book') {
      acc = 100;
    } else {
      const wbW = evalToWinPercent(m.beforeCp);
      const waW = evalToWinPercent(m.afterCp);
      const wb = color === 'w' ? wbW : 100 - wbW;
      const wa = color === 'w' ? waW : 100 - waW;
      acc = moveWinAccuracy(wb, wa);
    }

    const start = Math.max(0, i - Math.floor(windowSize / 2));
    const end = Math.min(winSeries.length, start + windowSize);
    const slice = winSeries.slice(start, end);
    const rawVol = Math.min(12, stdDev(slice));
    // Smoothly bound volatility weight to [1.0, 4.5] so sharp moments count more without dwarfing 15 solid moves
    const volatility = 1 + (rawVol / 12) * 3.5;

    weightedPairs.push([acc, volatility]);
    rawAccs.push(acc);
  }

  if (!rawAccs.length) return null;

  // Bounded volatility-weighted mean
  let wSum = 0;
  let wTotal = 0;
  for (const [acc, w] of weightedPairs) {
    wSum += acc * w;
    wTotal += w;
  }
  const weightedMean = wTotal > 0 ? wSum / wTotal : 50;

  // Gentle harmonic blend (floor at 16% so one 0% mate swing penalizes fairly without crashing a 20-move game)
  let invSum = 0;
  for (const acc of rawAccs) {
    invSum += 1 / Math.max(16, acc);
  }
  const harmonicMean = invSum > 0 ? rawAccs.length / invSum : weightedMean;

  const blended = 0.85 * weightedMean + 0.15 * harmonicMean;
  return Math.max(5, Math.min(100, Math.round(blended * 10) / 10));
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
    engine: reviewData.engine || 'stockfish19',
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
    engine: stored.engine === 'stockfish19-cloud' ? 'stockfish19-cloud' : 'stockfish19',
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
export async function reviewPgnGame(pgn, { onProgress, shouldCancel, preset, onStatus } = {}) {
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

  if (shouldCancel?.()) return null;

  const total = mainline.length + 1;
  const evals = new Array(total).fill(0);
  const bestMoves = new Array(total).fill(null);
  const game = new Chess(startFen);
  const fens = [game.fen()];
  for (const mv of mainline) {
    game.move(mv.san);
    fens.push(game.fen());
  }

  // Cloud Stockfish streams ply-by-ply when configured; WASM finishes
  // (or runs) the sweep otherwise. Cancellation aborts the stream.
  const abort = new AbortController();
  let completed = 0;
  let results;
  try {
    results = await analyzeBatchFens(fens, {
      ...scanOptions,
      signal: abort.signal,
      onStatus,
      onItem: (ply, res) => {
        if (shouldCancel?.()) { abort.abort(); return; }
        // Clamp mate scores cleanly for the eval graph (same as analysis.js;
        // mateIn === 0 means the side to move is already mated, sign from cp).
        let cp = res?.evalCp || 0;
        if (res && res.mateIn !== null && res.mateIn !== undefined) {
          const whiteWinning = res.mateIn === 0 ? res.evalCp > 0 : res.mateIn > 0;
          cp = whiteWinning ? 1500 : -1500;
        }
        evals[ply] = cp;
        bestMoves[ply] = res?.lines?.[0] || null;
        completed++;
        onProgress?.({ ply: completed, total });
      },
    });
  } catch (err) {
    if (shouldCancel?.() || err?.name === 'AbortError') return null;
    throw err;
  }
  if (shouldCancel?.()) return null;

  const counts = emptyCounts();
  const reviewedMoves = mainline.map((mv, i) => {
    const beforeCp = evals[i];
    const afterCp = evals[i + 1];
    const best = bestMoves[i];
    const isTopMove = Boolean(best && (best.san === mv.san || best.uci === mv.uci));
    const isSacrifice = !mv.isBook && detectMaterialSacrifice(fens[i], fens[i + 1], mv.to, mv.color);
    let prevWinSwing = 0;
    if (i > 0) {
      const prevWBefore = evalToWinPercent(evals[i - 1]);
      const prevWAfter = evalToWinPercent(evals[i]);
      prevWinSwing = Math.abs(prevWAfter - prevWBefore);
    }
    const classification = classifyMove(beforeCp, afterCp, mv.color, isTopMove, {
      isBook: mv.isBook,
      isSacrifice,
      prevWinSwing,
    });
    counts[mv.color][classification.key] = (counts[mv.color][classification.key] || 0) + 1;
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
    engine: results?.engine === 'stockfish19-cloud' ? 'stockfish19-cloud' : 'stockfish19',
  };
  return { reviewData, storedReview: storedReviewFromData(reviewData, effectivePreset) };
}
