// Cavalier Stockfish 19 cloud analysis backend. Zero dependencies, Node >= 18.
// UCI over a single native Stockfish process, strictly serialized.
import http from "node:http";
import { spawn } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const envInt = (name, def, lo, hi) => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return def;
  const n = Number(raw);
  if (!Number.isFinite(n)) return def;
  return Math.min(hi, Math.max(lo, Math.trunc(n)));
};
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED_STOCKFISH = path.join(THIS_DIR, "bin", "stockfish");
// Cloud Run & Render inject PORT; default 8080 when unset.
const PORT = envInt("PORT", 8080, 1, 65535);
const HOST = process.env.HOST || "0.0.0.0";
const ENGINE_PATH = process.env.STOCKFISH_PATH
  || (existsSync(BUNDLED_STOCKFISH) ? BUNDLED_STOCKFISH : "/usr/local/bin/stockfish");
const ENGINE_NAME = "stockfish19-cloud";
const THREADS = envInt("STOCKFISH_THREADS", 1, 1, 16);
const HASH_MB = envInt("STOCKFISH_HASH_MB", 64, 16, 2048);
// Static frontend root: in Docker/Cloud Run the server sits beside index.html;
// locally point STATIC_ROOT at the repo root. Defaults to this file's dir.
const STATIC_ROOT = path.resolve(process.env.STATIC_ROOT || THIS_DIR);
const MAX_BODY = 1024 * 1024;
const MAX_QUEUE = 32;

const clampInt = (v, def, lo, hi) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(hi, Math.max(lo, Math.trunc(n)));
};

function validFen(fen) {
  if (typeof fen !== "string" || fen.length > 200) return false;
  const f = fen.trim().split(/\s+/);
  if (f.length < 4 || f.length > 6) return false;
  const ranks = f[0].split("/");
  if (ranks.length !== 8) return false;
  let wk = 0, bk = 0;
  for (const rank of ranks) {
    let sum = 0;
    for (const ch of rank) {
      if (ch >= "1" && ch <= "8") sum += Number(ch);
      else if ("pnbrqkPNBRQK".includes(ch)) {
        sum += 1;
        if (ch === "K") wk++;
        if (ch === "k") bk++;
      } else return false;
    }
    if (sum !== 8) return false;
  }
  if (wk !== 1 || bk !== 1) return false;
  if (f[1] !== "w" && f[1] !== "b") return false;
  if (!/^(-|[KQkq]{1,4})$/.test(f[2])) return false;
  if (!/^(-|[a-h][36])$/.test(f[3])) return false;
  if (f[4] !== undefined && !/^\d+$/.test(f[4])) return false;
  if (f[5] !== undefined && !/^\d+$/.test(f[5])) return false;
  return true;
}

// ---------- Engine ----------
let proc = null;
let procReady = null; // promise resolving when initialized
let lineWaiters = []; // {token, resolve, reject}
let currentSearch = null; // {onInfo, onBestmove, reject}

function send(cmd) {
  if (proc && proc.stdin.writable) proc.stdin.write(cmd + "\n");
}

function waitFor(token, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const w = { token, resolve, reject };
    lineWaiters.push(w);
    setTimeout(() => {
      const i = lineWaiters.indexOf(w);
      if (i >= 0) { lineWaiters.splice(i, 1); reject(new Error(`timeout waiting ${token}`)); }
    }, timeoutMs).unref?.();
  });
}

function onLine(line) {
  for (let i = lineWaiters.length - 1; i >= 0; i--) {
    if (line === lineWaiters[i].token || line.startsWith(lineWaiters[i].token + " ")) {
      lineWaiters.splice(i, 1)[0].resolve(line);
    }
  }
  if (currentSearch) {
    if (line.startsWith("info ")) currentSearch.onInfo(line);
    else if (line.startsWith("bestmove")) currentSearch.onBestmove(line);
  }
}

function ensureEngine() {
  if (proc && procReady) return procReady;
  proc = spawn(ENGINE_PATH, [], { stdio: ["pipe", "pipe", "pipe"] });
  const thisProc = proc;
  let buf = "";
  proc.stdout.setEncoding("utf8");
  proc.stdout.on("data", (chunk) => {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (line) onLine(line);
    }
  });
  proc.stderr.on("data", (d) => process.stderr.write(`[stockfish] ${d}`));
  proc.on("error", (err) => {
    console.error("engine spawn error", err.message);
    if (proc === thisProc) { proc = null; procReady = null; }
    if (currentSearch) { const s = currentSearch; currentSearch = null; s.reject(new Error("engine error")); }
  });
  proc.on("exit", (code) => {
    console.error(`engine exited code=${code}`);
    if (proc === thisProc) { proc = null; procReady = null; }
    const waiters = lineWaiters; lineWaiters = [];
    for (const w of waiters) w.reject(new Error("engine exited"));
    if (currentSearch) { const s = currentSearch; currentSearch = null; s.reject(new Error("engine exited")); }
  });
  procReady = (async () => {
    send("uci");
    await waitFor("uciok");
    send(`setoption name Threads value ${THREADS}`);
    send(`setoption name Hash value ${HASH_MB}`);
    send("isready");
    await waitFor("readyok");
  })();
  procReady.catch(() => { if (proc === thisProc) { try { thisProc.kill(); } catch {} proc = null; procReady = null; } });
  return procReady;
}

function parseInfo(line) {
  const t = line.split(/\s+/);
  const info = { depth: 0, nodes: 0, multipv: 1, scoreType: null, score: null, pv: [] };
  for (let i = 1; i < t.length; i++) {
    if (t[i] === "depth") info.depth = Number(t[++i]) || 0;
    else if (t[i] === "nodes") info.nodes = Number(t[++i]) || 0;
    else if (t[i] === "multipv") info.multipv = Number(t[++i]) || 1;
    else if (t[i] === "score") { info.scoreType = t[i + 1]; info.score = Number(t[i + 2]); i += 2; }
    else if (t[i] === "pv") { info.pv = t.slice(i + 1); break; }
  }
  return info;
}

// One search. Caller must hold the queue (serialization).
async function search(fen, { depth, movetimeMs, nodes = 0, multiPv }, signal, newGame = false) {
  await ensureEngine();
  if (signal.aborted) throw abortError();
  if (newGame) {
    send("ucinewgame");
    send("setoption name Clear Hash");
    send("isready");
    await waitFor("readyok");
  }
  send(`setoption name MultiPV value ${multiPv}`);
  const sign = fen.trim().split(/\s+/)[1] === "b" ? -1 : 1;
  const byMultiPv = new Map(); // multipv -> deepest info with pv
  let terminalInfo = null; // scored info without pv (mate 0 / stalemate)
  let maxDepth = 0, maxNodes = 0;

  const useFixedNodes = Number.isInteger(nodes) && nodes > 0;
  const safetyStopMs = useFixedNodes ? Math.max(20000, movetimeMs + 18000) : movetimeMs + 15000;
  const safetyKillMs = safetyStopMs + 10000;

  const result = await new Promise((resolve, reject) => {
    let settled = false;
    let stopSent = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(killTimer);
      if (currentSearch === searchState) currentSearch = null;
      if (signal.onAbort === onAbort) signal.onAbort = null;
      fn(val);
    };
    const sendStop = () => { if (!stopSent) { stopSent = true; send("stop"); } };
    const onAbort = () => sendStop();
    const timer = setTimeout(() => { sendStop(); }, safetyStopMs);
    const killTimer = setTimeout(() => {
      // Engine ignored stop: kill it; next request respawns.
      try { proc?.kill("SIGKILL"); } catch {}
      finish(reject, new Error("engine timeout"));
    }, safetyKillMs);
    const searchState = {
      reject: (e) => finish(reject, e),
      onInfo: (line) => {
        const info = parseInfo(line);
        if (info.depth > maxDepth) maxDepth = info.depth;
        if (info.nodes > maxNodes) maxNodes = info.nodes;
        if (info.scoreType === null || !Number.isFinite(info.score)) return;
        if (info.pv.length === 0) { terminalInfo = info; return; }
        const prev = byMultiPv.get(info.multipv);
        if (!prev || info.depth >= prev.depth) byMultiPv.set(info.multipv, info);
      },
      onBestmove: (line) => {
        const mv = line.split(/\s+/)[1];
        if (signal.aborted) return finish(reject, abortError());
        finish(resolve, mv && mv !== "(none)" ? mv : null);
      },
    };
    currentSearch = searchState;
    signal.onAbort = onAbort;
    if (signal.aborted) sendStop();
    send(`position fen ${fen.trim()}`);
    if (useFixedNodes) {
      send(`go nodes ${nodes}`);
    } else {
      send(`go depth ${depth} movetime ${movetimeMs}`);
    }
  });

  const toEval = (info) => {
    if (!info) return { evalCp: 0, mateIn: null };
    if (info.scoreType === "mate") {
      if (info.score === 0) return { evalCp: -sign * 30000, mateIn: 0 };
      const mateIn = info.score * sign;
      return { evalCp: mateIn > 0 ? 30000 : -30000, mateIn };
    }
    return { evalCp: info.score * sign, mateIn: null };
  };

  const lines = [...byMultiPv.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, info]) => ({ uci: info.pv[0], ...toEval(info), pvUci: info.pv }));
  const top = byMultiPv.get(1) || null;
  const topEval = toEval(top || terminalInfo);
  return {
    fen,
    depth: top ? top.depth : maxDepth,
    nodes: maxNodes,
    evalCp: topEval.evalCp,
    mateIn: topEval.mateIn,
    bestMove: result,
    pvUci: top ? top.pv : [],
    lines,
    engine: ENGINE_NAME,
  };
}

function abortError() {
  const e = new Error("client disconnected");
  e.name = "AbortError";
  return e;
}

// Calibrated Stockfish 19 bot move (400..3190 Elo). Caller must hold the queue.
// Always resets UCI_LimitStrength & Skill Level in finally so /analyze stays full strength.
async function botMove(fen, { elo = 1200, movetimeMs = 260 }, signal) {
  await ensureEngine();
  if (signal.aborted) throw abortError();
  const clampedElo = clampInt(elo, 1200, 400, 3190);
  const sign = fen.trim().split(/\s+/)[1] === "b" ? -1 : 1;

  try {
    if (clampedElo >= 1320) {
      const limitStrength = clampedElo < 3000;
      send(`setoption name UCI_LimitStrength value ${limitStrength ? "true" : "false"}`);
      if (limitStrength) send(`setoption name UCI_Elo value ${clampedElo}`);
      send("setoption name Skill Level value 20");
      send("setoption name MultiPV value 1");
      send("isready");
      await waitFor("readyok");

      const r = await search(fen, {
        depth: clampedElo >= 2200 ? 16 : 13,
        movetimeMs: clampInt(movetimeMs, clampedElo >= 2000 ? 320 : 220, 80, 1200),
        multiPv: 1,
      }, signal, false);
      return {
        uci: r.bestMove,
        evalCp: r.evalCp,
        mateIn: r.mateIn,
        depth: r.depth,
        elo: clampedElo,
        engine: ENGINE_NAME,
      };
    }

    // 400..1319 Elo: Skill Level + MultiPV weighted pick for realistic human-like mistakes
    const t = Math.max(0, Math.min(1, (clampedElo - 400) / (1320 - 400)));
    const skill = Math.round(t * 6);
    const depth = Math.max(3, Math.min(7, Math.round(3 + t * 4)));
    send("setoption name UCI_LimitStrength value false");
    send(`setoption name Skill Level value ${skill}`);
    send("isready");
    await waitFor("readyok");

    const r = await search(fen, {
      depth,
      movetimeMs: clampInt(movetimeMs, 180, 80, 600),
      multiPv: 4,
    }, signal, false);

    const candidates = (r.lines || []).filter((l) => l.uci);
    if (!candidates.length) {
      return { uci: r.bestMove, evalCp: r.evalCp, mateIn: r.mateIn, depth: r.depth, elo: clampedElo, engine: ENGINE_NAME };
    }
    // Convert candidate scores to mover perspective and sample with temperature shrinking with Elo
    const moverScore = (line) => {
      if (line.mateIn !== null && line.mateIn !== undefined) {
        const m = line.mateIn * sign;
        return m > 0 ? 10000 - m * 20 : -10000 - m * 20;
      }
      return (line.evalCp || 0) * sign;
    };
    const bestScore = moverScore(candidates[0]);
    // At 400 Elo temperature is ~260cp; at 1300 Elo temperature is ~35cp
    const temp = 260 - t * 225;
    const weights = candidates.map((line, idx) => {
      const drop = Math.max(0, bestScore - moverScore(line));
      // Avoid hanging forced mate-in-1 above 850 Elo
      if (clampedElo >= 850 && drop > 5000) return 0.001;
      const rankBias = idx === 0 ? (0.45 + t * 1.4) : 1;
      return rankBias * Math.exp(-drop / Math.max(25, temp));
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let pick = Math.random() * total;
    let chosen = candidates[0];
    for (let i = 0; i < candidates.length; i++) {
      pick -= weights[i];
      if (pick <= 0) { chosen = candidates[i]; break; }
    }
    return {
      uci: chosen.uci || r.bestMove,
      evalCp: chosen.evalCp ?? r.evalCp,
      mateIn: chosen.mateIn ?? r.mateIn,
      depth: r.depth,
      elo: clampedElo,
      engine: ENGINE_NAME,
    };
  } finally {
    try {
      send("setoption name UCI_LimitStrength value false");
      send("setoption name Skill Level value 20");
      send("setoption name MultiPV value 1");
      send("isready");
      await waitFor("readyok", 5000);
    } catch {}
  }
}

// ---------- Queue (strict serialization) ----------
let queueTail = Promise.resolve();
let pending = 0;
function enqueue(task) {
  if (pending >= MAX_QUEUE) return null;
  pending++;
  const run = queueTail.then(task, task);
  queueTail = run.then(() => { pending--; }, () => { pending--; });
  return run;
}

// ---------- Static frontend (same-origin mirror; Pages stays primary) ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

async function serveStatic(req, res, url) {
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { return json(res, 400, { ok: false, error: "bad path" }); }
  if (pathname.includes("\0")) return json(res, 400, { ok: false, error: "bad path" });
  const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  // Never serve dotfiles/dot-dirs (.git, .env, ...) even if present.
  if (rel.split("/").some((seg) => seg.startsWith("."))) {
    return json(res, 403, { ok: false, error: "forbidden" });
  }
  const filePath = path.resolve(STATIC_ROOT, rel);
  // Traversal protection: resolved path must stay inside the static root.
  if (filePath !== STATIC_ROOT && !filePath.startsWith(STATIC_ROOT + path.sep)) {
    return json(res, 403, { ok: false, error: "forbidden" });
  }
  let st = null;
  try { st = await stat(filePath); } catch {}
  if (!st || !st.isFile()) {
    // SPA fallback for extensionless unknown GETs (hash routing app);
    // missing assets (with extension) are a real 404, no dir listing.
    if (!path.extname(rel)) {
      return serveFile(req, res, path.join(STATIC_ROOT, "index.html"), url, true);
    }
    return json(res, 404, { ok: false, error: "not found" });
  }
  return serveFile(req, res, filePath, url, rel === "index.html");
}

async function serveFile(req, res, filePath, url, isIndex) {
  let st;
  try { st = await stat(filePath); } catch { return json(res, 404, { ok: false, error: "not found" }); }
  if (!st.isFile()) return json(res, 404, { ok: false, error: "not found" });
  cors(res);
  const cache = isIndex
    ? "no-store, no-cache, must-revalidate"
    : url.searchParams.has("v")
      ? "public, max-age=31536000, immutable"
      : "public, max-age=300";
  res.writeHead(200, {
    "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
    "Content-Length": st.size,
    "Cache-Control": cache,
  });
  if (req.method === "HEAD") return res.end();
  createReadStream(filePath).pipe(res);
}

// ---------- HTTP ----------
function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}
function json(res, status, obj) {
  if (res.writableEnded) return;
  cors(res);
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error("body too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  try { return JSON.parse(raw || "{}"); }
  catch { throw Object.assign(new Error("invalid JSON"), { status: 400 }); }
}

function makeSignal(req, res) {
  const signal = { aborted: false, onAbort: null };
  let finished = false;
  res.on("finish", () => { finished = true; });
  res.on("close", () => {
    if (!finished && !signal.aborted) {
      signal.aborted = true;
      try { signal.onAbort?.(); } catch {}
    }
  });
  return signal;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  try {
    if (req.method === "OPTIONS") {
      cors(res);
      res.writeHead(204);
      return res.end();
    }
    if (req.method === "GET" && url.pathname === "/health") {
      ensureEngine().catch(() => {});
      return json(res, 200, { ok: true, engine: ENGINE_NAME, version: "19", deterministic: true, threads: THREADS, hashMb: HASH_MB, host: HOST, port: PORT });
    }
    if (req.method === "POST" && url.pathname === "/analyze") {
      const body = await readJson(req);
      if (!validFen(body.fen)) return json(res, 400, { ok: false, error: "invalid fen" });
      const opts = {
        depth: clampInt(body.depth, 16, 1, 22),
        movetimeMs: clampInt(body.movetimeMs, 900, 50, 4000),
        nodes: body.nodes ? clampInt(body.nodes, 0, 1000, 2000000) : 0,
        multiPv: clampInt(body.multiPv, 3, 1, 4),
      };
      const signal = makeSignal(req, res);
      const run = enqueue(() => search(body.fen, opts, signal));
      if (!run) return json(res, 429, { ok: false, error: "queue full" });
      const r = await run;
      return json(res, 200, { ok: true, ...r });
    }
    if (req.method === "POST" && url.pathname === "/review-batch") {
      const body = await readJson(req);
      if (!Array.isArray(body.fens) || body.fens.length === 0 || body.fens.length > 300)
        return json(res, 400, { ok: false, error: "fens must be an array of 1..300" });
      for (const fen of body.fens)
        if (!validFen(fen)) return json(res, 400, { ok: false, error: `invalid fen: ${String(fen).slice(0, 80)}` });
      const opts = {
        depth: clampInt(body.depth, 16, 1, 22),
        movetimeMs: clampInt(body.movetimeMs, 750, 50, 4000),
        nodes: body.nodes ? clampInt(body.nodes, 0, 1000, 2000000) : 0,
        multiPv: clampInt(body.multiPv, 1, 1, 4),
      };
      const stream = body.stream !== false;
      const signal = makeSignal(req, res);
      const results = [];
      let headersSent = false;
      const run = enqueue(async () => {
        for (let i = 0; i < body.fens.length; i++) {
          if (signal.aborted) throw abortError();
          const r = await search(body.fens[i], opts, signal, i === 0);
          const entry = { index: i, ...r };
          if (stream) {
            if (!headersSent) {
              cors(res);
              res.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" });
              headersSent = true;
            }
            res.write(JSON.stringify(entry) + "\n");
          } else results.push(entry);
        }
      });
      if (!run) return json(res, 429, { ok: false, error: "queue full" });
      await run;
      if (stream) { if (!res.writableEnded) res.end(); }
      else return json(res, 200, { ok: true, results });
      return;
    }
    if (req.method === "POST" && url.pathname === "/bot-move") {
      const body = await readJson(req);
      if (!validFen(body.fen)) return json(res, 400, { ok: false, error: "invalid fen" });
      const opts = {
        elo: clampInt(body.elo, 1200, 400, 3190),
        movetimeMs: clampInt(body.movetimeMs, 260, 80, 1200),
      };
      const signal = makeSignal(req, res);
      const run = enqueue(() => botMove(body.fen, opts, signal));
      if (!run) return json(res, 429, { ok: false, error: "queue full" });
      const r = await run;
      return json(res, 200, { ok: true, ...r });
    }
    if (url.pathname === "/health" || url.pathname === "/analyze" || url.pathname === "/review-batch" || url.pathname === "/bot-move")
      return json(res, 405, { ok: false, error: "method not allowed" });
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, url);
    return json(res, 404, { ok: false, error: "not found" });
  } catch (err) {
    if (err.name === "AbortError") { if (!res.writableEnded) res.destroy(); return; }
    console.error(err);
    if (!res.headersSent) return json(res, err.status || 500, { ok: false, error: err.message || "internal error" });
    if (!res.writableEnded) res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`cavalier-stockfish listening on ${HOST}:${PORT} threads=${THREADS} hashMb=${HASH_MB}`);
  ensureEngine().then(() => console.log("engine ready")).catch((e) => console.error("engine init failed", e.message));
});
