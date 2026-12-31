/**
 * Same-Origin Stockfish 19.0.2 Lite Single-Threaded WASM Client (GPL-3.0)
 *
 * Loads vendored `vendor/stockfish/stockfish-19-lite-single.js` (+ `.wasm`)
 * directly from the same origin — zero CORS / Blob URL issues, zero COOP/COEP
 * headers required, works natively on GitHub Pages, iOS Safari, Android Chrome,
 * and Desktop.
 *
 * Strictly serializes UCI commands and waits for `bestmove` after any `stop`
 * before issuing the next `position fen` / `go` (preventing WASM out-of-bounds
 * races documented in nmrugg/stockfish.js#101).
 */

import { Chess } from '../core/chess.js';

const SF_WORKER_URL = new URL('../../vendor/stockfish/stockfish-19-lite-single.js', import.meta.url);

let sfWorker = null;
let sfState = 'idle'; // 'idle' | 'loading' | 'ready' | 'failed'
let readyPromise = null;
let activeJob = null;
let stopWaiter = null;
let readyWaiter = null;
let jobChain = Promise.resolve();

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

function resetWorker() {
  if (sfWorker) {
    try { sfWorker.terminate(); } catch { /* ignore */ }
    sfWorker = null;
  }
  if (activeJob) {
    clearTimeout(activeJob.stopTimer);
    clearTimeout(activeJob.hardTimer);
    activeJob = null;
  }
  if (stopWaiter) {
    clearTimeout(stopWaiter.timer);
    stopWaiter.resolve();
    stopWaiter = null;
  }
  if (readyWaiter) {
    clearTimeout(readyWaiter.timer);
    readyWaiter.resolve();
    readyWaiter = null;
  }
  readyPromise = null;
}

export function warmStockfish({ retry = false } = {}) {
  if (sfState === 'ready' && sfWorker) return Promise.resolve(true);
  if (sfState === 'failed' && !retry) return Promise.resolve(false);
  if (sfState === 'failed' && retry) {
    resetWorker();
    sfState = 'idle';
  }
  if (readyPromise) return readyPromise;
  if (typeof Worker === 'undefined') {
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
      if (!ok) {
        resetWorker();
      }
      resolve(ok);
    };

    // Generous 20s boot budget so 1.8MB WASM always finishes loading on mobile 4G/5G
    const bootTimer = setTimeout(() => finish(false), 20000);

    try {
      sfWorker = new Worker(SF_WORKER_URL);

      sfWorker.onerror = () => finish(false);
      sfWorker.onmessage = (e) => {
        const raw = typeof e.data === 'string' ? e.data : String(e.data || '');
        const lines = raw.split(/\r?\n/);
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          if (line === 'uciok') {
            try {
              sfWorker?.postMessage('setoption name Hash value 32');
              sfWorker?.postMessage('isready');
            } catch {
              finish(false);
            }
            continue;
          }
          if (line === 'readyok') {
            if (sfState === 'loading') {
              finish(true);
              continue;
            }
            if (readyWaiter) {
              const rw = readyWaiter;
              readyWaiter = null;
              clearTimeout(rw.timer);
              rw.resolve();
              continue;
            }
          }
          if (stopWaiter && line.startsWith('bestmove ')) {
            const w = stopWaiter;
            stopWaiter = null;
            clearTimeout(w.timer);
            w.resolve();
            continue;
          }
          if (activeJob) handleUciLine(line);
        }
      };

      sfWorker.postMessage('uci');
    } catch {
      finish(false);
    }
  });

  return readyPromise;
}

export async function ensureStockfishReady({ retry = true } = {}) {
  const ok = await warmStockfish({ retry });
  if (!ok || !isStockfishReady()) {
    throw new Error('Stockfish 19 WASM could not be initialized. Check your connection and try again.');
  }
  return true;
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
    clearTimeout(doneJob.stopTimer);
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
      fen: doneJob.fen,
      depth: doneJob.depth || 12,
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

function stopActiveSearchCleanly() {
  if (!activeJob) return Promise.resolve();
  const prev = activeJob;
  activeJob = null;
  clearTimeout(prev.stopTimer);
  clearTimeout(prev.hardTimer);
  prev.reject(new DOMException('Superseded analysis request', 'AbortError'));

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (stopWaiter?.timer === timer) {
        stopWaiter = null;
        resolve();
      }
    }, 600);
    stopWaiter = { resolve, timer };
    try {
      sfWorker?.postMessage('stop');
    } catch {
      clearTimeout(timer);
      stopWaiter = null;
      resolve();
    }
  });
}

function waitForReadyOk() {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (readyWaiter?.timer === timer) {
        readyWaiter = null;
        resolve();
      }
    }, 3000);
    readyWaiter = { resolve, timer };
    try {
      sfWorker?.postMessage('isready');
    } catch {
      clearTimeout(timer);
      readyWaiter = null;
      resolve();
    }
  });
}

/**
 * Evaluate a single FEN using Stockfish 19.0.2 WASM.
 * Always waits for any previous search to emit `bestmove` before starting.
 */
export function analyzeWithStockfish(fen, options = {}) {
  const g = new Chess(fen);
  if (g.isGameOver()) {
    const isMate = g.isCheckmate();
    const evalCp = isMate ? (g.turn === 'w' ? -30000 : 30000) : 0;
    return Promise.resolve({
      fen,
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

  const multiPv = Math.max(1, Math.min(5, Number(options.multiPv) || 1));
  const sfDepth = Number(options.sfDepth) || 0;
  const nodes = Number(options.nodes) > 0 ? Math.max(1000, Math.min(2000000, Math.trunc(Number(options.nodes)))) : 0;
  const newGame = options.newGame === true;
  const timeLimitMs = Math.max(120, Math.min(3500, Number(options.timeLimitMs) || 750));
  const interruptActive = options.interruptActive === true;

  const execute = async () => {
    await ensureStockfishReady({ retry: true });

    if (activeJob) {
      await stopActiveSearchCleanly();
    }
    if (!isStockfishReady()) {
      throw new Error('Stockfish 19 WASM worker unavailable');
    }

    if (newGame) {
      try {
        sfWorker.postMessage('ucinewgame');
        sfWorker.postMessage('setoption name Clear Hash');
      } catch { /* ignore */ }
      await waitForReadyOk();
    }

    const stopBudgetMs = nodes > 0 ? 15000 : timeLimitMs + 100;
    const hardBudgetMs = nodes > 0 ? 20000 : timeLimitMs + 3500;

    return new Promise((resolve, reject) => {
      const stopTimer = setTimeout(() => {
        if (activeJob?.stopTimer === stopTimer) {
          try { sfWorker?.postMessage('stop'); } catch { /* ignore */ }
        }
      }, stopBudgetMs);

      // Hard watchdog: if WASM ever freezes, terminate cleanly so next call can reboot
      const hardTimer = setTimeout(() => {
        if (activeJob?.hardTimer === hardTimer) {
          const wedged = activeJob;
          activeJob = null;
          clearTimeout(wedged.stopTimer);
          sfState = 'failed';
          resetWorker();
          wedged.reject(new Error('Stockfish 19 search timed out'));
        }
      }, hardBudgetMs);

      activeJob = {
        fen,
        turn: g.turn,
        depth: 0,
        nodes: 0,
        pvs: new Map(),
        resolve,
        reject,
        stopTimer,
        hardTimer,
      };

      try {
        sfWorker.postMessage(`setoption name MultiPV value ${multiPv}`);
        sfWorker.postMessage(`position fen ${fen}`);
        if (nodes > 0) {
          sfWorker.postMessage(`go nodes ${nodes}`);
        } else if (sfDepth > 0) {
          sfWorker.postMessage(`go depth ${sfDepth}`);
        } else {
          sfWorker.postMessage(`go movetime ${timeLimitMs}`);
        }
      } catch (err) {
        clearTimeout(stopTimer);
        clearTimeout(hardTimer);
        activeJob = null;
        reject(err);
      }
    });
  };

  if (interruptActive && activeJob) {
    // Live scrub mode: interrupt active search cleanly, wait for its bestmove, then run
    const next = jobChain.then(execute, execute);
    jobChain = next.catch(() => {});
    return next;
  }

  const next = jobChain.then(execute, execute);
  jobChain = next.catch(() => {});
  return next;
}
