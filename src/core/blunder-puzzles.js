/**
 * Blunder Puzzles (Phase 3): your own mistakes, drilled with FSRS.
 *
 * Puzzles are extracted from saved-game reviews (core/games-store.js):
 * every move the user played that the stored review graded a mistake or
 * blunder becomes a "find the best move" puzzle from the position before
 * that move. Inaccuracies are deliberately excluded — the queue is for
 * moves that actually cost the game.
 *
 * Persisted under its own localStorage key, separate from games and main
 * state, deduped by gameId+ply, capped with mastered puzzles pruned
 * first. Scheduling reuses core/fsrs.js cards. Node-safe like
 * games-store (in-memory fallback + test adapter injection).
 */

import { Chess, START_FEN, parsePgnGames } from './chess.js?v=20261229-prismglass1';
import { createCard, reviewCard, isCardDue, Rating } from './fsrs.js?v=20261229-prismglass1';
import { listSavedGames } from './games-store.js?v=20261229-prismglass1';

export const PUZZLES_STORAGE_KEY = 'openreps_blunder_puzzles_v1';
export const MAX_BLUNDER_PUZZLES = 500;
export const PUZZLE_GRADES = ['mistake', 'blunder'];

const memoryBacking = new Map();
const memoryAdapter = {
  getItem: (key) => (memoryBacking.has(key) ? memoryBacking.get(key) : null),
  setItem: (key, value) => { memoryBacking.set(key, String(value)); },
  removeItem: (key) => { memoryBacking.delete(key); },
};

let testAdapter = null;
let cache = null;

function activeAdapter() {
  if (testAdapter) return testAdapter;
  try {
    const ls = globalThis.localStorage;
    if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function') return ls;
  } catch { /* blocked storage */ }
  return memoryAdapter;
}

export function setPuzzlesStorageForTests(adapter) {
  testAdapter = adapter && typeof adapter.getItem === 'function' && typeof adapter.setItem === 'function'
    ? adapter
    : null;
  cache = null;
}

export function resetPuzzlesCacheForTests() {
  cache = null;
}

function clone(value) {
  if (value === null || value === undefined) return value;
  try { return structuredClone(value); } catch { return JSON.parse(JSON.stringify(value)); }
}

function normalizeCard(card, now) {
  const base = createCard(now);
  if (!card || typeof card !== 'object') return base;
  const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
  return {
    due: num(card.due, base.due),
    stability: Math.max(0, num(card.stability, 0)),
    difficulty: num(card.difficulty, 0),
    elapsedDays: Math.max(0, num(card.elapsedDays, 0)),
    scheduledDays: Math.max(0, num(card.scheduledDays, 0)),
    reps: Math.max(0, Math.round(num(card.reps, 0))),
    lapses: Math.max(0, Math.round(num(card.lapses, 0))),
    state: [0, 1, 2, 3].includes(card.state) ? card.state : 0,
    lastReview: Math.max(0, num(card.lastReview, 0)),
  };
}

function normalizePuzzle(row) {
  if (!row || typeof row !== 'object') return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const fen = typeof row.fen === 'string' ? row.fen.trim() : '';
  const bestUci = typeof row.bestUci === 'string' ? row.bestUci.trim().toLowerCase() : '';
  if (!id || !fen || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestUci)) return null;
  const probe = new Chess();
  if (!probe.load(fen)) return null;
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const numOrNull = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
  return {
    id,
    gameId: str(row.gameId),
    ply: Math.max(1, Math.round(Number(row.ply) || 1)),
    fen,
    userColor: row.userColor === 'b' ? 'b' : 'w',
    playedSan: str(row.playedSan),
    bestSan: str(row.bestSan),
    bestUci,
    bestPv: Array.isArray(row.bestPv) ? row.bestPv.filter((s) => typeof s === 'string') : [],
    grade: PUZZLE_GRADES.includes(row.grade) ? row.grade : 'mistake',
    cpl: Math.max(0, Math.round(Number(row.cpl) || 0)),
    opponent: str(row.opponent) || 'Opponent',
    openingName: str(row.openingName),
    openingEco: str(row.openingEco),
    gameDateTs: numOrNull(row.gameDateTs),
    moveNumber: Math.max(1, Math.round(Number(row.moveNumber) || 1)),
    createdAt: numOrNull(row.createdAt) ?? Date.now(),
    attempts: Math.max(0, Math.round(Number(row.attempts) || 0)),
    solves: Math.max(0, Math.round(Number(row.solves) || 0)),
    card: normalizeCard(row.card, Date.now()),
  };
}

function loadPuzzles() {
  if (cache) return cache;
  let puzzles = [];
  try {
    const raw = activeAdapter().getItem(PUZZLES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.puzzles) ? parsed.puzzles : [];
      const seen = new Set();
      for (const row of rows) {
        const puzzle = normalizePuzzle(row);
        if (puzzle && !seen.has(puzzle.id)) {
          seen.add(puzzle.id);
          puzzles.push(puzzle);
        }
      }
    }
  } catch {
    puzzles = [];
  }
  cache = puzzles;
  return cache;
}

function persistPuzzles(puzzles) {
  try {
    activeAdapter().setItem(PUZZLES_STORAGE_KEY, JSON.stringify({ version: 1, puzzles }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Extract puzzle candidates from one reviewed saved game. Pure: does not
 * touch the store. Returns [] when the game has no review, no known user
 * colour, or the review does not line up with the PGN mainline.
 */
export function extractPuzzlesFromGame(game) {
  if (!game?.review || !game.userColor || !game.pgn) return [];
  const parsed = parsePgnGames(game.pgn)[0];
  const sans = parsed?.lines?.[0]?.moves || [];
  if (!sans.length || sans.length !== game.review.moves.length) return [];
  let startFen = START_FEN;
  if (parsed.headers?.FEN) {
    const probe = new Chess();
    if (probe.load(parsed.headers.FEN)) startFen = parsed.headers.FEN;
  }
  const chess = new Chess(startFen);
  const opponent = game.userColor === 'w' ? (game.black || 'Opponent') : (game.white || 'Opponent');
  const out = [];

  for (let i = 0; i < sans.length; i++) {
    const fenBefore = chess.fen();
    const mover = chess.turn;
    const moveNumber = chess.fullmove;
    const saved = game.review.moves[i] || {};
    const mv = chess.move(sans[i]);
    if (!mv) return [];
    if (mover !== game.userColor) continue;
    if (!PUZZLE_GRADES.includes(saved.grade)) continue;

    // The stored best move must be legal here and differ from what was
    // played; otherwise the puzzle would be broken or pointless.
    const probe = new Chess(fenBefore);
    let best = null;
    if (saved.bestUci) {
      best = probe.moves({ verbose: true }).find((m) => m.uci === saved.bestUci) || null;
    }
    if (!best && saved.bestSan) {
      const played = probe.move(saved.bestSan);
      if (played) best = { uci: played.uci, san: played.san };
    }
    if (!best || best.uci === mv.uci) continue;

    out.push({
      id: `${game.id}#${i + 1}`,
      gameId: game.id,
      ply: i + 1,
      fen: fenBefore,
      userColor: game.userColor,
      playedSan: mv.san,
      bestSan: best.san || saved.bestSan || '',
      bestUci: best.uci,
      bestPv: Array.isArray(saved.bestPv) ? [...saved.bestPv] : [],
      grade: saved.grade,
      cpl: Math.max(0, Math.round(Number(saved.cpl) || 0)),
      opponent,
      openingName: game.openingName || '',
      openingEco: game.openingEco || '',
      gameDateTs: game.dateTs ?? null,
      moveNumber,
    });
  }
  return out;
}

function isMastered(puzzle) {
  return puzzle.card.reps >= 3 && puzzle.card.stability >= 21;
}

function pruneToCap(puzzles, cap = MAX_BLUNDER_PUZZLES) {
  if (puzzles.length <= cap) return { puzzles, pruned: 0 };
  const excess = puzzles.length - cap;
  const order = [...puzzles].sort((a, b) => {
    const aM = isMastered(a) ? 0 : 1;
    const bM = isMastered(b) ? 0 : 1;
    if (aM !== bM) return aM - bM; // mastered first
    const aTs = a.card.lastReview || a.createdAt || 0;
    const bTs = b.card.lastReview || b.createdAt || 0;
    return aTs - bTs; // then oldest
  });
  const doomed = new Set(order.slice(0, excess).map((p) => p.id));
  return { puzzles: puzzles.filter((p) => !doomed.has(p.id)), pruned: excess };
}

/**
 * Merge extracted candidates into the store. Existing puzzles keep their
 * FSRS card and attempt history; position/best-move context refreshes
 * (a re-review may find a better move). Never throws.
 */
export function addBlunderPuzzles(candidates, now = Date.now()) {
  const existing = loadPuzzles();
  try {
    const rows = Array.isArray(candidates) ? candidates : [];
    const byId = new Map(existing.map((p) => [p.id, p]));
    let added = 0;
    let updated = 0;
    for (const row of rows) {
      const incoming = normalizePuzzle({ ...row, createdAt: row?.createdAt ?? now });
      if (!incoming) continue;
      const current = byId.get(incoming.id);
      if (current) {
        byId.set(incoming.id, {
          ...incoming,
          createdAt: current.createdAt,
          attempts: current.attempts,
          solves: current.solves,
          card: current.card,
        });
        updated += 1;
      } else {
        byId.set(incoming.id, { ...incoming, card: createCard(now) });
        added += 1;
      }
    }
    let candidate = [...byId.values()];
    const capResult = pruneToCap(candidate);
    candidate = capResult.puzzles;
    if (!persistPuzzles(candidate)) {
      return { added: 0, updated: 0, pruned: 0, total: existing.length, error: 'Could not save puzzles — device storage may be full.' };
    }
    cache = candidate;
    return { added, updated, pruned: capResult.pruned, total: candidate.length, error: null };
  } catch (err) {
    return { added: 0, updated: 0, pruned: 0, total: existing.length, error: err?.message || 'Could not save puzzles.' };
  }
}

/**
 * Backfill/refresh the queue from reviewed saved games. Called when a
 * review completes and when the puzzle page opens, so older reviewed
 * games join the queue without any manual step.
 */
export function syncBlunderPuzzlesFromGames(games, now = Date.now()) {
  const rows = Array.isArray(games) ? games : listSavedGames();
  const candidates = [];
  for (const game of rows) {
    if (game?.review) candidates.push(...extractPuzzlesFromGame(game));
  }
  if (!candidates.length) {
    return { added: 0, updated: 0, pruned: 0, total: loadPuzzles().length, error: null };
  }
  return addBlunderPuzzles(candidates, now);
}

export function listBlunderPuzzles() {
  return clone([...loadPuzzles()].sort((a, b) => a.card.due - b.card.due));
}

export function dueBlunderPuzzles(now = Date.now()) {
  return listBlunderPuzzles().filter((p) => isCardDue(p.card, now));
}

export function blunderPuzzleCounts(now = Date.now()) {
  const puzzles = loadPuzzles();
  const due = puzzles.filter((p) => isCardDue(p.card, now)).length;
  const nextDue = puzzles.length
    ? Math.min(...puzzles.map((p) => p.card.due))
    : null;
  return {
    total: puzzles.length,
    due,
    mastered: puzzles.filter(isMastered).length,
    nextDue,
  };
}

/**
 * Grade one puzzle attempt with FSRS. `solved` counts toward solves;
 * rating is an fsrs Rating (Again/Hard/Good/Easy).
 */
export function gradeBlunderPuzzle(id, rating, { solved = false, now = Date.now() } = {}) {
  const existing = loadPuzzles();
  const index = existing.findIndex((p) => p.id === id);
  if (index < 0) return { ok: false, puzzle: null };
  const safeRating = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].includes(rating)
    ? rating
    : Rating.Again;
  const current = existing[index];
  const updated = {
    ...current,
    attempts: current.attempts + 1,
    solves: current.solves + (solved ? 1 : 0),
    card: reviewCard(current.card, safeRating, now),
  };
  const candidate = existing.map((p, i) => (i === index ? updated : p));
  if (!persistPuzzles(candidate)) return { ok: false, puzzle: clone(current) };
  cache = candidate;
  return { ok: true, puzzle: clone(updated) };
}

/** Backup shape: {version:1, puzzles:[...]}. */
export function exportBlunderPuzzles() {
  return { version: 1, puzzles: listBlunderPuzzles() };
}

/** Merge a backup into the queue, keeping the further-along card. */
export function importBlunderPuzzles(data) {
  let parsed = data;
  if (typeof data === 'string') {
    try { parsed = JSON.parse(data); } catch {
      return { added: 0, updated: 0, pruned: 0, total: loadPuzzles().length, error: 'Puzzle backup is not valid JSON.' };
    }
  }
  const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.puzzles) ? parsed.puzzles : null;
  if (!rows) {
    return { added: 0, updated: 0, pruned: 0, total: loadPuzzles().length, error: 'Puzzle backup has no puzzles list.' };
  }
  const existing = loadPuzzles();
  const byId = new Map(existing.map((p) => [p.id, p]));
  let added = 0;
  let updated = 0;
  for (const row of rows) {
    const incoming = normalizePuzzle(row);
    if (!incoming) continue;
    const current = byId.get(incoming.id);
    if (!current) {
      byId.set(incoming.id, incoming);
      added += 1;
    } else if (incoming.card.reps > current.card.reps) {
      byId.set(incoming.id, incoming);
      updated += 1;
    }
  }
  const capResult = pruneToCap([...byId.values()]);
  if (!persistPuzzles(capResult.puzzles)) {
    return { added: 0, updated: 0, pruned: 0, total: existing.length, error: 'Could not save puzzles — device storage may be full.' };
  }
  cache = capResult.puzzles;
  return { added, updated, pruned: capResult.pruned, total: capResult.puzzles.length, error: null };
}
