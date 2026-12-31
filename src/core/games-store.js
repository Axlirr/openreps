/**
 * Saved Games Store (Phase 2 core data layer).
 *
 * Persists imported games (Chess.com / Lichess / pasted PGN) plus their
 * compact engine reviews in localStorage under `openreps_games_v1`,
 * separate from the main app state so a full library can never corrupt
 * streaks/settings. Zero accounts: everything stays on-device and rides
 * along in the JSON backup via storage.js export/import.
 *
 * Node-safe: with no localStorage (tests, SSR) it falls back to an
 * in-memory adapter. Tests can inject their own adapter with
 * setGamesStorageForTests().
 */

import { Chess, START_FEN, parsePgnGames } from './chess.js';

export const GAMES_STORAGE_KEY = 'openreps_games_v1';
export const MAX_SAVED_GAMES = 300;

const SOURCES = new Set(['chesscom', 'lichess', 'pgn']);
const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*']);
const TIME_CLASSES = new Set(['bullet', 'blitz', 'rapid', 'classical', 'daily']);
const PRESETS = new Set(['fast', 'balanced', 'deep']);
const GRADES = new Set(['book', 'brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder']);

// ---------------------------------------------------------------------------
// Storage adapter (localStorage, in-memory fallback, or test-injected)
// ---------------------------------------------------------------------------

const memoryBacking = new Map();
const memoryAdapter = {
  getItem: (key) => (memoryBacking.has(key) ? memoryBacking.get(key) : null),
  setItem: (key, value) => { memoryBacking.set(key, String(value)); },
  removeItem: (key) => { memoryBacking.delete(key); },
};

let testAdapter = null;
let cache = null; // internal array of normalized games, or null = not loaded

function activeAdapter() {
  if (testAdapter) return testAdapter;
  try {
    const ls = globalThis.localStorage;
    if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function') return ls;
  } catch {
    // Access itself can throw (blocked cookies / private mode quirks).
  }
  return memoryAdapter;
}

/** Inject a {getItem,setItem,removeItem} adapter for tests (null = default). */
export function setGamesStorageForTests(adapter) {
  testAdapter = adapter && typeof adapter.getItem === 'function' && typeof adapter.setItem === 'function'
    ? adapter
    : null;
  cache = null;
}

/** Drop the in-memory cache so the next read reloads from the adapter. */
export function resetGamesCacheForTests() {
  cache = null;
}

function clone(value) {
  if (value === null || value === undefined) return value;
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value));
  }
}

function loadGames() {
  if (cache) return cache;
  let games = [];
  try {
    const raw = activeAdapter().getItem(GAMES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.games) ? parsed.games : [];
      const seen = new Set();
      for (const row of rows) {
        const game = normalizeSavedGame(row);
        if (game && !seen.has(game.id)) {
          seen.add(game.id);
          games.push(game);
        }
      }
    }
  } catch {
    games = [];
  }
  cache = games;
  return cache;
}

function persistGames(games) {
  try {
    activeAdapter().setItem(GAMES_STORAGE_KEY, JSON.stringify({ version: 1, games }));
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err };
  }
}

function storageErrorMessage(err) {
  const detail = err?.message ? ` (${err.message})` : '';
  return `Could not save games — device storage may be full${detail}.`;
}

// ---------------------------------------------------------------------------
// Small coercion helpers
// ---------------------------------------------------------------------------

function asString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function asNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asRating(value) {
  const n = asNumberOrNull(value);
  return n === null || n <= 0 ? null : Math.round(n);
}

function asRatingDiff(value) {
  const n = asNumberOrNull(value);
  return n === null ? null : Math.round(n);
}

/** FNV-1a 64-bit, hex. Deterministic across sessions/devices. */
function hashText(text) {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

function normalizedPgnForHash(pgn) {
  return pgn.trim().replace(/\s+/g, ' ');
}

/** Cheap header scrape for metadata backfill (Result/ECO/Opening/Site). */
function pgnHeader(pgn, name) {
  const m = pgn.match(new RegExp(`^\\[${name}\\s+"([^"]*)"\\]`, 'm'));
  return m ? m[1].trim() : '';
}

function deriveOutcome(result, userColor) {
  if (!userColor || !result || result === '*') return null;
  if (result === '1/2-1/2') return 'draw';
  if (result === '1-0') return userColor === 'w' ? 'win' : 'loss';
  if (result === '0-1') return userColor === 'b' ? 'win' : 'loss';
  return null;
}

function parseDateTs(value) {
  const n = asNumberOrNull(value);
  if (n !== null && n > 0) return Math.round(n);
  return null;
}

/** Parse 'YYYY.MM.DD' / 'YYYY-MM-DD' (+ optional 'HH:MM:SS' UTC time). */
function dateHeaderToTs(dateStr, timeStr = '') {
  const m = asString(dateStr).match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if (!m) return null;
  const [, y, mo, d] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const t = asString(timeStr).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (t) return Date.UTC(y, mo - 1, d, Number(t[1]), Number(t[2]), Number(t[3] || 0));
  // Date-only: noon UTC so locale formatting never shifts the day.
  return Date.UTC(y, mo - 1, d, 12, 0, 0);
}

function deriveTimeClass(timeControl, speed) {
  const fromSpeed = asString(speed).toLowerCase();
  if (TIME_CLASSES.has(fromSpeed)) return fromSpeed;
  if (fromSpeed === 'correspondence') return 'daily';
  const label = asString(timeControl).toLowerCase();
  for (const tc of TIME_CLASSES) {
    if (label.startsWith(tc)) return tc;
  }
  const m = label.match(/^(\d+)(?:\+(\d+))?$/);
  if (m) {
    const estimated = Number(m[1]) + 40 * Number(m[2] || 0);
    if (estimated < 180) return 'bullet';
    if (estimated < 480) return 'blitz';
    if (estimated < 1500) return 'rapid';
    return 'classical';
  }
  if (/^\d+\//.test(label)) return 'daily';
  return '';
}

/** '600+5' + 'blitz' -> 'Blitz 10+5'; daily/correspondence -> 'Daily'. */
function formatTimeControlLabel(rawControl, timeClass) {
  const raw = asString(rawControl);
  if (timeClass === 'daily' || /^\d+\//.test(raw)) return 'Daily';
  const m = raw.match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return raw;
  const baseSec = Number(m[1]);
  const inc = Number(m[2] || 0);
  const mins = baseSec / 60;
  const minsLabel = Number.isInteger(mins) ? String(mins) : String(Math.round(mins * 10) / 10);
  const clock = `${minsLabel}+${inc}`;
  if (!timeClass) return clock;
  return `${timeClass[0].toUpperCase()}${timeClass.slice(1)} ${clock}`;
}

// ---------------------------------------------------------------------------
// Stored review validation / normalization
// ---------------------------------------------------------------------------

function normalizeCounts(counts) {
  const out = { w: {}, b: {} };
  for (const color of ['w', 'b']) {
    const src = counts && typeof counts === 'object' ? counts[color] : null;
    for (const grade of GRADES) {
      const n = src ? asNumberOrNull(src[grade]) : null;
      out[color][grade] = n === null ? 0 : Math.max(0, Math.round(n));
    }
  }
  return out;
}

function normalizeStoredReview(review) {
  if (!review || typeof review !== 'object') return null;
  if (!Array.isArray(review.moves) || !Array.isArray(review.evals)) return null;
  const moves = [];
  for (const mv of review.moves) {
    if (!mv || typeof mv !== 'object' || !asString(mv.san)) return null;
    const grade = GRADES.has(mv.grade) ? mv.grade : 'good';
    moves.push({
      san: asString(mv.san),
      bestSan: asString(mv.bestSan) || asString(mv.san),
      bestUci: asString(mv.bestUci),
      bestPv: Array.isArray(mv.bestPv) ? mv.bestPv.filter((s) => typeof s === 'string') : [],
      grade,
      cpl: Math.max(0, Math.round(asNumberOrNull(mv.cpl) ?? 0)),
    });
  }
  const evals = review.evals.map((e) => Math.round(asNumberOrNull(e) ?? 0));
  if (evals.length !== moves.length + 1) return null;
  return {
    whiteAcc: asNumberOrNull(review.whiteAcc),
    blackAcc: asNumberOrNull(review.blackAcc),
    counts: normalizeCounts(review.counts),
    reviewedAt: parseDateTs(review.reviewedAt) ?? Date.now(),
    preset: PRESETS.has(review.preset) ? review.preset : 'balanced',
    evals,
    moves,
  };
}

// ---------------------------------------------------------------------------
// Game normalization
// ---------------------------------------------------------------------------

function deriveId(input, source, pgn, url) {
  const rawId = asString(input.id);
  if (rawId) {
    if (rawId.includes(':')) return rawId;
    if (source === 'chesscom' || source === 'lichess') return `${source}:${rawId}`;
    // Bare ids for pasted PGN are not stable identity; fall through to hash.
  }
  if (source === 'chesscom' && url) {
    const tail = url.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop();
    if (tail) return `chesscom:${tail}`;
  }
  if (source === 'lichess' && url) {
    const m = url.match(/lichess\.org\/([A-Za-z0-9]{8})(?:[/?#]|$)/);
    if (m) return `lichess:${m[1]}`;
  }
  if (source === 'chesscom' || source === 'lichess') {
    return `${source}:${hashText(normalizedPgnForHash(pgn))}`;
  }
  return `pgn:${hashText(normalizedPgnForHash(pgn))}`;
}

/**
 * Normalize any game-ish input (importer row, backup row, pasted PGN row)
 * into the saved-game schema, or null when it cannot be a saved game
 * (no PGN). Unknown ratings/diffs are null; outcome is derived from
 * result + userColor when not supplied.
 */
export function normalizeSavedGame(input) {
  if (!input || typeof input !== 'object') return null;
  const pgn = typeof input.pgn === 'string' ? input.pgn.trim() : '';
  if (!pgn) return null;

  const sourceRaw = asString(input.source || input.platform).toLowerCase();
  const source = SOURCES.has(sourceRaw) ? sourceRaw : 'pgn';
  const url = asString(input.url) || (pgnHeader(pgn, 'Site').startsWith('http') ? pgnHeader(pgn, 'Site') : '');
  const white = asString(input.white) || pgnHeader(pgn, 'White') || 'White';
  const black = asString(input.black) || pgnHeader(pgn, 'Black') || 'Black';
  const username = asString(input.username);

  let userColor = input.userColor === 'w' || input.userColor === 'b' ? input.userColor : null;
  if (!userColor && username) {
    if (white.toLowerCase() === username.toLowerCase()) userColor = 'w';
    else if (black.toLowerCase() === username.toLowerCase()) userColor = 'b';
  }

  let result = RESULTS.has(input.result) ? input.result : '';
  if (!result) {
    const headerResult = pgnHeader(pgn, 'Result');
    result = RESULTS.has(headerResult) ? headerResult : '*';
  }
  let outcome = ['win', 'loss', 'draw'].includes(input.outcome) ? input.outcome : null;
  if (!outcome) outcome = deriveOutcome(result, userColor);
  if (!userColor) outcome = null;

  let dateTs = parseDateTs(input.dateTs);
  if (dateTs === null) {
    dateTs = dateHeaderToTs(pgnHeader(pgn, 'UTCDate') || pgnHeader(pgn, 'Date'), pgnHeader(pgn, 'UTCTime'));
  }
  if (dateTs === null && typeof input.date === 'string') {
    const parsed = Date.parse(input.date);
    if (Number.isFinite(parsed)) dateTs = parsed;
  }
  const date = asString(input.date) || (dateTs ? new Date(dateTs).toLocaleDateString() : '');

  const speed = asString(input.speed).toLowerCase();
  const rawTimeControl = typeof input.timeControl === 'number'
    ? String(input.timeControl)
    : asString(input.timeControl) || pgnHeader(pgn, 'TimeControl');
  const timeClassRaw = asString(input.timeClass).toLowerCase();
  const timeClass = TIME_CLASSES.has(timeClassRaw)
    ? timeClassRaw
    : deriveTimeClass(rawTimeControl, speed);
  const timeControl = rawTimeControl;

  const opening = input.opening && typeof input.opening === 'object' ? input.opening : {};
  const openingEco = asString(input.openingEco) || asString(input.eco) || asString(opening.eco) || pgnHeader(pgn, 'ECO');
  const openingName = asString(input.openingName) || asString(opening.name) || pgnHeader(pgn, 'Opening');

  return {
    id: deriveId(input, source, pgn, url),
    source,
    platform: source,
    url,
    white,
    black,
    whiteRating: asRating(input.whiteRating ?? pgnHeader(pgn, 'WhiteElo')),
    blackRating: asRating(input.blackRating ?? pgnHeader(pgn, 'BlackElo')),
    whiteRatingDiff: asRatingDiff(input.whiteRatingDiff),
    blackRatingDiff: asRatingDiff(input.blackRatingDiff),
    result,
    outcome,
    userColor,
    username,
    dateTs,
    date,
    timeControl,
    timeClass,
    speed: speed || timeClass,
    rated: typeof input.rated === 'boolean' ? input.rated : null,
    openingEco,
    openingName,
    pgn,
    importedAt: parseDateTs(input.importedAt) ?? Date.now(),
    review: normalizeStoredReview(input.review),
  };
}

// ---------------------------------------------------------------------------
// PGN text -> normalized inputs
// ---------------------------------------------------------------------------

function buildPgnText(headers, sans, startFen) {
  const lines = [];
  for (const [key, value] of Object.entries(headers)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      lines.push(`[${key} "${String(value).replace(/"/g, '\\"')}"]`);
    }
  }
  if (lines.length) lines.push('');

  let moveNumber = 1;
  let turn = 'w';
  if (startFen && startFen !== START_FEN) {
    const parts = startFen.trim().split(/\s+/);
    turn = parts[1] === 'b' ? 'b' : 'w';
    moveNumber = parseInt(parts[5] || '1', 10) || 1;
  }
  const parts = [];
  sans.forEach((san, i) => {
    const isWhiteMove = turn === 'w' ? i % 2 === 0 : i % 2 === 1;
    if (isWhiteMove) parts.push(`${moveNumber}. ${san}`);
    else if (i === 0) parts.push(`${moveNumber}... ${san}`);
    else parts.push(san);
    if (!isWhiteMove) moveNumber += 1;
  });
  const result = RESULTS.has(headers.Result) ? headers.Result : '*';
  parts.push(result);
  lines.push(parts.join(' '));
  return lines.join('\n').trim();
}

/**
 * Split pasted/uploaded PGN text (one or many games) into normalized
 * saved-game inputs. Games with no valid moves are skipped. The stored
 * PGN is rebuilt from validated mainline SANs + original headers, so
 * comments/variations are dropped but the game always re-parses cleanly.
 */
export function gamesFromPgnText(text, { source = 'pgn', username = '' } = {}) {
  if (!text || typeof text !== 'string' || !text.trim()) return [];
  const cleanSource = SOURCES.has(asString(source).toLowerCase()) ? asString(source).toLowerCase() : 'pgn';
  const cleanUsername = asString(username);
  const parsedGames = parsePgnGames(text);
  const out = [];

  for (const parsed of parsedGames) {
    const headers = parsed.headers || {};
    const mainline = parsed.lines?.[0];
    const sans = mainline?.moves || [];
    if (!sans.length) continue;

    // Respect a FEN header only when it actually loads.
    let startFen = START_FEN;
    if (headers.FEN) {
      const probe = new Chess();
      if (probe.load(headers.FEN)) startFen = headers.FEN;
    }
    // Re-validate against the start position (parsePgnGames already did,
    // but a bad FEN fallback changes the board).
    const replay = new Chess(startFen);
    const validSans = [];
    for (const san of sans) {
      const mv = replay.move(san);
      if (!mv) break;
      validSans.push(mv.san);
    }
    if (!validSans.length) continue;

    const dateTs = dateHeaderToTs(headers.UTCDate || headers.Date, headers.UTCTime);
    const rawTimeControl = asString(headers.TimeControl);
    const timeClass = deriveTimeClass(rawTimeControl, '');
    const site = asString(headers.Site);

    const game = normalizeSavedGame({
      source: cleanSource,
      url: site.startsWith('http') ? site : '',
      white: headers.White,
      black: headers.Black,
      whiteRating: headers.WhiteElo,
      blackRating: headers.BlackElo,
      whiteRatingDiff: headers.WhiteRatingDiff,
      blackRatingDiff: headers.BlackRatingDiff,
      result: headers.Result,
      username: cleanUsername,
      dateTs,
      date: dateTs ? new Date(dateTs).toLocaleDateString() : asString(headers.Date),
      timeControl: formatTimeControlLabel(rawTimeControl, timeClass),
      timeClass,
      openingEco: headers.ECO,
      openingName: headers.Opening,
      pgn: buildPgnText(headers, validSans, startFen),
    });
    if (game) out.push(game);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Library operations
// ---------------------------------------------------------------------------

function compareByRecency(a, b) {
  const aTs = a.dateTs ?? -Infinity;
  const bTs = b.dateTs ?? -Infinity;
  if (bTs !== aTs) return bTs - aTs;
  return (b.importedAt || 0) - (a.importedAt || 0);
}

function effectiveTs(game) {
  return game.dateTs ?? game.importedAt ?? 0;
}

/** Oldest first: unreviewed before reviewed, then by game date. */
function pruneOrder(games) {
  return [...games].sort((a, b) => {
    const aReviewed = a.review ? 1 : 0;
    const bReviewed = b.review ? 1 : 0;
    if (aReviewed !== bReviewed) return aReviewed - bReviewed;
    const tsDiff = effectiveTs(a) - effectiveTs(b);
    if (tsDiff !== 0) return tsDiff;
    return (a.importedAt || 0) - (b.importedAt || 0);
  });
}

function pruneToCap(games, cap = MAX_SAVED_GAMES) {
  if (games.length <= cap) return { games, pruned: 0 };
  const excess = games.length - cap;
  const doomed = new Set(pruneOrder(games).slice(0, excess).map((g) => g.id));
  return { games: games.filter((g) => !doomed.has(g.id)), pruned: excess };
}

/** All saved games, newest first (dateTs desc, then importedAt desc). Copies. */
export function listSavedGames() {
  return clone([...loadGames()].sort(compareByRecency));
}

export function getSavedGame(id) {
  const game = loadGames().find((g) => g.id === id);
  return game ? clone(game) : null;
}

export function savedGamesCounts() {
  const games = loadGames();
  const reviewed = games.filter((g) => g.review).length;
  return { total: games.length, reviewed, unreviewed: games.length - reviewed };
}

/**
 * Merge a refreshed copy over an existing game: incoming metadata wins
 * where present, empty incoming fields never erase known data, and the
 * existing review + importedAt always survive (an incoming review is
 * adopted only when the existing game has none, e.g. backup merge).
 */
function mergeGame(existing, incoming) {
  const merged = { ...existing };
  for (const [key, value] of Object.entries(incoming)) {
    if (key === 'review' || key === 'importedAt' || key === 'id') continue;
    if (value === null || value === undefined || value === '') continue;
    merged[key] = value;
  }
  merged.id = existing.id;
  merged.importedAt = existing.importedAt;
  merged.review = existing.review || incoming.review || null;
  // Outcome must stay consistent with the merged result/userColor.
  merged.outcome = deriveOutcome(merged.result, merged.userColor) ?? merged.outcome ?? null;
  if (!merged.userColor) merged.outcome = null;
  return merged;
}

/**
 * Add/refresh games, deduped by id, capped at MAX_SAVED_GAMES (oldest
 * unreviewed pruned first, then oldest reviewed). On a storage quota
 * failure, prunes the oldest half of unreviewed games and retries once.
 * Never throws and never corrupts the existing library: on final failure
 * nothing is changed and `error` explains why.
 */
export function addSavedGames(inputs) {
  const existing = loadGames();
  try {
    const rows = Array.isArray(inputs) ? inputs : inputs ? [inputs] : [];
    const byId = new Map(existing.map((g) => [g.id, g]));
    let added = 0;
    let updated = 0;

    for (const row of rows) {
      const incoming = normalizeSavedGame(row);
      if (!incoming) continue;
      const current = byId.get(incoming.id);
      if (current) {
        byId.set(incoming.id, mergeGame(current, incoming));
        updated += 1;
      } else {
        byId.set(incoming.id, incoming);
        added += 1;
      }
    }

    let candidate = [...byId.values()];
    const capResult = pruneToCap(candidate);
    candidate = capResult.games;
    let pruned = capResult.pruned;

    let persist = persistGames(candidate);
    if (!persist.ok) {
      // Quota path: drop the oldest half of unreviewed games, retry once.
      const unreviewedOldest = pruneOrder(candidate).filter((g) => !g.review);
      const dropCount = Math.ceil(unreviewedOldest.length / 2);
      if (dropCount > 0) {
        const doomed = new Set(unreviewedOldest.slice(0, dropCount).map((g) => g.id));
        const retryCandidate = candidate.filter((g) => !doomed.has(g.id));
        persist = persistGames(retryCandidate);
        if (persist.ok) {
          candidate = retryCandidate;
          pruned += dropCount;
        }
      }
    }

    if (!persist.ok) {
      return {
        added: 0,
        updated: 0,
        pruned: 0,
        total: existing.length,
        error: storageErrorMessage(persist.error),
      };
    }

    cache = candidate;
    return { added, updated, pruned, total: candidate.length, error: null };
  } catch (err) {
    return {
      added: 0,
      updated: 0,
      pruned: 0,
      total: existing.length,
      error: storageErrorMessage(err),
    };
  }
}

/** Attach (or clear, with null) a stored review. Never throws. */
export function saveGameReview(id, storedReview) {
  const existing = loadGames();
  const index = existing.findIndex((g) => g.id === id);
  if (index < 0) return { ok: false, error: 'Saved game not found.', game: null };

  let review = null;
  if (storedReview !== null && storedReview !== undefined) {
    review = normalizeStoredReview(storedReview);
    if (!review) return { ok: false, error: 'That review data is invalid and was not saved.', game: clone(existing[index]) };
  }

  const candidate = existing.map((g, i) => (i === index ? { ...g, review } : g));
  const persist = persistGames(candidate);
  if (!persist.ok) {
    return { ok: false, error: storageErrorMessage(persist.error), game: clone(existing[index]) };
  }
  cache = candidate;
  return { ok: true, error: null, game: clone(candidate[index]) };
}

export function deleteSavedGame(id) {
  const existing = loadGames();
  if (!existing.some((g) => g.id === id)) return false;
  const candidate = existing.filter((g) => g.id !== id);
  const persist = persistGames(candidate);
  if (!persist.ok) return false;
  cache = candidate;
  return true;
}

/** Backup shape: {version:1, games:[...]} (newest first). */
export function exportSavedGames() {
  return { version: 1, games: listSavedGames() };
}

/**
 * Merge a backup ({version,games} | games array | JSON string) into the
 * library. Same result shape as addSavedGames; invalid data returns an
 * error result instead of throwing.
 */
export function importSavedGames(data) {
  let parsed = data;
  if (typeof data === 'string') {
    try {
      parsed = JSON.parse(data);
    } catch {
      return { added: 0, updated: 0, pruned: 0, total: loadGames().length, error: 'Saved-games backup is not valid JSON.' };
    }
  }
  const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.games) ? parsed.games : null;
  if (!rows) {
    return { added: 0, updated: 0, pruned: 0, total: loadGames().length, error: 'Saved-games backup has no games list.' };
  }
  return addSavedGames(rows);
}
