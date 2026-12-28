/**
 * My Games Report aggregation (Phase 3).
 *
 * Pure functions over saved games (core/games-store.js schema): every
 * number here is computed from the user's own imported games and saved
 * reviews. Nothing is estimated beyond the stored review accuracy, which
 * the UI labels as a built-in-engine estimate. Small samples return
 * explicit counts so the view can say "review more games" instead of
 * drawing a trend from two points.
 *
 * Definitions (also stated in the report UI):
 *  - Score % = (wins + half the draws) / games with a known result.
 *  - Accuracy = the user's side of the stored review accuracy.
 *  - Phases: opening = moves 1-10; endgame = after move 10 with queens
 *    off or combined non-pawn material <= 20; otherwise middlegame.
 *  - Opponent strength: higher = opponent rated >50 above the user,
 *    lower = >50 below, similar = within 50.
 */

import { Chess, START_FEN, parsePgnGames } from './chess.js?v=20261229-prismglass1';

export const MIN_TREND_POINTS = 3;
export const MIN_OPENING_GAMES = 3;
export const MIN_RATING_POINTS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const ERROR_GRADES = ['inaccuracy', 'mistake', 'blunder'];
const PIECE_VALUES = { n: 3, b: 3, r: 5, q: 9 };

export function gameTs(game) {
  return game?.dateTs ?? game?.importedAt ?? null;
}

export function userRating(game) {
  if (!game?.userColor) return null;
  const r = game.userColor === 'w' ? game.whiteRating : game.blackRating;
  return Number.isFinite(r) ? r : null;
}

export function opponentRating(game) {
  if (!game?.userColor) return null;
  const r = game.userColor === 'w' ? game.blackRating : game.whiteRating;
  return Number.isFinite(r) ? r : null;
}

export function opponentName(game) {
  if (!game) return 'Opponent';
  if (game.userColor === 'w') return game.black || 'Opponent';
  if (game.userColor === 'b') return game.white || 'Opponent';
  return `${game.white || 'White'} vs ${game.black || 'Black'}`;
}

/** The user's stored review accuracy, or null when unknown. */
export function userAccuracy(game) {
  if (!game?.review || !game.userColor) return null;
  const acc = game.userColor === 'w' ? game.review.whiteAcc : game.review.blackAcc;
  return Number.isFinite(acc) ? acc : null;
}

function scoreOf(games) {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  for (const g of games) {
    if (g.outcome === 'win') wins += 1;
    else if (g.outcome === 'draw') draws += 1;
    else if (g.outcome === 'loss') losses += 1;
  }
  const decided = wins + draws + losses;
  return {
    wins,
    draws,
    losses,
    decided,
    scorePct: decided ? ((wins + draws / 2) / decided) * 100 : null,
  };
}

function avg(values) {
  const nums = values.filter((v) => Number.isFinite(v));
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function bucket(games) {
  const score = scoreOf(games);
  const accs = games.map(userAccuracy).filter((v) => v !== null);
  return {
    games: games.length,
    reviewed: games.filter((g) => g.review).length,
    ...score,
    avgAccuracy: avg(accs),
    accuracyGames: accs.length,
  };
}

/** Phase of a position about to be played from, per the header definition. */
export function phaseOfPosition(chess) {
  if (!chess) return 'middlegame';
  if (chess.fullmove <= 10) return 'opening';
  let queens = 0;
  let material = 0;
  for (const piece of chess.board) {
    if (!piece || piece.type === 'p' || piece.type === 'k') continue;
    if (piece.type === 'q') queens += 1;
    material += PIECE_VALUES[piece.type] || 0;
  }
  if (queens === 0 || material <= 20) return 'endgame';
  return 'middlegame';
}

/**
 * Per-phase user move/error counts for one reviewed game, by replaying
 * the PGN mainline against the stored review grades. Returns null when
 * the review does not line up with the PGN (never guesses).
 */
export function phaseErrorsForGame(game) {
  if (!game?.review || !game.userColor || !game.pgn) return null;
  const parsed = parsePgnGames(game.pgn)[0];
  const sans = parsed?.lines?.[0]?.moves || [];
  if (!sans.length || sans.length !== game.review.moves.length) return null;
  let startFen = START_FEN;
  if (parsed.headers?.FEN) {
    const probe = new Chess();
    if (probe.load(parsed.headers.FEN)) startFen = parsed.headers.FEN;
  }
  const chess = new Chess(startFen);
  const out = {
    opening: { moves: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    middlegame: { moves: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    endgame: { moves: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
  };
  for (let i = 0; i < sans.length; i++) {
    const mover = chess.turn;
    const phase = phaseOfPosition(chess);
    const grade = game.review.moves[i]?.grade;
    const mv = chess.move(sans[i]);
    if (!mv) return null;
    if (mover !== game.userColor) continue;
    out[phase].moves += 1;
    if (ERROR_GRADES.includes(grade)) out[phase][grade] += 1;
  }
  return out;
}

function openingLabel(game) {
  const name = (game.openingName || '').trim();
  const eco = (game.openingEco || '').trim();
  if (name) return eco ? `${name} (${eco})` : name;
  if (eco) return eco;
  return '';
}

function trainingFocus(report) {
  const focus = [];
  const { reviewed, phases, splits, openings, errors, accuracyTrend } = report;

  // Phase with a clearly worse error rate than the others.
  if (reviewed >= 5) {
    const rated = Object.entries(phases)
      .filter(([, p]) => p.moves >= 30)
      .map(([key, p]) => ({ key, rate: p.errorsPer10, errors: p.totalErrors }));
    if (rated.length >= 2) {
      rated.sort((a, b) => b.rate - a.rate);
      const [worst, ...rest] = rated;
      const otherRate = avg(rest.map((r) => r.rate));
      if (worst.errors >= 5 && otherRate !== null && worst.rate >= Math.max(1, otherRate * 1.5)) {
        const names = { opening: 'opening', middlegame: 'middlegame', endgame: 'endgame' };
        const links = {
          opening: { href: '#/learn', label: 'Learn openings' },
          middlegame: { href: '#/blunder-puzzles', label: 'Practise blunder puzzles' },
          endgame: { href: '#/endgames', label: 'Practise endgames' },
        };
        focus.push({
          text: `Your ${names[worst.key]} errors (${worst.rate.toFixed(1)} per 10 moves) run well above your other phases (${otherRate.toFixed(1)} per 10). That is where games are leaking.`,
          ...links[worst.key],
        });
      }
    }
  }

  // Blunder volume.
  if (reviewed >= 5 && errors.perGame.blunder >= 1.5) {
    focus.push({
      text: `You average ${errors.perGame.blunder.toFixed(1)} blunders a game across ${reviewed} reviewed games. Replaying those exact positions is the fastest fix.`,
      href: '#/blunder-puzzles',
      label: 'Practise blunder puzzles',
    });
  }

  // Colour split.
  const white = splits.color.white;
  const black = splits.color.black;
  if (white.decided >= 5 && black.decided >= 5
      && white.scorePct !== null && black.scorePct !== null
      && Math.abs(white.scorePct - black.scorePct) >= 15) {
    const weaker = white.scorePct < black.scorePct ? 'White' : 'Black';
    const weakPct = Math.round(Math.min(white.scorePct, black.scorePct));
    const strongPct = Math.round(Math.max(white.scorePct, black.scorePct));
    focus.push({
      text: `You score ${weakPct}% as ${weaker} but ${strongPct}% with the other colour. Your ${weaker} repertoire is the gap to close.`,
      href: '#/learn',
      label: 'Learn openings',
    });
  }

  // Struggling against higher-rated opponents.
  const higher = splits.opponentStrength.higher;
  const lower = splits.opponentStrength.lower;
  if (higher.decided >= 5 && higher.scorePct !== null && higher.scorePct <= 35
      && lower.avgAccuracy !== null && higher.avgAccuracy !== null
      && lower.avgAccuracy - higher.avgAccuracy >= 5) {
    focus.push({
      text: `Against higher-rated players you score ${Math.round(higher.scorePct)}% and your accuracy drops ${Math.round(lower.avgAccuracy - higher.avgAccuracy)} points. Slowing down in worse positions is the lever.`,
      href: '#/blunder-puzzles',
      label: 'Practise blunder puzzles',
    });
  }

  // Worst opening with a real sample.
  const worstOpening = openings.worst;
  if (worstOpening && worstOpening.decided >= 4 && worstOpening.scorePct !== null
      && worstOpening.scorePct <= 35) {
    focus.push({
      text: `${worstOpening.name} is costing you: ${Math.round(worstOpening.scorePct)}% over ${worstOpening.games} games. Learn the main line or swap it out.`,
      href: '#/openings',
      label: 'Read opening guides',
    });
  }

  // Accuracy sliding over time.
  if (accuracyTrend.length >= 6) {
    const half = Math.floor(accuracyTrend.length / 2);
    const firstAvg = avg(accuracyTrend.slice(0, half).map((p) => p.accuracy));
    const lastAvg = avg(accuracyTrend.slice(-half).map((p) => p.accuracy));
    if (firstAvg !== null && lastAvg !== null && firstAvg - lastAvg >= 5) {
      focus.push({
        text: `Your recent accuracy (${Math.round(lastAvg)}%) is below your earlier games (${Math.round(firstAvg)}%). Review the newest losses first.`,
        href: '#/games',
        label: 'Open My games',
      });
    }
  }

  return focus.slice(0, 3);
}

/**
 * Aggregate a report from saved games.
 * filters: { timeClass: 'all'|class, periodDays: null|30|90, now }
 */
export function computeReport(allGames, { timeClass = 'all', periodDays = null, now = Date.now() } = {}) {
  const games = (Array.isArray(allGames) ? allGames : []).filter((g) => {
    if (!g) return false;
    if (timeClass !== 'all' && g.timeClass !== timeClass) return false;
    if (periodDays) {
      const ts = gameTs(g);
      if (!ts || ts < now - periodDays * DAY_MS) return false;
    }
    return true;
  });
  const byDateAsc = [...games].sort((a, b) => (gameTs(a) ?? 0) - (gameTs(b) ?? 0));
  const reviewedGames = games.filter((g) => g.review);
  const overview = bucket(games);

  const accuracyTrend = byDateAsc
    .map((g) => {
      const accuracy = userAccuracy(g);
      const ts = gameTs(g);
      return accuracy !== null && ts
        ? { ts, accuracy, opponent: opponentName(g), outcome: g.outcome }
        : null;
    })
    .filter(Boolean);

  // Rating trend per time class (user's rating at game time).
  const ratingByClass = new Map();
  for (const g of byDateAsc) {
    const rating = userRating(g);
    const ts = gameTs(g);
    if (rating === null || !ts || !g.timeClass) continue;
    if (!ratingByClass.has(g.timeClass)) ratingByClass.set(g.timeClass, []);
    ratingByClass.get(g.timeClass).push({ ts, rating });
  }
  const ratingTrend = [...ratingByClass.entries()]
    .filter(([, points]) => points.length >= MIN_RATING_POINTS)
    .map(([cls, points]) => ({ timeClass: cls, points }));

  // Openings (named only, minimum sample).
  const openingMap = new Map();
  for (const g of games) {
    const name = openingLabel(g);
    if (!name) continue;
    if (!openingMap.has(name)) openingMap.set(name, []);
    openingMap.get(name).push(g);
  }
  const openingRows = [...openingMap.entries()]
    .filter(([, rows]) => rows.length >= MIN_OPENING_GAMES)
    .map(([name, rows]) => ({
      name,
      ...bucket(rows),
      asWhite: bucket(rows.filter((g) => g.userColor === 'w')),
      asBlack: bucket(rows.filter((g) => g.userColor === 'b')),
    }))
    .sort((a, b) => (b.scorePct ?? -1) - (a.scorePct ?? -1) || b.games - a.games);
  const openings = {
    rows: openingRows,
    best: openingRows.length >= 2 ? openingRows[0] : null,
    worst: openingRows.length >= 2 ? openingRows[openingRows.length - 1] : null,
    unnamed: games.filter((g) => !openingLabel(g)).length,
  };

  // Splits.
  const strengthOf = (g) => {
    const mine = userRating(g);
    const theirs = opponentRating(g);
    if (mine === null || theirs === null) return null;
    if (theirs - mine > 50) return 'higher';
    if (mine - theirs > 50) return 'lower';
    return 'similar';
  };
  const classRows = {};
  for (const cls of ['bullet', 'blitz', 'rapid', 'classical', 'daily']) {
    const rows = games.filter((g) => g.timeClass === cls);
    if (rows.length) classRows[cls] = bucket(rows);
  }
  const splits = {
    color: {
      white: bucket(games.filter((g) => g.userColor === 'w')),
      black: bucket(games.filter((g) => g.userColor === 'b')),
    },
    timeClass: classRows,
    opponentStrength: {
      higher: bucket(games.filter((g) => strengthOf(g) === 'higher')),
      similar: bucket(games.filter((g) => strengthOf(g) === 'similar')),
      lower: bucket(games.filter((g) => strengthOf(g) === 'lower')),
    },
  };

  // Error patterns from stored review counts (user's colour only).
  const errorTotals = { inaccuracy: 0, mistake: 0, blunder: 0 };
  let errorGames = 0;
  const errorTrend = [];
  for (const g of byDateAsc) {
    if (!g.review || !g.userColor) continue;
    const counts = g.review.counts?.[g.userColor] || {};
    errorGames += 1;
    let gameErrors = 0;
    for (const grade of ERROR_GRADES) {
      const n = Math.max(0, Math.round(Number(counts[grade]) || 0));
      errorTotals[grade] += n;
      if (grade !== 'inaccuracy') gameErrors += n;
    }
    const ts = gameTs(g);
    if (ts) errorTrend.push({ ts, errors: gameErrors, opponent: opponentName(g) });
  }
  const errors = {
    games: errorGames,
    totals: errorTotals,
    perGame: {
      inaccuracy: errorGames ? errorTotals.inaccuracy / errorGames : 0,
      mistake: errorGames ? errorTotals.mistake / errorGames : 0,
      blunder: errorGames ? errorTotals.blunder / errorGames : 0,
    },
    trend: errorTrend,
  };

  // Phase split (replay-based; games that don't line up are skipped).
  const phases = {
    opening: { moves: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    middlegame: { moves: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    endgame: { moves: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
  };
  let phaseGames = 0;
  for (const g of reviewedGames) {
    const perPhase = phaseErrorsForGame(g);
    if (!perPhase) continue;
    phaseGames += 1;
    for (const key of Object.keys(phases)) {
      phases[key].moves += perPhase[key].moves;
      for (const grade of ERROR_GRADES) phases[key][grade] += perPhase[key][grade];
    }
  }
  for (const key of Object.keys(phases)) {
    const p = phases[key];
    p.totalErrors = p.inaccuracy + p.mistake + p.blunder;
    p.errorsPer10 = p.moves ? (p.totalErrors / p.moves) * 10 : 0;
  }

  const report = {
    total: games.length,
    reviewed: reviewedGames.length,
    unreviewed: games.length - reviewedGames.length,
    overview,
    avgAccuracy: overview.avgAccuracy,
    accuracyGames: overview.accuracyGames,
    accuracyTrend,
    ratingTrend,
    openings,
    splits,
    errors,
    phases,
    phaseGames,
    timeClassesPresent: Object.keys(classRows),
  };
  report.trainingFocus = trainingFocus(report);
  return report;
}
