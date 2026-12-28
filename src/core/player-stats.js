/**
 * Player stats — pure computations over saved games for the #/player view.
 *
 * Everything here is derived from real imported/saved games only: the
 * latest loaded rating per time class, the change across the loaded
 * games in that class, last-7-days activity, and recent-game rows.
 * No numbers are invented; when the data cannot support a figure
 * (e.g. fewer than two rated games in a class) the field is null and
 * the view omits it.
 */

export const PLATFORM_LABELS = {
  chesscom: 'chess.com',
  lichess: 'lichess.org',
  pgn: 'PGN',
};

export const TIME_CLASS_LABELS = {
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  daily: 'Daily',
};

const TIME_CLASS_ORDER = ['bullet', 'blitz', 'rapid', 'classical', 'daily'];

function normName(value) {
  return String(value || '').trim().toLowerCase();
}

/** Which colour the named player had in a game: 'w' | 'b' | null. */
export function playerColorInGame(game, username) {
  if (!game) return null;
  if (game.userColor === 'w' || game.userColor === 'b') {
    // Trust the importer's colour only when it matches this username;
    // a game imported for someone else may carry their colour instead.
    const mine = normName(username);
    if (!mine) return game.userColor;
    const named = game.userColor === 'w' ? game.white : game.black;
    if (normName(named) === mine) return game.userColor;
    if (normName(game.username) === mine) return game.userColor;
  }
  const mine = normName(username);
  if (!mine) return null;
  if (normName(game.white) === mine) return 'w';
  if (normName(game.black) === mine) return 'b';
  return null;
}

/** True when the saved game belongs to this player (any platform). */
export function gameBelongsToPlayer(game, username) {
  if (!game || !normName(username)) return false;
  if (normName(game.username) === normName(username)) return true;
  return playerColorInGame(game, username) !== null;
}

export function playerRatingInGame(game, username) {
  const colour = playerColorInGame(game, username);
  if (colour === 'w') return game.whiteRating ?? null;
  if (colour === 'b') return game.blackRating ?? null;
  return null;
}

export function opponentInGame(game, username) {
  const colour = playerColorInGame(game, username);
  if (colour === 'w') return { name: game.black || 'Opponent', rating: game.blackRating ?? null, colour };
  if (colour === 'b') return { name: game.white || 'Opponent', rating: game.whiteRating ?? null, colour };
  return { name: `${game.white || 'White'} vs ${game.black || 'Black'}`, rating: null, colour: null };
}

/** 'win' | 'loss' | 'draw' | null from the named player's side. */
export function playerOutcome(game, username) {
  const colour = playerColorInGame(game, username);
  if (!colour) return null;
  if (game.result === '1/2-1/2') return 'draw';
  if (game.result === '1-0') return colour === 'w' ? 'win' : 'loss';
  if (game.result === '0-1') return colour === 'b' ? 'win' : 'loss';
  return null;
}

function gameTs(game) {
  const ts = Number(game?.dateTs);
  return Number.isFinite(ts) && ts > 0 ? ts : null;
}

function byRecencyDesc(a, b) {
  return (gameTs(b) || 0) - (gameTs(a) || 0);
}

/**
 * Per-time-class rating summary for one player on one platform.
 * Returns classes sorted by game count (most played first), each:
 * { timeClass, label, games, ratedGames, latestRating, change,
 *   fromTs, toTs }
 * change is latest minus earliest loaded rating in the class, or null
 * when fewer than two rated games are loaded.
 */
export function timeClassSummaries(games, username, platform) {
  const mine = (games || []).filter(
    (g) => gameBelongsToPlayer(g, username) && (!platform || g.source === platform),
  );
  const groups = new Map();
  for (const game of mine) {
    const tc = TIME_CLASS_ORDER.includes(game.timeClass) ? game.timeClass : '';
    if (!tc) continue;
    if (!groups.has(tc)) groups.set(tc, []);
    groups.get(tc).push(game);
  }
  const summaries = [];
  for (const [timeClass, rows] of groups) {
    const rated = rows
      .map((g) => ({ ts: gameTs(g), rating: playerRatingInGame(g, username) }))
      .filter((r) => r.rating !== null && r.rating > 0)
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const latest = rated.length ? rated[rated.length - 1] : null;
    const earliest = rated.length ? rated[0] : null;
    summaries.push({
      timeClass,
      label: TIME_CLASS_LABELS[timeClass],
      games: rows.length,
      ratedGames: rated.length,
      latestRating: latest ? latest.rating : null,
      change: rated.length >= 2 ? latest.rating - earliest.rating : null,
      fromTs: earliest?.ts ?? null,
      toTs: latest?.ts ?? null,
      latestGameTs: Math.max(...rows.map((g) => gameTs(g) || 0)) || null,
    });
  }
  summaries.sort((a, b) => {
    if (b.games !== a.games) return b.games - a.games;
    return (b.latestGameTs || 0) - (a.latestGameTs || 0);
  });
  return summaries;
}

/**
 * Last 7 calendar days (today included) for one player on one platform.
 * daily[0] is 6 days ago, daily[6] is today: { ts (local midnight),
 * count, wins, losses, draws }.
 */
export function lastSevenDays(games, username, platform, now = Date.now()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const daily = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    return { ts: day.getTime(), count: 0, wins: 0, losses: 0, draws: 0 };
  });
  const mine = (games || []).filter(
    (g) => gameBelongsToPlayer(g, username) && (!platform || g.source === platform),
  );
  let total = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const game of mine) {
    const ts = gameTs(game);
    if (!ts || ts < daily[0].ts) continue;
    const day = new Date(ts);
    day.setHours(0, 0, 0, 0);
    const idx = Math.round((day.getTime() - daily[0].ts) / 86400000);
    if (idx < 0 || idx > 6) continue;
    const outcome = playerOutcome(game, username);
    daily[idx].count += 1;
    total += 1;
    if (outcome === 'win') { daily[idx].wins += 1; wins += 1; }
    else if (outcome === 'loss') { daily[idx].losses += 1; losses += 1; }
    else if (outcome === 'draw') { daily[idx].draws += 1; draws += 1; }
  }
  return { total, wins, losses, draws, daily };
}

/** Recent games for the player, newest first, optionally one platform. */
export function recentPlayerGames(games, username, platformFilter = 'all', limit = 6) {
  return (games || [])
    .filter((g) => gameBelongsToPlayer(g, username))
    .filter((g) => platformFilter === 'all' || g.source === platformFilter)
    .sort(byRecencyDesc)
    .slice(0, limit);
}

/** Platforms present among the player's saved games, stable order. */
export function playerPlatforms(games, username) {
  const present = new Set(
    (games || []).filter((g) => gameBelongsToPlayer(g, username)).map((g) => g.source),
  );
  return ['chesscom', 'lichess', 'pgn'].filter((p) => present.has(p));
}

/** "10 min", "5+3 min", "Daily", or the class label. */
export function shortTimeControl(game) {
  const tc = String(game?.timeControl || '').trim();
  const klass = TIME_CLASS_LABELS[game?.timeClass] || '';
  if (game?.timeClass === 'daily' || /^daily$/i.test(tc)) return 'Daily';
  const m = tc.match(/(\d+(?:\.\d+)?)\s*\+\s*(\d+)/);
  if (m) {
    const base = Number(m[1]);
    const inc = Number(m[2]);
    // A base over 60 in a raw control is seconds (chess.com style).
    const minutes = base > 60 ? Math.round(base / 60) : base;
    return inc > 0 ? `${minutes}+${inc} min` : `${minutes} min`;
  }
  const secs = tc.match(/^(\d+)$/);
  if (secs) {
    const minutes = Math.round(Number(secs[1]) / 60);
    if (minutes >= 1) return `${minutes} min`;
  }
  return klass || tc;
}

/** "just now", "1h ago", "3d ago", or a short date. */
export function relativeTime(ts, now = Date.now()) {
  const value = Number(ts);
  if (!Number.isFinite(value) || value <= 0) return '';
  const diffMs = now - value;
  if (diffMs < 0) return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(value).toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

/** Accuracy to show for a reviewed game (player's side when known). */
export function reviewAccuracy(game, username) {
  if (!game?.review) return null;
  const colour = playerColorInGame(game, username);
  const value = colour === 'b'
    ? game.review.blackAcc
    : colour === 'w'
      ? game.review.whiteAcc
      : game.review.whiteAcc;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
