/**
 * Hybrid Engine Client:
 * Uses open-source Stockfish 19 Lite WASM (when backend === 'auto' and ready)
 * with zero-latency automatic fallback to the local PeSTO Web Worker.
 * Fast scrub jobs drop superseded queued requests (`latestOnly: true`);
 * batch jobs like Full Game Review run serially (`latestOnly: false`).
 */

import { Engine } from './chess-engine.js';
import { warmStockfish, isStockfishReady, analyzeWithStockfish } from './stockfish-client.js';
import { getSettings } from '../core/storage.js';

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

function shouldUseStockfish() {
  try {
    const backend = getSettings().engineBackend || 'auto';
    if (backend === 'local') return false;
  } catch { /* ignore */ }
  // Kick off background warmup on first analysis call so subsequent positions use Stockfish 19
  warmStockfish();
  return isStockfishReady();
}

export function getActiveEngineLabel() {
  try {
    if (getSettings().engineBackend === 'local') return 'PeSTO Local';
  } catch { /* ignore */ }
  return isStockfishReady() ? 'Stockfish 19 WASM' : 'PeSTO Local';
}

let liveAnalyzeSeq = 0;
let liveAnalyzeBusy = false;
let queuedLiveAnalyze = null;

function runSingleAnalysis(fen, engineOpts) {
  if (shouldUseStockfish()) {
    return analyzeWithStockfish(fen, engineOpts).catch((err) => {
      if (err?.name === 'AbortError') throw err;
      return callLocalWorker('analyze', { fen, options: engineOpts });
    });
  }
  return callLocalWorker('analyze', { fen, options: engineOpts });
}

let batchTail = Promise.resolve();

export function analyzeFen(fen, options = {}) {
  const { latestOnly = true, ...engineOpts } = options || {};
  if (!latestOnly) {
    // Batch game review uses Stockfish 19 WASM when ready (serialized), else local PeSTO worker
    if (shouldUseStockfish()) {
      const batchOpts = {
        ...engineOpts,
        multiPv: Math.min(2, Number(engineOpts.multiPv) || 1),
        timeLimitMs: Math.max(110, Math.min(260, Number(engineOpts.timeLimitMs) || 160)),
      };
      const run = () => analyzeWithStockfish(fen, batchOpts).catch(() =>
        callLocalWorker('analyze', { fen, options: engineOpts }),
      );
      const next = batchTail.then(run, run);
      batchTail = next.catch(() => {});
      return next;
    }
    return callLocalWorker('analyze', { fen, options: engineOpts });
  }

  const token = ++liveAnalyzeSeq;
  return new Promise((resolve, reject) => {
    const start = () => {
      if (token !== liveAnalyzeSeq) {
        reject(new DOMException('Superseded analysis request', 'AbortError'));
        return;
      }
      liveAnalyzeBusy = true;
      runSingleAnalysis(fen, engineOpts)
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
