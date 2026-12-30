/**
 * Open-Source Stockfish 19 Lite WASM Client (Single-Threaded)
 * Runs nmrugg/stockfish.js (GPL-3.0) from jsDelivr CDN in a Web Worker —
 * zero COOP/COEP headers required so it works natively on GitHub Pages.
 * Gracefully degrades to the built-in local PeSTO engine if offline or blocked.
 */

import { Chess } from '../core/chess.js';

const SF_CDN_BASE = 'https://cdn.jsdelivr.net/npm/stockfish@19.0.2/bin/';
const SF_JS_URL = `${SF_CDN_BASE}stockfish-19-lite-single.js`;

let sfWorker = null;
let sfState = 'idle'; // 'idle' | 'loading' | 'ready' | 'failed'
let readyPromise = null;
let activeJob = null;

function uciToSanLine(fen, uciMoves) {
  const g = new Chess(fen);
  const sans = [];
  for (const uci of (uciMoves || []).slice(0, 8)) {
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4].toLowerCase() : undefined;
    const played = g.move({ from, to, promotion });
    if (!played) break;
    sans.push(played.san);
  }
  return sans;
}

export function isStockfishReady() {
  return sfState === 'ready' && !!sfWorker;
}

export function getStockfishStatus() {
  return sfState;
}

export function warmStockfish() {
  if (sfState === 'ready') return Promise.resolve(true);
  if (sfState === 'failed') return Promise.resolve(false);
  if (readyPromise) return readyPromise;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    sfState = 'failed';
    return Promise.resolve(false);
  }

  sfState = 'loading';
  readyPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(bootTimer);
      sfState = ok ? 'ready' : 'failed';
      if (!ok && sfWorker) {
        try { sfWorker.terminate(); } catch { /* ignore */ }
        sfWorker = null;
      }
      resolve(ok);
    };

    const bootTimer = setTimeout(() => finish(false), 4500);

    try {
      // Wrapper script sets Module.locateFile so WASM resolves cleanly from jsDelivr
      const bootstrap = `
        self.Module = {
          locateFile: function(path) {
            return path.endsWith('.wasm') ? ${JSON.stringify(SF_CDN_BASE)} + path : path;
          }
        };
        try {
          importScripts(${JSON.stringify(SF_JS_URL)});
        } catch (err) {
          self.postMessage('__SF_BOOT_ERROR__:' + String(err));
        }
      `;
      const blob = new Blob([bootstrap], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      sfWorker = new Worker(blobUrl);
      URL.revokeObjectURL(blobUrl);

      sfWorker.onerror = () => finish(false);
      sfWorker.onmessage = (e) => {
        const line = String(e.data || '').trim();
        if (!line) return;
        if (line.startsWith('__SF_BOOT_ERROR__')) {
          finish(false);
          return;
        }
        if (line === 'uciok') {
          sfWorker.postMessage('isready');
          return;
        }
        if (line === 'readyok' && sfState === 'loading') {
          finish(true);
          return;
        }
        if (activeJob) handleUciLine(line);
      };

      sfWorker.postMessage('uci');
    } catch {
      finish(false);
    }
  });

  return readyPromise;
}

function handleUciLine(line) {
  const job = activeJob;
  if (!job) return;

  if (line.startsWith('info ')) {
    const depthM = line.match(/\bdepth (\d+)/);
    const mpvM = line.match(/\bmultipv (\d+)/);
    const nodesM = line.match(/\bnodes (\d+)/);
    const scoreM = line.match(/\bscore (cp|mate) (-?\d+)/);
    const pvM = line.match(/\bpv (.+)$/);

    if (depthM) job.depth = Math.max(job.depth, Number(depthM[1]));
    if (nodesM) job.nodes = Math.max(job.nodes, Number(nodesM[1]));

    if (scoreM && pvM) {
      const idx = mpvM ? Number(mpvM[1]) : 1;
      const uciMoves = pvM[1].trim().split(/\s+/);
      const rawVal = Number(scoreM[2]);
      const sign = job.turn === 'w' ? 1 : -1;
      let evalCp = 0;
      let mateIn = null;
      if (scoreM[1] === 'mate') {
        mateIn = rawVal * sign;
        evalCp = mateIn > 0 ? 29000 - Math.abs(mateIn) * 10 : -29000 + Math.abs(mateIn) * 10;
      } else {
        evalCp = rawVal * sign;
      }
      job.pvs.set(idx, {
        idx,
        evalCp,
        mateIn,
        uciMoves,
      });
    }
    return;
  }

  if (line.startsWith('bestmove ')) {
    const bestUci = line.split(/\s+/)[1] || '';
    const doneJob = activeJob;
    activeJob = null;
    clearTimeout(doneJob.timer);
    clearTimeout(doneJob.hardTimer);

    const sorted = [...doneJob.pvs.values()].sort((a, b) => a.idx - b.idx);
    const lines = sorted.map((pv) => {
      const sans = uciToSanLine(doneJob.fen, pv.uciMoves);
      return {
        san: sans[0] || pv.uciMoves[0] || '',
        uci: pv.uciMoves[0] || '',
        evalCp: pv.evalCp,
        mateIn: pv.mateIn,
        pv: sans,
        pvSan: sans,
        pvUci: pv.uciMoves.slice(0, 8),
      };
    }).filter((l) => l.san);

    const top = lines[0] || { san: '', uci: bestUci, evalCp: 0, mateIn: null, pv: [], pvSan: [], pvUci: [] };
    doneJob.resolve({
      depth: doneJob.depth || 10,
      nodes: doneJob.nodes || 0,
      evalCp: top.evalCp,
      mateIn: top.mateIn,
      bestMove: top.uci || bestUci,
      bestSan: top.san,
      lines,
      engine: 'stockfish19',
    });
  }
}

export function analyzeWithStockfish(fen, options = {}) {
  if (!isStockfishReady()) return Promise.reject(new Error('Stockfish not ready'));

  const g = new Chess(fen);
  if (g.isGameOver()) {
    const isMate = g.isCheckmate();
    const evalCp = isMate ? (g.turn === 'w' ? -30000 : 30000) : 0;
    return Promise.resolve({
      depth: 0,
      nodes: 0,
      evalCp,
      mateIn: isMate ? 0 : null,
      bestMove: null,
      bestSan: null,
      lines: [],
      engine: 'stockfish19',
    });
  }

  const multiPv = Math.max(1, Math.min(5, Number(options.multiPv) || 3));
  const timeLimitMs = Math.max(90, Math.min(2400, Number(options.timeLimitMs) || 650));

  return new Promise((resolve, reject) => {
    if (activeJob) {
      try { sfWorker.postMessage('stop'); } catch { /* ignore */ }
      clearTimeout(activeJob.timer);
      clearTimeout(activeJob.hardTimer);
      activeJob.reject(new DOMException('Superseded analysis request', 'AbortError'));
      activeJob = null;
    }

    const timer = setTimeout(() => {
      if (activeJob?.timer === timer) {
        try { sfWorker.postMessage('stop'); } catch { /* ignore */ }
      }
    }, timeLimitMs + 140);

    // Hard watchdog: if Stockfish WASM stalls or drops bestmove, cleanly fall back to PeSTO
    const hardTimer = setTimeout(() => {
      if (activeJob?.hardTimer === hardTimer) {
        const wedged = activeJob;
        activeJob = null;
        clearTimeout(wedged.timer);
        sfState = 'failed';
        if (sfWorker) {
          try { sfWorker.terminate(); } catch { /* ignore */ }
          sfWorker = null;
        }
        wedged.reject(new Error('Stockfish search timeout'));
      }
    }, timeLimitMs + 1100);

    activeJob = {
      fen,
      turn: g.turn,
      depth: 0,
      nodes: 0,
      pvs: new Map(),
      resolve,
      reject,
      timer,
      hardTimer,
    };

    try {
      sfWorker.postMessage(`setoption name MultiPV value ${multiPv}`);
      sfWorker.postMessage(`position fen ${fen}`);
      sfWorker.postMessage(`go movetime ${timeLimitMs}`);
    } catch (err) {
      clearTimeout(timer);
      clearTimeout(hardTimer);
      activeJob = null;
      reject(err);
    }
  });
}
