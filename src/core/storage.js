/**
 * Local-First State & Persistence Store (FSRS cards, streaks, settings, custom courses, scores, Elo).
 * Supports full JSON export/import backup — zero mandatory accounts or paywalls.
 */

import { createCard, reviewCard, isCardDue, CardState } from './fsrs.js';
import { exportSavedGames, importSavedGames } from './games-store.js';
import { exportBlunderPuzzles, importBlunderPuzzles } from './blunder-puzzles.js';

const STORAGE_KEY = 'openreps_state_v1';

// Default cloud Stockfish 19 server (Google Cloud Run Starter Tier, Singapore).
// Shared by defaults, migration and Settings reset so the URL lives in one place.
export const DEFAULT_CLOUD_ENGINE_URL = 'https://cavalier-stockfish-154568005809.asia-southeast1.run.app';

const LEGACY_CLOUD_URLS = new Set([
  'https://cavalier-stockfish.onrender.com',
  'https://cavalier-61cn.onrender.com',
]);

// Empty or retired Render cloudEngineUrl upgrades automatically unless the user
// opted out with WASM-only mode.
function migrateSettings(settings) {
  const s = { ...settings };
  const stored = String(s.cloudEngineUrl || '').trim().replace(/\/+$/, '');
  if ((!stored || LEGACY_CLOUD_URLS.has(stored)) && s.engineMode !== 'wasm-only') {
    s.cloudEngineUrl = DEFAULT_CLOUD_ENGINE_URL;
  }
  return s;
}

const DEFAULT_SETTINGS = {
  theme: 'dark', // 'light' | 'dark' | 'system'
  accent: 'blue', // cobalt default (Prism) // 'green' | 'blue' | 'teal' | 'amber' | 'rose' | 'violet'
  legalDots: true,
  lastMoveHighlight: true,
  checkHighlight: true,
  soundVolume: 70, // 0-100
  animationSpeed: 'normal', // 'slow' | 'normal' | 'fast'
  reduceMotion: false,
  engineStrength: 'balanced', // 'fast' | 'balanced' | 'deep'
  engineBackend: 'auto', // 'auto' (Stockfish 19 WASM + PeSTO fallback) | 'local' (PeSTO instant)
  engineMode: 'cloud-auto', // 'cloud-auto' (cloud Stockfish first, WASM fallback) | 'wasm-only' (offline opt-out)
  cloudEngineUrl: DEFAULT_CLOUD_ENGINE_URL, // cloud Stockfish server base URL
  mobileTabBar: 'full', // 'full' | 'slim' | 'hidden'
  autoQueen: 'never', // 'never' | 'always'
  boardBadges: true, // show move-quality corner badges on board
  sound: true,
  coachNotes: 'auto', // 'auto' | 'every' | 'tap'
  arrows: 'with-notes', // 'off' | 'with-notes' | 'always'
  evalBar: true,
  coordinates: true,
  boardTheme: 'default',
  pieceSet: 'lichess',
  boardSize: 'large', // 'small' | 'medium' | 'large' | 'full'
  coachTextSize: 'default', // 'default' | 'large' | 'xl'
  skipSharedStart: false,
  confetti: true,
  animations: true,
  ratingBracket: '1400',
  explorerSource: 'lichess',
  zenMode: false,
  language: 'en',
};

const DEFAULT_PROFILE = {
  name: 'Guest Player',
  ratingBand: '800-1200',
  avatar: '♞',
  chessComUser: '',
  lichessUser: '',
  lastPlayerPlatform: '', // 'chesscom' | 'lichess' — player stats identity
  lastPlayerUser: '',
  onboarded: false,
};

function createEmptyState() {
  return {
    version: 1,
    profile: { ...DEFAULT_PROFILE },
    settings: { ...DEFAULT_SETTINGS },
    streak: {
      current: 0,
      best: 0,
      lastDate: null, // YYYY-MM-DD
      history: {}, // { 'YYYY-MM-DD': count }
    },
    // Per-course progress: { [courseId]: { depth: 'essentials'|'advanced'|'full', depthChosen: bool, discovered: { [lineId]: true }, cards: { [lineId]: fsrsCard }, arenaElo: 950, arenaGames: 0, puzzlesSolved: { [puzzleId]: true }, drillBest: 0, timeBest: 0 } }
    courses: {},
    endgames: {
      elo: 800,
      solved: {},
      cleanSolved: {},
      attempts: 0,
      wins: 0,
    },
    customCourses: [],
    leaderboard: {
      drillBest: 0,
      drillBestCourse: '',
      timeBest: 0,
      timeBestCourse: '',
    },
    activityLog: [], // Recent completed reps
  };
}

let state = loadState();
const subscribers = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw);
    const base = createEmptyState();
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      settings: migrateSettings({ ...base.settings, ...(parsed.settings || {}) }),
      streak: { ...base.streak, ...(parsed.streak || {}) },
      endgames: { ...base.endgames, ...(parsed.endgames || {}) },
      leaderboard: { ...base.leaderboard, ...(parsed.leaderboard || {}) },
      courses: parsed.courses || {},
      customCourses: Array.isArray(parsed.customCourses) ? parsed.customCourses : [],
      activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : [],
    };
  } catch {
    return createEmptyState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
  subscribers.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function getState() {
  return state;
}

export function getSettings() {
  return state.settings;
}

export function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  saveState();
}

export function updateProfile(patch) {
  state.profile = { ...state.profile, ...patch };
  saveState();
}

function todayStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayStr(d);
}

export function getActiveStreak() {
  const today = todayStr();
  const yest = yesterdayStr();
  if (state.streak.lastDate === today || state.streak.lastDate === yest) {
    return state.streak.current;
  }
  return 0;
}

export function isStreakDoneToday() {
  return state.streak.lastDate === todayStr();
}

export function recordActivity(meta = {}) {
  const today = todayStr();
  const yest = yesterdayStr();
  let incrementedStreak = false;

  if (state.streak.lastDate !== today) {
    if (state.streak.lastDate === yest) {
      state.streak.current += 1;
    } else {
      state.streak.current = 1;
    }
    state.streak.lastDate = today;
    state.streak.best = Math.max(state.streak.best, state.streak.current);
    incrementedStreak = true;
  }

  state.streak.history[today] = (state.streak.history[today] || 0) + 1;
  state.activityLog.unshift({ ts: Date.now(), ...meta });
  if (state.activityLog.length > 200) state.activityLog.length = 200;
  saveState();
  return { incrementedStreak, streak: state.streak.current };
}

export function getCourseProgress(courseId) {
  if (!state.courses[courseId]) {
    state.courses[courseId] = {
      depth: 'essentials',
      depthChosen: false,
      discovered: {},
      cards: {},
      pausedLines: {},
      priorityLines: {},
      arenaElo: 950,
      arenaGames: 0,
      puzzlesSolved: {},
      drillBest: 0,
      timeBest: 0,
    };
  }
  return state.courses[courseId];
}

export function setCourseDepth(courseId, depth) {
  const cp = getCourseProgress(courseId);
  cp.depth = depth;
  cp.depthChosen = true;
  saveState();
}

export function markLineDiscovered(courseId, lineId) {
  const cp = getCourseProgress(courseId);
  const wasNew = !cp.discovered[lineId];
  cp.discovered[lineId] = true;
  if (!cp.cards[lineId]) {
    // Schedule immediately due for Practice mode right after learning!
    const card = createCard(Date.now());
    card.due = Date.now();
    cp.cards[lineId] = card;
  }
  const streakResult = recordActivity({ type: 'learn', courseId, lineId });
  saveState();
  return { wasNew, ...streakResult };
}

export function recordPracticeReview(courseId, lineId, rating) {
  const cp = getCourseProgress(courseId);
  cp.discovered[lineId] = true;
  const existing = cp.cards[lineId] || createCard(Date.now());
  const updated = reviewCard(existing, rating, Date.now());
  cp.cards[lineId] = updated;
  const streakResult = recordActivity({ type: 'practice', courseId, lineId, rating });
  saveState();
  return { card: updated, ...streakResult };
}

export function recordDrillScore(courseId, courseTitle, streakCount) {
  const cp = getCourseProgress(courseId);
  cp.drillBest = Math.max(cp.drillBest || 0, streakCount);
  if (streakCount > (state.leaderboard.drillBest || 0)) {
    state.leaderboard.drillBest = streakCount;
    state.leaderboard.drillBestCourse = courseTitle;
  }
  if (streakCount > 0) recordActivity({ type: 'drill', courseId, score: streakCount });
  saveState();
}

export function recordTimeTrialScore(courseId, courseTitle, score) {
  const cp = getCourseProgress(courseId);
  cp.timeBest = Math.max(cp.timeBest || 0, score);
  if (score > (state.leaderboard.timeBest || 0)) {
    state.leaderboard.timeBest = score;
    state.leaderboard.timeBestCourse = courseTitle;
  }
  if (score > 0) recordActivity({ type: 'time', courseId, score });
  saveState();
}

export function recordPuzzleSolved(courseId, puzzleId) {
  const cp = getCourseProgress(courseId);
  cp.puzzlesSolved[puzzleId] = true;
  recordActivity({ type: 'puzzle', courseId, puzzleId });
  saveState();
}

export function recordArenaResult(courseId, delta) {
  const cp = getCourseProgress(courseId);
  cp.arenaElo = Math.max(400, Math.min(2800, Math.round((cp.arenaElo || 950) + delta)));
  cp.arenaGames = (cp.arenaGames || 0) + 1;
  recordActivity({ type: 'arena', courseId, delta, elo: cp.arenaElo });
  saveState();
  return cp.arenaElo;
}

export function recordEndgameResult(endgameId, won, delta, opts = {}) {
  state.endgames.attempts += 1;
  if (!state.endgames.cleanSolved) state.endgames.cleanSolved = {};
  if (won) {
    state.endgames.wins += 1;
    state.endgames.solved[endgameId] = true;
    if (opts?.clean) state.endgames.cleanSolved[endgameId] = true;
  }
  state.endgames.elo = Math.max(400, Math.min(2600, Math.round(state.endgames.elo + delta)));
  recordActivity({ type: 'endgame', endgameId, won, clean: !!opts?.clean });
  saveState();
  return state.endgames.elo;
}

export function resetCourseProgress(courseId) {
  delete state.courses[courseId];
  saveState();
}

export function toggleLinePaused(courseId, lineId) {
  const cp = getCourseProgress(courseId);
  cp.pausedLines = cp.pausedLines || {};
  cp.pausedLines[lineId] = !cp.pausedLines[lineId];
  saveState();
  return cp.pausedLines[lineId];
}

export function toggleLinePriority(courseId, lineId) {
  const cp = getCourseProgress(courseId);
  cp.priorityLines = cp.priorityLines || {};
  cp.priorityLines[lineId] = !cp.priorityLines[lineId];
  saveState();
  return cp.priorityLines[lineId];
}

export function getLastActiveCourseId() {
  const entry = state.activityLog.find((a) => a.courseId);
  return entry ? entry.courseId : 'italian-game';
}

export function getCourseStats(course) {
  const cp = state.courses[course.id];
  const total = course.lines.length;
  if (!cp) return { total, discovered: 0, due: 0, mastered: 0, arenaElo: 950 };

  const now = Date.now();
  let discovered = 0;
  let due = 0;
  let mastered = 0;

  for (const line of course.lines) {
    if (cp.discovered[line.id]) {
      discovered++;
      const card = cp.cards[line.id];
      if (card) {
        if (isCardDue(card, now)) due++;
        if (card.state === CardState.Review && card.stability >= 5) mastered++;
      } else {
        due++;
      }
    }
  }
  return { total, discovered, due, mastered, arenaElo: cp.arenaElo || 950 };
}

export function getTotalDueCount(allCourses) {
  return allCourses.reduce((sum, c) => sum + getCourseStats(c).due, 0);
}

export function saveCustomCourse(course) {
  const idx = state.customCourses.findIndex((c) => c.id === course.id);
  if (idx >= 0) state.customCourses[idx] = course;
  else state.customCourses.unshift(course);
  saveState();
  return course;
}

export function deleteCustomCourse(courseId) {
  state.customCourses = state.customCourses.filter((c) => c.id !== courseId);
  delete state.courses[courseId];
  saveState();
}

export function exportAllData() {
  // Saved games live in their own store; ride along in the backup.
  return JSON.stringify({ ...state, savedGames: exportSavedGames(), blunderPuzzles: exportBlunderPuzzles() }, null, 2);
}

export function importAllData(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
    throw new Error('Invalid OpenReps backup file.');
  }
  const base = createEmptyState();
  // Saved games merge into their own store below; keep them out of the
  // main state blob so it never carries a stale duplicate library.
  const { savedGames, blunderPuzzles, ...rest } = parsed;
  state = {
    ...base,
    ...rest,
    profile: { ...base.profile, ...(parsed.profile || {}) },
    settings: migrateSettings({ ...base.settings, ...(parsed.settings || {}) }),
    streak: { ...base.streak, ...(parsed.streak || {}) },
    endgames: { ...base.endgames, ...(parsed.endgames || {}) },
    leaderboard: { ...base.leaderboard, ...(parsed.leaderboard || {}) },
  };
  saveState();
  // Old backups have no savedGames; invalid games data must not break
  // the main import (importSavedGames reports errors, never throws).
  if (savedGames !== undefined) {
    try {
      importSavedGames(savedGames);
    } catch {
      // Main import already succeeded; ignore games merge failure.
    }
  }
  if (blunderPuzzles !== undefined) {
    try {
      importBlunderPuzzles(blunderPuzzles);
    } catch {
      // Main import already succeeded; ignore puzzle merge failure.
    }
  }
  return state;
}
