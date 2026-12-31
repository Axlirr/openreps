/**
 * OpenReps Opening Review (ChessReps Opening Review + Chessbook Game Sync + OpeningTree Breakdown)
 * Scans Chess.com, Lichess, PGN, or Instant Demo games across the first 12 plies against OpenReps courses
 * & our PeSTO engine, surfacing Win/Draw/Loss opening cards, exact deviations, & 1-click Custom Drill Courses!
 */

import { Chess, START_FEN, parsePgnGames } from '../core/chess.js';
import { getAllCourses } from '../data/courses.js';
import { fetchChessComGames, fetchLichessGames } from '../core/lichess-api.js';
import { analyzeBatchFens } from '../engine/engine-client.js';
import { analyzeOptions } from '../core/engine-presets.js';
import { classifyMove } from '../engine/chess-engine.js';
import { getState, getSettings, updateProfile, saveCustomCourse } from '../core/storage.js';
import { listSavedGames } from '../core/games-store.js';
import { navigate } from '../core/router.js';
import { Sound } from '../core/sound.js';
import { renderMiniBoardHtml } from '../components/chessboard.js';
import { showToast } from '../components/modals.js';

const STYLE_ID = 'or-view-opening-review-css';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    :focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
    .rev-page { max-width: 1180px; margin: 0 auto; padding: 20px 20px 64px; color: var(--fg); }
    .rev-hero { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: 14px; margin-bottom: 18px; }
    .rev-card { background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 14px; padding: 18px; box-shadow: 0 10px 28px rgba(0,0,0,0.3); }

    .rev-mode-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
    .rev-mode-tab { padding: 9px 14px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); background: var(--surface); color: var(--fg-muted); font-family: inherit; font-size: 13px; font-weight: 800; cursor: pointer; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease; display: inline-flex; align-items: center; gap: 7px; }
    .rev-mode-tab:hover { color: var(--fg); background: var(--surface-3); }
    .rev-mode-tab.active { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; }

    .rev-input-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .rev-input { flex: 1; min-width: 210px; padding: 10px 13px; border-radius: 10px; background: var(--surface-2); border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent); color: var(--fg); font-family: inherit; font-size: 14px; font-weight: 600; }
    .rev-input:focus { outline: 3px solid var(--focus-ring); outline-offset: 1px; border-color: var(--accent); }
    .rev-textarea { width: 100%; box-sizing: border-box; min-height: 110px; padding: 10px 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent); color: var(--fg); font-family: 'JetBrains Mono', monospace; font-size: 12px; resize: vertical; }
    .rev-textarea:focus { outline: 3px solid var(--focus-ring); outline-offset: 1px; border-color: var(--accent); }

    .rev-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 10px 16px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent); background: var(--surface); color: var(--fg); font-family: inherit; font-size: 13.5px; font-weight: 800; cursor: pointer; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease; white-space: nowrap; }
    .rev-btn:hover:not(:disabled) { background: var(--surface-2); color: var(--fg); }
    .rev-btn:disabled { opacity: 1; color: var(--fg-muted); background: var(--surface-2); border-color: var(--border); box-shadow: none; cursor: not-allowed; }
    .rev-btn.primary { background: var(--accent-strong); border-color: color-mix(in srgb, var(--accent) 50%, transparent); color: #fff; }
    .rev-btn.primary:hover { filter: brightness(1.08); }
    .rev-btn.emerald { background: var(--good-strong); border-color: color-mix(in srgb, var(--good) 50%, transparent); color: #fff; }
    .rev-btn.emerald:hover { filter: brightness(1.08); }
    .rev-btn.amber { background: var(--warn-strong); border-color: color-mix(in srgb, var(--warn) 60%, black); color: #ffffff; }
    .rev-btn.sm { padding: 6px 11px; font-size: 12px; }

    .rev-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 12px; margin-top: 18px; }
    .rev-kpi { background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 12px; padding: 14px 16px; }
    .rev-kpi-val { font-family: 'JetBrains Mono', monospace; font-size: 26px; font-weight: 900; line-height: 1.1; }
    .rev-kpi-lbl { font-size: 12px; font-weight: 700; color: var(--fg-muted); margin-top: 4px; }

    .rev-cta-banner { margin-top: 18px; background: color-mix(in srgb, var(--accent) 22%, transparent); border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); border-radius: 14px; padding: 18px 20px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px; }

    .rev-section-title { font-size: 18px; font-weight: 900; margin: 24px 0 12px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    .rev-openings-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
    .rev-op-card { background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }

    .rev-wdl-bar { display: flex; height: 20px; border-radius: 7px; overflow: hidden; font-family: 'JetBrains Mono', monospace; font-size: 10.5px; font-weight: 800; border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); }
    .rev-wdl-win { background: var(--good-strong); color: #eef4ec; display: flex; align-items: center; justify-content: center; }
    .rev-wdl-draw { background: #5c6252; color: #fff; display: flex; align-items: center; justify-content: center; }
    .rev-wdl-loss { background: var(--bad-strong); color: #fff; display: flex; align-items: center; justify-content: center; }

    .rev-mistakes-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: 14px; }
    @media (max-width: 600px) { .rev-mistakes-grid { grid-template-columns: 1fr; } }
    .rev-mistake-card { background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 13px; padding: 14px; display: grid; grid-template-columns: 112px 1fr; gap: 14px; align-items: start; }
    .rev-mini-wrap { width: 112px; height: 112px; flex-shrink: 0; }

    .rev-pill { display: inline-flex; align-items: center; gap: 4px; font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 800; padding: 3px 8px; border-radius: 6px; }
    .rev-pill.bad { background: color-mix(in srgb, var(--bad) 18%, transparent); color: var(--bad); border: 1px solid color-mix(in srgb, var(--bad) 35%, transparent); }
    .rev-pill.good { background: color-mix(in srgb, var(--good) 18%, transparent); color: var(--good); border: 1px solid color-mix(in srgb, var(--good) 35%, transparent); }
    .rev-pill.tag { background: color-mix(in srgb, var(--fg) 7%, transparent); color: var(--fg-muted); }
    .rev-progress { width: 100%; height: 8px; border-radius: 999px; background: var(--surface-3); overflow: hidden; margin-top: 10px; }
    .rev-progress-bar { height: 100%; background: var(--accent-strong);  }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 6 realistic club games across Italian, Caro-Kann, London, Sicilian, & Vienna
 * so anyone can test Opening Review offline in 1 click!
 */
const DEMO_GAMES = [
  {
    platform: 'demo',
    white: 'You',
    black: 'TrapHunter_1350',
    whiteRating: 1320,
    blackRating: 1345,
    userColor: 'w',
    outcome: 'loss',
    openingName: 'Italian Game',
    date: 'Today',
    pgn: `[Event "Demo Rapid"]\n[White "You"]\n[Black "TrapHunter_1350"]\n[Opening "Italian Game"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`,
  },
  {
    platform: 'demo',
    white: 'TacticalPawn_1410',
    black: 'You',
    whiteRating: 1410,
    blackRating: 1320,
    userColor: 'b',
    outcome: 'loss',
    openingName: 'Caro-Kann Defense',
    date: 'Today',
    pgn: `[Event "Demo Blitz"]\n[White "TacticalPawn_1410"]\n[Black "You"]\n[Opening "Caro-Kann Defense"]\n[Result "1-0"]\n\n1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nd7 5. Qe2 Ngf6 6. Nd6# 1-0`,
  },
  {
    platform: 'demo',
    white: 'You',
    black: 'SolidKnight_1290',
    whiteRating: 1325,
    blackRating: 1290,
    userColor: 'w',
    outcome: 'win',
    openingName: 'London System',
    date: 'Yesterday',
    pgn: `[Event "Demo Rapid"]\n[White "You"]\n[Black "SolidKnight_1290"]\n[Opening "London System"]\n[Result "1-0"]\n\n1. d4 d5 2. Bf4 Nf6 3. e3 c5 4. c3 Nc6 5. Nd2 e6 6. Bd3 Bd6 7. Bxd6 Qxd6 8. f4 O-O 9. Ngf3 cxd4 10. cxd4 1-0`,
  },
  {
    platform: 'demo',
    white: 'OpenFilePro_1380',
    black: 'You',
    whiteRating: 1380,
    blackRating: 1318,
    userColor: 'b',
    outcome: 'loss',
    openingName: 'Sicilian Defense',
    date: 'Yesterday',
    pgn: `[Event "Demo Blitz"]\n[White "OpenFilePro_1380"]\n[Black "You"]\n[Opening "Sicilian Defense"]\n[Result "1-0"]\n\n1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 e5 5. Nb5 a6 6. Nd6+ Bxd6 7. Qxd6 Qf6 8. Qd1 1-0`,
  },
  {
    platform: 'demo',
    white: 'You',
    black: 'GambitAcceptor_1310',
    whiteRating: 1330,
    blackRating: 1310,
    userColor: 'w',
    outcome: 'win',
    openingName: 'Vienna Gambit',
    date: '2 days ago',
    pgn: `[Event "Demo Rapid"]\n[White "You"]\n[Black "GambitAcceptor_1310"]\n[Opening "Vienna Gambit"]\n[Result "1-0"]\n\n1. e4 e5 2. Nc3 Nf6 3. f4 d5 4. fxe5 Nxe4 5. Nf3 Be7 6. d4 O-O 7. Bd3 f5 8. exf6 Bxf6 9. O-O Nc6 10. Nxe4 dxe4 11. Bxe4 1-0`,
  },
  {
    platform: 'demo',
    white: 'TalAttackFan_1360',
    black: 'You',
    whiteRating: 1360,
    blackRating: 1322,
    userColor: 'b',
    outcome: 'draw',
    openingName: 'Caro-Kann Defense',
    date: '3 days ago',
    pgn: `[Event "Demo Blitz"]\n[White "TalAttackFan_1360"]\n[Black "You"]\n[Opening "Caro-Kann Defense"]\n[Result "1/2-1/2"]\n\n1. e4 c6 2. d4 d5 3. e5 Bf5 4. h4 e6 5. g4 Be4 6. f3 Bg6 7. h5 Bxh5 8. gxh5 1/2-1/2`,
  },
];

/**
 * Build a fast position-key lookup table across all OpenReps courses!
 * Maps `${color}|${posKey}` -> [{ course, line, moveSan, note, pvTail }]
 */
function buildCoursePositionIndex(courses) {
  const index = new Map();
  for (const course of courses) {
    for (const line of course.lines || []) {
      const g = new Chess(line.fen || START_FEN);
      for (let ply = 0; ply < Math.min(14, line.moves.length); ply++) {
        const expectedSan = line.moves[ply];
        const moverColor = g.turn;
        const posKey = g.positionKey();
        if (moverColor === course.color) {
          const k = `${course.color}|${posKey}`;
          if (!index.has(k)) index.set(k, []);
          const arr = index.get(k);
          if (!arr.some((e) => e.moveSan === expectedSan && e.course.id === course.id)) {
            arr.push({
              course,
              line,
              moveSan: expectedSan,
              note: (line.notes && line.notes[ply]) || line.plan || `Recommended in ${course.title} (${line.name}).`,
              pvTail: line.moves.slice(ply, ply + 4),
            });
          }
        }
        if (!g.move(expectedSan)) break;
      }
    }
  }
  return index;
}

/**
 * Detect which opening / OpenReps course a game belongs to from its opening moves.
 */
function detectGameOpening(gameMoves, userColor, explicitName, courses) {
  // Check exact longest prefix match against our courses
  let bestCourse = null;
  let bestMatchLen = 0;

  for (const course of courses) {
    for (const line of course.lines || []) {
      let matched = 0;
      const maxLen = Math.min(gameMoves.length, line.moves.length, 10);
      for (let i = 0; i < maxLen; i++) {
        if (gameMoves[i] === line.moves[i]) matched++;
        else break;
      }
      // Slight preference if course matches user's color
      const bonus = course.color === userColor ? 0.5 : 0;
      if (matched >= 3 && matched + bonus > bestMatchLen) {
        bestMatchLen = matched + bonus;
        bestCourse = course;
      }
    }
  }

  if (bestCourse) {
    return { name: bestCourse.title, course: bestCourse };
  }

  if (explicitName) {
    const clean = explicitName.split(':')[0].trim();
    const byName = courses.find((c) => c.title.toLowerCase().includes(clean.toLowerCase()));
    return { name: clean, course: byName || null };
  }

  // Basic prefix heuristics
  const seq = gameMoves.slice(0, 6).join(' ');
  if (seq.startsWith('e4 e5 Nf3 Nc6 Bc4')) return { name: 'Italian Game', course: courses.find((c) => c.id === 'italian-game') || null };
  if (seq.startsWith('e4 e5 Nf3 Nc6 Bb5')) return { name: 'Ruy Lopez', course: courses.find((c) => c.id === 'ruy-lopez') || null };
  if (seq.startsWith('e4 e5 Nc3')) return { name: 'Vienna Game', course: courses.find((c) => c.id === 'vienna-gambit') || null };
  if (seq.startsWith('e4 c6')) return { name: 'Caro-Kann Defense', course: courses.find((c) => c.id === 'caro-kann') || null };
  if (seq.startsWith('e4 c5')) return { name: 'Sicilian Defense', course: courses.find((c) => c.id === 'sicilian-defense') || null };
  if (seq.startsWith('e4 e6')) return { name: 'French Defense', course: courses.find((c) => c.id === 'french-defense') || null };
  if (seq.startsWith('e4 d5')) return { name: 'Scandinavian Defense', course: courses.find((c) => c.id === 'scandinavian-defense') || null };
  if (seq.startsWith('d4 d5 Nc3 Nf6 Bf4')) return { name: 'Jobava London Attack', course: courses.find((c) => c.id === 'jobava-london') || null };
  if (seq.startsWith('d4 d5 Bf4')) return { name: 'London System', course: courses.find((c) => c.id === 'london-system') || null };
  if (seq.startsWith('d4 Nf6 c4 e6 g3')) return { name: 'Catalan Opening', course: courses.find((c) => c.id === 'catalan-opening') || null };
  if (seq.startsWith('d4 Nf6 c4 e6 Nc3 Bb4')) return { name: 'Nimzo-Indian Defense', course: courses.find((c) => c.id === 'nimzo-indian') || null };
  if (seq.startsWith('d4 d5 c4 c6')) return { name: 'Slav Defense', course: courses.find((c) => c.id === 'slav-defense') || null };
  if (seq.startsWith('d4 d5 c4 e6')) return { name: userColor === 'b' ? "Queen's Gambit Declined" : "Queen's Gambit", course: courses.find((c) => c.id === (userColor === 'b' ? 'queens-gambit-declined' : 'queens-gambit')) || null };
  if (seq.startsWith('d4 d5 c4')) return { name: "Queen's Gambit", course: courses.find((c) => c.id === 'queens-gambit') || null };
  if (seq.startsWith('d4 Nf6 c4 g6')) return { name: "King's Indian Defense", course: courses.find((c) => c.id === 'kings-indian') || null };
  if (seq.startsWith('c4')) return { name: 'English Opening', course: courses.find((c) => c.id === 'english-opening') || null };
  if (seq.startsWith('e4')) return { name: "King's Pawn Opening", course: null };
  if (seq.startsWith('d4')) return { name: "Queen's Pawn Opening", course: null };
  return { name: 'Flank / Irregular Opening', course: null };
}

export function renderOpeningReview(containerEl, _route) {
  ensureStyles();
  let destroyed = false;
  let scanSeq = 0;

  const state = getState();
  const savedGamesSnapshot = listSavedGames();
  let inputMode = savedGamesSnapshot.length ? 'synced' : 'chesscom'; // 'synced' | 'chesscom' | 'lichess' | 'pgn'
  let chessComInput = state.profile.chessComUser || '';
  let lichessInput = state.profile.lichessUser || '';
  let pgnInput = '';
  let pgnColorPref = 'w';
  let fetchLimit = 15;

  let scanning = false;
  let scanStatus = '';
  let scanProgress = 0;
  let report = null; // { sourceLabel, totalGames, wins, draws, losses, openings: [], mistakes: [] }
  let drillColorFilter = 'all'; // 'all' | 'w' | 'b'

  async function analyzeLoadedGames(games, sourceLabel) {
    if (!games.length) {
      showToast('No valid chess games found to scan.', 'error');
      return;
    }

    const mySeq = ++scanSeq;
    scanning = true;
    scanProgress = 4;
    scanStatus = `Indexing ${games.length} games for Stockfish 19 batch scan…`;
    report = null;
    render();

    const courses = getAllCourses();
    const posIndex = buildCoursePositionIndex(courses);

    // Pass 1: parse games, bucket openings, and collect unique early-opening FENs (plies 2..12)
    const openingBuckets = new Map();
    const parsedEntries = [];
    const uniqueFens = [];
    const fenIndexMap = new Map();

    const registerFen = (fen) => {
      if (!fenIndexMap.has(fen)) {
        fenIndexMap.set(fen, uniqueFens.length);
        uniqueFens.push(fen);
      }
      return fenIndexMap.get(fen);
    };

    let wins = 0;
    let draws = 0;
    let losses = 0;

    for (let gi = 0; gi < games.length; gi++) {
      const gMeta = games[gi];
      const parsed = parsePgnGames(gMeta.pgn);
      const lineMoves = parsed[0]?.lines?.[0]?.moves || [];
      if (lineMoves.length < 2) continue;

      if (gMeta.outcome === 'win') wins++;
      else if (gMeta.outcome === 'loss') losses++;
      else draws++;

      const detected = detectGameOpening(lineMoves, gMeta.userColor, gMeta.openingName || parsed[0]?.headers?.Opening, courses);
      const bucketKey = `${detected.name}|${gMeta.userColor}`;
      if (!openingBuckets.has(bucketKey)) {
        openingBuckets.set(bucketKey, {
          name: detected.name,
          color: gMeta.userColor,
          course: detected.course,
          games: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          mistakes: 0,
        });
      }
      const bucket = openingBuckets.get(bucketKey);
      bucket.games++;
      if (gMeta.outcome === 'win') bucket.wins++;
      else if (gMeta.outcome === 'loss') bucket.losses++;
      else bucket.draws++;

      const chess = new Chess();
      const maxPlies = Math.min(12, lineMoves.length);
      const steps = [];
      for (let ply = 0; ply < maxPlies; ply++) {
        const playedSan = lineMoves[ply];
        const moverColor = chess.turn;
        const fenBefore = chess.fen();
        const posKey = chess.positionKey();
        const isUserMove = moverColor === gMeta.userColor;
        const playedObj = chess.move(playedSan);
        if (!playedObj) break;
        const fenAfter = chess.fen();

        let beforeIdx = -1;
        let afterIdx = -1;
        if (isUserMove && ply >= 2) {
          beforeIdx = registerFen(fenBefore);
          afterIdx = registerFen(fenAfter);
        }
        steps.push({ ply, isUserMove, fenBefore, fenAfter, posKey, playedObj, beforeIdx, afterIdx });
      }
      parsedEntries.push({ gi, gMeta, lineMoves, detected, bucket, steps });
    }

    // Pass 2: run deterministic Stockfish 19 batch across all unique opening positions (chunked <= 260)
    const evalResults = new Array(uniqueFens.length);
    const CHUNK = 240;
    const baseOpts = analyzeOptions('review');
    let completed = 0;
    for (let offset = 0; offset < uniqueFens.length; offset += CHUNK) {
      if (destroyed || mySeq !== scanSeq) return;
      const slice = uniqueFens.slice(offset, offset + CHUNK);
      const batch = await analyzeBatchFens(slice, {
        ...baseOpts,
        multiPv: 1,
        cloudNodes: Math.min(90000, baseOpts.cloudNodes || 90000),
        wasmNodes: Math.min(45000, baseOpts.wasmNodes || 45000),
        onPosition(localIdx, res) {
          if (destroyed || mySeq !== scanSeq) return;
          evalResults[offset + localIdx] = res;
          completed++;
          scanProgress = Math.min(96, Math.round(6 + (completed / Math.max(1, uniqueFens.length)) * 90));
          scanStatus = `Stockfish 19 analyzing opening position ${completed} / ${uniqueFens.length}…`;
          updateProgressDom();
        },
      });
      if (destroyed || mySeq !== scanSeq) return;
      for (let k = 0; k < batch.length; k++) {
        if (!evalResults[offset + k]) evalResults[offset + k] = batch[k];
      }
    }

    // Pass 3: classify user moves against both repertoire index and Stockfish 19 evaluations
    const mistakes = [];
    for (const entry of parsedEntries) {
      const { gi, gMeta, lineMoves, detected, bucket, steps } = entry;
      let gameMistakeFound = 0;

      for (const st of steps) {
        if (!st.isUserMove || st.ply < 2 || gameMistakeFound >= 2) continue;
        const beforeRes = evalResults[st.beforeIdx];
        const afterRes = evalResults[st.afterIdx];
        if (!beforeRes || !afterRes) continue;

        const prevEvalCp = beforeRes.evalCp;
        const prevBestLine = beforeRes.lines?.[0] || null;
        const isEngineTop = prevBestLine && (prevBestLine.san === st.playedObj.san || prevBestLine.uci === st.playedObj.uci);
        const cls = classifyMove(prevEvalCp, afterRes.evalCp, gMeta.userColor, !!isEngineTop);

        const repEntries = posIndex.get(`${gMeta.userColor}|${st.posKey}`) || [];
        const relevantRep = detected.course
          ? repEntries.filter((r) => r.course.id === detected.course.id)
          : repEntries;
        const repPool = relevantRep.length ? relevantRep : repEntries;
        const playedInRep = repPool.some((r) => r.moveSan === st.playedObj.san);
        const repSuggestion = repPool[0] || null;

        const isEngineBlunder = ['mistake', 'miss', 'blunder'].includes(cls.key) || cls.cpl >= 85;
        const isRepertoireDeviation = repSuggestion && !playedInRep && (cls.cpl >= 30 || st.ply >= 4);

        if (isEngineBlunder || isRepertoireDeviation) {
          const useRep = repSuggestion && !playedInRep;
          const recSan = useRep ? repSuggestion.moveSan : (prevBestLine?.san || st.playedObj.san);
          if (recSan && recSan !== st.playedObj.san) {
            const recPv = useRep
              ? repSuggestion.pvTail
              : (prevBestLine?.pvSan?.slice(0, 4) || [recSan]);

            const moveNum = Math.floor(st.ply / 2) + 1;
            const moveLabel = gMeta.userColor === 'w' ? `${moveNum}. ${st.playedObj.san}` : `${moveNum}... ${st.playedObj.san}`;
            const recLabel = gMeta.userColor === 'w' ? `${moveNum}. ${recSan}` : `${moveNum}... ${recSan}`;

            mistakes.push({
              id: `m-${gi}-${st.ply}`,
              selected: true,
              gameIndex: gi,
              opponent: gMeta.userColor === 'w' ? gMeta.black : gMeta.white,
              outcome: gMeta.outcome,
              openingName: detected.name,
              course: detected.course,
              userColor: gMeta.userColor,
              ply: st.ply,
              moveNum,
              moveLabel,
              recLabel,
              playedSan: st.playedObj.san,
              recommendedSan: recSan,
              recommendedPv: recPv,
              prefixMoves: lineMoves.slice(0, st.ply),
              fenBefore: st.fenBefore,
              pgn: gMeta.pgn,
              source: useRep ? 'Repertoire' : 'Stockfish 19',
              cpl: cls.cpl,
              classification: cls,
              explanation: useRep
                ? repSuggestion.note
                : `Stockfish 19 prefers ${recLabel} (saves ${(cls.cpl / 100).toFixed(1)} pawns of advantage).`,
            });
            bucket.mistakes++;
            gameMistakeFound++;
          }
        }
      }
    }

    const openings = Array.from(openingBuckets.values()).sort((a, b) => b.games - a.games);

    // Pick smart default filter for custom drill generation
    const wMistakes = mistakes.filter((m) => m.userColor === 'w').length;
    const bMistakes = mistakes.filter((m) => m.userColor === 'b').length;
    drillColorFilter = wMistakes >= bMistakes ? 'w' : 'b';
    if (wMistakes === 0 && bMistakes === 0) drillColorFilter = 'all';

    scanning = false;
    report = {
      sourceLabel,
      totalGames: wins + draws + losses,
      wins,
      draws,
      losses,
      openings,
      mistakes,
    };

    Sound.complete();
    showToast(`Scanned ${report.totalGames} games — found ${mistakes.length} opening fixes!`, 'success');
    render();
  }

  function updateProgressDom() {
    const bar = containerEl.querySelector('#rev-prog-bar');
    const txt = containerEl.querySelector('#rev-prog-txt');
    if (bar) bar.style.width = `${scanProgress}%`;
    if (txt) txt.textContent = scanStatus;
  }

  async function handleChessComScan() {
    const user = chessComInput.trim();
    if (!user) {
      showToast('Enter a Chess.com username first.', 'error');
      return;
    }
    updateProfile({ chessComUser: user });
    scanning = true;
    scanStatus = `Fetching recent Chess.com games for ${user}…`;
    scanProgress = 8;
    render();
    try {
      const games = await fetchChessComGames(user, fetchLimit);
      if (destroyed) return;
      await analyzeLoadedGames(games, `Chess.com · ${user}`);
    } catch (err) {
      scanning = false;
      showToast(err.message || 'Could not fetch Chess.com games.', 'error');
      render();
    }
  }

  async function handleLichessScan() {
    const user = lichessInput.trim();
    if (!user) {
      showToast('Enter a Lichess username first.', 'error');
      return;
    }
    updateProfile({ lichessUser: user });
    scanning = true;
    scanStatus = `Fetching recent Lichess games for ${user}…`;
    scanProgress = 8;
    render();
    try {
      const games = await fetchLichessGames(user, fetchLimit);
      if (destroyed) return;
      await analyzeLoadedGames(games, `Lichess · ${user}`);
    } catch (err) {
      scanning = false;
      showToast(err.message || 'Could not fetch Lichess games.', 'error');
      render();
    }
  }

  async function handlePgnScan() {
    const raw = pgnInput.trim();
    if (!raw) {
      showToast('Paste one or more PGNs, or click "Try Instant Demo Report".', 'info');
      return;
    }
    const parsed = parsePgnGames(raw);
    if (!parsed.length) {
      showToast('Could not parse any games from the pasted PGN.', 'error');
      return;
    }
    const games = parsed.map((pg, idx) => {
      const res = pg.headers.Result || '*';
      const userColor = pgnColorPref;
      let outcome = 'draw';
      if ((res === '1-0' && userColor === 'w') || (res === '0-1' && userColor === 'b')) outcome = 'win';
      else if ((res === '0-1' && userColor === 'w') || (res === '1-0' && userColor === 'b')) outcome = 'loss';

      const line = pg.lines[0];
      const g = new Chess();
      (line?.moves || []).forEach((s) => g.move(s));

      return {
        platform: 'pgn',
        white: pg.headers.White || 'White',
        black: pg.headers.Black || 'Black',
        userColor,
        outcome,
        openingName: pg.headers.Opening || pg.headers.Event || '',
        date: pg.headers.Date || `Game ${idx + 1}`,
        pgn: g.pgn(pg.headers),
      };
    });
    await analyzeLoadedGames(games, `Pasted PGN (${games.length} games)`);
  }

  async function handleSyncedGamesScan() {
    const saved = listSavedGames().filter((g) => g.pgn && g.pgn.trim());
    if (!saved.length) {
      showToast('No synced games yet — sync games in Game Analysis or use Chess.com / Lichess tabs.', 'info');
      return;
    }
    const slice = saved.slice(0, fetchLimit).map((g) => ({
      platform: g.source || 'synced',
      white: g.white || 'White',
      black: g.black || 'Black',
      userColor: g.userColor === 'b' ? 'b' : 'w',
      outcome: g.outcome || 'draw',
      openingName: g.opening || '',
      date: g.dateTs ? new Date(g.dateTs).toLocaleDateString() : '',
      pgn: g.pgn,
    }));
    await analyzeLoadedGames(slice, `Synced Games (${slice.length} recent)`);
  }

  function generateCustomDrillCourse() {
    if (!report) return;
    const selectedMistakes = report.mistakes.filter((m) => m.selected);
    if (!selectedMistakes.length) {
      showToast('Select at least one detected mistake to build your drill course.', 'info');
      return;
    }

    // Choose target color (a trainable course trains one side)
    const wList = selectedMistakes.filter((m) => m.userColor === 'w');
    const bList = selectedMistakes.filter((m) => m.userColor === 'b');
    let targetColor = drillColorFilter === 'w' || drillColorFilter === 'b' ? drillColorFilter : (wList.length >= bList.length ? 'w' : 'b');
    let chosen = targetColor === 'w' ? wList : bList;
    if (!chosen.length) {
      targetColor = wList.length ? 'w' : 'b';
      chosen = targetColor === 'w' ? wList : bList;
    }

    const lines = chosen.map((m, idx) => {
      const g = new Chess();
      const validMoves = [];
      for (const s of [...m.prefixMoves, ...(m.recommendedPv || [m.recommendedSan])]) {
        const mv = g.move(s);
        if (!mv) break;
        validMoves.push(mv.san);
      }
      const notes = {};
      notes[m.ply] = `You played ${m.moveLabel} vs ${m.opponent}. Play ${m.recLabel} instead! ${m.explanation}`;

      return {
        id: `or-fix-${Date.now()}-${idx}`,
        name: `${m.openingName}: Fix ${m.moveLabel} → ${m.recLabel}`,
        tier: 'essentials',
        moves: validMoves,
        notes,
        plan: m.explanation,
      };
    }).filter((l) => l.moves.length > 0);

    if (!lines.length) {
      showToast('Could not build valid drill lines from selected mistakes.', 'error');
      return;
    }

    const id = `opening-review-${targetColor}-${Date.now()}`;
    const sideLabel = targetColor === 'w' ? 'White' : 'Black';
    const course = {
      id,
      slug: id,
      title: `My ${sideLabel} Opening Fixes`,
      color: targetColor,
      author: report.sourceLabel,
      badge: 'Custom',
      style: 'Opening Review · Mistake Drills',
      level: 'Personalized',
      isCustom: true,
      sharedPrefix: [],
      previewMoves: lines[0].moves.slice(0, 8),
      description: `Personalized spaced-repetition drill course built from ${lines.length} opening mistakes detected in ${report.sourceLabel}.`,
      middlegamePlans: [
        'Eliminate recurring early opening blunders and repertoire deviations permanently with FSRS-5 active recall.',
      ],
      lines,
    };

    saveCustomCourse(course);
    showToast(`Created "${course.title}" (${lines.length} lines) — ready to train!`, 'success');
    navigate(`/opening/${course.slug}`);
  }

  function renderReportHtml() {
    if (!report) return '';
    const settings = getSettings();
    const winPct = report.totalGames > 0 ? Math.round((report.wins / report.totalGames) * 100) : 0;
    const wMistakes = report.mistakes.filter((m) => m.userColor === 'w').length;
    const bMistakes = report.mistakes.filter((m) => m.userColor === 'b').length;

    const visibleMistakes =
      drillColorFilter === 'all'
        ? report.mistakes
        : report.mistakes.filter((m) => m.userColor === drillColorFilter);

    return `
      <!-- KPI Strip -->
      <div class="rev-kpi-grid">
        <div class="rev-kpi">
          <div class="rev-kpi-val">${report.totalGames}</div>
          <div class="rev-kpi-lbl">Games Scanned (${escapeHtml(report.sourceLabel)})</div>
        </div>
        <div class="rev-kpi">
          <div class="rev-kpi-val" style="color:var(--good);">${winPct}%</div>
          <div class="rev-kpi-lbl">Win Rate (${report.wins}W · ${report.draws}D · ${report.losses}L)</div>
        </div>
        <div class="rev-kpi">
          <div class="rev-kpi-val" style="color:var(--accent);">${report.openings.length}</div>
          <div class="rev-kpi-lbl">Distinct Openings Played</div>
        </div>
        <div class="rev-kpi">
          <div class="rev-kpi-val" style="color:var(--warn);">${report.mistakes.length}</div>
          <div class="rev-kpi-lbl">Early Deviations & Mistakes (Plies 1–12)</div>
        </div>
      </div>

      <!-- Hero CTA Banner -->
      <div class="rev-cta-banner">
        <div>
          <div style="font-size:17px;font-weight:900;color:var(--accent);">Turn Your Opening Leaks Into Permanent Muscle Memory</div>
          <div style="font-size:13px;color:var(--fg-muted);margin-top:3px;">
            Package detected mistakes into a custom FSRS spaced-repetition course and drill them right on the board.
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${
            wMistakes > 0 && bMistakes > 0
              ? `<select id="rev-drill-color" class="rev-input" style="min-width:140px;flex:0;padding:8px 10px;font-size:12.5px;">
                   <option value="w" ${drillColorFilter === 'w' ? 'selected' : ''}>White Fixes (${wMistakes})</option>
                   <option value="b" ${drillColorFilter === 'b' ? 'selected' : ''}>Black Fixes (${bMistakes})</option>
                 </select>`
              : ''
          }
          <button class="rev-btn emerald" id="rev-btn-generate" ${report.mistakes.length ? '' : 'disabled'}>
             Generate Custom Drill Course from My Mistakes
          </button>
        </div>
      </div>

      <!-- Opening Performance Breakdown -->
      <div class="rev-section-title">
        <span> Opening Performance Breakdown</span>
        <span style="font-size:12.5px;font-weight:600;color:var(--fg-muted);">OpeningTree-style Win / Draw / Loss analysis</span>
      </div>
      <div class="rev-openings-grid">
        ${report.openings
          .map((op) => {
            const wP = Math.round((op.wins / op.games) * 100);
            const dP = Math.round((op.draws / op.games) * 100);
            const lP = Math.max(0, 100 - wP - dP);
            return `
              <div class="rev-op-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div>
                    <div style="font-size:15px;font-weight:900;">${escapeHtml(op.name)}</div>
                    <div style="font-size:12px;color:var(--fg-muted);margin-top:2px;">
                      ${op.color === 'w' ? ' As White' : ' As Black'} · ${op.games} ${op.games === 1 ? 'game' : 'games'} · ${op.mistakes} ${op.mistakes === 1 ? 'fix' : 'fixes'}
                    </div>
                  </div>
                  <div style="font-family:'JetBrains Mono',monospace;font-size:18px;font-weight:900;color:${wP >= 50 ? 'var(--good)' : 'var(--bad)'};">${wP}%</div>
                </div>
                <div class="rev-wdl-bar" title="${op.wins}W / ${op.draws}D / ${op.losses}L">
                  <div class="rev-wdl-win" style="width:${wP}%;">${wP >= 15 ? `${wP}%` : ''}</div>
                  <div class="rev-wdl-draw" style="width:${dP}%;">${dP >= 15 ? `${dP}%` : ''}</div>
                  <div class="rev-wdl-loss" style="width:${lP}%;">${lP >= 15 ? `${lP}%` : ''}</div>
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--fg-muted);">
                  <span>${op.wins}W · ${op.draws}D · ${op.losses}L</span>
                  ${
                    op.course
                      ? `<button class="rev-btn sm" data-open-course="${escapeHtml(op.course.slug)}">Train Course →</button>`
                      : `<span style="color:var(--fg-muted);">Custom repertoire</span>`
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <!-- Detected Deviations & Early Mistakes -->
      <div class="rev-section-title">
        <span> Detected Deviations & Early Mistakes (${visibleMistakes.length})</span>
        <div style="display:flex;gap:6px;">
          <button class="rev-btn sm ${drillColorFilter === 'all' ? 'primary' : ''}" data-filter-color="all">All (${report.mistakes.length})</button>
          <button class="rev-btn sm ${drillColorFilter === 'w' ? 'primary' : ''}" data-filter-color="w"> White (${wMistakes})</button>
          <button class="rev-btn sm ${drillColorFilter === 'b' ? 'primary' : ''}" data-filter-color="b"> Black (${bMistakes})</button>
        </div>
      </div>

      ${
        visibleMistakes.length
          ? `<div class="rev-mistakes-grid">
              ${visibleMistakes
                .map(
                  (m) => `
                <div class="rev-mistake-card">
                  <div class="rev-mini-wrap">
                    ${renderMiniBoardHtml(m.fenBefore, m.userColor, settings.boardTheme || 'default', settings.pieceSet || 'lichess')}
                  </div>
                  <div style="display:flex;flex-direction:column;gap:7px;min-width:0;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                      <span style="font-size:13.5px;font-weight:900;">${escapeHtml(m.openingName)}</span>
                      <span class="rev-pill tag">${m.source === 'Repertoire' ? ' Repertoire' : ' Engine'}</span>
                    </div>
                    <div style="font-size:12px;color:var(--fg-muted);">
                      vs <strong>${escapeHtml(m.opponent)}</strong> (${m.userColor === 'w' ? 'White' : 'Black'} · ${escapeHtml(m.outcome)})
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span class="rev-pill bad">Played ${escapeHtml(m.moveLabel)} ${escapeHtml(m.classification.symbol)}</span>
                      <span style="color:var(--fg-muted);">→</span>
                      <span class="rev-pill good">Play ${escapeHtml(m.recLabel)}</span>
                    </div>
                    <div style="font-size:12px;color:var(--fg-muted);line-height:1.45;">${escapeHtml(m.explanation)}</div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;flex-wrap:wrap;">
                      <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--fg-muted);cursor:pointer;">
                        <input type="checkbox" data-toggle-mistake="${escapeHtml(m.id)}" ${m.selected ? 'checked' : ''} style="accent-color:var(--good);" />
                        Include in Drill
                      </label>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button class="rev-btn sm" data-spar-mistake="${escapeHtml(m.id)}">Spar vs Bot</button>
                        <button class="rev-btn sm" data-analyze-mistake="${escapeHtml(m.id)}">Analyze</button>
                      </div>
                    </div>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>`
          : `<div class="rev-card" style="text-align:center;color:var(--good);font-weight:700;">No mistakes found for this filter! Clean opening play.</div>`
      }
    `;
  }

  function render() {
    const syncedCount = listSavedGames().filter((g) => g.pgn && g.pgn.trim()).length;
    containerEl.innerHTML = `
      <div class="rev-page">
        <div class="cr-card-kicker">Opening Analysis &middot; Stockfish 19 Batch</div>
        <div class="rev-hero">
          <div>
            <h1 style="margin:0;font-size:24px;font-weight:900;letter-spacing:-0.02em;">Check my games</h1>
            <p style="margin:4px 0 0;font-size:13.5px;color:var(--fg-muted);">
              Stockfish 19 scans your opening moves against all 20 Cavalier repertoires and turns leaks into FSRS drills.
            </p>
          </div>
          <button class="rev-btn amber" id="rev-btn-demo" ${scanning ? 'disabled' : ''}>
            Try with sample games
          </button>
        </div>

        <!-- Top Connection Card -->
        <div class="rev-card">
          <div class="rev-mode-tabs">
            ${syncedCount > 0 ? `<button class="rev-mode-tab ${inputMode === 'synced' ? 'active' : ''}" data-mode="synced">My Synced Games (${syncedCount})</button>` : ''}
            <button class="rev-mode-tab ${inputMode === 'chesscom' ? 'active' : ''}" data-mode="chesscom">My Chess.com games</button>
            <button class="rev-mode-tab ${inputMode === 'lichess' ? 'active' : ''}" data-mode="lichess">My Lichess games</button>
            <button class="rev-mode-tab ${inputMode === 'pgn' ? 'active' : ''}" data-mode="pgn">Paste my games</button>
          </div>

          ${
            inputMode === 'synced' && syncedCount > 0
              ? `<div class="rev-input-row">
                   <div style="flex:1;min-width:200px;font-size:13.5px;color:var(--fg-muted);font-weight:600;">
                     Scan your <strong style="color:var(--fg);">${syncedCount}</strong> games already synced in Game Analysis with 1 click.
                   </div>
                   <select class="rev-input" id="rev-limit-sel" style="flex:0 0 auto;min-width:148px;white-space:nowrap;">
                     ${[10, 15, 25].map((n) => `<option value="${n}" ${fetchLimit === n ? 'selected' : ''}>Last ${Math.min(n, syncedCount)} games</option>`).join('')}
                   </select>
                   <button class="rev-btn primary" id="rev-synced-scan" ${scanning ? 'disabled' : ''}>Scan Synced Games</button>
                 </div>`
              : inputMode === 'chesscom'
              ? `<div class="rev-input-row">
                   <input class="rev-input" id="rev-cc-user" aria-label="Chess.com username" placeholder="Chess.com username (e.g. hikaru, gothamchess)…" value="${escapeHtml(chessComInput)}" />
                   <select class="rev-input" id="rev-limit-sel" style="flex:0 0 auto;min-width:148px;white-space:nowrap;">
                     ${[10, 15, 25].map((n) => `<option value="${n}" ${fetchLimit === n ? 'selected' : ''}>Last ${n} games</option>`).join('')}
                   </select>
                   <button class="rev-btn primary" id="rev-cc-scan" ${scanning ? 'disabled' : ''}>Check my games</button>
                 </div>`
              : inputMode === 'lichess'
                ? `<div class="rev-input-row">
                     <input class="rev-input" id="rev-li-user" aria-label="Lichess username" placeholder="Lichess username (e.g. DrNykterstein)…" value="${escapeHtml(lichessInput)}" />
                     <select class="rev-input" id="rev-limit-sel" style="flex:0 0 auto;min-width:148px;white-space:nowrap;">
                       ${[10, 15, 25].map((n) => `<option value="${n}" ${fetchLimit === n ? 'selected' : ''}>Last ${n} games</option>`).join('')}
                     </select>
                     <button class="rev-btn primary" id="rev-li-scan" ${scanning ? 'disabled' : ''}>Check my games</button>
                   </div>`
                : `<div style="display:flex;flex-direction:column;gap:10px;">
                     <textarea class="rev-textarea" id="rev-pgn-input" aria-label="Paste PGN games" placeholder="Paste one or multiple PGN games here…">${escapeHtml(pgnInput)}</textarea>
                     <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
                       <div style="display:flex;align-items:center;gap:8px;">
                         <span style="font-size:12.5px;color:var(--fg-muted);font-weight:700;">Analyze my moves as:</span>
                         <select class="rev-input" id="rev-pgn-color" style="flex:0;min-width:120px;padding:7px 10px;font-size:12.5px;">
                           <option value="w" ${pgnColorPref === 'w' ? 'selected' : ''}> White</option>
                           <option value="b" ${pgnColorPref === 'b' ? 'selected' : ''}> Black</option>
                         </select>
                       </div>
                       <div style="display:flex;gap:8px;flex-wrap:wrap;">
                         <button class="rev-btn" id="rev-pgn-demo" ${scanning ? 'disabled' : ''}> Try Instant Demo Report</button>
                         <button class="rev-btn primary" id="rev-pgn-scan" ${scanning ? 'disabled' : ''}>Analyze PGN Games</button>
                       </div>
                     </div>
                   </div>`
          }

          ${
            scanning
              ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid color-mix(in srgb, var(--fg) 7%, transparent);">
                   <div id="rev-prog-txt" style="font-size:13px;font-weight:700;color:var(--accent);">${escapeHtml(scanStatus)}</div>
                   <div class="rev-progress"><div class="rev-progress-bar" id="rev-prog-bar" style="width:${scanProgress}%;"></div></div>
                 </div>`
              : ''
          }
        </div>

        ${renderReportHtml()}
      </div>
    `;

    // Bind events
    containerEl.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inputMode = btn.dataset.mode;
        render();
      });
    });

    containerEl.querySelector('#rev-btn-demo')?.addEventListener('click', () => {
      analyzeLoadedGames(DEMO_GAMES, 'Instant Demo (6 Club Games)');
    });
    containerEl.querySelector('#rev-pgn-demo')?.addEventListener('click', () => {
      analyzeLoadedGames(DEMO_GAMES, 'Instant Demo (6 Club Games)');
    });

    containerEl.querySelector('#rev-synced-scan')?.addEventListener('click', handleSyncedGamesScan);

    const ccEl = containerEl.querySelector('#rev-cc-user');
    ccEl?.addEventListener('input', (e) => { chessComInput = e.target.value; });
    ccEl?.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleChessComScan(); });
    containerEl.querySelector('#rev-cc-scan')?.addEventListener('click', handleChessComScan);

    const liEl = containerEl.querySelector('#rev-li-user');
    liEl?.addEventListener('input', (e) => { lichessInput = e.target.value; });
    liEl?.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleLichessScan(); });
    containerEl.querySelector('#rev-li-scan')?.addEventListener('click', handleLichessScan);

    containerEl.querySelector('#rev-limit-sel')?.addEventListener('change', (e) => {
      fetchLimit = parseInt(e.target.value, 10) || 15;
    });

    containerEl.querySelector('#rev-pgn-input')?.addEventListener('input', (e) => {
      pgnInput = e.target.value;
    });
    containerEl.querySelector('#rev-pgn-color')?.addEventListener('change', (e) => {
      pgnColorPref = e.target.value;
    });
    containerEl.querySelector('#rev-pgn-scan')?.addEventListener('click', handlePgnScan);

    // Report events
    containerEl.querySelector('#rev-drill-color')?.addEventListener('change', (e) => {
      drillColorFilter = e.target.value;
      render();
    });
    containerEl.querySelector('#rev-btn-generate')?.addEventListener('click', generateCustomDrillCourse);

    containerEl.querySelectorAll('[data-open-course]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/opening/${btn.dataset.openCourse}`));
    });

    containerEl.querySelectorAll('[data-filter-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        drillColorFilter = btn.dataset.filterColor;
        render();
      });
    });

    containerEl.querySelectorAll('[data-toggle-mistake]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const item = report?.mistakes.find((m) => m.id === cb.dataset.toggleMistake);
        if (item) item.selected = cb.checked;
      });
    });

    containerEl.querySelectorAll('[data-spar-mistake]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = report?.mistakes.find((m) => m.id === btn.dataset.sparMistake);
        if (!item) return;
        navigate(`/play?fen=${encodeURIComponent(item.fenBefore)}&color=${item.userColor}&title=${encodeURIComponent(item.openingName)}`);
      });
    });

    containerEl.querySelectorAll('[data-analyze-mistake]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = report?.mistakes.find((m) => m.id === btn.dataset.analyzeMistake);
        if (!item) return;
        navigate(`/analysis?fen=${encodeURIComponent(item.fenBefore)}`);
      });
    });
  }

  render();

  return () => {
    destroyed = true;
    scanSeq++;
  };
}
