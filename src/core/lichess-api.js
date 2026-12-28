/**
 * Live Public API Integrations (Zero API Keys Required!):
 * - Lichess Opening Explorer (Lichess human rating brackets + Masters database)
 * - Lichess User Games & Lichess Public Study PGN Importer
 * - Chess.com Public Player Game Archives
 * Includes in-memory caching & deterministic graceful fallback when offline.
 */

import { Chess } from './chess.js?v=20261228-chessrank1';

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
 * Fetch recent games for a Chess.com user via public API.
 */
export async function fetchChessComGames(username, limit = 25) {
  const clean = username.trim().toLowerCase();
  if (!clean) throw new Error('Enter a Chess.com username.');
  const archResp = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(clean)}/games/archives`);
  if (!archResp.ok) throw new Error(`Chess.com user "${clean}" not found (HTTP ${archResp.status}).`);
  const { archives = [] } = await archResp.json();
  if (!archives.length) throw new Error(`No archived games found for "${clean}".`);

  const latestUrl = archives[archives.length - 1];
  const gamesResp = await fetch(latestUrl);
  if (!gamesResp.ok) throw new Error('Could not load recent Chess.com games.');
  const { games = [] } = await gamesResp.json();

  const recent = games.filter((g) => g.pgn && g.rules === 'chess').slice(-limit).reverse();
  return recent.map((g) => {
    const isWhite = (g.white?.username || '').toLowerCase() === clean;
    const myResult = isWhite ? g.white?.result : g.black?.result;
    let outcome = 'draw';
    if (myResult === 'win') outcome = 'win';
    else if (['checkmated', 'resigned', 'timeout', 'abandoned', 'lose'].includes(myResult)) outcome = 'loss';

    return {
      platform: 'chesscom',
      url: g.url,
      white: g.white?.username || 'White',
      black: g.black?.username || 'Black',
      whiteRating: g.white?.rating || 0,
      blackRating: g.black?.rating || 0,
      userColor: isWhite ? 'w' : 'b',
      outcome,
      date: g.end_time ? new Date(g.end_time * 1000).toLocaleDateString() : '',
      pgn: g.pgn,
    };
  });
}

/**
 * Fetch recent games for a Lichess user via public API.
 */
export async function fetchLichessGames(username, limit = 25) {
  const clean = username.trim();
  if (!clean) throw new Error('Enter a Lichess username.');
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(clean)}?max=${limit}&pgnInJson=true&opening=true&perfType=bullet,blitz,rapid,classical`;
  const resp = await fetch(url, { headers: { Accept: 'application/x-ndjson' } });
  if (!resp.ok) throw new Error(`Lichess user "${clean}" not found (HTTP ${resp.status}).`);

  const ndjson = await resp.text();
  const rows = ndjson
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));

  return rows
    .filter((g) => g.pgn)
    .map((g) => {
      const wName = g.players?.white?.user?.name || 'White';
      const bName = g.players?.black?.user?.name || 'Black';
      const isWhite = wName.toLowerCase() === clean.toLowerCase();
      let outcome = 'draw';
      if (g.winner) {
        outcome = (g.winner === 'white' && isWhite) || (g.winner === 'black' && !isWhite) ? 'win' : 'loss';
      }
      return {
        platform: 'lichess',
        url: `https://lichess.org/${g.id}`,
        white: wName,
        black: bName,
        whiteRating: g.players?.white?.rating || 0,
        blackRating: g.players?.black?.rating || 0,
        userColor: isWhite ? 'w' : 'b',
        outcome,
        openingName: g.opening?.name || '',
        date: g.createdAt ? new Date(g.createdAt).toLocaleDateString() : '',
        pgn: g.pgn,
      };
    });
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
