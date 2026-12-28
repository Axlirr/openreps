/**
 * Engine Client: manages a persistent module Web Worker with automatic main-thread fallback.
 */

import { Engine } from './chess-engine.js?v=20261229-prismglass1';

let worker = null;
let fallbackEngine = null;
let reqSeq = 1;
const pending = new Map();

function ensureWorker() {
  if (worker || fallbackEngine) return;
  try {
    worker = new Worker(new URL('./engine-worker.js?v=20261229-prismglass1', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, ok, result, error } = e.data || {};
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (ok) entry.resolve(result);
      else entry.reject(new Error(error));
    };
    worker.onerror = () => {
      // Fallback gracefully if worker blocked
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

function callWorker(type, payload) {
  ensureWorker();
  if (fallbackEngine) {
    return new Promise((resolve) => {
      setTimeout(() => {
        if (type === 'analyze') resolve(fallbackEngine.analyze(payload.fen, payload.options));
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

let liveAnalyzeSeq = 0;
let liveAnalyzeBusy = false;
let queuedLiveAnalyze = null;

/**
 * Analyze a FEN position.
 * By default (`latestOnly: true`), superseded queued live-scrubbing requests are dropped
 * before posting to the worker so fast move scrubbing stays responsive.
 * Pass `{ latestOnly: false }` for batch jobs like Full Game Review.
 */
export function analyzeFen(fen, options = {}) {
  const { latestOnly = true, ...engineOpts } = options || {};
  if (!latestOnly) {
    return callWorker('analyze', { fen, options: engineOpts });
  }

  const token = ++liveAnalyzeSeq;
  return new Promise((resolve, reject) => {
    const start = () => {
      if (token !== liveAnalyzeSeq) {
        reject(new DOMException('Superseded analysis request', 'AbortError'));
        return;
      }
      liveAnalyzeBusy = true;
      callWorker('analyze', { fen, options: engineOpts })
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
  return callWorker('chooseMove', { fen, elo });
}
