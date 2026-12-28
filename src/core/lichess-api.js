/**
 * Live Public API Integrations (Zero API Keys Required!):
 * - Lichess Opening Explorer (Lichess human rating brackets + Masters database)
 * - Lichess User Games & Lichess Public Study PGN Importer
 * - Chess.com Public Player Game Archives
 * Includes in-memory caching & deterministic graceful fallback when offline.
 */

import { Chess } from './chess.js?v=20261229-prismglass1';

const explorerCache = new Map();

/**
 * Query Lichess Opening Explorer for a FEN position.
 * source: 'lichess' | 'masters'
 * ratingBand: e.g. '1000' | '1400' | '1800' | '2200'
 */
export async function fetchOpeningExplorer(fen, { source = 'lichess', ratingBand = '1400', token = '' } = {}) {
  const cacheKey = `${source}|${ratingBand}|${fen}`;
  if (explorerCache.has(cacheKey)) return explorerCache.get(cacheKey);

  try {
    let url;
    if (source === 'masters') {
      url = `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=10&topGames=4`;
    } else {
      const ratingsMap = {
        '800': '400,1000',
        '1000': '1000,1200',
        '1200': '1000,1200,1400',
        '1400': '1200,1400,1600',
        '1600': '1400,1600,1800',
        '1800': '1600,1800,2000',
        '2000': '1800,2000,2200',
        '2200': '2000,2200,2500',
      };
      const ratings = ratingsMap[String(ratingBand)] || '1200,1400,1600';
      url = `https://explorer.lichess.ovh/lichess?variant=standard&speeds=blitz,rapid,classical&ratings=${ratings}&fen=${encodeURIComponent(fen)}&moves=10`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
    const resp = await fetch(url, { signal: controller.signal, headers });
    clearTimeout(timer);

    if (!resp.ok) {
      const reason = resp.status === 401 || resp.status === 403
        ? 'auth_required'
        : resp.status === 429
          ? 'rate_limited'
          : 'http_error';
      const err = new Error(`HTTP ${resp.status}`);
      err.reason = reason;
      throw err;
    }
    const data = await resp.json();
    const total = (data.white || 0) + (data.draws || 0) + (data.black || 0);

    const parsed = {
      live: true,
      error: null,
      source,
      opening: data.opening || null,
      total,
      white: data.white || 0,
      draws: data.draws || 0,
      black: data.black || 0,
      moves: (data.moves || []).map((m) => {
        const mTotal = (m.white || 0) + (m.draws || 0) + (m.black || 0);
        return {
          san: m.san,
          uci: m.uci,
          total: mTotal,
          playRate: total > 0 ? mTotal / total : 0,
          whitePct: mTotal > 0 ? Math.round((m.white / mTotal) * 100) : 33,
          drawPct: mTotal > 0 ? Math.round((m.draws / mTotal) * 100) : 34,
          blackPct: mTotal > 0 ? Math.round((m.black / mTotal) * 100) : 33,
          averageRating: m.averageRating || null,
        };
      }),
      topGames: data.topGames || [],
    };
    explorerCache.set(cacheKey, parsed);
    return parsed;
  } catch (err) {
    return buildOfflineExplorerFallback(fen, source, err?.reason || 'offline');
  }
}

/**
 * Deterministic statistical fallback when offline or API rate-limited,
 * built from well-known opening frequencies + legal moves.
 */
const OFFLINE_BOOK = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': {
    opening: { eco: 'A00', name: 'Starting Position' },
    moves: [
      { san: 'e4', playRate: 0.48, whitePct: 50, drawPct: 6, blackPct: 44 },
      { san: 'd4', playRate: 0.34, whitePct: 51, drawPct: 6, blackPct: 43 },
      { san: 'Nf3', playRate: 0.08, whitePct: 52, drawPct: 7, blackPct: 41 },
      { san: 'c4', playRate: 0.06, whitePct: 51, drawPct: 7, blackPct: 42 },
      { san: 'g3', playRate: 0.02, whitePct: 49, drawPct: 6, blackPct: 45 },
    ],
  },
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': {
    opening: { eco: 'B00', name: "King's Pawn Game" },
    moves: [
      { san: 'e5', playRate: 0.44, whitePct: 50, drawPct: 5, blackPct: 45 },
      { san: 'c5', playRate: 0.23, whitePct: 48, drawPct: 6, blackPct: 46 },
      { san: 'e6', playRate: 0.12, whitePct: 49, drawPct: 6, blackPct: 45 },
      { san: 'c6', playRate: 0.09, whitePct: 49, drawPct: 6, blackPct: 45 },
      { san: 'd5', playRate: 0.07, whitePct: 52, drawPct: 5, blackPct: 43 },
      { san: 'd6', playRate: 0.03, whitePct: 53, drawPct: 5, blackPct: 42 },
    ],
  },
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': {
    opening: { eco: 'C20', name: "King's Pawn Game" },
    moves: [
      { san: 'Nf3', playRate: 0.68, whitePct: 51, drawPct: 5, blackPct: 44 },
      { san: 'Nc3', playRate: 0.11, whitePct: 51, drawPct: 5, blackPct: 44 },
      { san: 'Bc4', playRate: 0.10, whitePct: 49, drawPct: 5, blackPct: 46 },
      { san: 'd4', playRate: 0.05, whitePct: 49, drawPct: 5, blackPct: 46 },
      { san: 'f4', playRate: 0.04, whitePct: 49, drawPct: 4, blackPct: 47 },
    ],
  },
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': {
    opening: { eco: 'C40', name: "King's Knight Opening" },
    moves: [
      { san: 'Nc6', playRate: 0.70, whitePct: 51, drawPct: 5, blackPct: 44 },
      { san: 'Nf6', playRate: 0.15, whitePct: 50, drawPct: 6, blackPct: 44 },
      { san: 'd6', playRate: 0.10, whitePct: 54, drawPct: 5, blackPct: 41 },
      { san: 'f5', playRate: 0.02, whitePct: 58, drawPct: 4, blackPct: 38 },
    ],
  },
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': {
    opening: { eco: 'C44', name: "King's Knight Opening" },
    moves: [
      { san: 'Bc4', playRate: 0.54, whitePct: 51, drawPct: 5, blackPct: 44 },
      { san: 'Bb5', playRate: 0.24, whitePct: 52, drawPct: 6, blackPct: 42 },
      { san: 'd4', playRate: 0.14, whitePct: 51, drawPct: 5, blackPct: 44 },
      { san: 'Nc3', playRate: 0.06, whitePct: 49, drawPct: 6, blackPct: 45 },
    ],
  },
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': {
    opening: { eco: 'C50', name: 'Italian Game' },
    moves: [
      { san: 'Bc5', playRate: 0.45, whitePct: 51, drawPct: 5, blackPct: 44 },
      { san: 'Nf6', playRate: 0.37, whitePct: 51, drawPct: 5, blackPct: 44 },
      { san: 'd6', playRate: 0.07, whitePct: 55, drawPct: 5, blackPct: 40 },
      { san: 'Be7', playRate: 0.04, whitePct: 55, drawPct: 5, blackPct: 40 },
      { san: 'h6', playRate: 0.03, whitePct: 56, drawPct: 4, blackPct: 40 },
      { san: 'Nd4', playRate: 0.02, whitePct: 54, drawPct: 4, blackPct: 42 },
      { san: 'f5', playRate: 0.01, whitePct: 58, drawPct: 4, blackPct: 38 },
    ],
  },
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': {
    opening: { eco: 'A40', name: "Queen's Pawn Game" },
    moves: [
      { san: 'd5', playRate: 0.52, whitePct: 51, drawPct: 6, blackPct: 43 },
      { san: 'Nf6', playRate: 0.31, whitePct: 50, drawPct: 6, blackPct: 44 },
      { san: 'e6', playRate: 0.08, whitePct: 50, drawPct: 6, blackPct: 44 },
      { san: 'f5', playRate: 0.04, whitePct: 52, drawPct: 5, blackPct: 43 },
      { san: 'g6', playRate: 0.03, whitePct: 51, drawPct: 6, blackPct: 43 },
    ],
  },
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': {
    opening: { eco: 'D00', name: "Queen's Pawn Game" },
    moves: [
      { san: 'c4', playRate: 0.44, whitePct: 52, drawPct: 6, blackPct: 42 },
      { san: 'Bf4', playRate: 0.30, whitePct: 51, drawPct: 6, blackPct: 43 },
      { san: 'Nf3', playRate: 0.16, whitePct: 50, drawPct: 6, blackPct: 44 },
      { san: 'Nc3', playRate: 0.05, whitePct: 49, drawPct: 5, blackPct: 46 },
    ],
  },
};

function buildOfflineExplorerFallback(fen, source, error = 'offline') {
  const fenKey = fen.split(' ').slice(0, 4).join(' ');
  const hit = OFFLINE_BOOK[fenKey];
  if (hit) {
    const baseTotal = 250000;
    return {
      live: false,
      error,
      source,
      opening: hit.opening,
      total: baseTotal,
      white: Math.round(baseTotal * 0.51),
      draws: Math.round(baseTotal * 0.06),
      black: Math.round(baseTotal * 0.43),
      moves: hit.moves.map((m) => ({
        ...m,
        uci: '',
        total: Math.round(baseTotal * m.playRate),
      })),
      topGames: [],
    };
  }
  // Never fabricate fake playRate or W/D/L bars when no real data is available
  return {
    live: false,
    error,
    source,
    opening: null,
    total: 0,
    white: 0,
    draws: 0,
    black: 0,
    moves: [],
    topGames: [],
  };
}

/**
 * Game importers (Phase 2): fetch recent games with full metadata,
 * normalized so rows can go straight into games-store addSavedGames()
 * while keeping the legacy fields opening-review reads
 * (platform/url/white/black/ratings/userColor/outcome/openingName/date/pgn).
 *
 * Both accept either a numeric limit (legacy) or
 * {limit=50 (cap 200), onProgress({phase,fetched,total}), signal}.
 * Requests are sequential, 429s back off 1s then 3s (max 2 retries),
 * and an aborted signal throws an AbortError.
 */

function importOptions(limitOrOpts) {
  const opts = typeof limitOrOpts === 'number'
    ? { limit: limitOrOpts }
    : (limitOrOpts && typeof limitOrOpts === 'object' ? limitOrOpts : {});
  const rawLimit = Number(opts.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0
    ? Math.min(200, Math.max(1, Math.floor(rawLimit)))
    : 50;
  return {
    limit,
    onProgress: typeof opts.onProgress === 'function' ? opts.onProgress : null,
    signal: opts.signal || null,
  };
}

function abortError() {
  const err = new Error('Import cancelled.');
  err.name = 'AbortError';
  return err;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError();
}

function sleepWithSignal(ms, signal) {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener?.('abort', onAbort, { once: true });
  });
}

/** fetch with 429 backoff (1s, 3s; up to 2 retries), abort-aware. */
async function fetchWithBackoff(url, { headers, signal, service }) {
  const delays = [1000, 3000];
  for (let attempt = 0; ; attempt++) {
    throwIfAborted(signal);
    let resp;
    try {
      resp = await fetch(url, { headers, signal: signal || undefined });
    } catch (err) {
      if (signal?.aborted || err?.name === 'AbortError') throw abortError();
      throw new Error(`Could not reach ${service}. Check your connection and try again.`);
    }
    if (resp.status !== 429 || attempt >= delays.length) return resp;
    await sleepWithSignal(delays[attempt], signal);
  }
}

function outcomeFromResult(result, userColor) {
  if (!userColor || result === '*') return null;
  if (result === '1/2-1/2') return 'draw';
  if (result === '1-0') return userColor === 'w' ? 'win' : 'loss';
  if (result === '0-1') return userColor === 'b' ? 'win' : 'loss';
  return null;
}

function userColorFor(username, white, black) {
  const clean = username.toLowerCase();
  if (white.toLowerCase() === clean) return 'w';
  if (black.toLowerCase() === clean) return 'b';
  return null;
}

/** Seconds+increment -> 'Blitz 5+3' style label; daily -> 'Daily'. */
function clockLabel(baseSec, incrementSec, timeClass) {
  if (timeClass === 'daily') return 'Daily';
  if (!Number.isFinite(baseSec) || baseSec <= 0) return '';
  const mins = baseSec / 60;
  const minsLabel = Number.isInteger(mins) ? String(mins) : String(Math.round(mins * 10) / 10);
  const clock = `${minsLabel}+${Math.max(0, Math.round(incrementSec || 0))}`;
  if (!timeClass) return clock;
  return `${timeClass[0].toUpperCase()}${timeClass.slice(1)} ${clock}`;
}

function pgnHeaderValue(pgn, name) {
  const m = String(pgn || '').match(new RegExp(`^\\[${name}\\s+"([^"]*)"\\]`, 'm'));
  return m ? m[1].trim() : '';
}

/** ECOUrl slug -> readable opening name ('Sicilian-Defense-...' -> 'Sicilian Defense ...'). */
function openingNameFromEcoUrl(ecoUrl) {
  if (!ecoUrl) return '';
  const slug = ecoUrl.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() || '';
  let name;
  try {
    name = decodeURIComponent(slug);
  } catch {
    name = slug;
  }
  return name
    .replace(/[-_]+/g, ' ')
    .replace(/\s+\d+\.+\S*$/g, '') // trailing move notation, e.g. '6.Bg5'
    .replace(/\s+/g, ' ')
    .trim();
}

const CHESSCOM_DRAW_RESULTS = new Set([
  'agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient', 'drawn',
]);
const CHESSCOM_LOSS_RESULTS = new Set(['checkmated', 'resigned', 'timeout', 'abandoned', 'lose']);

function chessComResult(whiteResult, blackResult) {
  if (whiteResult === 'win') return '1-0';
  if (blackResult === 'win') return '0-1';
  if (CHESSCOM_DRAW_RESULTS.has(whiteResult) || CHESSCOM_DRAW_RESULTS.has(blackResult)) return '1/2-1/2';
  if (CHESSCOM_LOSS_RESULTS.has(whiteResult)) return '0-1';
  if (CHESSCOM_LOSS_RESULTS.has(blackResult)) return '1-0';
  return '*';
}

function mapChessComGame(g, cleanUsername) {
  const white = g.white?.username || 'White';
  const black = g.black?.username || 'Black';
  const userColor = userColorFor(cleanUsername, white, black);
  const result = chessComResult(g.white?.result, g.black?.result);
  const timeClass = ['bullet', 'blitz', 'rapid', 'classical', 'daily'].includes(g.time_class)
    ? g.time_class
    : '';
  const rawControl = typeof g.time_control === 'string' ? g.time_control : '';
  let timeControl = rawControl;
  if (timeClass === 'daily' || /^\d+\//.test(rawControl)) {
    timeControl = 'Daily';
  } else {
    const m = rawControl.match(/^(\d+)(?:\+(\d+))?$/);
    if (m) timeControl = clockLabel(Number(m[1]), Number(m[2] || 0), timeClass) || rawControl;
  }
  const dateTs = g.end_time ? g.end_time * 1000 : null;
  const url = g.url || '';
  const urlTail = url.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop();
  const openingName = pgnHeaderValue(g.pgn, 'Opening')
    || openingNameFromEcoUrl(pgnHeaderValue(g.pgn, 'ECOUrl'));

  return {
    id: urlTail ? `chesscom:${urlTail}` : undefined,
    source: 'chesscom',
    platform: 'chesscom',
    url,
    white,
    black,
    whiteRating: g.white?.rating || null,
    blackRating: g.black?.rating || null,
    whiteRatingDiff: null,
    blackRatingDiff: null,
    result,
    userColor,
    outcome: outcomeFromResult(result, userColor),
    username: cleanUsername,
    dateTs,
    date: dateTs ? new Date(dateTs).toLocaleDateString() : '',
    timeControl,
    timeClass,
    speed: timeClass,
    rated: typeof g.rated === 'boolean' ? g.rated : null,
    openingEco: pgnHeaderValue(g.pgn, 'ECO'),
    openingName,
    pgn: g.pgn,
  };
}

/**
 * Fetch recent games for a Chess.com user via public API, walking the
 * monthly archives newest-first until `limit` games are collected.
 */
export async function fetchChessComGames(username, limitOrOpts = 50) {
  const clean = String(username || '').trim().toLowerCase();
  if (!clean) throw new Error('Enter a Chess.com username.');
  const { limit, onProgress, signal } = importOptions(limitOrOpts);
  throwIfAborted(signal);
  onProgress?.({ phase: 'archives', fetched: 0, total: limit });

  const archResp = await fetchWithBackoff(
    `https://api.chess.com/pub/player/${encodeURIComponent(clean)}/games/archives`,
    { signal, service: 'Chess.com' },
  );
  if (archResp.status === 404) throw new Error(`Chess.com user "${clean}" not found.`);
  if (!archResp.ok) throw new Error(`Could not load Chess.com games for "${clean}" (HTTP ${archResp.status}).`);
  const { archives = [] } = await archResp.json().catch(() => ({}));
  if (!archives.length) throw new Error(`No archived games found for "${clean}".`);

  const collected = [];
  for (let i = archives.length - 1; i >= 0 && collected.length < limit; i--) {
    throwIfAborted(signal);
    if (i < archives.length - 1) await sleepWithSignal(250, signal);
    const gamesResp = await fetchWithBackoff(archives[i], { signal, service: 'Chess.com' });
    if (!gamesResp.ok) {
      throw new Error(`Could not load recent Chess.com games (HTTP ${gamesResp.status}).`);
    }
    const { games = [] } = await gamesResp.json().catch(() => ({}));
    // Archive months are chronological; take newest first.
    const recentFirst = games.filter((g) => g.pgn && g.rules === 'chess').reverse();
    for (const g of recentFirst) {
      if (collected.length >= limit) break;
      collected.push(mapChessComGame(g, clean));
    }
    onProgress?.({ phase: 'games', fetched: collected.length, total: limit });
  }

  onProgress?.({ phase: 'done', fetched: collected.length, total: limit });
  return collected;
}

function mapLichessGame(g, cleanUsername) {
  const white = g.players?.white?.user?.name
    || (g.players?.white?.aiLevel != null ? `Stockfish level ${g.players.white.aiLevel}` : 'White');
  const black = g.players?.black?.user?.name
    || (g.players?.black?.aiLevel != null ? `Stockfish level ${g.players.black.aiLevel}` : 'Black');
  const userColor = userColorFor(cleanUsername, white, black);

  let result = '*';
  if (g.winner === 'white') result = '1-0';
  else if (g.winner === 'black') result = '0-1';
  else if (['draw', 'stalemate'].includes(g.status)) result = '1/2-1/2';

  const speed = typeof g.speed === 'string' ? g.speed : '';
  const timeClass = speed === 'correspondence'
    ? 'daily'
    : ['bullet', 'blitz', 'rapid', 'classical', 'daily'].includes(speed) ? speed : '';
  const timeControl = timeClass === 'daily'
    ? 'Daily'
    : clockLabel(g.clock?.initial, g.clock?.increment, timeClass);
  const dateTs = Number.isFinite(g.createdAt) ? g.createdAt : null;

  return {
    id: g.id ? `lichess:${g.id}` : undefined,
    source: 'lichess',
    platform: 'lichess',
    url: g.id ? `https://lichess.org/${g.id}` : '',
    white,
    black,
    whiteRating: g.players?.white?.rating || null,
    blackRating: g.players?.black?.rating || null,
    whiteRatingDiff: Number.isFinite(g.players?.white?.ratingDiff) ? g.players.white.ratingDiff : null,
    blackRatingDiff: Number.isFinite(g.players?.black?.ratingDiff) ? g.players.black.ratingDiff : null,
    result,
    userColor,
    outcome: outcomeFromResult(result, userColor),
    username: cleanUsername,
    dateTs,
    date: dateTs ? new Date(dateTs).toLocaleDateString() : '',
    timeControl,
    timeClass,
    speed: speed || timeClass,
    rated: typeof g.rated === 'boolean' ? g.rated : null,
    openingEco: g.opening?.eco || '',
    openingName: g.opening?.name || '',
    status: g.status || '',
    perf: typeof g.perf === 'string' ? g.perf : speed,
    pgn: g.pgn,
  };
}

/**
 * Fetch recent games for a Lichess user via public API (NDJSON export).
 */
export async function fetchLichessGames(username, limitOrOpts = 50) {
  const clean = String(username || '').trim();
  if (!clean) throw new Error('Enter a Lichess username.');
  const { limit, onProgress, signal } = importOptions(limitOrOpts);
  throwIfAborted(signal);
  onProgress?.({ phase: 'games', fetched: 0, total: limit });

  const url = `https://lichess.org/api/games/user/${encodeURIComponent(clean)}?max=${limit}&pgnInJson=true&opening=true&perfType=bullet,blitz,rapid,classical`;
  const resp = await fetchWithBackoff(url, {
    headers: { Accept: 'application/x-ndjson' },
    signal,
    service: 'Lichess',
  });
  if (resp.status === 404) throw new Error(`Lichess user "${clean}" not found.`);
  if (!resp.ok) throw new Error(`Could not load Lichess games for "${clean}" (HTTP ${resp.status}).`);

  const ndjson = await resp.text();
  throwIfAborted(signal);
  const rows = [];
  for (const line of ndjson.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      rows.push(JSON.parse(trimmed));
    } catch {
      // Skip a malformed NDJSON line rather than failing the import.
    }
  }

  const games = rows.filter((g) => g.pgn).slice(0, limit).map((g) => mapLichessGame(g, clean));
  onProgress?.({ phase: 'done', fetched: games.length, total: limit });
  return games;
}

/**
 * Fetch a public Lichess Study as PGN by study ID or full URL.
 */
export async function fetchLichessStudyPgn(studyUrlOrId) {
  const m = studyUrlOrId.trim().match(/lichess\.org\/study\/([a-zA-Z0-9]{8})/);
  const id = m ? m[1] : studyUrlOrId.trim();
  if (!/^[a-zA-Z0-9]{8}$/.test(id)) {
    throw new Error('Provide a valid Lichess Study URL (e.g. https://lichess.org/study/AbCd1234) or 8-character ID.');
  }
  const resp = await fetch(`https://lichess.org/api/study/${id}.pgn?comments=true&variations=true`);
  if (!resp.ok) throw new Error(`Could not fetch Lichess study "${id}" (make sure it is Public).`);
  return resp.text();
}
