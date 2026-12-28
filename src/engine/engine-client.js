/**
 * Engine Client: manages a persistent module Web Worker with automatic main-thread fallback.
 */

import { Engine } from './chess-engine.js';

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

export function analyzeFen(fen, options = {}) {
  return callWorker('analyze', { fen, options });
}

export function chooseBotMove(fen, elo = 1200) {
  return callWorker('chooseMove', { fen, elo });
}
