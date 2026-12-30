/**
 * Stockfish 19.0.2 WASM Engine Client
 *
 * All Game Reviews, Batch Scans, and Live Analysis run on same-origin
 * Stockfish 19.0.2 WASM (zero PeSTO fallback for reviews!).
 * Local worker is retained solely for Elo-calibrated Bot move selection
 * (`chooseBotMove`).
 */

import { Engine } from './chess-engine.js';
import {
  warmStockfish,
  ensureStockfishReady,
  isStockfishReady,
  analyzeWithStockfish,
} from './stockfish-client.js';

let worker = null;
let fallbackEngine = null;
let reqSeq = 1;
const pending = new Map();

function ensureWorker() {
  if (worker || fallbackEngine) return;
  try {
    worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, ok, result, error } = e.data || {};
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (ok) entry.resolve({ ...result, engine: result?.engine || 'pesto' });
      else entry.reject(new Error(error));
    };
    worker.onerror = () => {
      worker = null;
      fallbackEngine = new Engine();
      for (const [, entry] of pending) {
        entry.reject(new Error('Worker fallback'));
      }
      pending.clear();
    };
  } catch {
    fallbackEngine = new Engine();
  }
}

function callLocalWorker(type, payload) {
  ensureWorker();
  if (fallbackEngine) {
    return new Promise((resolve) => {
      setTimeout(() => {
        if (type === 'analyze') resolve({ ...fallbackEngine.analyze(payload.fen, payload.options), engine: 'pesto' });
        else resolve(fallbackEngine.chooseMoveForElo(payload.fen, payload.elo));
      }, 10);
    });
  }
  const id = reqSeq++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, type, payload });
  });
}

export { warmStockfish, ensureStockfishReady, isStockfishReady };

export function getActiveEngineLabel() {
  return 'Stockfish 19 WASM';
}

let liveAnalyzeSeq = 0;
let liveAnalyzeBusy = false;
let queuedLiveAnalyze = null;

/**
 * Analyze a FEN strictly with Stockfish 19.0.2 WASM.
 * - `latestOnly: false`: serial batch mode (used by Full Game Review & Batch Review),
 *   strictly Stockfish 19 WASM with ZERO PeSTO fallback.
 * - `latestOnly: true`: interactive live board scrub mode (supersedes queued stale scrubs).
 */
export function analyzeFen(fen, options = {}) {
  const { latestOnly = true, ...engineOpts } = options || {};

  if (!latestOnly) {
    const batchOpts = {
      ...engineOpts,
      multiPv: Math.max(1, Math.min(2, Number(engineOpts.multiPv) || 1)),
      sfDepth: Number(engineOpts.sfDepth) || 14,
      timeLimitMs: Math.max(300, Math.min(2200, Number(engineOpts.timeLimitMs) || 850)),
      interruptActive: false,
    };
    return analyzeWithStockfish(fen, batchOpts);
  }

  const token = ++liveAnalyzeSeq;
  return new Promise((resolve, reject) => {
    const start = () => {
      if (token !== liveAnalyzeSeq) {
        reject(new DOMException('Superseded analysis request', 'AbortError'));
        return;
      }
      liveAnalyzeBusy = true;
      analyzeWithStockfish(fen, {
        ...engineOpts,
        multiPv: Math.max(1, Math.min(3, Number(engineOpts.multiPv) || 3)),
        sfDepth: Number(engineOpts.sfDepth) || 15,
        timeLimitMs: Math.max(250, Math.min(1800, Number(engineOpts.timeLimitMs) || 750)),
        interruptActive: true,
      })
        .then(resolve, reject)
        .finally(() => {
          liveAnalyzeBusy = false;
          if (queuedLiveAnalyze) {
            const next = queuedLiveAnalyze;
            queuedLiveAnalyze = null;
            next();
          }
        });
    };

    if (liveAnalyzeBusy) {
      if (queuedLiveAnalyze?.cancel) queuedLiveAnalyze.cancel();
      start.cancel = () => reject(new DOMException('Superseded analysis request', 'AbortError'));
      queuedLiveAnalyze = start;
    } else {
      start();
    }
  });
}

export function chooseBotMove(fen, elo = 1200) {
  return callLocalWorker('chooseMove', { fen, elo });
}
