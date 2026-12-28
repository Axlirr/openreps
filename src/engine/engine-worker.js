/**
 * Web Worker entry point for non-blocking background chess analysis & AI moves.
 */

import { Engine } from './chess-engine.js?v=20261229-prismglass1';

const engine = new Engine();

self.onmessage = (e) => {
  const { id, type, payload } = e.data || {};
  try {
    if (type === 'analyze') {
      const result = engine.analyze(payload.fen, payload.options || {});
      self.postMessage({ id, ok: true, result });
    } else if (type === 'chooseMove') {
      const result = engine.chooseMoveForElo(payload.fen, payload.elo || 1200);
      self.postMessage({ id, ok: true, result });
    } else {
      self.postMessage({ id, ok: false, error: `Unknown command: ${type}` });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
