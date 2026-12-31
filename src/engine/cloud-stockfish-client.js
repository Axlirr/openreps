/**
 * Cloud Stockfish 19 (native, Render free tier) HTTP client.
 *
 * Talks to the self-hosted analysis server in `cloud-stockfish/`
 * (GET /health, POST /analyze, POST /review-batch NDJSON stream).
 * Every result is normalized to the exact schema the WASM client
 * (`stockfish-client.js`) returns, so callers never branch on shape:
 *
 *   { fen, depth, nodes, evalCp, mateIn, bestMove, bestSan,
 *     lines: [{ san, uci, evalCp, mateIn, pv, pvSan, pvUci }],
 *     engine: 'stockfish19-cloud' }
 *
 * Evaluations are White-perspective centipawns (the server already
 * flips Black-to-move scores), matching the WASM client.
 * Terminal positions are resolved locally via Chess.isGameOver()
 * before any network call.
 */

import { Chess } from '../core/chess.js';

export const CLOUD_ENGINE_ID = 'stockfish19-cloud';

/** Trim whitespace and trailing slashes; '' when unset/invalid. */
export function normalizeCloudUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return clean;
  } catch {
    return '';
  }
}

/** Convert a UCI move list from `fen` to SANs (max 8, like the WASM client). */
export function uciToSanLine(fen, uciMoves) {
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

function mateEvalCp(mateIn) {
  if (mateIn === null || mateIn === undefined) return 0;
  if (mateIn === 0) return 0; // sign unknown without evalCp; caller prefers server evalCp
  return mateIn > 0 ? 29000 - Math.abs(mateIn) * 10 : -29000 + Math.abs(mateIn) * 10;
}

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Normalize a raw server result ({fen,depth,nodes,evalCp,mateIn,
 * bestMove,pvUci,lines:[{uci,evalCp,mateIn,pvUci}],engine}) into the
 * WASM client's schema. `fenHint` is used when the payload omits fen.
 */
export function normalizeCloudResult(raw, fenHint = '') {
  const fen = raw?.fen || fenHint;
  const rawLines = Array.isArray(raw?.lines) && raw.lines.length
    ? raw.lines
    : (raw?.bestMove || raw?.pvUci?.length
      ? [{ uci: raw.bestMove || raw.pvUci[0], evalCp: raw.evalCp, mateIn: raw.mateIn, pvUci: raw.pvUci || [] }]
      : []);

  const lines = rawLines.map((line) => {
    const pvUci = (Array.isArray(line?.pvUci) && line.pvUci.length
      ? line.pvUci
      : (line?.uci ? [line.uci] : [])).slice(0, 8);
    const sans = uciToSanLine(fen, pvUci);
    const mateIn = line?.mateIn === null || line?.mateIn === undefined
      ? null
      : finiteOr(line.mateIn, null);
    return {
      san: sans[0] || '',
      uci: line?.uci || pvUci[0] || '',
      evalCp: finiteOr(line?.evalCp, mateEvalCp(mateIn)),
      mateIn,
      pv: sans,
      pvSan: sans,
      pvUci,
    };
  }).filter((l) => l.san || l.uci);

  const top = lines[0] || null;
  const bestMove = raw?.bestMove || top?.uci || null;
  const bestSan = top?.san || (bestMove ? uciToSanLine(fen, [bestMove])[0] || null : null);
  const mateIn = raw?.mateIn === null || raw?.mateIn === undefined
    ? (top ? top.mateIn : null)
    : finiteOr(raw.mateIn, null);

  return {
    fen,
    depth: Math.max(0, Math.round(finiteOr(raw?.depth, 0))),
    nodes: Math.max(0, Math.round(finiteOr(raw?.nodes, 0))),
    evalCp: finiteOr(raw?.evalCp, top ? top.evalCp : mateEvalCp(mateIn)),
    mateIn,
    bestMove: bestMove || null,
    bestSan: bestSan || null,
    lines,
    engine: CLOUD_ENGINE_ID,
  };
}

/** Local terminal result (checkmate/draw), same shape as the WASM client. */
export function cloudTerminalResult(fen) {
  const g = new Chess(fen);
  if (!g.isGameOver()) return null;
  const isMate = g.isCheckmate();
  return {
    fen,
    depth: 0,
    nodes: 0,
    evalCp: isMate ? (g.turn === 'w' ? -30000 : 30000) : 0,
    mateIn: isMate ? 0 : null,
    bestMove: null,
    bestSan: null,
    lines: [],
    engine: CLOUD_ENGINE_ID,
  };
}

/**
 * Link an external AbortSignal and a timeout into one controller.
 * Returns { signal, clear, timedOut } — call clear() when done.
 */
function linkedSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else externalSignal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = timeoutMs > 0
    ? setTimeout(() => { timedOut = true; controller.abort(new Error('timeout')); }, timeoutMs)
    : null;
  return {
    signal: controller.signal,
    get timedOut() { return timedOut; },
    abort: (reason) => controller.abort(reason),
    clear() {
      if (timer) clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
    },
  };
}

function requireServerUrl(serverUrl) {
  const base = normalizeCloudUrl(serverUrl);
  if (!base) throw new Error('Cloud Stockfish URL is not set');
  return base;
}

/**
 * GET /health. Never throws: resolves
 * { ok, latencyMs, engine, version, threads, hashMb, error }.
 */
export async function checkCloudHealth(serverUrl, timeoutMs = 4500) {
  const base = normalizeCloudUrl(serverUrl);
  if (!base) {
    return { ok: false, latencyMs: 0, error: 'No cloud engine URL set' };
  }
  const linked = linkedSignal(null, timeoutMs);
  const t0 = Date.now();
  try {
    const res = await fetch(`${base}/health`, { signal: linked.signal, cache: 'no-store' });
    const latencyMs = Date.now() - t0;
    if (!res.ok) return { ok: false, latencyMs, error: `Server answered ${res.status}` };
    const data = await res.json().catch(() => null);
    if (!data?.ok) return { ok: false, latencyMs, error: 'Unexpected health response' };
    return {
      ok: true,
      latencyMs,
      engine: data.engine || 'Stockfish 19',
      version: data.version || '',
      threads: data.threads ?? null,
      hashMb: data.hashMb ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      error: linked.timedOut ? 'Timed out — server may be waking up' : 'Could not reach the server',
    };
  } finally {
    linked.clear();
  }
}

/**
 * POST /analyze for one FEN. 5s hard timeout (plus caller's signal).
 * Throws on network/HTTP/timeout so engine-client can fall back to WASM.
 */
export async function analyzeWithCloudStockfish(fen, options = {}) {
  const terminal = cloudTerminalResult(fen);
  if (terminal) return terminal;

  const base = requireServerUrl(options.serverUrl);
  const multiPv = Math.max(1, Math.min(4, Number(options.multiPv) || 1));
  const depth = Math.max(1, Math.min(22, Number(options.sfDepth) || 16));
  const movetimeMs = Math.max(50, Math.min(4000, Number(options.timeLimitMs) || 900));
  const nodes = Number(options.nodes) > 0 ? Math.max(1000, Math.min(2000000, Math.trunc(Number(options.nodes)))) : 0;

  const linked = linkedSignal(options.signal, 5000);
  try {
    const res = await fetch(`${base}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nodes > 0 ? { fen, depth, movetimeMs, nodes, multiPv } : { fen, depth, movetimeMs, multiPv }),
      signal: linked.signal,
    });
    if (!res.ok) throw new Error(`Cloud Stockfish answered ${res.status}`);
    const data = await res.json();
    if (data?.ok === false) throw new Error(data.error || 'Cloud Stockfish analysis failed');
    return normalizeCloudResult(data, fen);
  } catch (err) {
    if (linked.timedOut && !options.signal?.aborted) {
      throw new Error('Cloud Stockfish timed out');
    }
    throw err;
  } finally {
    linked.clear();
  }
}

/**
 * POST /review-batch with stream:true; reads NDJSON lines as they land
 * and calls onResult(index, normalizedResult) per position. A ~100s
 * wake/first-byte budget covers a sleeping host cold-starting; after
 * that a generous idle budget guards a stalled stream. Partial lines
 * split across chunks are buffered. Throws on failure — results
 * already delivered via onResult stay delivered (caller falls back
 * to WASM only for the missing indices).
 * Resolves the number of results delivered.
 */
export async function streamCloudReviewBatch(options = {}) {
  const {
    serverUrl,
    fens,
    sfDepth,
    timeLimitMs,
    nodes: rawNodes,
    onResult,
    signal,
  } = options;
  const base = requireServerUrl(serverUrl);
  if (!Array.isArray(fens) || !fens.length) return 0;

  const depth = Math.max(1, Math.min(22, Number(sfDepth) || 16));
  const movetimeMs = Math.max(50, Math.min(4000, Number(timeLimitMs) || 750));
  const nodes = Number(rawNodes) > 0 ? Math.max(1000, Math.min(2000000, Math.trunc(Number(rawNodes)))) : 0;

  const linked = linkedSignal(signal, 0);
  // Wake budget: covers a cold-starting container;
  // abort only if no response headers within 100s.
  let wakeTimer = setTimeout(() => linked.abort(new Error('Cloud Stockfish wake timeout')), 100000);
  let delivered = 0;

  const deliverLine = (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const raw = JSON.parse(trimmed);
    if (raw?.ok === false || raw?.error) {
      throw new Error(raw.error || 'Cloud Stockfish batch failed');
    }
    const index = Number(raw?.index);
    if (!Number.isInteger(index) || index < 0 || index >= fens.length) return;
    delivered++;
    onResult?.(index, normalizeCloudResult(raw, fens[index]));
  };

  try {
    const payload = { fens, depth, movetimeMs, multiPv: 1, stream: true };
    if (nodes > 0) payload.nodes = nodes;
    const res = await fetch(`${base}/review-batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: linked.signal,
    });
    clearTimeout(wakeTimer);
    wakeTimer = null;
    if (!res.ok) throw new Error(`Cloud Stockfish answered ${res.status}`);
    if (!res.body?.getReader) {
      // No streaming body support: fall back to whole-text NDJSON/JSON.
      const text = await res.text();
      for (const line of text.split(/\r?\n/)) deliverLine(line);
      return delivered;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      // Idle guard: a live stream delivers a ply every few seconds at most.
      let idleTimer = setTimeout(() => linked.abort(new Error('Cloud Stockfish stream stalled')), 60000);
      let chunk;
      try {
        chunk = await reader.read();
      } finally {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        deliverLine(line);
        nl = buffer.indexOf('\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) deliverLine(buffer);
    return delivered;
  } finally {
    if (wakeTimer) clearTimeout(wakeTimer);
    linked.clear();
  }
}

/**
 * POST /bot-move for a calibrated Stockfish 19 opponent move (400..3190 Elo).
 * Returns { uci, san, evalCp, mateIn, depth, elo, engine: 'stockfish19-cloud' }.
 */
export async function chooseBotMoveWithCloudStockfish(fen, elo = 1200, options = {}) {
  const g = new Chess(fen);
  if (g.isGameOver()) return { uci: null, san: null, evalCp: 0, mateIn: null, engine: CLOUD_ENGINE_ID };

  const base = requireServerUrl(options.serverUrl);
  const clampedElo = Math.max(400, Math.min(3190, Math.round(Number(elo) || 1200)));
  const movetimeMs = Math.max(80, Math.min(1200, Math.round(Number(options.movetimeMs) || (clampedElo >= 2000 ? 320 : 220))));

  const linked = linkedSignal(options.signal, 3500);
  try {
    const res = await fetch(`${base}/bot-move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, elo: clampedElo, movetimeMs }),
      signal: linked.signal,
    });
    if (!res.ok) throw new Error(`Cloud Stockfish bot-move HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.ok || !data?.uci) throw new Error(data?.error || 'No bot move returned');
    const san = uciToSanLine(fen, [data.uci])[0] || null;
    return {
      uci: data.uci,
      san,
      evalCp: finiteOr(data.evalCp, 0),
      mateIn: data.mateIn === null || data.mateIn === undefined ? null : finiteOr(data.mateIn, null),
      depth: Math.max(0, Math.round(finiteOr(data.depth, 0))),
      elo: clampedElo,
      engine: CLOUD_ENGINE_ID,
    };
  } finally {
    linked.clear();
  }
}
