/**
 * OpenReps Tapered PeSTO Alpha-Beta Chess Engine
 * Provides real-time Multi-PV evaluation, move classification, Endgame AI, and Arena AI.
 * Runs inside a Web Worker for smooth 60fps UI with zero WASM/COOP header requirements.
 */

import { Chess, idxToSq, sqToIdx } from '../core/chess.js';

// PeSTO Tapered Piece Values (Middlegame / Endgame)
const MG_VAL = { p: 82, n: 337, b: 365, r: 477, q: 1025, k: 0 };
const EG_VAL = { p: 94, n: 281, b: 297, r: 512, q: 936, k: 0 };
const PHASE_WEIGHT = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };

// PeSTO Piece-Square Tables (from White's perspective, index 0 = a8 .. 63 = h1)
const MG_PST = {
  p: [
      0,   0,   0,   0,   0,   0,  0,   0,
     98, 134,  61,  95,  68, 126, 34, -11,
     -6,   7,  26,  31,  65,  56, 25, -20,
    -14,  13,   6,  21,  23,  12, 17, -23,
    -27,  -2,  -5,  12,  17,   6, 10, -25,
    -26,  -4,  -4, -10,   3,   3, 33, -12,
    -35,  -1, -20, -23, -15,  24, 38, -22,
      0,   0,   0,   0,   0,   0,  0,   0,
  ],
  n: [
    -167, -89, -34, -49,  61, -97, -15, -107,
     -73, -41,  72,  36,  23,  62,   7,  -17,
     -47,  60,  37,  65,  84, 129,  73,   44,
      -9,  17,  19,  53,  37,  69,  18,   22,
     -13,   4,  16,  13,  28,  19,  21,   -8,
     -23,  -9,  12,  10,  19,  17,  25,  -16,
     -29, -53, -12,  -3,  -1,  18, -14,  -19,
    -105, -21, -58, -33, -17, -28, -19,  -23,
  ],
  b: [
    -29,   4, -82, -37, -25, -42,   7,  -8,
    -26,  16, -18, -13,  30,  59,  18, -47,
    -16,  37,  43,  40,  35,  50,  37,  -2,
     -4,   5,  19,  50,  37,  37,   7,  -2,
     -6,  13,  13,  26,  34,  12,  10,   4,
      0,  15,  15,  15,  14,  27,  18,  10,
      4,  15,  16,   0,   7,  21,  33,   1,
    -33,  -3, -14, -21, -13, -12, -39, -21,
  ],
  r: [
     32,  42,  32,  51, 63,  9,  31,  43,
     27,  32,  58,  62, 80, 67,  26,  44,
     -5,  19,  26,  36, 17, 45,  61,  16,
    -24, -11,   7,  26, 24, 35,  -8, -20,
    -36, -26, -12,  -1,  9, -7,   6, -23,
    -45, -25, -16, -17,  3,  0,  -5, -33,
    -44, -16, -20,  -9, -1, 11,  -6, -71,
    -19, -13,   1,  17, 16,  7, -37, -26,
  ],
  q: [
    -28,   0,  29,  12,  59,  44,  43,  45,
    -24, -39,  -5,   1, -16,  57,  28,  54,
    -13, -17,   7,   8,  29,  56,  47,  57,
    -27, -27, -16, -16,  -1,  17,  -2,   1,
     -9, -26,  -9, -10,  -2,  -4,   3,  -3,
    -14,   2, -11,  -2,  -5,   2,  14,   5,
    -35,  -8,  11,   2,   8,  15,  -3,   1,
     -1, -18,  -9,  10, -15, -25, -31, -50,
  ],
  k: [
    -65,  23,  16, -15, -56, -34,   2,  13,
     29,  -1, -20,  -7,  -8,  -4, -38, -29,
     -9,  24,   2, -16, -20,   6,  22, -22,
    -17, -20, -12, -27, -30, -25, -14, -36,
    -49,  -1, -27, -39, -46, -44, -33, -51,
    -14, -14, -22, -46, -44, -30, -15, -27,
      1,   7,  -8, -64, -43, -16,   9,   8,
    -15,  36,  12, -54,   8, -28,  24,  14,
  ],
};

const EG_PST = {
  p: [
      0,   0,   0,   0,   0,   0,   0,   0,
    178, 173, 158, 134, 147, 132, 165, 187,
     94, 100,  85,  67,  56,  53,  82,  84,
     32,  24,  13,   5,  -2,   4,  17,  17,
     13,   9,  -3,  -7,  -7,  -8,   3,  -1,
      4,   7,  -6,   1,   0,  -5,  -1,  -8,
     13,   8,   8,  10,  13,   0,   2,  -7,
      0,   0,   0,   0,   0,   0,   0,   0,
  ],
  n: [
    -58, -38, -13, -28, -31, -27, -63, -99,
    -25,  -8, -25,  -2,  -9, -25, -24, -52,
    -24, -20,  10,   9,  -1,  -9, -19, -41,
    -17,   3,  22,  22,  22,  11,   8, -18,
    -18,  -6,  16,  25,  16,  17,   4, -18,
    -23,  -3,  -1,  15,  10,  -3, -20, -22,
    -42, -20, -10,  -5,  -2, -20, -23, -44,
    -29, -51, -23, -15, -22, -18, -50, -64,
  ],
  b: [
    -14, -21, -11,  -8, -7,  -9, -17, -24,
     -8,  -4,   7, -12, -3, -13,  -4, -14,
      2,  -8,   0,  -1, -2,   6,   0,   4,
     -3,   9,  12,   9, 14,  10,   3,   2,
     -6,   3,  13,  19,  7,  10,  -3,  -9,
    -12,  -3,   8,  10, 13,   3,  -7, -15,
    -14, -18,  -7,  -1,  4,  -9, -15, -27,
    -23,  -9, -23,  -5, -9, -16,  -5, -17,
  ],
  r: [
    13, 10, 18, 15, 12,  12,   8,   5,
    11, 13, 13, 11, -3,   3,   8,   3,
     7,  7,  7,  5,  4,  -3,  -5,  -3,
     4,  3, 13,  1,  2,   1,  -1,   2,
     3,  5,  8,  4, -5,  -6,  -8, -11,
    -4,  0, -5, -1, -7, -12,  -8, -16,
    -6, -6,  0,  2, -9,  -9, -11,  -3,
    -9,  2,  3, -1, -5, -13,   4, -20,
  ],
  q: [
     -9,  22,  22,  27,  27,  19,  10,  20,
    -17,  20,  32,  41,  58,  25,  30,   0,
    -20,   6,   9,  49,  47,  35,  19,   9,
      3,  22,  24,  45,  57,  40,  57,  36,
    -18,  28,  19,  47,  31,  34,  39,  23,
    -16, -27,  15,   6,   9,  17,  10,   5,
    -22, -23, -30, -16, -16, -23, -36, -32,
    -33, -28, -22, -43,  -5, -32, -20, -41,
  ],
  k: [
    -74, -35, -18, -18, -11,  15,   4, -17,
    -12,  17,  14,  17,  17,  38,  23,  11,
     10,  17,  23,  15,  20,  45,  44,  13,
     -8,  22,  24,  27,  26,  33,  26,   3,
    -18,  -4,  21,  24,  27,  23,   9, -11,
    -19,  -3,  11,  21,  23,  16,   7,  -9,
    -27, -11,   4,  13,  14,   4,  -5, -17,
    -53, -34, -21, -11, -28, -14, -24, -43,
  ],
};

function mirrorSq(idx) {
  const r = Math.floor(idx / 8);
  const f = idx % 8;
  return (7 - r) * 8 + f;
}

/**
 * Static PeSTO evaluation from the perspective of `chess.turn` (positive = side to move is better).
 */
export function evaluatePosition(chess) {
  let mgW = 0, mgB = 0, egW = 0, egB = 0;
  let phase = 0;
  let wBishops = 0, bBishops = 0;
  let wKing = -1, bKing = -1;

  const board = chess.board;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p) continue;
    phase += PHASE_WEIGHT[p.type];
    if (p.color === 'w') {
      mgW += MG_VAL[p.type] + MG_PST[p.type][i];
      egW += EG_VAL[p.type] + EG_PST[p.type][i];
      if (p.type === 'b') wBishops++;
      if (p.type === 'k') wKing = i;
    } else {
      const mi = mirrorSq(i);
      mgB += MG_VAL[p.type] + MG_PST[p.type][mi];
      egB += EG_VAL[p.type] + EG_PST[p.type][mi];
      if (p.type === 'b') bBishops++;
      if (p.type === 'k') bKing = i;
    }
  }

  // Bishop pair bonus
  if (wBishops >= 2) { mgW += 30; egW += 45; }
  if (bBishops >= 2) { mgB += 30; egB += 45; }

  // Mop-up bonus in endgames (drive enemy king to edge, bring own king close)
  const clampedPhase = Math.min(24, phase);
  let scoreWhite = ((mgW - mgB) * clampedPhase + (egW - egB) * (24 - clampedPhase)) / 24;

  if (clampedPhase <= 6 && wKing >= 0 && bKing >= 0) {
    const wR = Math.floor(wKing / 8), wF = wKing % 8;
    const bR = Math.floor(bKing / 8), bF = bKing % 8;
    const kingDist = Math.abs(wR - bR) + Math.abs(wF - bF);
    if (scoreWhite > 200) {
      const bEdge = Math.max(3 - bR, bR - 4, 3 - bF, bF - 4);
      scoreWhite += bEdge * 12 + (14 - kingDist) * 6;
    } else if (scoreWhite < -200) {
      const wEdge = Math.max(3 - wR, wR - 4, 3 - wF, wF - 4);
      scoreWhite -= wEdge * 12 + (14 - kingDist) * 6;
    }
  }

  return Math.round(chess.turn === 'w' ? scoreWhite : -scoreWhite);
}

function scoreMoveOrder(m) {
  let s = 0;
  if (m.captured) {
    s += 10000 + (MG_VAL[m.captured] || 100) * 10 - (MG_VAL[m.piece] || 100);
  }
  if (m.promotion) {
    s += 9000 + (MG_VAL[m.promotion] || 900);
  }
  if (m.flags === 'k' || m.flags === 'q') s += 300;
  return s;
}

const MATE_SCORE = 30000;
const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;
const TT_MAX_SIZE = 50000;

export class Engine {
  constructor() {
    this.nodes = 0;
    this.deadline = 0;
    this.aborted = false;
    this.tt = new Map();
    this.killers = new Map();
  }

  _moveKey(m) {
    return `${m.from}-${m.to}-${m.promotion || ''}`;
  }

  _scoreMove(m, ttBestKey, ply) {
    const key = this._moveKey(m);
    if (ttBestKey && key === ttBestKey) return 100000;
    let s = scoreMoveOrder(m);
    if (!m.captured && !m.promotion) {
      const pair = this.killers.get(ply);
      if (pair) {
        if (pair[0] === key) s += 5000;
        else if (pair[1] === key) s += 4500;
      }
    }
    return s;
  }

  _recordKiller(ply, m) {
    if (m.captured || m.promotion) return;
    const key = this._moveKey(m);
    const pair = this.killers.get(ply) || [null, null];
    if (pair[0] !== key) {
      this.killers.set(ply, [key, pair[0]]);
    }
  }

  _quiesce(chess, alpha, beta, qDepth) {
    this.nodes++;
    if ((this.nodes & 2047) === 0 && performance.now() > this.deadline) {
      this.aborted = true;
      return 0;
    }

    const standPat = evaluatePosition(chess);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return alpha;

    const moves = chess.legalMovesRaw().filter((m) => m.captured || m.promotion);
    moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

    for (const m of moves) {
      const prev = chess._makeRaw(m);
      const score = -this._quiesce(chess, -beta, -alpha, qDepth - 1);
      chess._unmakeRaw(m, prev);
      if (this.aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  _negamax(chess, depth, alpha, beta, ply, pathCounts) {
    this.nodes++;
    if ((this.nodes & 2047) === 0 && performance.now() > this.deadline) {
      this.aborted = true;
      return { score: 0, pv: [] };
    }

    // 50-move and repetition draw awareness
    if (chess.halfmove >= 100) {
      return { score: 0, pv: [] };
    }
    const posKey = chess.positionKey();
    if (ply > 0 && (pathCounts.get(posKey) || 0) >= 2) {
      return { score: 0, pv: [] };
    }

    const origAlpha = alpha;
    const ttEntry = this.tt.get(posKey);
    if (ttEntry && ttEntry.depth >= depth) {
      let ttScore = ttEntry.score;
      if (ttScore > MATE_SCORE - 200) ttScore -= ply;
      else if (ttScore < -MATE_SCORE + 200) ttScore += ply;

      if (ttEntry.flag === TT_EXACT && ttEntry.pv) {
        return { score: ttScore, pv: ttEntry.pv };
      }
      if (ttEntry.flag === TT_LOWER && ttScore > alpha) alpha = ttScore;
      else if (ttEntry.flag === TT_UPPER && ttScore < beta) beta = ttScore;
      if (alpha >= beta) {
        return { score: ttScore, pv: ttEntry.pv || [] };
      }
    }

    const moves = chess.legalMovesRaw();
    if (moves.length === 0) {
      if (chess.inCheck()) return { score: -MATE_SCORE + ply, pv: [] };
      return { score: 0, pv: [] };
    }

    if (depth <= 0) {
      return { score: this._quiesce(chess, alpha, beta, 4), pv: [] };
    }

    const ttBestKey = ttEntry?.bestKey || null;
    moves.sort((a, b) => this._scoreMove(b, ttBestKey, ply) - this._scoreMove(a, ttBestKey, ply));

    let bestScore = -Infinity;
    let bestPv = [];
    let bestMove = null;

    pathCounts.set(posKey, (pathCounts.get(posKey) || 0) + 1);
    for (const m of moves) {
      const prev = chess._makeRaw(m);
      const res = this._negamax(chess, depth - 1, -beta, -alpha, ply + 1, pathCounts);
      chess._unmakeRaw(m, prev);
      if (this.aborted) {
        pathCounts.set(posKey, (pathCounts.get(posKey) || 1) - 1);
        return { score: 0, pv: [] };
      }

      const score = -res.score;
      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
        bestPv = [m, ...res.pv];
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        this._recordKiller(ply, m);
        break;
      }
    }
    pathCounts.set(posKey, Math.max(0, (pathCounts.get(posKey) || 1) - 1));

    if (!this.aborted) {
      if (this.tt.size >= TT_MAX_SIZE) this.tt.clear();
      let storeScore = bestScore;
      if (storeScore > MATE_SCORE - 200) storeScore += ply;
      else if (storeScore < -MATE_SCORE + 200) storeScore -= ply;
      const flag = bestScore <= origAlpha ? TT_UPPER : bestScore >= beta ? TT_LOWER : TT_EXACT;
      this.tt.set(posKey, {
        depth,
        score: storeScore,
        flag,
        bestKey: bestMove ? this._moveKey(bestMove) : null,
        pv: flag === TT_EXACT ? bestPv.slice(0, 6) : null,
      });
    }

    return { score: bestScore, pv: bestPv };
  }

  /**
   * Analyze a FEN position and return top `multiPv` lines with scores normalized to White's perspective.
   */
  analyze(fen, { maxDepth = 4, timeLimitMs = 350, multiPv = 3 } = {}) {
    const chess = new Chess(fen);
    const legal = chess.legalMovesRaw();
    const isWhiteTurn = chess.turn === 'w';

    if (legal.length === 0) {
      const mate = chess.inCheck();
      const whiteScore = mate ? (isWhiteTurn ? -MATE_SCORE : MATE_SCORE) : 0;
      return {
        fen,
        depth: 0,
        nodes: 1,
        evalCp: whiteScore,
        mateIn: mate ? 0 : null,
        lines: [],
      };
    }

    this.nodes = 0;
    this.deadline = performance.now() + timeLimitMs;
    this.aborted = false;
    this.killers.clear();
    const pathCounts = new Map([[chess.positionKey(), 1]]);

    const results = new Map();
    let completedDepth = 1;

    // Order root moves initially
    let rootMoves = [...legal].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

    for (let depth = 1; depth <= maxDepth; depth++) {
      const depthScores = [];
      let rootAlpha = -MATE_SCORE - 10;
      const rootBeta = MATE_SCORE + 10;

      for (let idx = 0; idx < rootMoves.length; idx++) {
        const m = rootMoves[idx];
        const prev = chess._makeRaw(m);
        // Narrow alpha-beta window when single-PV (much faster depth reach), full window for top multiPv candidates
        const searchAlpha = multiPv === 1 ? rootAlpha : -MATE_SCORE - 10;
        const res = this._negamax(chess, depth - 1, -rootBeta, -searchAlpha, 1, pathCounts);
        chess._unmakeRaw(m, prev);
        if (this.aborted && depth > 1) break;

        const sideScore = -res.score;
        if (multiPv === 1 && sideScore > rootAlpha) {
          rootAlpha = sideScore;
        }
        const whiteScore = isWhiteTurn ? sideScore : -sideScore;
        depthScores.push({
          move: m,
          sideScore,
          whiteScore,
          pv: [m, ...res.pv],
        });
      }

      if (this.aborted && depth > 1) break;

      depthScores.sort((a, b) => b.sideScore - a.sideScore);
      rootMoves = depthScores.map((d) => d.move);
      completedDepth = depth;

      results.clear();
      for (const item of depthScores.slice(0, multiPv)) {
        const key = this._moveKey(item.move);
        results.set(key, item);
      }

      if (performance.now() > this.deadline) break;
    }

    const topLines = Array.from(results.values()).map((item) => {
      const sanList = [];
      const uciList = [];
      const tmp = new Chess(fen);
      for (const pm of item.pv.slice(0, 6)) {
        const uci = idxToSq(pm.from) + idxToSq(pm.to) + (pm.promotion || '');
        const played = tmp.move({ from: idxToSq(pm.from), to: idxToSq(pm.to), promotion: pm.promotion });
        if (!played) break;
        sanList.push(played.san);
        uciList.push(uci);
      }
      const absScore = Math.abs(item.whiteScore);
      let mateIn = null;
      if (absScore > MATE_SCORE - 100) {
        const plies = MATE_SCORE - absScore;
        mateIn = Math.ceil(plies / 2) * (item.whiteScore > 0 ? 1 : -1);
      }
      return {
        san: sanList[0] || '',
        uci: uciList[0] || '',
        pvSan: sanList,
        pvUci: uciList,
        evalCp: item.whiteScore,
        mateIn,
      };
    });

    const best = topLines[0];
    return {
      fen,
      depth: completedDepth,
      nodes: this.nodes,
      evalCp: best ? best.evalCp : 0,
      mateIn: best ? best.mateIn : null,
      lines: topLines,
    };
  }

  /**
   * Choose a move scaled to target Elo rating (for Arena Mode & Endgame Arena).
   */
  chooseMoveForElo(fen, elo = 1200) {
    const depth = elo >= 1700 ? 4 : elo >= 1100 ? 3 : 2;
    const timeLimitMs = elo >= 1700 ? 420 : 240;
    const analysis = this.analyze(fen, { maxDepth: depth, timeLimitMs, multiPv: 6 });
    if (!analysis.lines.length) return null;

    const chess = new Chess(fen);
    const isWhite = chess.turn === 'w';
    const scored = analysis.lines.map((l) => ({
      ...l,
      sideCp: isWhite ? l.evalCp : -l.evalCp,
    }));
    scored.sort((a, b) => b.sideCp - a.sideCp);

    if (elo >= 1900 || scored.length === 1) return scored[0];

    // Add realistic human imperfection at lower Elo ratings
    const maxDrop = elo < 900 ? 220 : elo < 1300 ? 110 : elo < 1600 ? 55 : 25;
    const bestCp = scored[0].sideCp;
    const pool = scored.filter((m) => bestCp - m.sideCp <= maxDrop);
    // Weighted pick favoring stronger moves
    const weights = pool.map((m, idx) => Math.pow(0.55, idx));
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[0];
  }
}

/**
 * Format centipawn score into readable eval string (e.g. "+1.4", "-0.3", "M2")
 */
export function formatEval(evalCp, mateIn = null) {
  if (mateIn !== null && mateIn !== undefined) {
    if (mateIn === 0) return '#';
    return (mateIn > 0 ? 'M' : '-M') + Math.abs(mateIn);
  }
  const pawns = evalCp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return (pawns > 0 ? '+' : '') + pawns.toFixed(1);
}

/**
 * Convert White-perspective centipawns to Lichess expected Win% (0 .. 100).
 * Formula: Win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
 */
export function evalToWinPercent(evalCp, mateIn = null) {
  if (mateIn !== null && mateIn !== undefined) {
    const whiteWinning = mateIn === 0 ? evalCp > 0 : mateIn > 0;
    return whiteWinning ? 100 : 0;
  }
  const cp = Math.max(-2000, Math.min(2000, Number.isFinite(evalCp) ? evalCp : 0));
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  return Math.max(0, Math.min(100, pct));
}

/**
 * Compute per-move accuracy (0 .. 100) from expected Win% drop.
 * Calibrated closely to Chess.com CAPS2 / Lichess Win% curve.
 */
export function moveWinAccuracy(winBefore, winAfter) {
  const wb = Number.isFinite(winBefore) ? winBefore : 50;
  const wa = Number.isFinite(winAfter) ? winAfter : 50;
  const drop = Math.max(0, wb - wa);
  const acc = 103.1668 * Math.exp(-0.0485 * drop) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

/**
 * Convert White-perspective centipawns to White bar percentage (4% .. 96%).
 */
export function evalToWhitePercent(evalCp, mateIn = null) {
  if (mateIn !== null && mateIn !== undefined) {
    const whiteWinning = mateIn === 0 ? evalCp > 0 : mateIn > 0;
    return whiteWinning ? 96 : 4;
  }
  const pct = evalToWinPercent(evalCp, null);
  return Math.max(4, Math.min(96, pct));
}

const SAC_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function sideMaterial(chess, color) {
  let sum = 0;
  for (let i = 0; i < 64; i++) {
    const p = chess.board[i];
    if (p && p.color === color) sum += SAC_VAL[p.type] || 0;
  }
  return sum;
}

/**
 * Detect whether a played move genuinely sacrifices material (a non-pawn piece
 * left en prise / capturable for net material loss by the opponent on the next
 * ply), preventing false Brilliant awards on quiet endgame horizon jumps.
 */
export function detectMaterialSacrifice(beforeFen, afterFen, toSq, moverColor) {
  if (!beforeFen || !afterFen || !toSq) return false;
  try {
    const before = new Chess(beforeFen);
    const after = new Chess(afterFen);
    if (after.isGameOver()) return false;
    const enemy = moverColor === 'w' ? 'b' : 'w';
    const matDiffBefore = sideMaterial(before, moverColor) - sideMaterial(before, enemy);
    const matDiffAfter = sideMaterial(after, moverColor) - sideMaterial(after, enemy);
    // Do not call a simple material-winning capture a sacrifice
    if (matDiffAfter - matDiffBefore >= 2) return false;

    const replyMoves = after.moves({ verbose: true });
    if (!replyMoves.length) return false;

    // Check if the moved piece (or another friendly non-pawn) is immediately capturable at a loss
    for (const rm of replyMoves) {
      if (!rm.captured) continue;
      const capVal = SAC_VAL[rm.captured] || 0;
      if (capVal < 3) continue; // ignore pawn sacrifices as tactical noise unless piece sacrifice
      const attackerVal = SAC_VAL[rm.piece] || 0;
      // Either captured by a lower-value piece, or the square is undefended by mover
      const squareIdx = sqToIdx(rm.to);
      const isDefended = squareIdx >= 0 ? after.isSquareAttacked(squareIdx, moverColor) : false;
      if (!isDefended || attackerVal + 2 <= capVal) {
        // Favor sacrifice involving the moved piece or an active hanging piece
        if (rm.to === toSq || capVal >= 3) return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Classify a move's quality into 10 calibrated tournament tiers using expected
 * Win% loss from the mover's perspective, strict #1-move Best detection, real
 * material-sacrifice Brilliant detection, Great finds, and Missed wins.
 */
export function classifyMove(evalBeforeWhiteCp, evalAfterWhiteCp, moverColor, isTopMove = false, options = {}) {
  const before = moverColor === 'w' ? evalBeforeWhiteCp : -evalBeforeWhiteCp;
  const after = moverColor === 'w' ? evalAfterWhiteCp : -evalAfterWhiteCp;
  const cpl = Math.max(0, before - after);

  const winBeforeWhite = evalToWinPercent(evalBeforeWhiteCp);
  const winAfterWhite = evalToWinPercent(evalAfterWhiteCp);
  const winBefore = moverColor === 'w' ? winBeforeWhite : 100 - winBeforeWhite;
  const winAfter = moverColor === 'w' ? winAfterWhite : 100 - winAfterWhite;
  const winLoss = Math.max(0, Math.round((winBefore - winAfter) * 10) / 10);
  const moveAcc = Math.round(moveWinAccuracy(winBefore, winAfter) * 10) / 10;
  const prevWinSwing = Number(options?.prevWinSwing) || 0;

  if (options?.isBook) {
    return { key: 'book', symbol: 'B', label: 'Book', color: '#a88865', cpl: 0, winLoss: 0, moveAcc: 100 };
  }
  if (
    options?.isSacrifice === true &&
    (isTopMove || winLoss <= 1.2) &&
    winBefore <= 84 &&
    winAfter >= 44
  ) {
    return { key: 'brilliant', symbol: '!!', label: 'Brilliant', color: '#1baca6', cpl, winLoss, moveAcc };
  }
  if (
    (isTopMove || winLoss <= 0.4) &&
    winBefore <= 82 &&
    ((winBefore < 46 && winAfter >= 52) || (prevWinSwing >= 12 && winAfter >= 64))
  ) {
    return { key: 'great', symbol: '!', label: 'Great', color: '#5c8bb0', cpl, winLoss, moveAcc };
  }
  if (isTopMove || winLoss <= 0.35) {
    return { key: 'best', symbol: '★', label: 'Best', color: '#81b64c', cpl, winLoss, moveAcc };
  }
  if (winLoss < 2.2) {
    return { key: 'excellent', symbol: '👍', label: 'Excellent', color: '#8cc34b', cpl, winLoss, moveAcc };
  }
  if (winLoss < 5.0) {
    return { key: 'good', symbol: '✓', label: 'Good', color: '#95b37c', cpl, winLoss, moveAcc };
  }
  if (winLoss < 10.0) {
    return { key: 'inaccuracy', symbol: '?!', label: 'Inaccuracy', color: '#e5a922', cpl, winLoss, moveAcc };
  }
  if (winLoss >= 12.0 && winBefore >= 68 && winAfter >= 38) {
    return { key: 'miss', symbol: '×', label: 'Miss', color: '#e06256', cpl, winLoss, moveAcc };
  }
  if (winLoss < 19.0) {
    return { key: 'mistake', symbol: '?', label: 'Mistake', color: '#e58f2a', cpl, winLoss, moveAcc };
  }
  return { key: 'blunder', symbol: '??', label: 'Blunder', color: '#ca3431', cpl, winLoss, moveAcc };
}
