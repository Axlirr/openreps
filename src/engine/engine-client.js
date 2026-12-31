/**
 * Stockfish 19 Engine Client — cloud native + same-origin WASM.
 *
 * In 'cloud-auto' mode (Settings → Analysis Engine) live analysis and
 * game-review batches run on the native cloud server (Render free
 * tier by default) first and silently fall back to same-origin
 * Stockfish 19.0.2 WASM when it is unreachable or slow (e.g. waking).
 * In 'wasm-only' mode everything runs on WASM
 * exactly as before (zero PeSTO fallback for reviews!).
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
import {
  analyzeWithCloudStockfish,
  streamCloudReviewBatch,
  chooseBotMoveWithCloudStockfish,
  checkCloudHealth,
  normalizeCloudUrl,
  cloudTerminalResult,
} from './cloud-stockfish-client.js';
import { getSettings } from '../core/storage.js';
import { analyzeOptions } from '../core/engine-presets.js';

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

export { warmStockfish, ensureStockfishReady, isStockfishReady, checkCloudHealth };

/**
 * Current cloud configuration from settings. `url` is '' in
 * 'wasm-only' mode (the opt-out) or if no URL is stored.
 */
export function getCloudEngineConfig() {
  try {
    const s = getSettings() || {};
    const mode = s.engineMode === 'wasm-only' ? 'wasm-only' : 'cloud-auto';
    // On Cloud Run (.run.app / .cloud.run) or Render mirrors the engine is
    // same-origin; prefer that over the stored absolute URL (Pages uses CORS).
    const host = typeof location !== 'undefined' ? location.hostname : '';
    const sameOrigin = (host.endsWith('.run.app') || host.endsWith('.cloud.run') || host.endsWith('.onrender.com'))
      ? location.origin
      : '';
    const url = mode === 'cloud-auto'
      ? (sameOrigin || normalizeCloudUrl(s.cloudEngineUrl)) : '';
    return { mode, url, enabled: !!url };
  } catch {
    return { mode: 'cloud-auto', url: '', enabled: false };
  }
}

export function warmCloudEngine() {
  const { url, enabled } = getCloudEngineConfig();
  if (!enabled || !url) return Promise.resolve({ ok: false });
  return checkCloudHealth(url, 8000).catch(() => ({ ok: false }));
}

export function getActiveEngineLabel() {
  return getCloudEngineConfig().enabled ? 'Stockfish 19 Cloud' : 'Stockfish 19 WASM';
}

// After a cloud failure, skip cloud for a minute so live scrubbing
// does not pay a dead-server timeout on every move.
let cloudDownUntil = 0;
let cloudDownUrl = '';

function cloudInCooldown(url) {
  return url === cloudDownUrl && Date.now() < cloudDownUntil;
}

function markCloudDown(url) {
  cloudDownUrl = url;
  cloudDownUntil = Date.now() + 60000;
}

function markCloudUp() {
  cloudDownUrl = '';
  cloudDownUntil = 0;
}

let liveAnalyzeSeq = 0;
let liveAnalyzeBusy = false;
let queuedLiveAnalyze = null;

let liveCloudAbort = null;

/**
 * One live analysis: cloud Stockfish first when configured (4s cap),
 * silent WASM fallback when offline/slow/erroring. Instant-budget
 * callers (timeLimitMs < 300, e.g. hint flashes) stay on WASM so a
 * network round-trip never makes them feel slower.
 */
async function analyzeLive(fen, engineOpts, isStale) {
  const wasmOpts = {
    ...engineOpts,
    multiPv: Math.max(1, Math.min(3, Number(engineOpts.multiPv) || 3)),
    sfDepth: Number(engineOpts.sfDepth) || 15,
    timeLimitMs: Math.max(250, Math.min(1800, Number(engineOpts.timeLimitMs) || 750)),
    interruptActive: true,
  };
  const { url, enabled } = getCloudEngineConfig();
  const budgetMs = Number(engineOpts.timeLimitMs);
  if (!enabled || cloudInCooldown(url) || (Number.isFinite(budgetMs) && budgetMs < 300)) {
    return analyzeWithStockfish(fen, wasmOpts);
  }

  const controller = new AbortController();
  liveCloudAbort = controller;
  const capTimer = setTimeout(() => controller.abort(new Error('Cloud live cap')), 4000);
  try {
    const result = await analyzeWithCloudStockfish(fen, {
      serverUrl: url,
      multiPv: wasmOpts.multiPv,
      sfDepth: Number(engineOpts.cloudSfDepth) || 18,
      timeLimitMs: Number(engineOpts.cloudTimeLimitMs) || 1000,
      signal: controller.signal,
    });
    markCloudUp();
    return result;
  } catch (err) {
    if (isStale()) throw new DOMException('Superseded analysis request', 'AbortError');
    // Offline, sleeping host, >4s, HTTP error: WASM, silently.
    markCloudDown(url);
    return analyzeWithStockfish(fen, wasmOpts);
  } finally {
    clearTimeout(capTimer);
    if (liveCloudAbort === controller) liveCloudAbort = null;
  }
}

/**
 * Analyze a FEN with Stockfish 19 (cloud native when configured,
 * otherwise same-origin WASM; never PeSTO).
 * - `latestOnly: false`: serial single-position mode, strictly WASM
 *   (full-game sweeps use analyzeBatchFens for cloud streaming).
 * - `latestOnly: true`: interactive live board scrub mode (supersedes
 *   queued stale scrubs), cloud-first with silent WASM fallback.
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
  // A newer scrub supersedes any in-flight cloud request immediately.
  if (liveCloudAbort) liveCloudAbort.abort(new Error('Superseded'));
  return new Promise((resolve, reject) => {
    const start = () => {
      if (token !== liveAnalyzeSeq) {
        reject(new DOMException('Superseded analysis request', 'AbortError'));
        return;
      }
      liveAnalyzeBusy = true;
      analyzeLive(fen, engineOpts, () => token !== liveAnalyzeSeq)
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

/**
 * Analyze many FENs (a full-game review sweep), streaming each result
 * to onItem(index, result) as it lands. Cloud Stockfish streams first
 * when configured; if it is unreachable or dies partway, the missing
 * positions finish serially on WASM (never PeSTO) with no duplicates
 * and delivered cloud results preserved. Terminal positions resolve
 * locally before any engine call.
 *
 * Options: { onItem, signal, onStatus, sfDepth, timeLimitMs,
 *            cloudSfDepth, cloudTimeLimitMs } — budgets default to the
 * 'scan' preset. Resolves an array of results in FEN order with an
 * `engine` property: 'stockfish19-cloud' when every non-terminal
 * position came from the cloud, otherwise 'stockfish19'.
 * Rejects with AbortError when `signal` aborts (no fallback then).
 */
export async function analyzeBatchFens(fens, options = {}) {
  const { onItem, signal, onStatus } = options;
  const preset = analyzeOptions('scan');
  const wasmDepth = Number(options.sfDepth) || preset.sfDepth || 14;
  const wasmTime = Math.max(300, Math.min(2200, Number(options.timeLimitMs) || preset.timeLimitMs || 750));
  const cloudDepth = Number(options.cloudSfDepth) || preset.cloudSfDepth || 16;
  const cloudTime = Number(options.cloudTimeLimitMs) || preset.cloudTimeLimitMs || 520;
  const cloudNodes = Number(options.cloudNodes) || preset.cloudNodes || 150000;
  const wasmNodes = Number(options.wasmNodes) || preset.wasmNodes || 70000;

  const results = new Array(fens.length).fill(null);
  const delivered = new Set();
  let cloudDelivered = 0;
  let wasmDelivered = 0;

  const deliver = (index, result) => {
    if (delivered.has(index)) return;
    delivered.add(index);
    results[index] = result;
    // Depth-0 results are local terminal positions; they don't vote
    // on which engine produced the review.
    if (result.depth > 0 && result.engine === 'stockfish19-cloud') cloudDelivered++;
    else if (result.depth > 0 && result.engine === 'stockfish19') wasmDelivered++;
    onItem?.(index, result);
  };

  // Terminal positions never leave the device.
  const pendingIdx = [];
  for (let i = 0; i < fens.length; i++) {
    const terminal = cloudTerminalResult(fens[i]);
    if (terminal) {
      // Engine tag follows the configured path; excluded from the
      // cloud-vs-WASM verdict below via the depth-0 marker.
      deliver(i, terminal);
    } else {
      pendingIdx.push(i);
    }
  }
  const nonTerminal = pendingIdx.length;

  const throwIfAborted = () => {
    if (signal?.aborted) throw new DOMException('Batch analysis cancelled', 'AbortError');
  };
  throwIfAborted();

  const { url, enabled } = getCloudEngineConfig();
  if (enabled && pendingIdx.length) {
    onStatus?.('Waking Stockfish 19 Cloud…');
    try {
      await streamCloudReviewBatch({
        serverUrl: url,
        fens: pendingIdx.map((i) => fens[i]),
        sfDepth: cloudDepth,
        timeLimitMs: cloudTime,
        nodes: cloudNodes,
        signal,
        onResult: (subIndex, result) => deliver(pendingIdx[subIndex], result),
      });
      markCloudUp();
    } catch (err) {
      throwIfAborted();
      markCloudDown(url);
      if (delivered.size < fens.length) {
        onStatus?.('Cloud unavailable — finishing with Stockfish 19 WASM…');
      }
    }
  }

  // Serial WASM for whatever the cloud did not deliver (or everything,
  // when cloud is off/unconfigured). Strictly Stockfish, never PeSTO.
  const missing = pendingIdx.filter((i) => !delivered.has(i));
  if (missing.length) {
    if (!enabled) onStatus?.('Stockfish 19 WASM evaluating…');
    await ensureStockfishReady({ retry: true });
    for (let k = 0; k < missing.length; k++) {
      const i = missing[k];
      throwIfAborted();
      const result = await analyzeWithStockfish(fens[i], {
        multiPv: 1,
        sfDepth: wasmDepth,
        timeLimitMs: wasmTime,
        nodes: wasmNodes,
        newGame: k === 0,
        interruptActive: false,
      });
      deliver(i, result);
    }
  }

  results.engine = nonTerminal > 0 && cloudDelivered >= nonTerminal && wasmDelivered === 0
    ? 'stockfish19-cloud'
    : 'stockfish19';
  return results;
}

/**
 * Choose an Elo-calibrated opponent move (400..3190 Elo).
 * Prefers Cloud Stockfish 19 (/bot-move) for realistic tactics & endgames,
 * with automatic fallback to the local worker if offline or in wasm-only mode.
 */
export async function chooseBotMove(fen, elo = 1200, options = {}) {
  const { url, enabled } = getCloudEngineConfig();
  if (enabled && !cloudInCooldown(url)) {
    try {
      const res = await chooseBotMoveWithCloudStockfish(fen, elo, {
        serverUrl: url,
        movetimeMs: options.movetimeMs,
        signal: options.signal,
      });
      if (res?.uci) {
        markCloudUp();
        return res;
      }
    } catch {
      // Cloud unreachable or timed out: fall back quietly to local bot worker
    }
  }
  return callLocalWorker('chooseMove', { fen, elo });
}
