/**
 * OpenReps Opening Trainer & Cross-Course Global FSRS Review View
 *
 * Handles:
 * - #/opening/:slug (?mode=learn|practice|drill|time|puzzles|arena|blindfold, ?line=<id>, ?moves=e4,e5,...)
 * - #/review (route.globalReview === true — Cross-Course Global FSRS-5 Review Queue)
 *
 * 7 Complete Training Modes:
 *   1. Learn      — Guided discovery, skip shared start, SAN chips, middlegame plans, streak & confetti
 *   2. Practice   — FSRS-5 spaced repetition, memory strength/stability, 4 rating buttons w/ predicted intervals
 *   3. Drill      — Sudden-death shuffled streak with personal best tracking
 *   4. Time Trial — 60s countdown blitz (+4s clean line, -3s mistake, live combo multiplier)
 *   5. Puzzles    — Opening-specific blunder refutations with blunder badge & multi-move auto-replies
 *   6. Arena      — Live Lichess DB frequency-weighted sparring -> PeSTO engine bot -> Elo grading
 *   7. Blindfold  — Pieces hidden for board visualization with Peek (2s) button & Spacebar shortcut
 */

import { Chess, START_FEN, idxToSq } from '../core/chess.js?v=20261229-landing2';
import {
  Rating,
  CardState,
  createCard,
  reviewCard,
  getRetrievability,
  isCardDue,
  formatInterval,
  ratingFromAttempt,
} from '../core/fsrs.js?v=20261229-landing2';
import {
  getSettings,
  updateSettings,
  getCourseProgress,
  setCourseDepth,
  markLineDiscovered,
  recordPracticeReview,
  recordDrillScore,
  recordTimeTrialScore,
  recordPuzzleSolved,
  recordArenaResult,
  resetCourseProgress,
  toggleLinePaused,
  toggleLinePriority,
  getCourseStats,
  getActiveStreak,
} from '../core/storage.js?v=20261229-landing2';
import { Sound } from '../core/sound.js?v=20261229-landing2';
import { fireStarConfetti } from '../core/confetti.js?v=20261229-landing2';
import { navigate } from '../core/router.js?v=20261229-landing2';
import { fetchOpeningExplorer } from '../core/lichess-api.js?v=20261229-landing2';
import { formatEval, evalToWhitePercent } from '../engine/chess-engine.js?v=20261229-landing2';
import { analyzeFen, chooseBotMove } from '../engine/engine-client.js?v=20261229-landing2';
import { analyzeOptions } from '../core/engine-presets.js?v=20261229-landing2';
import {
  getAllCourses,
  getCourseBySlug,
  getLinesForDepth,
  getDepthCounts,
  getSharedPrefixLength,
} from '../data/courses.js?v=20261229-landing2';
import { getPuzzlesForCourse } from '../data/puzzles.js?v=20261229-landing2';
import { getMiniPieceIcon } from '../data/pieces.js?v=20261229-landing2';
import { Chessboard } from '../components/chessboard.js?v=20261229-landing2';
import { showToast, openSettingsModal, openDepthModal } from '../components/modals.js?v=20261229-landing2';

const MODES = [
  { id: 'learn', icon: '', label: 'Learn', short: 'Learn', desc: 'We show you each move' },
  { id: 'practice', icon: '', label: 'Review', short: 'Review', desc: 'Practice moves you may forget' },
  { id: 'drill', icon: '', label: 'Quick test', short: 'Quick test', desc: 'Random moves. One mistake ends it' },
  { id: 'time', icon: '', label: 'Beat the clock', short: 'Beat the clock', desc: 'Play fast against the timer' },
  { id: 'puzzles', icon: '', label: 'Puzzles', short: 'Puzzles', desc: 'Find the clever move' },
  { id: 'arena', icon: '', label: 'Play a game', short: 'Play a game', desc: 'Play against the computer' },
  { id: 'blindfold', icon: '', label: 'No pieces', short: 'No pieces', desc: 'Remember where pieces are' },
];

const VALID_MODE_IDS = new Set(MODES.map((m) => m.id));

const MASCOT_SVG = `
<svg viewBox="0 0 64 64" fill="none" class="tr-mascot-svg" aria-hidden="true">
  <rect width="64" height="64" rx="16" fill="#f4efe3"/>
  <path d="M22 17L26 9L32 14L38 9L42 17H22Z" fill="#96690f" stroke="#96690f" stroke-width="1.5" stroke-linejoin="round"/>
  <circle cx="26" cy="8.5" r="1.8" fill="#7a5410"/>
  <circle cx="32" cy="11.5" r="1.8" fill="#7a5410"/>
  <circle cx="38" cy="8.5" r="1.8" fill="#7a5410"/>
  <circle cx="32" cy="24" r="7.5" fill="#1a1d16"/>
  <path d="M25.5 32.5C25.5 31 27 30 32 30C37 30 38.5 31 38.5 32.5L36.5 35H27.5L25.5 32.5Z" fill="#2c3026"/>
  <path d="M27.5 35H36.5L40.5 47H23.5L27.5 35Z" fill="#1a1d16"/>
  <rect x="19" y="47" width="26" height="6" rx="3" fill="#1a1d16"/>
</svg>`;

const DEPTH_LABELS = {
  essentials: 'Start small',
  advanced: 'Learn more',
  full: 'Learn everything',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeSan(san) {
  if (!san) return '';
  return String(san)
    .trim()
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O')
    .replace(/[+#!?]+$/g, '');
}

/**
 * Extract target square for a SAN/coordinate token so hovering/clicking chips highlights the board.
 */
function targetSquareFromToken(token, defaultColor = 'w') {
  const clean = token.trim();
  const isBlackNotation = /^\d*\.{3}/.test(clean);
  const isWhiteNotation = /^\d+\.(?!\.)/.test(clean);
  const color = isBlackNotation ? 'b' : isWhiteNotation ? 'w' : defaultColor;

  if (/O-O-O|0-0-0/.test(clean)) return color === 'w' ? 'c1' : 'c8';
  if (/O-O|0-0/.test(clean)) return color === 'w' ? 'g1' : 'g8';

  const matches = clean.match(/[a-h][1-8]/g);
  if (matches && matches.length) return matches[matches.length - 1];
  return null;
}

/**
 * Convert raw coach text into safe HTML with interactive clickable chess SAN & square chips.
 */
function formatCoachTextWithSanChips(text, defaultColor = 'w') {
  if (!text) return '';
  const escaped = escapeHtml(text);
  // Matches:
  // - Optional move number prefix like "5...", "4.", "..."
  // - Castling O-O-O / O-O
  // - Piece SAN like Nf3, Bxe6+, Nbxd2, Qh5+, Rxd8#
  // - Pawn capture like exd5, cxd4, hxg4
  // - Pawn move / target square like e4, d5, f7, e8=Q+
  const tokenRegex =
    /(^|[\s([{"'–—-])((?:[1-9]\d*\.{1,3}|\.{3})?(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)[+#!?]*)(?=$|[\s.,;:!?)\]}"'–—-])/g;

  return escaped.replace(tokenRegex, (full, prefix, token) => {
    const sq = targetSquareFromToken(token, defaultColor);
    if (!sq) return full;
    const rawSan = token.replace(/^(?:[1-9]\d*\.{1,3}|\.{3})/, '');
    return `${prefix}<button type="button" class="tr-san-chip" data-san="${escapeHtml(rawSan)}" data-sq="${sq}" title="Click or hover to highlight ${sq}">${token}</button>`;
  });
}

function playMoveSound(moveRes, chess) {
  if (!moveRes) return;
  if (chess.inCheck()) {
    Sound.check();
  } else if (moveRes.flags === 'k' || moveRes.flags === 'q') {
    Sound.castle();
  } else if (moveRes.captured) {
    Sound.capture();
  } else {
    Sound.move();
  }
}

function ratingBracketFromElo(elo) {
  if (elo < 900) return '800';
  if (elo < 1100) return '1000';
  if (elo < 1300) return '1200';
  if (elo < 1500) return '1400';
  if (elo < 1700) return '1600';
  if (elo < 1900) return '1800';
  if (elo < 2100) return '2000';
  return '2200';
}

function buildProgressRingSvg(pct, size = 24) {
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="tr-ring-svg" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--border)" stroke-width="2.6"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${clamped >= 100 ? 'var(--good)' : 'var(--accent)'}" stroke-width="2.6"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        stroke-linecap="round" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>`;
}

function ensureTrainerStyles() {
  if (document.getElementById('openreps-trainer-styles')) return;
  const style = document.createElement('style');
  style.id = 'openreps-trainer-styles';
  style.textContent = `
    :focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
/* ===== Main Two-Column Responsive Stage ===== */
.tr-view {
  max-width: 1260px;
  margin: 0 auto;
  padding: 18px 20px 40px;
  font-family: var(--font-sans, 'Inter', system-ui, sans-serif);
  color: var(--fg);
}
body.zen-mode .tr-view {
  max-width: 1140px;
  padding-top: 12px;
}
body.zen-mode .tr-zen-hide {
  display: none !important;
}
.tr-layout {
  display: grid;
  grid-template-columns: minmax(0, auto) minmax(340px, 440px);
  gap: 24px;
  align-items: start;
  justify-content: center;
}
@media (max-width: 980px) {
  .tr-layout {
    grid-template-columns: 1fr;
    gap: 16px;
  }
}

/* ===== Left Column: Material Rows + (Eval Bar | Board) ===== */
.tr-board-col {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: stretch;
  width: min(calc(var(--board-max, 560px) + 38px), calc(100vw - 32px));
  margin: 0 auto;
}
.tr-board-mid {
  display: flex;
  align-items: stretch;
  gap: 10px;
  width: 100%;
}
.tr-board-frame {
  position: relative;
  flex: 1;
  min-width: 0;
  max-width: min(var(--board-max, 560px), calc(100vh - 205px));
}
.tr-board-mount {
  width: 100%;
}

/* Eval Bar (flush with 8x8 chessboard top & bottom) */
.tr-eval-bar {
  width: 26px;
  flex-shrink: 0;
  border-radius: 8px;
  overflow: hidden;
  background: var(--eval-black);
  border: 1.5px solid var(--line-strong);
  position: relative;
  display: flex;
  flex-direction: column;
  user-select: none;
  box-shadow: none;
}
.tr-eval-bar.is-hidden {
  display: none;
}
.tr-eval-white {
  position: absolute;
  left: 0;
  right: 0;
  background: #fbf8f0;
  transition: height 180ms ease;
}
.tr-eval-bar[data-orient="w"] .tr-eval-white {
  bottom: 0;
}
.tr-eval-bar[data-orient="b"] .tr-eval-white {
  top: 0;
}
.tr-eval-score {
  position: absolute;
  left: 0;
  right: 0;
  text-align: center;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10.5px;
  font-weight: 900;
  background: #fbf8f0;
  color: #1a1d16;
  line-height: 1;
  padding: 4px 1px;
  z-index: 2;
  letter-spacing: -0.04em;
  pointer-events: none;
}
.tr-eval-score:empty {
  display: none;
}
.tr-eval-score.pos-top {
  top: 0;
  border-bottom: 1.5px solid #1a1d16;
}
.tr-eval-score.pos-bottom {
  bottom: 0;
  border-top: 1.5px solid #1a1d16;
}

/* Mobile Quickbar: keeps Back/Next, Hint, Flip, and Time Trial clock above the fold */
.tr-mobile-quickbar {
  display: none;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 10px;
  background: var(--surface, #fbf8f0);
  border: 1.5px solid var(--ink, #1a1d16);
}
@media (max-width: 980px) {
  .tr-mobile-quickbar {
    display: flex;
  }
}
.tr-mq-btn {
  flex: 1 1 0;
  min-height: 44px;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1.5px solid var(--border-strong, #b9ad8e);
  background: var(--paper-raised, #fbf8f0);
  color: var(--ink, #1a1d16);
  font-size: 12.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  white-space: nowrap;
}
.tr-mq-btn:hover {
  background: var(--paper-sunk, #efe8d8);
}
.tr-mq-clock {
  display: none;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 15px;
  font-weight: 900;
  padding: 6px 10px;
  border-radius: 7px;
  background: var(--paper-sunk, #efe8d8);
  border: 1.5px solid var(--ink, #1a1d16);
  color: var(--ink, #1a1d16);
  white-space: nowrap;
}
.tr-mq-clock.is-visible { display: inline-flex; align-items: center; }
.tr-mq-clock.warn { background: var(--amber-bg, #f0e4c4); color: var(--amber-deep, #6b470d); }
.tr-mq-clock.danger { background: var(--rose-bg, #f2ddd8); color: var(--rose-dark, #7c241d); }

/* Captured Material Rows */
.tr-player-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 34px;
  padding: 5px 10px;
  gap: 8px;
  border-radius: var(--radius-sm, 10px);
  background: color-mix(in srgb, var(--surface) 68%, transparent);
  border: 1px solid var(--border-subtle);
}
.tr-player-id {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 800;
  color: var(--fg-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tr-color-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1.5px solid rgba(26, 29, 22, 0.35);
}
.tr-color-dot.w { background: #fbf8f0; border: 1.5px solid #1a1d16; }
.tr-color-dot.b { background: #1a1d16; border: 1.5px solid #1a1d16; }
.tr-material-strip {
  display: flex;
  align-items: center;
  gap: 1px;
  min-height: 20px;
}
.tr-material-strip .mini-piece-icon {
  width: 17px;
  height: 17px;
  margin-left: -4px;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.55));
}
.tr-material-strip .mini-piece-icon:first-child {
  margin-left: 0;
}
.tr-mat-adv {
  margin-left: 6px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 11px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--good) 15%, transparent);
  color: var(--good);
  border: 1px solid color-mix(in srgb, var(--good) 36%, transparent);
}

@keyframes tr-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(4px); }
}
.tr-board-frame.is-shaking {
  animation: tr-shake 320ms ease;
}

/* ===== Right Panel ===== */
.tr-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg, 18px);
  padding: 15px;
  box-shadow: var(--shadow-md), var(--rim-soft);
  min-width: 0;
}

/* Header Bar */
.tr-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  position: relative;
}
.tr-mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  background: color-mix(in srgb, var(--accent) 16%, transparent);
  color: var(--accent);
  border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  cursor: pointer;
  transition: background 150ms, transform 120ms;
  white-space: nowrap;
}
.tr-mode-pill:hover {
  background: color-mix(in srgb, var(--accent) 25%, transparent);
}
.tr-mode-pill[data-mode="practice"] { background: color-mix(in srgb, var(--good) 14%, transparent); color: var(--good); border-color: color-mix(in srgb, var(--good) 32%, transparent); }
.tr-mode-pill[data-mode="drill"] { background: color-mix(in srgb, var(--warn) 16%, transparent); color: var(--warn); border-color: color-mix(in srgb, var(--warn) 35%, transparent); }
.tr-mode-pill[data-mode="time"] { background: color-mix(in srgb, var(--warn) 16%, transparent); color: var(--warn); border-color: color-mix(in srgb, var(--warn) 35%, transparent); }
.tr-mode-pill[data-mode="puzzles"] { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); border-color: color-mix(in srgb, var(--accent) 35%, transparent); }
.tr-mode-pill[data-mode="arena"] { background: color-mix(in srgb, var(--bad) 16%, transparent); color: var(--bad); border-color: color-mix(in srgb, var(--bad) 35%, transparent); }
.tr-mode-pill[data-mode="blindfold"] { background: var(--accent-soft); color: var(--accent); border-color: color-mix(in srgb, var(--accent) 38%, transparent); }

.tr-dropdown-wrap {
  position: relative;
}
.tr-course-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 210px;
  padding: 5px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--fg) 5%, transparent);
  border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
  color: var(--fg);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: background 150ms, border-color 150ms;
}
.tr-course-btn:hover {
  background: color-mix(in srgb, var(--fg) 9%, transparent);
  border-color: color-mix(in srgb, var(--fg) 18%, transparent);
}
.tr-course-btn-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tr-line-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--fg) 5%, transparent);
  border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
  color: var(--fg);
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 150ms;
}
.tr-line-btn:hover {
  background: color-mix(in srgb, var(--fg) 10%, transparent);
}

/* Popovers (Course Switcher, Line Picker, Mode Menu) */
.tr-popover {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 60;
  width: min(360px, calc(100vw - 40px));
  max-height: 410px;
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid color-mix(in srgb, var(--fg) 14%, transparent);
  border-radius: 14px;
  box-shadow: 0 22px 50px rgba(0, 0, 0, 0.65);
  overflow: hidden;
}
.tr-popover.align-right {
  left: auto;
  right: 0;
}
.tr-popover.pos-up {
  top: auto;
  bottom: calc(100% + 6px);
}
.tr-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
  background: color-mix(in srgb, var(--fg) 2%, transparent);
  font-size: 12px;
  font-weight: 800;
  color: var(--fg-muted);
}
.tr-popover-list {
  overflow-y: auto;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.tr-pop-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--fg);
  text-align: left;
  cursor: pointer;
  transition: background 120ms, border-color 120ms;
}
.tr-pop-item:hover {
  background: color-mix(in srgb, var(--fg) 6%, transparent);
}
.tr-pop-item.is-active {
  background: color-mix(in srgb, var(--accent) 15%, transparent);
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
}
.tr-pop-item.is-paused {
  color: var(--fg-muted);
}
.tr-pop-meta {
  flex: 1;
  min-width: 0;
}
.tr-pop-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tr-pop-sub {
  font-size: 11px;
  color: var(--fg-muted);
  margin-top: 1px;
}
.tr-pop-pgn {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10.5px;
  color: var(--fg-muted);
  margin-top: 4px;
  line-height: 1.35;
  white-space: normal;
  word-break: break-word;
}
.tr-status-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}
.tr-status-dot.new { background: var(--fg-muted); }
.tr-status-dot.learning { background: var(--warn-strong); }
.tr-status-dot.due { background: var(--accent-strong); box-shadow: none; }
.tr-status-dot.mastered { background: var(--good-strong); }
.tr-ret-pill {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--fg) 6%, transparent);
  color: var(--fg-muted);
  flex-shrink: 0;
}
.tr-ret-pill.good { color: var(--good); background: color-mix(in srgb, var(--good) 12%, transparent); }
.tr-ret-pill.warn { color: var(--warn); background: color-mix(in srgb, var(--warn) 14%, transparent); }
.tr-ret-pill.due { color: var(--accent); background: color-mix(in srgb, var(--accent) 18%, transparent); }
.tr-icon-mini-btn {
  width: 36px;
  height: 36px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--fg-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-size: 13px;
  flex-shrink: 0;
  transition: background 120ms, color 120ms;
}
.tr-icon-mini-btn:hover {
  background: color-mix(in srgb, var(--fg) 8%, transparent);
  color: var(--fg);
}
.tr-icon-mini-btn.is-on-star {
  color: var(--warn);
  background: color-mix(in srgb, var(--warn) 14%, transparent);
}
.tr-icon-mini-btn.is-on-pause {
  color: var(--warn);
  background: color-mix(in srgb, var(--warn) 14%, transparent);
}
.tr-toggle-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--fg) 6%, transparent);
  border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
  color: var(--fg-muted);
  cursor: pointer;
}
.tr-toggle-pill.is-on {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
  color: #ffffff;
}

/* Line Subtitle Row */
.tr-line-subtitle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 2px;
}
.tr-line-name {
  font-size: 14px;
  font-weight: 800;
  color: var(--fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tr-tier-chip {
  font-size: 12px;
  font-weight: 800;
  min-height: 40px;
  padding: 6px 12px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--fg) 6%, transparent);
  color: var(--fg);
  border: 1.5px solid var(--border);
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.tr-tier-chip:hover {
  color: var(--fg);
  border-color: color-mix(in srgb, var(--accent) 45%, transparent);
}

/* Mode-Specific Dynamic HUD */
.tr-hud-card {
  background: color-mix(in srgb, var(--fg) 3.5%, transparent);
  border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
  border-radius: 12px;
  padding: 10px 12px;
}
.tr-hud-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

/* Drill HUD */
.tr-drill-streak {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 26px;
  font-weight: 900;
  color: var(--warn);
  text-shadow: 0 0 18px color-mix(in srgb, var(--warn) 45%, transparent);
  line-height: 1;
}
.tr-stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 800;
  padding: 4px 9px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--fg) 6%, transparent);
  color: var(--fg);
}

/* Time Trial HUD */
.tr-time-clock {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 24px;
  font-weight: 800;
  color: var(--fg);
  transition: color 180ms;
}
.tr-time-clock.warn { color: var(--warn); }
.tr-time-clock.danger { color: var(--bad); animation: tr-pulse 600ms infinite alternate; }
@keyframes tr-pulse {
  from { opacity: 1; }
  to { opacity: 0.85; }
}
.tr-time-bar {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--fg) 8%, transparent);
  overflow: hidden;
  margin-top: 8px;
}
.tr-time-bar-fill {
  height: 100%;
  background: var(--good-strong);
  
}
.tr-time-bar-fill.warn { background: var(--warn-strong); }
.tr-time-bar-fill.danger { background: var(--bad-strong); }
.tr-time-delta {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 13px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 6px;
}
.tr-time-delta.plus { color: var(--good); background: color-mix(in srgb, var(--good) 18%, transparent); }
.tr-time-delta.minus { color: var(--bad); background: color-mix(in srgb, var(--bad) 18%, transparent); }

/* FSRS Memory HUD */
.tr-fsrs-bar-wrap {
  flex: 1;
  min-width: 110px;
}
.tr-fsrs-bar {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--fg) 8%, transparent);
  overflow: hidden;
  margin-top: 4px;
}
.tr-fsrs-bar-fill {
  height: 100%;
  background: var(--accent-strong);
  border-radius: 999px;
}

/* Puzzles Strip */
.tr-puzzle-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}
.tr-puz-pill {
  padding: 3px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 800;
  border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
  background: color-mix(in srgb, var(--fg) 4%, transparent);
  color: var(--fg-muted);
  cursor: pointer;
}
.tr-puz-pill.is-active {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
  color: #ffffff;
}
.tr-puz-pill.is-solved {
  color: var(--good);
  border-color: color-mix(in srgb, var(--good) 35%, transparent);
}

/* Blindfold Strip */
.tr-blindfold-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.tr-last-move-big {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 16px;
  font-weight: 800;
  color: var(--fg);
}

/* ===== Coach Speech Bubble ===== */
.tr-coach-card {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.25);
  transition: border-color 200ms, background 200ms;
}
.tr-coach-card[data-mood="correct"] {
  border-color: color-mix(in srgb, var(--good) 45%, transparent);
}
.tr-coach-card[data-mood="wrong"] {
  border-color: color-mix(in srgb, var(--bad) 55%, transparent);
  background: color-mix(in srgb, var(--bad) 12%, transparent);
}
.tr-coach-card[data-mood="complete"] {
  border-color: color-mix(in srgb, var(--warn) 50%, transparent);
  background: color-mix(in srgb, var(--warn) 8%, transparent);
}
.tr-mascot-wrap {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--warn) 35%, transparent);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
}
.tr-mascot-svg {
  width: 100%;
  height: 100%;
  display: block;
}
.tr-coach-body {
  flex: 1;
  min-width: 0;
}
.tr-coach-title {
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--fg-muted);
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.tr-coach-text {
  font-size: var(--coach-font-size, 0.96rem);
  line-height: var(--coach-line-height, 1.58);
  color: var(--fg-soft);
  font-weight: 600;
}
.tr-san-chip {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  margin: 0 1px;
  border-radius: 6px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 0.9em;
  font-weight: 700;
  background: var(--accent-soft);
  color: var(--accent);
  border: 1.5px solid var(--accent);
  cursor: pointer;
  vertical-align: baseline;
  transition: background 120ms, transform 100ms, border-color 120ms;
}
.tr-san-chip:hover {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
  color: #ffffff;
  
}
.tr-coach-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 10px;
}

/* Middlegame Plan Callout */
.tr-plan-box {
  padding: 12px 13px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--good) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--good) 32%, transparent);
}
.tr-plan-title {
  font-size: 11.5px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--good);
  margin-bottom: 4px;
}
.tr-plan-text {
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--fg);
  font-weight: 600;
}

/* Celebratory Streak Banner */
.tr-streak-banner {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 14px;
  border-radius: 12px;
  background: var(--warn-bg);
  border: 1px solid color-mix(in srgb, var(--warn) 55%, transparent);
  box-shadow: none;
}
.tr-streak-flame {
  font-size: 26px;
  line-height: 1;
}
.tr-streak-title {
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.04em;
  color: var(--warn);
  text-transform: uppercase;
}
.tr-streak-sub {
  font-size: 12.5px;
  color: var(--warn);
  font-weight: 600;
}

/* FSRS 4 Rating Buttons */
.tr-fsrs-ratings {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
}
.tr-rate-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 9px 6px;
  border-radius: 11px;
  border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent);
  background: color-mix(in srgb, var(--fg) 4%, transparent);
  color: var(--fg);
  cursor: pointer;
  transition: transform 120ms, background 150ms, border-color 150ms;
  position: relative;
}
.tr-rate-btn:hover {  }
.tr-rate-btn.is-rec {
  box-shadow: none;
}
.tr-rate-btn[data-rate="1"] { color: var(--bad); border-color: color-mix(in srgb, var(--bad) 38%, transparent); background: color-mix(in srgb, var(--bad) 11%, transparent); }
.tr-rate-btn[data-rate="2"] { color: var(--warn); border-color: color-mix(in srgb, var(--warn) 38%, transparent); background: color-mix(in srgb, var(--warn) 11%, transparent); }
.tr-rate-btn[data-rate="3"] { color: var(--good); border-color: color-mix(in srgb, var(--good) 38%, transparent); background: color-mix(in srgb, var(--good) 12%, transparent); }
.tr-rate-btn[data-rate="4"] { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 38%, transparent); background: color-mix(in srgb, var(--accent) 12%, transparent); }
.tr-rate-label {
  font-size: 12.5px;
  font-weight: 800;
}
.tr-rate-int {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 11px;
}
.tr-rate-rec-tag {
  font-size: 9px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

/* Summary / Result Cards (Drill Over, Time Up, Arena Grade, Global Done) */
.tr-summary-card {
  padding: 14px;
  border-radius: 13px;
  background: color-mix(in srgb, var(--fg) 4%, transparent);
  border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tr-summary-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.tr-metric-box {
  padding: 8px;
  border-radius: 10px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  text-align: center;
}
.tr-metric-val {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 18px;
  font-weight: 800;
  color: var(--fg);
}
.tr-metric-lbl {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--fg-muted);
  margin-top: 2px;
}

/* Collapsible Move Strip / Notation Bar */
.tr-moves-wrap {
  border-radius: 11px;
  background: var(--surface-2);
  border: 1.5px solid var(--border);
  overflow: hidden;
}
.tr-moves-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  font-size: 11.5px;
  font-weight: 800;
  color: var(--fg-muted);
  cursor: pointer;
  user-select: none;
}
.tr-moves-head:hover {
  color: var(--fg);
}
.tr-moves-strip {
  padding: 4px 10px 9px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 12px;
  line-height: 1.7;
  display: flex;
  flex-wrap: wrap;
  gap: 2px 4px;
  max-height: 92px;
  overflow-y: auto;
}
.tr-moves-strip.is-collapsed {
  display: none;
}
.tr-move-num {
  color: var(--fg-muted);
  font-weight: 700;
  font-size: 11px;
  margin-right: 1px;
}
.tr-move-tok {
  padding: 1px 5px;
  border-radius: 5px;
  border: none;
  background: transparent;
  color: var(--fg);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}
.tr-move-tok:hover {
  background: color-mix(in srgb, var(--fg) 9%, transparent);
  color: var(--fg);
}
.tr-move-tok.is-current {
  background: var(--accent-strong);
  color: #ffffff;
}
.tr-inspect-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 9px;
  background: var(--warn-bg);
  border: 1.5px solid var(--warn);
  color: var(--warn);
  font-size: 12px;
  font-weight: 700;
}

/* Mode Launch Grid (Learn start / end) */
.tr-mode-grid-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tr-mode-grid-label {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--fg-muted);
  padding-left: 2px;
}
.tr-mode-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.tr-mode-tile {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 8px 9px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--fg) 3.5%, transparent);
  border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
  color: var(--fg);
  cursor: pointer;
  text-align: left;
  transition: background 140ms, border-color 140ms, transform 120ms;
}
.tr-mode-tile:hover {
  background: color-mix(in srgb, var(--accent) 14%, transparent);
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
  
}
.tr-mode-tile-top {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 800;
  color: var(--fg);
}
.tr-mode-tile-desc {
  font-size: 11.5px;
  color: var(--fg-muted);
  line-height: 1.25;
}

/* Shared Buttons & Bottom Toolbar */
.tr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 13px;
  border-radius: 10px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 800;
  border: 1px solid color-mix(in srgb, var(--fg) 12%, transparent);
  background: color-mix(in srgb, var(--fg) 6%, transparent);
  color: var(--fg);
  cursor: pointer;
  transition: background 140ms, border-color 140ms, transform 100ms, opacity 140ms;
}
.tr-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--fg) 12%, transparent);
}
.tr-btn:active:not(:disabled) {
  transform: scale(0.98);
}
.tr-btn:disabled {
  opacity: 1;
  color: var(--fg-muted);
  background: var(--surface-2);
  border-color: var(--border);
  box-shadow: none;
  cursor: not-allowed;
}
.tr-btn-primary {
  background: var(--accent-strong);
  border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  color: #ffffff;
  box-shadow: 0 4px 16px color-mix(in srgb, var(--accent) 35%, transparent);
}
.tr-btn-primary:hover:not(:disabled) {
  background: var(--accent-strong-hover);
}
.tr-btn-emerald {
  background: var(--good-strong);
  border-color: color-mix(in srgb, var(--good) 45%, transparent);
  color: #ffffff;
}
.tr-btn-sm {
  padding: 5px 10px;
  font-size: 12px;
  border-radius: 8px;
}

.tr-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
  flex-wrap: wrap;
}
.tr-tb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 36px;
  padding: 0 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--fg) 5%, transparent);
  border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
  color: var(--fg);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
  transition: background 140ms, border-color 140ms, color 140ms;
}
.tr-tb-btn:hover:not(:disabled) {
  background: var(--surface-2);
  color: var(--fg);
}
.tr-tb-btn:disabled {
  opacity: 1;
  color: var(--fg-muted);
  background: var(--surface-2);
  border-color: var(--border);
  cursor: not-allowed;
}
.tr-tb-btn.is-active {
  background: var(--accent-strong);
  border-color: var(--accent-strong);
  color: #ffffff;
}
.tr-tb-btn.is-hint {
  flex: 1;
  min-width: 96px;
  background: var(--accent-soft);
  border: 1.5px solid var(--accent);
  color: var(--accent);
}
.tr-tb-btn.is-hint:hover:not(:disabled) {
  background: var(--accent-strong);
  color: #ffffff;
}
.tr-tb-btn.is-solve {
  flex: 1;
  min-width: 96px;
  background: var(--warn-bg);
  border: 1.5px solid var(--warn);
  color: var(--warn);
}
.tr-tb-btn.is-next {
  flex: 1;
  min-width: 96px;
  background: var(--good-strong);
  border-color: color-mix(in srgb, var(--good) 50%, transparent);
  color: #ffffff;
}
.tr-tb-nav {
  display: inline-flex;
  gap: 4px;
  margin-left: auto;
}
.tr-kbd {
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--fg);
  font-weight: 700;
}
.tr-shortcuts-hint {
  font-size: 12px;
  font-weight: 600;
  color: var(--fg-muted);
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  padding-top: 2px;
}
.tr-empty-state {
  max-width: 520px;
  margin: 48px auto;
  padding: 28px;
  border-radius: 18px;
  background: var(--surface-2);
  border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
`;
  document.head.appendChild(style);
}

/**
 * Main exported trainer renderer for #/opening/:slug and #/review.
 * Returns a strict cleanup function clearing all timers, listeners, progress bar, and board.
 */
export function renderTrainer(containerEl, route) {
  ensureTrainerStyles();

  const progressBarRoot = document.getElementById('trainer-progress-bar-root');
  const isGlobalReview = Boolean(route && route.globalReview);
  const queryParams = route?.params || new URLSearchParams();

  // ---- Strict Lifecycle & Timer Registry ----
  let destroyed = false;
  const lineTimeouts = new Set();
  const uiTimeouts = new Set();
  let timeTrialInterval = null;
  let evalReqSeq = 0;
  let arenaReqSeq = 0;

  function setLineTimeout(fn, ms) {
    const id = window.setTimeout(() => {
      lineTimeouts.delete(id);
      if (!destroyed) fn();
    }, ms);
    lineTimeouts.add(id);
    return id;
  }

  function clearLineTimeouts() {
    for (const id of lineTimeouts) window.clearTimeout(id);
    lineTimeouts.clear();
  }

  function setUiTimeout(fn, ms) {
    const id = window.setTimeout(() => {
      uiTimeouts.delete(id);
      if (!destroyed) fn();
    }, ms);
    uiTimeouts.add(id);
    return id;
  }

  function clearTimeTrialClock() {
    if (timeTrialInterval !== null) {
      window.clearInterval(timeTrialInterval);
      timeTrialInterval = null;
    }
  }

  // ---- Resolve Initial Course / Global Review Queue ----
  const allCourses = getAllCourses();
  let course = null;

  if (!isGlobalReview) {
    const slug = route?.segments?.[1] || '';
    course = getCourseBySlug(slug);
    if (!course) {
      containerEl.innerHTML = `
        <div class="tr-empty-state">
          <div class="tr-mascot-wrap" style="width:60px;height:60px">${MASCOT_SVG}</div>
          <h2 style="margin:0;font-size:22px;font-weight:900">Opening Course Not Found</h2>
          <p style="margin:0;color:var(--fg-muted);font-size:14px">We couldn’t locate a course matching “${escapeHtml(slug)}”.</p>
          <button type="button" class="tr-btn tr-btn-primary" id="tr-back-home">Browse All Courses</button>
        </div>`;
      const btn = containerEl.querySelector('#tr-back-home');
      if (btn) btn.addEventListener('click', () => navigate('/'));
      return () => {
        destroyed = true;
        if (progressBarRoot) progressBarRoot.innerHTML = '';
      };
    }
  }

  // ---- Determine Initial Mode & Deep Link Params ----
  const paramMode = queryParams.get('mode');
  const paramLineId = queryParams.get('line');
  const paramMovesRaw = queryParams.get('moves');
  const paramMoves = paramMovesRaw
    ? paramMovesRaw
        .split(/[,\s]+/)
        .map((m) => m.trim())
        .filter(Boolean)
    : [];

  let mode = isGlobalReview
    ? 'practice'
    : VALID_MODE_IDS.has(paramMode)
      ? paramMode
      : 'learn';

  // ---- Session State ----
  let settings = getSettings();
  let activeLines = [];
  let lineIndex = 0;
  let currentCourse = course;
  let currentLine = null;
  let playerColor = course ? course.color || 'w' : 'w';
  let orientation = playerColor;

  let chess = new Chess(START_FEN);
  let snapshots = []; // [{ fen, lastMove, san, ply, note, color }]
  let livePly = 0;
  let viewPly = 0;

  let hintStage = 0; // 0 = idle, 1 = hint shown (button becomes Solve)
  let lineCompleted = false;
  let lineMistakes = 0;
  let lineHints = 0;
  let moveStartTs = Date.now();
  let moveTimesMs = [];
  let noteTapRevealed = false;
  let skippedSharedCount = 0;
  let streakBannerData = null; // { streak, ignited }
  let coachState = {
    mood: 'idle',
    title: 'Coach',
    text: '',
    wrongMoveSan: null,
    subTag: '',
  };

  // UI Popovers & Collapsibles
  let openPopover = null; // null | 'courses' | 'lines' | 'modes'
  let showLinePgns = false;
  let movesCollapsed = false;

  // Eval State
  let evalState = { cp: 20, mateIn: null, masked: false };

  // Practice / Global Review Queue State
  let practiceQueue = []; // [{ course, line, card, isDue, isPriority }]
  let practicePos = 0;
  let practiceCompletedCount = 0;
  let practiceCleanCount = 0;
  let practiceAwaitingRating = false;
  let practiceRecommendedRating = Rating.Good;
  let practiceEarlyMode = false;
  let practiceSessionDone = false;

  // Drill State
  let drillStreak = 0;
  let drillFailed = false;
  let drillNewBest = false;
  let drillFailedInfo = null; // { line, expectedSan, playedSan }
  let drillLastLineId = null;

  // Time Trial State
  let timeRemainingMs = 60000;
  let timeRunning = false;
  let timeEnded = false;
  let timeScore = 0;
  let timeCombo = 1;
  let timePeakCombo = 1;
  let timeDeltaFlash = null; // { text, type: 'plus'|'minus' }
  let timeNewBest = false;
  let timeLastLineId = null;

  // Puzzles State
  let coursePuzzles = [];
  let puzzleIndex = 0;
  let puzzleSolIdx = 0;
  let puzzleSolvedNow = false;
  let puzzleBlunderSq = null;

  // Arena State
  let arenaPlayerMoves = 0;
  const ARENA_TARGET_MOVES = 8;
  let arenaThinking = false;
  let arenaFinished = false;
  let arenaOpeningName = '';
  let arenaSourceLabel = 'Opening Book';
  let arenaInRepertoire = true;
  let arenaSummary = null; // { grade, delta, oldElo, newElo, evalText, openingName }

  // Blindfold State
  let blindfoldPeeks = 0;
  let blindfoldLastMoveText = '';

  // Base board annotations to restore after SAN-chip hover
  let activeArrows = [];
  let activeHighlights = {};
  let activeBadges = {}; // { [sq]: badgeObj }

  // ---- Build Initial Skeleton DOM ----
  if (progressBarRoot) {
    progressBarRoot.innerHTML = `
      <div class="trainer-progress-track" role="progressbar" aria-label="Training progress">
        <div class="trainer-progress-fill" id="tr-top-progress-fill" style="width:0%"></div>
      </div>`;
  }

  containerEl.innerHTML = `
    <div class="tr-view">
      <div class="tr-layout">
        <!-- Left Column: Material Top + (Eval Bar | Board) + Material Bottom -->
        <div class="tr-board-col">
          <div class="tr-player-row" id="tr-row-top">
            <div class="tr-player-id" id="tr-top-label"></div>
            <div class="tr-material-strip" id="tr-top-mat"></div>
          </div>

          <div class="tr-board-mid">
            <div class="tr-eval-bar" id="tr-eval-bar" data-orient="${orientation}" title="Live Engine Evaluation">
              <div class="tr-eval-white" id="tr-eval-white" style="height:52%"></div>
              <div class="tr-eval-score pos-top" id="tr-eval-top"></div>
              <div class="tr-eval-score pos-bottom" id="tr-eval-bottom">+0.2</div>
            </div>

            <div class="tr-board-frame" id="tr-board-frame">
              <div class="tr-board-mount" id="tr-board-mount"></div>
            </div>
          </div>

          <div class="tr-player-row" id="tr-row-bottom">
            <div class="tr-player-id" id="tr-bottom-label"></div>
            <div class="tr-material-strip" id="tr-bottom-mat"></div>
          </div>

          <div class="tr-mobile-quickbar" id="tr-mobile-quickbar" aria-label="Quick board controls">
            <span class="tr-mq-clock" id="tr-mq-clock" aria-live="off">60.0s</span>
            <button type="button" class="tr-mq-btn" id="tr-mq-prev" aria-label="Previous move">‹ Back</button>
            <button type="button" class="tr-mq-btn" id="tr-mq-next" aria-label="Next move">Next ›</button>
            <button type="button" class="tr-mq-btn" id="tr-mq-hint">Hint</button>
            <button type="button" class="tr-mq-btn" id="tr-mq-flip">⇅ Flip</button>
          </div>
        </div>

        <!-- Right Panel: Header + Dynamic HUD + Coach + Moves + Mode Grid + Controls -->
        <aside class="tr-panel" id="tr-panel">
          <div class="tr-header" id="tr-header"></div>
          <div class="tr-line-subtitle" id="tr-line-subtitle"></div>
          <div id="tr-mode-hud"></div>
          <div id="tr-streak-slot"></div>
          <div id="tr-coach-slot"></div>
          <div id="tr-plan-slot"></div>
          <div id="tr-fsrs-slot"></div>
          <div id="tr-summary-slot"></div>
          <div id="tr-inspect-slot"></div>
          <div class="tr-moves-wrap tr-zen-hide" id="tr-moves-wrap">
            <div class="tr-moves-head" id="tr-moves-head">
              <span>Moves</span>
              <span id="tr-moves-toggle-icon">▾</span>
            </div>
            <div class="tr-moves-strip" id="tr-moves-strip"></div>
          </div>
          <div id="tr-mode-grid-slot" class="tr-zen-hide"></div>
          <div class="tr-toolbar" id="tr-toolbar"></div>
          <div class="tr-shortcuts-hint tr-zen-hide" id="tr-shortcuts-hint">
            <span><kbd class="tr-kbd">←</kbd><kbd class="tr-kbd">→</kbd> Step</span>
            <span><kbd class="tr-kbd">H</kbd> Hint</span>
            <span><kbd class="tr-kbd">R</kbd> Restart</span>
            <span><kbd class="tr-kbd">F</kbd> Flip</span>
            <span><kbd class="tr-kbd">Z</kbd> Zen</span>
            <span><kbd class="tr-kbd">Space</kbd> Next</span>
            <span id="tr-space-kbd-hint" style="display:none"><kbd class="tr-kbd">Space</kbd> Peek</span>
          </div>
        </aside>
      </div>
    </div>`;

  // ---- Cache DOM Refs ----
  const topProgressFill = document.getElementById('tr-top-progress-fill');
  const evalBarEl = containerEl.querySelector('#tr-eval-bar');
  const evalWhiteEl = containerEl.querySelector('#tr-eval-white');
  const evalTopEl = containerEl.querySelector('#tr-eval-top');
  const evalBottomEl = containerEl.querySelector('#tr-eval-bottom');
  const topLabelEl = containerEl.querySelector('#tr-top-label');
  const bottomLabelEl = containerEl.querySelector('#tr-bottom-label');
  const topMatEl = containerEl.querySelector('#tr-top-mat');
  const bottomMatEl = containerEl.querySelector('#tr-bottom-mat');
  const boardFrameEl = containerEl.querySelector('#tr-board-frame');
  const boardMountEl = containerEl.querySelector('#tr-board-mount');
  const mqClockEl = containerEl.querySelector('#tr-mq-clock');

  containerEl.querySelector('#tr-mq-prev')?.addEventListener('click', () => stepBackward());
  containerEl.querySelector('#tr-mq-next')?.addEventListener('click', () => stepForward());
  containerEl.querySelector('#tr-mq-hint')?.addEventListener('click', () => handleHintOrSolve());
  containerEl.querySelector('#tr-mq-flip')?.addEventListener('click', () => flipBoard());

  const headerEl = containerEl.querySelector('#tr-header');
  const lineSubEl = containerEl.querySelector('#tr-line-subtitle');
  const modeHudEl = containerEl.querySelector('#tr-mode-hud');
  const streakSlotEl = containerEl.querySelector('#tr-streak-slot');
  const coachSlotEl = containerEl.querySelector('#tr-coach-slot');
  const planSlotEl = containerEl.querySelector('#tr-plan-slot');
  const fsrsSlotEl = containerEl.querySelector('#tr-fsrs-slot');
  const summarySlotEl = containerEl.querySelector('#tr-summary-slot');
  const inspectSlotEl = containerEl.querySelector('#tr-inspect-slot');
  const movesHeadEl = containerEl.querySelector('#tr-moves-head');
  const movesToggleIconEl = containerEl.querySelector('#tr-moves-toggle-icon');
  const movesStripEl = containerEl.querySelector('#tr-moves-strip');
  const modeGridSlotEl = containerEl.querySelector('#tr-mode-grid-slot');
  const toolbarEl = containerEl.querySelector('#tr-toolbar');
  const spaceKbdHintEl = containerEl.querySelector('#tr-space-kbd-hint');

  // ---- Mount Chessboard ----
  const board = new Chessboard(boardMountEl, {
    orientation,
    interactive: true,
    allowPremove: mode === 'arena',
    premoveColor: playerColor,
    showCoords: settings.coordinates !== false,
    theme: settings.boardTheme || 'default',
    pieceSet: settings.pieceSet || 'lichess',
    blindfold: mode === 'blindfold',
    onMove: handleUserMove,
  });

  // ---- Helper: Board Annotations Sync ----
  function applyBoardAnnotations(overrideArrows = null, overrideHighlights = null, preserveBadges = false) {
    const arrowsToUse = overrideArrows ?? activeArrows;
    const hlToUse = overrideHighlights ?? activeHighlights;
    const patch = {
      arrows: arrowsToUse || [],
      highlights: hlToUse || {},
    };
    if (!preserveBadges) {
      patch.badges = activeBadges;
    }
    board.setState(patch);
  }

  function clearStoredAnnotations() {
    activeArrows = [];
    activeHighlights = {};
    activeBadges = {};
    board.clearAnnotations();
  }

  function shakeBoard() {
    boardFrameEl.classList.remove('is-shaking');
    void boardFrameEl.offsetWidth;
    boardFrameEl.classList.add('is-shaking');
    setUiTimeout(() => boardFrameEl.classList.remove('is-shaking'), 360);
  }

  // ---- Helper: Sync Board Position, Material, Eval Bar, Progress Bar ----
  function getDisplayedChess() {
    const snap = snapshots[viewPly];
    return snap ? new Chess(snap.fen) : chess;
  }

  function syncBoardToViewPly() {
    const snap = snapshots[viewPly] || { fen: chess.fen(), lastMove: null };
    const disp = new Chess(snap.fen);
    const checkSq = disp.inCheck() ? idxToSq(disp.findKing(disp.turn)) : null;

    const isLive = viewPly === snapshots.length - 1;
    const canInteract =
      isLive &&
      !lineCompleted &&
      !drillFailed &&
      !timeEnded &&
      !arenaThinking &&
      !arenaFinished &&
      !practiceAwaitingRating &&
      !practiceSessionDone &&
      !puzzleSolvedNow &&
      disp.turn === playerColor;

    board.setAllowPremove(mode === 'arena' && isLive && !arenaFinished && !lineCompleted, playerColor);

    board.setState({
      orientation,
      fen: snap.fen,
      lastMove: snap.lastMove || null,
      checkSq,
      interactive: canInteract,
      arrows: isLive ? activeArrows : [],
      highlights: isLive ? activeHighlights : {},
      badges: isLive ? activeBadges : {},
      announceText: snap.san ? `${snap.san}${checkSq ? ', Check' : ''}` : undefined,
    });

    if (mqClockEl) {
      mqClockEl.classList.toggle('is-visible', mode === 'time');
    }

    renderMaterialRows(disp);
    updateEvalForFen(snap.fen);
    renderInspectBanner();
    renderMovesStrip();
    renderToolbar();
  }

  function renderMaterialRows(dispChess) {
    const mat = dispChess.getMaterialInfo();
    const topColor = orientation === 'w' ? 'b' : 'w';
    const bottomColor = orientation;

    const topAdv = topColor === 'w' ? Math.max(0, mat.balance) : Math.max(0, -mat.balance);
    const botAdv = bottomColor === 'w' ? Math.max(0, mat.balance) : Math.max(0, -mat.balance);

    // Pieces captured BY topColor are pieces of opposite color
    const topCaptured = topColor === 'w' ? mat.capturedByWhite : mat.capturedByBlack;
    const topCapturedPieceColor = topColor === 'w' ? 'b' : 'w';
    const botCaptured = bottomColor === 'w' ? mat.capturedByWhite : mat.capturedByBlack;
    const botCapturedPieceColor = bottomColor === 'w' ? 'b' : 'w';

    let opponentName = 'Opponent';
    if (mode === 'arena') {
      const elo = getCourseProgress(currentCourse.id).arenaElo || 950;
      opponentName = arenaInRepertoire
        ? `Arena · Lichess ${ratingBracketFromElo(elo)} DB`
        : `Arena · Bot (${elo} Elo)`;
    } else if (mode === 'puzzles') {
      opponentName = 'Tactical Opponent';
    } else if (currentCourse) {
      opponentName = currentCourse.color === 'w' ? 'Black Theory' : 'White Theory';
    }

    const youName = `You · ${playerColor === 'w' ? 'White' : 'Black'}`;
    const topIsPlayer = topColor === playerColor;

    topLabelEl.innerHTML = `<span class="tr-color-dot ${topColor}"></span><span>${escapeHtml(topIsPlayer ? youName : opponentName)}</span>`;
    bottomLabelEl.innerHTML = `<span class="tr-color-dot ${bottomColor}"></span><span>${escapeHtml(topIsPlayer ? opponentName : youName)}</span>`;

    topMatEl.innerHTML =
      topCaptured.map((t) => getMiniPieceIcon(topCapturedPieceColor, t, getSettings().pieceSet || 'lichess')).join('') +
      (topAdv > 0 ? `<span class="tr-mat-adv">+${topAdv}</span>` : '');

    bottomMatEl.innerHTML =
      botCaptured.map((t) => getMiniPieceIcon(botCapturedPieceColor, t, getSettings().pieceSet || 'lichess')).join('') +
      (botAdv > 0 ? `<span class="tr-mat-adv">+${botAdv}</span>` : '');
  }

  function renderEvalBarUi() {
    settings = getSettings();
    const showEval = settings.evalBar !== false;
    evalBarEl.classList.toggle('is-hidden', !showEval);
    evalBarEl.dataset.orient = orientation;

    if (!showEval) return;

    if (evalState.masked) {
      evalWhiteEl.style.height = '50%';
      evalTopEl.textContent = '?';
      evalBottomEl.textContent = '';
      return;
    }

    const whitePct = evalToWhitePercent(evalState.cp, evalState.mateIn);
    const label = formatEval(evalState.cp, evalState.mateIn);
    evalWhiteEl.style.height = `${whitePct.toFixed(1)}%`;

    const whiteBetter =
      evalState.mateIn !== null && evalState.mateIn !== undefined
        ? evalState.mateIn === 0
          ? evalState.cp > 0
          : evalState.mateIn > 0
        : evalState.cp >= 0;
    if (orientation === 'w') {
      evalBottomEl.textContent = whiteBetter ? label : '';
      evalTopEl.textContent = whiteBetter ? '' : label;
    } else {
      evalTopEl.textContent = whiteBetter ? label : '';
      evalBottomEl.textContent = whiteBetter ? '' : label;
    }
  }

  function updateEvalForFen(fen) {
    if (mode === 'puzzles' && !puzzleSolvedNow) {
      evalState = { cp: 0, mateIn: null, masked: true };
      renderEvalBarUi();
      return;
    }
    evalState.masked = false;
    if (getSettings().evalBar === false) {
      renderEvalBarUi();
      return;
    }
    const reqId = ++evalReqSeq;
    analyzeFen(fen, analyzeOptions('trainer'))
      .then((res) => {
        if (destroyed || reqId !== evalReqSeq || !res) return;
        evalState = { cp: res.evalCp || 0, mateIn: res.mateIn ?? null, masked: false };
        renderEvalBarUi();
      })
      .catch(() => {});
  }

  function updateTopProgressBar() {
    if (!topProgressFill) return;
    let pct = 0;
    if (mode === 'arena') {
      pct = arenaFinished ? 100 : (arenaPlayerMoves / ARENA_TARGET_MOVES) * 100;
    } else if (mode === 'time') {
      pct = Math.max(0, Math.min(100, (timeRemainingMs / 60000) * 100));
    } else if (mode === 'puzzles') {
      const puz = coursePuzzles[puzzleIndex];
      const total = puz?.solution?.length || 1;
      pct = puzzleSolvedNow ? 100 : (puzzleSolIdx / total) * 100;
    } else if (isGlobalReview) {
      const total = Math.max(1, practiceQueue.length);
      const linePct = currentLine?.moves?.length ? livePly / currentLine.moves.length : 0;
      pct = practiceSessionDone ? 100 : ((practicePos + linePct) / total) * 100;
    } else if (currentLine && currentLine.moves.length) {
      pct = lineCompleted ? 100 : (livePly / currentLine.moves.length) * 100;
    }
    topProgressFill.style.width = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
  }

  // ---- Course Lines & Practice Queue Builders ----
  function refreshActiveLines(ensureLineId = null) {
    if (!currentCourse) return;
    const cp = getCourseProgress(currentCourse.id);
    activeLines = getLinesForDepth(currentCourse, cp.depth || 'essentials');
    if (ensureLineId && !activeLines.some((l) => l.id === ensureLineId)) {
      const extra = currentCourse.lines.find((l) => l.id === ensureLineId);
      if (extra) activeLines = [...activeLines, extra];
    }
    if (!activeLines.length) activeLines = currentCourse.lines.slice();
  }

  function buildPracticeQueue() {
    const now = Date.now();
    practiceQueue = [];
    practicePos = 0;
    practiceCompletedCount = 0;
    practiceCleanCount = 0;
    practiceAwaitingRating = false;
    practiceEarlyMode = false;
    practiceSessionDone = false;

    if (isGlobalReview) {
      const due = [];
      const upcoming = [];

      for (const c of getAllCourses()) {
        const cp = getCourseProgress(c.id);
        for (const l of c.lines) {
          if (cp.pausedLines?.[l.id]) continue;
          if (!cp.discovered?.[l.id]) continue;
          const card = cp.cards?.[l.id] || createCard(now);
          const item = {
            course: c,
            line: l,
            card,
            isDue: isCardDue(card, now),
            isPriority: Boolean(cp.priorityLines?.[l.id]),
          };
          if (item.isDue) due.push(item);
          else upcoming.push(item);
        }
      }

      const sortItems = (a, b) => {
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        return (a.card?.due || 0) - (b.card?.due || 0);
      };
      due.sort(sortItems);
      upcoming.sort(sortItems);

      if (due.length > 0) {
        practiceQueue = due;
      } else if (upcoming.length > 0) {
        practiceQueue = upcoming.slice(0, 15);
        practiceEarlyMode = true;
      }
      return;
    }

    // Single-course FSRS practice queue
    refreshActiveLines();
    const cp = getCourseProgress(currentCourse.id);
    const due = [];
    const upcoming = [];
    const fresh = [];

    for (const l of activeLines) {
      if (cp.pausedLines?.[l.id]) continue;
      const isDisc = Boolean(cp.discovered?.[l.id]);
      const card = cp.cards?.[l.id] || null;
      const isPriority = Boolean(cp.priorityLines?.[l.id]);

      if (isDisc) {
        const effCard = card || createCard(now);
        const item = {
          course: currentCourse,
          line: l,
          card: effCard,
          isDue: isCardDue(effCard, now),
          isPriority,
        };
        if (item.isDue) due.push(item);
        else upcoming.push(item);
      } else {
        fresh.push({
          course: currentCourse,
          line: l,
          card: createCard(now),
          isDue: false,
          isPriority,
        });
      }
    }

    const sortDue = (a, b) => {
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
      return (a.card?.due || 0) - (b.card?.due || 0);
    };
    const sortRet = (a, b) => {
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
      return getRetrievability(a.card, now) - getRetrievability(b.card, now);
    };

    due.sort(sortDue);
    upcoming.sort(sortRet);
    fresh.sort((a, b) => (a.isPriority === b.isPriority ? 0 : a.isPriority ? -1 : 1));

    if (due.length > 0) {
      practiceQueue = due;
    } else if (upcoming.length > 0) {
      practiceQueue = upcoming;
      practiceEarlyMode = true;
    } else {
      practiceQueue = fresh;
      practiceEarlyMode = true;
    }
  }

  function pickRandomLine(avoidId = null) {
    refreshActiveLines();
    const cp = getCourseProgress(currentCourse.id);
    const unpaused = activeLines.filter((l) => !cp.pausedLines?.[l.id]);
    const base = unpaused.length ? unpaused : activeLines;
    const discoveredPool = base.filter((l) => cp.discovered?.[l.id]);
    const pool = discoveredPool.length >= 3 ? discoveredPool : base;
    const candidates = pool.length > 1 && avoidId ? pool.filter((l) => l.id !== avoidId) : pool;
    return candidates[Math.floor(Math.random() * candidates.length)] || activeLines[0];
  }

  // ---- Core Line Setup & Auto-Play ----
  function getExpectedMoveVerbose(targetSan) {
    if (!targetSan) return null;
    const cleanTarget = normalizeSan(targetSan);
    const legals = chess.moves({ verbose: true });
    return (
      legals.find((m) => m.san === targetSan || normalizeSan(m.san) === cleanTarget) || null
    );
  }

  function updateLearnGuidingArrow() {
    if (mode !== 'learn' || lineCompleted || viewPly !== snapshots.length - 1) return;
    if (!currentLine || chess.turn !== playerColor) return;
    const curSettings = getSettings();
    const arrowPref = curSettings.arrows || 'with-notes';
    if (arrowPref === 'off') return;

    const cp = getCourseProgress(currentCourse.id);
    const alreadyDisc = Boolean(cp.discovered?.[currentLine.id]);
    const hasNote = Boolean(currentLine.notes?.[livePly]);
    const shouldShow =
      arrowPref === 'always' ||
      (arrowPref === 'with-notes' && (!alreadyDisc || hasNote));

    if (!shouldShow) return;
    const exp = getExpectedMoveVerbose(currentLine.moves[livePly]);
    if (exp) {
      activeArrows = [{ from: exp.from, to: exp.to, color: 'var(--accent)' }];
    }
  }

  function loadLineSession(line, targetCourse = currentCourse, { fastForwardMoves = 0 } = {}) {
    clearLineTimeouts();
    clearStoredAnnotations();

    currentCourse = targetCourse;
    currentLine = line;
    playerColor = line?.color || currentCourse?.color || 'w';
    orientation = playerColor;
    chess = new Chess(line?.fen || START_FEN);
    livePly = 0;
    viewPly = 0;
    hintStage = 0;
    lineCompleted = false;
    lineMistakes = 0;
    lineHints = 0;
    moveTimesMs = [];
    noteTapRevealed = false;
    skippedSharedCount = 0;
    streakBannerData = null;
    practiceAwaitingRating = false;
    blindfoldPeeks = 0;
    blindfoldLastMoveText = '';

    snapshots = [{ fen: chess.fen(), lastMove: null, san: null, ply: 0, note: null, color: null }];

    board.setBlindfold(mode === 'blindfold');

    // Deep-link ?moves=... fast-forward OR Learn skipSharedStart fast-forward
    let autoAdvanceCount = fastForwardMoves;
    const curSettings = getSettings();
    if (
      autoAdvanceCount === 0 &&
      mode === 'learn' &&
      curSettings.skipSharedStart &&
      currentCourse &&
      Object.keys(getCourseProgress(currentCourse.id).discovered || {}).length >= 1
    ) {
      const sharedLen = getSharedPrefixLength(currentCourse);
      if (sharedLen > 0 && sharedLen < (line?.moves?.length || 0)) {
        autoAdvanceCount = sharedLen;
        skippedSharedCount = sharedLen;
      }
    }

    if (autoAdvanceCount > 0 && line?.moves) {
      const maxPly = Math.min(autoAdvanceCount, line.moves.length - 1);
      for (let i = 0; i < maxPly; i++) {
        const played = chess.move(line.moves[i]);
        if (!played) break;
        livePly = i + 1;
        snapshots.push({
          fen: chess.fen(),
          lastMove: { from: played.from, to: played.to },
          san: played.san,
          ply: livePly,
          note: line.notes?.[i] || null,
          color: played.color,
        });
        blindfoldLastMoveText = `${Math.floor(i / 2) + 1}${played.color === 'w' ? '.' : '...'}${played.san}`;
      }
      viewPly = livePly;
    }

    prepareCurrentTurn();
    renderAll();
  }

  function prepareCurrentTurn() {
    if (!currentLine) return;
    if (livePly >= currentLine.moves.length) {
      handleLineComplete();
      return;
    }

    if (chess.turn !== playerColor) {
      // Opponent's move — auto-play smoothly after a natural beat
      coachState = {
        mood: 'idle',
        title: mode === 'blindfold' ? 'Visualizing…' : 'Opponent’s Turn',
        text:
          mode === 'blindfold'
            ? 'Watch the notation — opponent is responding…'
            : 'Opponent is playing the book response…',
        wrongMoveSan: null,
        subTag: '',
      };
      syncBoardToViewPly();
      renderCoach();

      const delay = mode === 'time' ? 240 : 340;
      setLineTimeout(() => {
        if (!currentLine || livePly >= currentLine.moves.length) return;
        const played = chess.move(currentLine.moves[livePly]);
        if (!played) {
          handleLineComplete();
          return;
        }
        playMoveSound(played, chess);
        const oppNote = currentLine.notes?.[livePly] || null;
        livePly++;
        snapshots.push({
          fen: chess.fen(),
          lastMove: { from: played.from, to: played.to },
          san: played.san,
          ply: livePly,
          note: oppNote,
          color: played.color,
        });
        viewPly = livePly;
        const moveNum = Math.ceil(livePly / 2);
        blindfoldLastMoveText = `${moveNum}${played.color === 'w' ? '.' : '...'}${played.san}`;

        if (livePly >= currentLine.moves.length) {
          handleLineComplete();
        } else {
          setupPlayerPrompt();
        }
      }, delay);
    } else {
      setupPlayerPrompt();
    }
  }

  function setupPlayerPrompt() {
    hintStage = 0;
    noteTapRevealed = false;
    moveStartTs = Date.now();
    activeArrows = [];
    activeHighlights = {};
    activeBadges = {};

    const curSettings = getSettings();
    const note = currentLine?.notes?.[livePly] || '';
    const lastSnap = snapshots[snapshots.length - 1];
    const oppPrefix = lastSnap?.san
      ? `Opponent played ${Math.ceil(lastSnap.ply / 2)}${lastSnap.color === 'w' ? '.' : '...'}${lastSnap.san}. `
      : '';

    if (mode === 'learn') {
      updateLearnGuidingArrow();
      const moveNum = Math.floor(livePly / 2) + 1;
      const expected = currentLine?.moves?.[livePly] || '';
      const subTag = skippedSharedCount > 0 && livePly === skippedSharedCount
        ? ` Skipped ${skippedSharedCount} shared moves`
        : '';

      if (curSettings.coachNotes === 'tap' && note) {
        coachState = {
          mood: 'idle',
          title: `Move ${moveNum} · Your Turn`,
          text: `${oppPrefix}Find the next repertoire move for ${playerColor === 'w' ? 'White' : 'Black'}.`,
          hiddenNote: note,
          wrongMoveSan: null,
          subTag,
        };
      } else if (note) {
        coachState = {
          mood: 'idle',
          title: `Move ${moveNum} · Coach Note`,
          text: note,
          wrongMoveSan: null,
          subTag,
        };
      } else {
        coachState = {
          mood: 'idle',
          title: `Move ${moveNum} · Your Turn`,
          text:
            curSettings.coachNotes === 'every'
              ? `${oppPrefix}Play ${expected} to stay on track in ${currentLine.name}.`
              : `${oppPrefix}Your turn! Play the repertoire move for ${playerColor === 'w' ? 'White' : 'Black'}.`,
          wrongMoveSan: null,
          subTag,
        };
      }
    } else if (mode === 'practice') {
      coachState = {
        mood: 'idle',
        title: isGlobalReview ? `${currentCourse.title} · Recall` : 'Active Recall',
        text: `${oppPrefix}Play your repertoire move from memory (arrows & notes stay hidden).`,
        wrongMoveSan: null,
        subTag: '',
      };
    } else if (mode === 'drill') {
      coachState = {
        mood: 'idle',
        title: 'Sudden-Death Drill',
        text: `${oppPrefix}One mistake ends your streak! Find the exact move.`,
        wrongMoveSan: null,
        subTag: '',
      };
    } else if (mode === 'time') {
      coachState = {
        mood: 'idle',
        title: timeRunning ? 'Clock Running!' : 'Ready to Blitz',
        text: timeRunning
          ? `${oppPrefix}Keep the combo alive — clean lines add +4s!`
          : `${oppPrefix}Make your first move to start the 60s clock!`,
        wrongMoveSan: null,
        subTag: '',
      };
    } else if (mode === 'blindfold') {
      coachState = {
        mood: 'idle',
        title: 'Blindfold Visualization',
        text: `${oppPrefix}Picture the pieces in your mind and play the next move. Press Space to peek for 2s.`,
        wrongMoveSan: null,
        subTag: '',
      };
    }

    syncBoardToViewPly();
    updateTopProgressBar();
    renderAll();
  }

  function handleLineComplete() {
    lineCompleted = true;
    clearStoredAnnotations();
    viewPly = snapshots.length - 1;
    updateTopProgressBar();

    if (mode === 'learn') {
      const res = markLineDiscovered(currentCourse.id, currentLine.id);
      if (getSettings().confetti !== false) fireStarConfetti();
      if (res.incrementedStreak) {
        Sound.streak();
        streakBannerData = { streak: res.streak, ignited: res.streak === 1 };
      } else {
        Sound.complete();
      }
      coachState = {
        mood: 'complete',
        title: res.wasNew ? 'Line Discovered! ★' : 'Line Completed! ★',
        text: `Awesome work mastering ${currentLine.name}! Review the middlegame plan below, then move on to the next variation.`,
        wrongMoveSan: null,
        subTag: res.wasNew ? 'Added to your Review list' : '',
      };
      syncBoardToViewPly();
      renderAll();
      return;
    }

    if (mode === 'practice') {
      const avgMoveMs = moveTimesMs.length
        ? moveTimesMs.reduce((a, b) => a + b, 0) / moveTimesMs.length
        : 3500;
      practiceRecommendedRating = ratingFromAttempt({
        mistakes: lineMistakes,
        hints: lineHints,
        avgMoveMs,
      });
      practiceAwaitingRating = true;
      Sound.complete();
      if (lineMistakes === 0 && lineHints === 0 && getSettings().confetti !== false) {
        fireStarConfetti({ count: 48 });
      }
      coachState = {
        mood: 'complete',
        title: 'Recall Complete — Rate Your Memory',
        text:
          lineMistakes === 0 && lineHints === 0
            ? `Flawless recall on ${currentLine.name}! Tap how hard it felt below.`
            : `Finished ${currentLine.name} with ${lineMistakes} mistake${lineMistakes === 1 ? '' : 's'} and ${lineHints} hint${lineHints === 1 ? '' : 's'}. Rate how hard it felt:`,
        wrongMoveSan: null,
        subTag: '',
      };
      syncBoardToViewPly();
      renderAll();
      return;
    }

    if (mode === 'drill') {
      drillStreak += 1;
      drillLastLineId = currentLine.id;
      const cp = getCourseProgress(currentCourse.id);
      if (drillStreak > (cp.drillBest || 0)) {
        recordDrillScore(currentCourse.id, currentCourse.title, drillStreak);
      }
      Sound.complete();
      if (drillStreak % 3 === 0 && getSettings().confetti !== false) {
        fireStarConfetti({ count: 55 });
      }
      coachState = {
        mood: 'complete',
        title: ` Streak x${drillStreak}!`,
        text: `Clean sweep of ${currentLine.name}! Loading next random variation…`,
        wrongMoveSan: null,
        subTag: '',
      };
      syncBoardToViewPly();
      renderAll();

      setLineTimeout(() => {
        const nextLine = pickRandomLine(drillLastLineId);
        loadLineSession(nextLine, currentCourse);
      }, 850);
      return;
    }

    if (mode === 'time') {
      timeScore += 1;
      timeLastLineId = currentLine.id;
      const cleanLine = lineMistakes === 0 && lineHints === 0;
      if (cleanLine) {
        timeCombo += 1;
        timePeakCombo = Math.max(timePeakCombo, timeCombo);
        timeRemainingMs = Math.min(90000, timeRemainingMs + 4000);
        flashTimeDelta('+4s', 'plus');
      } else {
        timeCombo = 1;
      }
      Sound.complete();
      coachState = {
        mood: 'complete',
        title: cleanLine ? ` Clean Line! +4s (Combo x${timeCombo})` : 'Line Complete!',
        text: `Finished ${currentLine.name}! Next line incoming…`,
        wrongMoveSan: null,
        subTag: '',
      };
      syncBoardToViewPly();
      renderAll();

      setLineTimeout(() => {
        if (timeEnded) return;
        const nextLine = pickRandomLine(timeLastLineId);
        loadLineSession(nextLine, currentCourse);
      }, 480);
      return;
    }

    if (mode === 'blindfold') {
      Sound.complete();
      if (getSettings().confetti !== false) fireStarConfetti({ count: 60 });
      board.peek(3500);
      coachState = {
        mood: 'complete',
        title: ' Blindfold Line Complete!',
        text:
          blindfoldPeeks === 0
            ? `Incredible! You visualized all of ${currentLine.name} with ZERO peeks! Peeking board for 3.5s to verify.`
            : `Completed ${currentLine.name} using ${blindfoldPeeks} peek${blindfoldPeeks === 1 ? '' : 's'}. Peeking board to verify!`,
        wrongMoveSan: null,
        subTag: '',
      };
      syncBoardToViewPly();
      renderAll();
    }
  }

  // ---- Time Trial Clock Controls ----
  function flashTimeDelta(text, type) {
    timeDeltaFlash = { text, type };
    renderModeHud();
    setUiTimeout(() => {
      timeDeltaFlash = null;
      renderModeHud();
    }, 900);
  }

  function updateTimeClockDom() {
    const secs = (timeRemainingMs / 1000).toFixed(1);
    const pct = Math.max(0, Math.min(100, (timeRemainingMs / 60000) * 100));
    const urgency = timeRemainingMs <= 7000 ? 'danger' : timeRemainingMs <= 15000 ? 'warn' : '';

    const clockEl = modeHudEl.querySelector('#tr-time-clock');
    const barEl = modeHudEl.querySelector('#tr-time-bar-fill');
    if (clockEl) {
      clockEl.textContent = `${secs}s`;
      clockEl.className = `tr-time-clock ${urgency}`.trim();
    }
    if (barEl) {
      barEl.style.width = `${pct.toFixed(1)}%`;
      barEl.className = `tr-time-bar-fill ${urgency}`.trim();
    }
    if (mqClockEl) {
      mqClockEl.classList.toggle('is-visible', mode === 'time');
      mqClockEl.textContent = `${secs}s`;
      mqClockEl.classList.toggle('warn', urgency === 'warn');
      mqClockEl.classList.toggle('danger', urgency === 'danger');
    }
  }

  function startTimeTrialClock() {
    if (timeRunning || timeEnded) return;
    timeRunning = true;
    let lastTick = performance.now();
    let lastAlertSec = 8;
    timeTrialInterval = window.setInterval(() => {
      if (destroyed || !timeRunning || timeEnded) {
        clearTimeTrialClock();
        return;
      }
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;
      timeRemainingMs = Math.max(0, timeRemainingMs - dt);
      updateTopProgressBar();
      updateTimeClockDom();

      const ceilSec = Math.ceil(timeRemainingMs / 1000);
      if (ceilSec <= 7 && ceilSec >= 1 && ceilSec < lastAlertSec) {
        lastAlertSec = ceilSec;
        Sound.tick();
      }

      if (timeRemainingMs <= 0) {
        endTimeTrial();
      }
    }, 100);
    renderModeHud();
    updateTimeClockDom();
  }

  function endTimeTrial() {
    clearTimeTrialClock();
    clearLineTimeouts();
    timeRunning = false;
    timeEnded = true;
    const prevBest = getCourseProgress(currentCourse.id).timeBest || 0;
    timeNewBest = timeScore > prevBest && timeScore > 0;
    recordTimeTrialScore(currentCourse.id, currentCourse.title, timeScore);
    if (timeNewBest && getSettings().confetti !== false) {
      fireStarConfetti({ count: 75 });
      Sound.streak();
    } else {
      Sound.complete();
    }
    coachState = {
      mood: 'complete',
      title: '⏱ Time’s Up!',
      text: `You completed ${timeScore} opening line${timeScore === 1 ? '' : 's'} with a peak combo of x${timePeakCombo}!`,
      wrongMoveSan: null,
      subTag: '',
    };
    syncBoardToViewPly();
    renderAll();
  }

  function resetTimeTrial() {
    clearTimeTrialClock();
    timeRemainingMs = 60000;
    timeRunning = false;
    timeEnded = false;
    timeScore = 0;
    timeCombo = 1;
    timePeakCombo = 1;
    timeDeltaFlash = null;
    timeNewBest = false;
    const firstLine = pickRandomLine(null);
    loadLineSession(firstLine, currentCourse);
  }

  // ---- Puzzles Mode Engine ----
  function loadPuzzle(idx) {
    clearLineTimeouts();
    clearStoredAnnotations();
    coursePuzzles = getPuzzlesForCourse(currentCourse.id);
    puzzleIndex = ((idx % coursePuzzles.length) + coursePuzzles.length) % coursePuzzles.length;
    const puz = coursePuzzles[puzzleIndex];
    puzzleSolIdx = 0;
    puzzleSolvedNow = false;
    puzzleBlunderSq = null;
    lineCompleted = false;
    hintStage = 0;
    playerColor = puz.color || currentCourse.color || 'w';
    orientation = playerColor;
    board.setBlindfold(false);

    chess = new Chess(START_FEN);
    snapshots = [{ fen: chess.fen(), lastMove: null, san: null, ply: 0, note: null, color: null }];
    const setup = puz.setupMoves || [];
    const preCount = Math.max(0, setup.length - 1);

    for (let i = 0; i < preCount; i++) {
      const m = chess.move(setup[i]);
      if (!m) break;
      snapshots.push({
        fen: chess.fen(),
        lastMove: { from: m.from, to: m.to },
        san: m.san,
        ply: i + 1,
        note: null,
        color: m.color,
      });
    }
    livePly = snapshots.length - 1;
    viewPly = livePly;

    coachState = {
      mood: 'idle',
      title: `Puzzle ${puzzleIndex + 1} / ${coursePuzzles.length} · ${puz.motif}`,
      text: 'Watch the opponent’s blunder…',
      wrongMoveSan: null,
      subTag: puz.title,
    };
    syncBoardToViewPly();
    updateTopProgressBar();
    renderAll();

    if (setup.length > 0) {
      const lastSetupSan = setup[setup.length - 1];
      setLineTimeout(() => {
        const played = chess.move(lastSetupSan);
        if (played) {
          playMoveSound(played, chess);
          livePly++;
          snapshots.push({
            fen: chess.fen(),
            lastMove: { from: played.from, to: played.to },
            san: played.san,
            ply: livePly,
            note: `Blunder: ${played.san}?`,
            color: played.color,
          });
          viewPly = livePly;
          puzzleBlunderSq = played.to;
          activeBadges = { [played.to]: { symbol: '?', color: 'var(--warn-strong)', label: 'Opponent blunder' } };
        }
        coachState = {
          mood: 'idle',
          title: `Puzzle ${puzzleIndex + 1} / ${coursePuzzles.length} · ${puz.motif}`,
          text: puz.prompt,
          wrongMoveSan: null,
          subTag: puz.title,
        };
        syncBoardToViewPly();
        updateTopProgressBar();
        renderAll();
      }, 360);
    } else {
      coachState.text = puz.prompt;
      syncBoardToViewPly();
      renderAll();
    }
  }

  // ---- Arena Mode Engine (Live Lichess DB -> PeSTO Bot) ----
  function checkInCourseRepertoire(historySan) {
    if (!currentCourse?.lines?.length) return false;
    return currentCourse.lines.some((line) =>
      historySan.every((san, i) => normalizeSan(line.moves[i]) === normalizeSan(san))
    );
  }

  function startArenaMatch() {
    clearLineTimeouts();
    clearStoredAnnotations();
    arenaReqSeq++;

    playerColor = currentCourse.color || 'w';
    orientation = playerColor;
    chess = new Chess(START_FEN);
    snapshots = [{ fen: chess.fen(), lastMove: null, san: null, ply: 0, note: null, color: null }];
    livePly = 0;
    viewPly = 0;
    lineCompleted = false;
    hintStage = 0;
    arenaPlayerMoves = 0;
    arenaThinking = false;
    arenaFinished = false;
    arenaOpeningName = '';
    arenaInRepertoire = true;
    arenaSummary = null;

    const arenaElo = getCourseProgress(currentCourse.id).arenaElo || 950;
    const bracket = ratingBracketFromElo(arenaElo);
    arenaSourceLabel = `Lichess ${bracket} DB`;
    board.setBlindfold(false);

    coachState = {
      mood: 'idle',
      title: ` Arena Sparring · ${arenaElo} Elo`,
      text:
        playerColor === 'w'
          ? `Play ${ARENA_TARGET_MOVES} opening moves! Your opponent plays real frequency-weighted moves from the Lichess ${bracket} database, then switches to the engine bot.`
          : `Black Arena Match! Waiting for White’s opening move from the Lichess ${bracket} database…`,
      wrongMoveSan: null,
      subTag: 'Play any legal chess move',
    };

    syncBoardToViewPly();
    updateTopProgressBar();
    renderAll();

    if (playerColor === 'b') {
      triggerArenaOpponentMove();
    }
  }

  async function triggerArenaOpponentMove() {
    if (destroyed || arenaFinished) return;
    const reqId = ++arenaReqSeq;
    arenaThinking = true;
    syncBoardToViewPly();
    renderModeHud();

    const cp = getCourseProgress(currentCourse.id);
    const arenaElo = cp.arenaElo || 950;
    const bracket = ratingBracketFromElo(arenaElo);
    const curSettings = getSettings();
    const fen = chess.fen();
    const plyCount = chess.history.length;

    let chosenMoveSpec = null; // SAN or UCI
    let moveSourceText = '';

    try {
      // Opening phase: query Lichess Opening Explorer for realistic human moves
      if (plyCount < 12) {
        const exp = await fetchOpeningExplorer(fen, {
          source: curSettings.explorerSource || 'lichess',
          ratingBand: bracket,
        });
        if (destroyed || reqId !== arenaReqSeq) return;

        if (exp?.opening?.name) arenaOpeningName = exp.opening.name;

        const legals = chess.moves({ verbose: true });
        const validExpMoves = (exp?.moves || [])
          .slice(0, 6)
          .filter((em) =>
            legals.some((lm) => lm.san === em.san || normalizeSan(lm.san) === normalizeSan(em.san))
          );

        if (validExpMoves.length > 0 && (exp.total >= 10 || !exp.live)) {
          const weights = validExpMoves.map((m) => Math.max(0.02, m.playRate || 0.1));
          const totalW = weights.reduce((a, b) => a + b, 0);
          let r = Math.random() * totalW;
          let picked = validExpMoves[0];
          for (let i = 0; i < validExpMoves.length; i++) {
            r -= weights[i];
            if (r <= 0) {
              picked = validExpMoves[i];
              break;
            }
          }
          chosenMoveSpec = picked.san;
          const pct = Math.max(1, Math.round((picked.playRate || 0) * 100));
          arenaSourceLabel = exp.live ? `Lichess ${bracket} DB` : 'Opening Book';
          moveSourceText = `Opponent played ${picked.san} (${pct}% at ${bracket} Elo).`;
        }
      }

      // Out of book or move 7+: switch seamlessly to PeSTO bot scaled to Arena Elo
      if (!chosenMoveSpec) {
        const botMove = await chooseBotMove(fen, arenaElo);
        if (destroyed || reqId !== arenaReqSeq) return;
        chosenMoveSpec = botMove?.uci || botMove?.san || chess.moves()[0] || null;
        arenaSourceLabel = `PeSTO Bot · ${arenaElo} Elo`;
        moveSourceText = `Out of book — Bot (${arenaElo} Elo) played ${botMove?.san || chosenMoveSpec}.`;
      }
    } catch {
      if (destroyed || reqId !== arenaReqSeq) return;
      chosenMoveSpec = chess.moves()[0] || null;
      arenaSourceLabel = `PeSTO Bot · ${arenaElo} Elo`;
      moveSourceText = `Opponent played ${chosenMoveSpec || 'a reply'}.`;
    }

    if (destroyed || reqId !== arenaReqSeq) return;

    // Slight natural pacing beat before placing opponent piece
    setLineTimeout(() => {
      if (destroyed || reqId !== arenaReqSeq) return;
      arenaThinking = false;
      if (!chosenMoveSpec) {
        finishArenaMatch();
        return;
      }
      const played = chess.move(chosenMoveSpec);
      if (!played) {
        const fallback = chess.moves()[0];
        if (!fallback) {
          finishArenaMatch();
          return;
        }
        const fbPlayed = chess.move(fallback);
        playMoveSound(fbPlayed, chess);
        livePly++;
        snapshots.push({
          fen: chess.fen(),
          lastMove: { from: fbPlayed.from, to: fbPlayed.to },
          san: fbPlayed.san,
          ply: livePly,
          note: null,
          color: fbPlayed.color,
        });
      } else {
        playMoveSound(played, chess);
        livePly++;
        snapshots.push({
          fen: chess.fen(),
          lastMove: { from: played.from, to: played.to },
          san: played.san,
          ply: livePly,
          note: null,
          color: played.color,
        });
      }
      viewPly = livePly;
      arenaInRepertoire = checkInCourseRepertoire(chess.getHistorySan());

      if (chess.isGameOver()) {
        finishArenaMatch();
        return;
      }

      coachState = {
        mood: 'idle',
        title: `Move ${arenaPlayerMoves + 1} / ${ARENA_TARGET_MOVES} · ${arenaSourceLabel}`,
        text: `${moveSourceText} ${arenaInRepertoire ? 'You are still in your course repertoire!' : 'New territory — play solid opening chess!'}`,
        wrongMoveSan: null,
        subTag: arenaOpeningName || '',
      };
      syncBoardToViewPly();
      updateTopProgressBar();
      renderAll();

      // Auto-execute queued premove if still legal in the resulting position
      const pm = board.consumePremove();
      if (pm && !destroyed && mode === 'arena' && chess.turn === playerColor) {
        setLineTimeout(() => {
          if (!destroyed && mode === 'arena' && chess.turn === playerColor) {
            handleUserMove({ from: pm.from, to: pm.to, promotion: 'q' });
          }
        }, 40);
      }
    }, 280);
  }

  async function finishArenaMatch() {
    const reqId = ++arenaReqSeq;
    arenaThinking = false;
    arenaFinished = true;
    lineCompleted = true;

    coachState = {
      mood: 'idle',
      title: ' Grading Your Opening…',
      text: 'Evaluating the resulting middlegame position with the engine…',
      wrongMoveSan: null,
      subTag: arenaOpeningName || '',
    };
    syncBoardToViewPly();
    updateTopProgressBar();
    renderAll();

    let evalCp = 0;
    let mateIn = null;
    try {
      const res = await analyzeFen(chess.fen(), analyzeOptions('trainer'));
      if (destroyed || reqId !== arenaReqSeq) return;
      evalCp = res?.evalCp || 0;
      mateIn = res?.mateIn ?? null;
      evalState = { cp: evalCp, mateIn, masked: false };
      renderEvalBarUi();
    } catch {
      if (destroyed || reqId !== arenaReqSeq) return;
    }

    const oldElo = getCourseProgress(currentCourse.id).arenaElo || 950;
    const playerCp = playerColor === 'w' ? evalCp : -evalCp;

    let grade = 'Solid Hold';
    let delta = 6;
    if (chess.isCheckmate()) {
      const playerWon = chess.turn !== playerColor;
      grade = playerWon ? ' Checkmate Victory!' : ' Checkmated';
      delta = playerWon ? 24 : -18;
    } else if (chess.isDraw()) {
      const reason = chess.getDrawReason();
      grade = reason ? ` Draw · ${reason}` : ' Drawn Position';
      delta = 2;
    } else if (playerCp >= 175) {
      grade = ' Crushed It!';
      delta = 18;
    } else if (playerCp >= 60) {
      grade = ' Strong Advantage';
      delta = 12;
    } else if (playerCp >= -55) {
      grade = ' Solid Hold';
      delta = 6;
    } else if (playerCp >= -165) {
      grade = ' Under Pressure';
      delta = -6;
    } else {
      grade = ' Lost Advantage';
      delta = -12;
    }

    const newElo = recordArenaResult(currentCourse.id, delta);
    const evalText = formatEval(evalCp, mateIn);
    arenaSummary = {
      grade,
      delta,
      oldElo,
      newElo,
      evalText,
      openingName: arenaOpeningName || currentCourse.title,
    };

    if (delta > 0) {
      Sound.complete();
      if (getSettings().confetti !== false) fireStarConfetti({ count: 65 });
    } else {
      Sound.wrong();
    }

    coachState = {
      mood: delta >= 0 ? 'complete' : 'wrong',
      title: `Arena Result · ${grade}`,
      text: `Final evaluation: ${evalText} (${delta >= 0 ? '+' : ''}${delta} Elo → ${newElo}). Open the full game in Analysis to review every move!`,
      wrongMoveSan: null,
      subTag: arenaSummary.openingName,
    };
    syncBoardToViewPly();
    renderAll();
  }

  // ---- User Move Validation Across All 7 Modes ----
  function handleUserMove(arg1, arg2, arg3) {
    if (destroyed) return false;
    if (viewPly !== snapshots.length - 1) return false;
    if (lineCompleted || drillFailed || timeEnded || arenaThinking || arenaFinished || practiceAwaitingRating || puzzleSolvedNow) {
      return false;
    }

    const moveObj =
      typeof arg1 === 'object' && arg1 !== null
        ? { from: arg1.from, to: arg1.to, promotion: arg1.promotion || 'q' }
        : { from: arg1, to: arg2, promotion: arg3 || 'q' };

    // Validate legality on a clone first so illegal drops never corrupt state
    const probe = chess.clone();
    const legalCandidate = probe.move(moveObj);
    if (!legalCandidate) return false;

    // 1. ARENA MODE: any legal chess move is played!
    if (mode === 'arena') {
      clearStoredAnnotations();
      const played = chess.move(moveObj);
      playMoveSound(played, chess);
      livePly++;
      arenaPlayerMoves++;
      snapshots.push({
        fen: chess.fen(),
        lastMove: { from: played.from, to: played.to },
        san: played.san,
        ply: livePly,
        note: null,
        color: played.color,
      });
      viewPly = livePly;
      arenaInRepertoire = checkInCourseRepertoire(chess.getHistorySan());
      updateTopProgressBar();

      if (chess.isGameOver() || arenaPlayerMoves >= ARENA_TARGET_MOVES) {
        finishArenaMatch();
      } else {
        triggerArenaOpponentMove();
      }
      return true;
    }

    // 2. PUZZLES MODE
    if (mode === 'puzzles') {
      const puz = coursePuzzles[puzzleIndex];
      const expectedSan = puz.solution[puzzleSolIdx];
      const expectedMove = getExpectedMoveVerbose(expectedSan);
      const isRight =
        normalizeSan(legalCandidate.san) === normalizeSan(expectedSan) ||
        (expectedMove && legalCandidate.from === expectedMove.from && legalCandidate.to === expectedMove.to) ||
        (probe.isCheckmate() && expectedSan.endsWith('#'));

      if (!isRight) {
        Sound.wrong();
        shakeBoard();
        board.setInteractive(false);
        board.setPosition(probe.fen(), { lastMove: { from: legalCandidate.from, to: legalCandidate.to }, checkSq: null });
        board.setHighlights({ [legalCandidate.to]: 'wrong' });
        board.setBadge(legalCandidate.to, { symbol: '?', color: 'var(--bad-strong)', label: 'Wrong move' });

        coachState = {
          mood: 'wrong',
          title: 'Not the Best Tactic',
          text: `You tried ${legalCandidate.san}, but there’s a sharper blow! Re-read the motif (${puz.motif}) or tap Hint.`,
          wrongMoveSan: legalCandidate.san,
          subTag: puz.title,
        };
        renderCoach();

        setLineTimeout(() => {
          syncBoardToViewPly();
        }, 420);
        return false;
      }

      // Correct puzzle move!
      clearStoredAnnotations();
      hintStage = 0;
      const played = chess.move(moveObj);
      playMoveSound(played, chess);
      Sound.correct();
      livePly++;
      snapshots.push({
        fen: chess.fen(),
        lastMove: { from: played.from, to: played.to },
        san: played.san,
        ply: livePly,
        note: 'Best move!',
        color: played.color,
      });
      viewPly = livePly;
      puzzleSolIdx++;
      activeBadges = { [played.to]: { symbol: '★', color: 'var(--good-strong)', label: 'Best move' } };

      if (puzzleSolIdx >= puz.solution.length) {
        puzzleSolvedNow = true;
        lineCompleted = true;
        recordPuzzleSolved(currentCourse.id, puz.id);
        Sound.complete();
        if (getSettings().confetti !== false) fireStarConfetti({ count: 65 });
        coachState = {
          mood: 'complete',
          title: ` Puzzle Solved! · ${puz.motif}`,
          text: puz.explanation,
          wrongMoveSan: null,
          subTag: puz.title,
        };
        syncBoardToViewPly();
        updateTopProgressBar();
        renderAll();
      } else {
        coachState = {
          mood: 'correct',
          title: 'Brilliant! Keep Going…',
          text: `${played.san}! Watch the forced reply and finish the combination!`,
          wrongMoveSan: null,
          subTag: puz.title,
        };
        syncBoardToViewPly();
        updateTopProgressBar();
        renderAll();

        setLineTimeout(() => {
          const replySan = puz.solution[puzzleSolIdx];
          const reply = chess.move(replySan);
          if (reply) {
            playMoveSound(reply, chess);
            livePly++;
            snapshots.push({
              fen: chess.fen(),
              lastMove: { from: reply.from, to: reply.to },
              san: reply.san,
              ply: livePly,
              note: null,
              color: reply.color,
            });
            viewPly = livePly;
            puzzleSolIdx++;
          }
          if (puzzleSolIdx >= puz.solution.length) {
            puzzleSolvedNow = true;
            lineCompleted = true;
            recordPuzzleSolved(currentCourse.id, puz.id);
            Sound.complete();
            if (getSettings().confetti !== false) fireStarConfetti({ count: 65 });
            coachState = {
              mood: 'complete',
              title: ` Puzzle Solved! · ${puz.motif}`,
              text: puz.explanation,
              wrongMoveSan: null,
              subTag: puz.title,
            };
          } else {
            coachState = {
              mood: 'idle',
              title: `Find the Follow-Up! · ${puz.motif}`,
              text: `Opponent responded ${reply?.san || ''}. Finish the tactic!`,
              wrongMoveSan: null,
              subTag: puz.title,
            };
          }
          syncBoardToViewPly();
          updateTopProgressBar();
          renderAll();
        }, 400);
      }
      return true;
    }

    // 3. REPERTOIRE LINE MODES: learn, practice, drill, time, blindfold
    if (mode === 'time' && !timeRunning && !timeEnded) {
      startTimeTrialClock();
    }

    const expectedSan = currentLine?.moves?.[livePly];
    const expectedMove = getExpectedMoveVerbose(expectedSan);
    const isMatch =
      normalizeSan(legalCandidate.san) === normalizeSan(expectedSan) ||
      (expectedMove &&
        legalCandidate.from === expectedMove.from &&
        legalCandidate.to === expectedMove.to &&
        (!expectedMove.promotion || legalCandidate.promotion === expectedMove.promotion));

    if (!isMatch) {
      lineMistakes += 1;
      Sound.wrong();
      shakeBoard();

      // Sudden-death Drill ends immediately on first mistake!
      if (mode === 'drill') {
        drillFailed = true;
        const prevBest = getCourseProgress(currentCourse.id).drillBest || 0;
        drillNewBest = drillStreak > prevBest && drillStreak > 0;
        recordDrillScore(currentCourse.id, currentCourse.title, drillStreak);
        if (drillNewBest && getSettings().confetti !== false) fireStarConfetti({ count: 60 });

        drillFailedInfo = {
          line: currentLine,
          expectedSan,
          playedSan: legalCandidate.san,
        };
        activeHighlights = { [legalCandidate.to]: 'wrong' };
        activeBadges = { [legalCandidate.to]: { symbol: '?', color: 'var(--bad-strong)', label: 'Wrong move' } };
        if (expectedMove) {
          activeArrows = [{ from: expectedMove.from, to: expectedMove.to, color: 'emerald' }];
        }
        coachState = {
          mood: 'wrong',
          title: ' Drill Over!',
          text: `You played ${legalCandidate.san}, but the repertoire move in ${currentLine.name} is ${expectedSan}.`,
          wrongMoveSan: legalCandidate.san,
          subTag: '',
        };
        syncBoardToViewPly();
        renderAll();
        return false;
      }

      // Time Trial penalty: -3s and reset combo
      if (mode === 'time') {
        timeRemainingMs = Math.max(0, timeRemainingMs - 3000);
        timeCombo = 1;
        flashTimeDelta('-3s', 'minus');
        updateTopProgressBar();
        if (timeRemainingMs <= 0) {
          endTimeTrial();
          return false;
        }
      }

      // Flash red wrong square & revert cleanly
      board.setInteractive(false);
      board.setPosition(probe.fen(), { lastMove: { from: legalCandidate.from, to: legalCandidate.to }, checkSq: null });
      board.setHighlights({ [legalCandidate.to]: 'wrong' });
      board.setBadge(legalCandidate.to, { symbol: '?', color: 'var(--bad-strong)', label: 'Wrong move' });

      const moveNote = currentLine?.notes?.[livePly];
      coachState = {
        mood: 'wrong',
        title: `Not Quite — ${legalCandidate.san}`,
        text:
          mode === 'learn' && moveNote
            ? `You played ${legalCandidate.san}. Try again! Remember: ${moveNote}`
            : `You played ${legalCandidate.san}, which leaves the ${currentCourse.title} line. Try another move or use Hint!`,
        wrongMoveSan: legalCandidate.san,
        subTag: '',
      };
      renderCoach();

      setLineTimeout(() => {
        syncBoardToViewPly();
      }, 420);
      return false;
    }

    // ---- Correct Repertoire Move! ----
    const elapsed = Math.max(200, Date.now() - moveStartTs);
    moveTimesMs.push(elapsed);

    clearStoredAnnotations();
    hintStage = 0;
    const played = chess.move(moveObj);
    playMoveSound(played, chess);
    const playedNote = currentLine?.notes?.[livePly] || null;
    livePly++;
    snapshots.push({
      fen: chess.fen(),
      lastMove: { from: played.from, to: played.to },
      san: played.san,
      ply: livePly,
      note: playedNote,
      color: played.color,
    });
    viewPly = livePly;
    const moveNum = Math.ceil(livePly / 2);
    blindfoldLastMoveText = `${moveNum}${played.color === 'w' ? '.' : '...'}${played.san}`;

    activeBadges = { [played.to]: { symbol: '✓', color: 'var(--good-strong)', label: 'Correct move' } };

    // Reveal reinforcement note on Practice after a correct move
    if (mode === 'practice' && playedNote) {
      coachState = {
        mood: 'correct',
        title: `✓ ${played.san} — Nice Recall!`,
        text: playedNote,
        wrongMoveSan: null,
        subTag: '',
      };
    }

    updateTopProgressBar();
    prepareCurrentTurn();
    return true;
  }

  // ---- Hint / Solve Action ----
  function handleHintOrSolve() {
    if (mode === 'drill' || drillFailed || timeEnded || arenaThinking || arenaFinished || practiceAwaitingRating || practiceSessionDone) {
      return;
    }

    // If line/puzzle is completed, button acts as Next / Restart
    if (lineCompleted || puzzleSolvedNow) {
      advanceNext();
      return;
    }

    // Return to live ply first if inspecting
    if (viewPly !== snapshots.length - 1) {
      viewPly = snapshots.length - 1;
      syncBoardToViewPly();
    }

    // In Arena mode: offer an engine suggestion arrow!
    if (mode === 'arena') {
      analyzeFen(chess.fen(), analyzeOptions('trainer'))
        .then((res) => {
          if (destroyed || !res?.lines?.length) return;
          const best = res.lines[0];
          const from = best.uci.slice(0, 2);
          const to = best.uci.slice(2, 4);
          activeArrows = [{ from, to, color: 'emerald' }];
          activeHighlights = { [from]: 'correct' };
          applyBoardAnnotations();
          showToast(`Engine idea: ${best.san}`, 'info');
        })
        .catch(() => {});
      return;
    }

    const targetSan =
      mode === 'puzzles'
        ? coursePuzzles[puzzleIndex]?.solution?.[puzzleSolIdx]
        : currentLine?.moves?.[livePly];
    const exp = getExpectedMoveVerbose(targetSan);
    if (!exp) return;

    if (hintStage === 0) {
      // Step 1: Highlight origin square + arrow, morph button into Solve
      hintStage = 1;
      lineHints += 1;
      activeHighlights = { [exp.from]: 'hint' };
      activeArrows = [{ from: exp.from, to: exp.to, color: 'amber' }];
      applyBoardAnnotations();
      if (mode === 'blindfold') {
        board.peek(1500);
      }
      coachState = {
        ...coachState,
        title: ' Hint Active',
        text: `Look closely at the piece on ${exp.from} (move to ${exp.to}). Click Solve to play it automatically!`,
      };
      renderCoach();
      renderToolbar();
    } else {
      // Step 2: Solve — auto-play the exact move!
      hintStage = 0;
      handleUserMove({ from: exp.from, to: exp.to, promotion: exp.promotion || 'q' });
    }
  }

  function advanceNext() {
    if (mode === 'puzzles') {
      loadPuzzle(puzzleIndex + 1);
      return;
    }
    if (mode === 'arena') {
      startArenaMatch();
      return;
    }
    if (mode === 'drill') {
      drillStreak = 0;
      drillFailed = false;
      drillNewBest = false;
      drillFailedInfo = null;
      loadLineSession(pickRandomLine(null), currentCourse);
      return;
    }
    if (mode === 'time') {
      resetTimeTrial();
      return;
    }
    if (mode === 'practice') {
      if (practiceSessionDone) {
        buildPracticeQueue();
        startCurrentPracticeCard();
      } else {
        loadLineSession(currentLine, currentCourse);
      }
      return;
    }

    // Learn & Blindfold: jump to next line in active depth tier (preferring next undiscovered in Learn)
    refreshActiveLines();
    if (mode === 'learn') {
      const cp = getCourseProgress(currentCourse.id);
      const nextUndiscIdx = activeLines.findIndex((l, i) => i > lineIndex && !cp.discovered?.[l.id]);
      if (nextUndiscIdx >= 0) {
        lineIndex = nextUndiscIdx;
      } else {
        lineIndex = (lineIndex + 1) % activeLines.length;
      }
    } else {
      lineIndex = (lineIndex + 1) % activeLines.length;
    }
    loadLineSession(activeLines[lineIndex], currentCourse);
  }

  function restartCurrent() {
    if (mode === 'puzzles') {
      loadPuzzle(puzzleIndex);
    } else if (mode === 'arena') {
      startArenaMatch();
    } else if (mode === 'drill') {
      drillStreak = 0;
      drillFailed = false;
      drillNewBest = false;
      drillFailedInfo = null;
      loadLineSession(pickRandomLine(null), currentCourse);
    } else if (mode === 'time') {
      resetTimeTrial();
    } else if (currentLine) {
      loadLineSession(currentLine, currentCourse);
    }
  }

  // ---- Practice / Global Review Queue Progression ----
  function startCurrentPracticeCard() {
    if (!practiceQueue.length || practicePos >= practiceQueue.length) {
      practiceSessionDone = true;
      practiceAwaitingRating = false;
      lineCompleted = true;
      if (practiceCompletedCount > 0 && getSettings().confetti !== false) {
        fireStarConfetti({ count: 70 });
        Sound.complete();
      }
      coachState = {
        mood: 'complete',
        title: practiceCompletedCount > 0 ? ' Review Queue Complete!' : 'All Caught Up!',
        text:
          practiceCompletedCount > 0
            ? `You reviewed ${practiceCompletedCount} opening line${practiceCompletedCount === 1 ? '' : 's'}. Well done!`
            : isGlobalReview
              ? 'Zero lines are currently due across your courses! Learn a new opening line or practice ahead.'
              : 'All lines in this tier are paused or up to date.',
        wrongMoveSan: null,
        subTag: '',
      };
      renderAll();
      return;
    }

    const item = practiceQueue[practicePos];
    practiceSessionDone = false;
    loadLineSession(item.line, item.course);
  }

  function submitFsrsRating(rating) {
    if (!practiceAwaitingRating || !practiceQueue[practicePos]) return;
    const item = practiceQueue[practicePos];
    const res = recordPracticeReview(item.course.id, item.line.id, rating);
    practiceCompletedCount += 1;
    if (lineMistakes === 0 && lineHints === 0) practiceCleanCount += 1;

    if (res.incrementedStreak) {
      streakBannerData = { streak: res.streak, ignited: res.streak === 1 };
      Sound.streak();
    }

    const intStr = formatInterval(res.card.scheduledDays);
    showToast(
      rating === Rating.Again
        ? 'Re-queued in this session for another pass!'
        : `Scheduled next review in ${intStr}`,
      rating === Rating.Again ? 'warning' : 'success'
    );

    if (rating === Rating.Again) {
      // Re-insert 2 cards ahead (or at end) so user masters it before leaving
      const insertAt = Math.min(practiceQueue.length, practicePos + 3);
      practiceQueue.splice(insertAt, 0, { ...item, card: res.card });
    }

    practiceAwaitingRating = false;
    practicePos += 1;
    startCurrentPracticeCard();
  }

  // ---- Mode Switcher ----
  function switchMode(newMode) {
    if (!VALID_MODE_IDS.has(newMode)) return;
    if (isGlobalReview && newMode !== 'practice') {
      const targetCourse = currentCourse || allCourses[0];
      if (targetCourse) navigate(`/opening/${targetCourse.slug}?mode=${newMode}`);
      return;
    }

    clearLineTimeouts();
    clearTimeTrialClock();
    openPopover = null;
    mode = newMode;
    streakBannerData = null;
    drillStreak = 0;
    drillFailed = false;
    drillNewBest = false;
    drillFailedInfo = null;
    timeEnded = false;
    timeRunning = false;
    arenaFinished = false;
    arenaThinking = false;
    arenaSummary = null;
    practiceSessionDone = false;
    practiceAwaitingRating = false;
    puzzleSolvedNow = false;

    board.setBlindfold(mode === 'blindfold');

    if (mode === 'learn' || mode === 'blindfold') {
      refreshActiveLines();
      lineIndex = Math.min(lineIndex, Math.max(0, activeLines.length - 1));
      loadLineSession(activeLines[lineIndex], currentCourse);
    } else if (mode === 'practice') {
      buildPracticeQueue();
      startCurrentPracticeCard();
    } else if (mode === 'drill') {
      loadLineSession(pickRandomLine(null), currentCourse);
    } else if (mode === 'time') {
      resetTimeTrial();
    } else if (mode === 'puzzles') {
      loadPuzzle(0);
    } else if (mode === 'arena') {
      startArenaMatch();
    }
  }

  // ---- Rendering Functions ----
  function renderHeader() {
    const modeMeta = MODES.find((m) => m.id === mode) || MODES[0];
    const pillLabel = isGlobalReview ? ' Global Review' : `${modeMeta.icon} ${modeMeta.label}`;

    // Course Switcher Label
    const courseTitle = currentCourse ? currentCourse.title : 'All Courses';
    const courseColorDot = currentCourse
      ? `<span class="tr-color-dot ${currentCourse.color || 'w'}"></span>`
      : '';

    // Line Picker Button Label
    let lineBtnText = '';
    if (isGlobalReview) {
      lineBtnText = `Due ${Math.min(practicePos + 1, practiceQueue.length)} / ${practiceQueue.length}`;
    } else if (mode === 'puzzles') {
      lineBtnText = `#${puzzleIndex + 1} / ${coursePuzzles.length} ▾`;
    } else if (mode === 'arena') {
      const elo = getCourseProgress(currentCourse.id).arenaElo || 950;
      lineBtnText = `${elo} Elo`;
    } else if (mode === 'practice') {
      lineBtnText = `${Math.min(practicePos + 1, practiceQueue.length)} / ${practiceQueue.length} ▾`;
    } else {
      const idx = Math.max(0, activeLines.findIndex((l) => l.id === currentLine?.id));
      lineBtnText = `#${idx + 1} / ${activeLines.length} ▾`;
    }

    headerEl.innerHTML = `
      <div class="tr-dropdown-wrap">
        <button type="button" class="tr-mode-pill" data-mode="${mode}" id="tr-header-mode-btn" title="Switch training mode">
          <span>${pillLabel}</span>
          ${isGlobalReview ? '' : '<span>▾</span>'}
        </button>
        ${openPopover === 'header-modes' ? renderModesPopoverHtml(false) : ''}
      </div>

      <div class="tr-dropdown-wrap">
        <button type="button" class="tr-course-btn" id="tr-course-switch-btn" title="Switch course">
          ${courseColorDot}
          <span class="tr-course-btn-title">${escapeHtml(courseTitle)}</span>
          <span style="font-size:11px">▾</span>
        </button>
        ${openPopover === 'courses' ? renderCoursesPopoverHtml() : ''}
      </div>

      <div class="tr-dropdown-wrap" style="margin-left:auto">
        <button type="button" class="tr-line-btn" id="tr-line-pick-btn" title="Browse lines in this tier">
          ${escapeHtml(lineBtnText)}
        </button>
        ${openPopover === 'lines' ? renderLinesPopoverHtml() : ''}
      </div>
    `;

    // Wire Header Events
    headerEl.querySelector('#tr-header-mode-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isGlobalReview) return;
      openPopover = openPopover === 'header-modes' ? null : 'header-modes';
      renderHeader();
      renderToolbar();
    });

    headerEl.querySelector('#tr-course-switch-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPopover = openPopover === 'courses' ? null : 'courses';
      renderHeader();
      renderToolbar();
    });

    headerEl.querySelector('#tr-line-pick-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isGlobalReview || mode === 'arena') return;
      openPopover = openPopover === 'lines' ? null : 'lines';
      renderHeader();
      renderToolbar();
    });

    // Wire Popover Interactions
    wirePopoverEvents(headerEl);
  }

  function renderCoursesPopoverHtml() {
    const courses = getAllCourses();
    const rows = courses
      .map((c) => {
        const stats = getCourseStats(c);
        const pct = stats.total > 0 ? Math.round((stats.discovered / stats.total) * 100) : 0;
        const active = currentCourse && c.id === currentCourse.id;
        return `
          <button type="button" class="tr-pop-item ${active ? 'is-active' : ''}" data-pick-course="${escapeHtml(c.slug)}">
            ${buildProgressRingSvg(pct, 26)}
            <div class="tr-pop-meta">
              <div class="tr-pop-title">
                <span class="tr-color-dot ${c.color || 'w'}" style="display:inline-block;margin-right:5px;vertical-align:middle"></span>
                ${escapeHtml(c.title)}
              </div>
              <div class="tr-pop-sub">${stats.discovered}/${stats.total} learned${stats.due > 0 ? ` · <span style="color:var(--accent)">${stats.due} due</span>` : ''}</div>
            </div>
            ${active ? '<span style="color:var(--accent);font-weight:900">✓</span>' : ''}
          </button>`;
      })
      .join('');

    return `
      <div class="tr-popover" data-popover-box="1">
        <div class="tr-popover-head">
          <span>Switch Opening Course</span>
          <span style="color:var(--fg-muted)">${courses.length} Courses</span>
        </div>
        <div class="tr-popover-list">${rows}</div>
      </div>`;
  }

  function renderLinesPopoverHtml() {
    if (mode === 'puzzles') {
      const cp = getCourseProgress(currentCourse.id);
      const rows = coursePuzzles
        .map((p, i) => {
          const solved = Boolean(cp.puzzlesSolved?.[p.id]);
          return `
            <button type="button" class="tr-pop-item ${i === puzzleIndex ? 'is-active' : ''}" data-pick-puzzle="${i}">
              <span class="tr-status-dot ${solved ? 'mastered' : 'new'}"></span>
              <div class="tr-pop-meta">
                <div class="tr-pop-title">${escapeHtml(p.title)}</div>
                <div class="tr-pop-sub">${escapeHtml(p.motif)} · ${p.solution.length} move${p.solution.length === 1 ? '' : 's'}</div>
              </div>
              ${solved ? '<span style="color:var(--good);font-weight:900">✓</span>' : ''}
            </button>`;
        })
        .join('');
      return `
        <div class="tr-popover align-right" data-popover-box="1">
          <div class="tr-popover-head"><span>Opening Puzzles</span><span>${coursePuzzles.length} total</span></div>
          <div class="tr-popover-list">${rows}</div>
        </div>`;
    }

    refreshActiveLines();
    const cp = getCourseProgress(currentCourse.id);
    const now = Date.now();
    const depthName = DEPTH_LABELS[cp.depth || 'essentials'] || 'Essentials';

    const rows = activeLines
      .map((l, idx) => {
        const disc = Boolean(cp.discovered?.[l.id]);
        const card = cp.cards?.[l.id];
        const paused = Boolean(cp.pausedLines?.[l.id]);
        const priority = Boolean(cp.priorityLines?.[l.id]);
        const active = currentLine && l.id === currentLine.id;

        let dotClass = 'new';
        let retHtml = '<span class="tr-ret-pill">New</span>';
        if (disc) {
          if (card && card.state === CardState.Review && card.stability >= 5 && !isCardDue(card, now)) {
            dotClass = 'mastered';
          } else if (!card || isCardDue(card, now)) {
            dotClass = 'due';
          } else {
            dotClass = 'learning';
          }

          if (card && card.stability > 0) {
            const ret = Math.round(getRetrievability(card, now) * 100);
            const cls = isCardDue(card, now) ? 'due' : ret >= 85 ? 'good' : 'warn';
            retHtml = `<span class="tr-ret-pill ${cls}" title="FSRS Retrievability">${ret}%</span>`;
          } else {
            retHtml = '<span class="tr-ret-pill due">Due</span>';
          }
        }

        let pgnStr = '';
        if (showLinePgns) {
          pgnStr = l.moves
            .map((m, mi) => (mi % 2 === 0 ? `${Math.floor(mi / 2) + 1}. ${m}` : m))
            .join(' ');
        }

        return `
          <div class="tr-pop-item ${active ? 'is-active' : ''} ${paused ? 'is-paused' : ''}" data-pick-line-row="${escapeHtml(l.id)}">
            <span class="tr-status-dot ${dotClass}"></span>
            <div class="tr-pop-meta" data-pick-line="${escapeHtml(l.id)}">
              <div class="tr-pop-title">${idx + 1}. ${escapeHtml(l.name)}</div>
              <div class="tr-pop-sub">${Math.ceil(l.moves.length / 2)} moves${paused ? ' · Paused' : ''}</div>
              ${showLinePgns ? `<div class="tr-pop-pgn">${escapeHtml(pgnStr)}</div>` : ''}
            </div>
            ${retHtml}
            <button type="button" class="tr-icon-mini-btn ${priority ? 'is-on-star' : ''}" data-toggle-star="${escapeHtml(l.id)}" title="${priority ? 'Remove priority' : 'Prioritize line in Practice'}" aria-label="Prioritize line">★</button>
            <button type="button" class="tr-icon-mini-btn ${paused ? 'is-on-pause' : ''}" data-toggle-pause="${escapeHtml(l.id)}" title="${paused ? 'Resume line' : 'Pause line in Practice/Drill'}">⏸</button>
          </div>`;
      })
      .join('');

    return `
      <div class="tr-popover align-right" data-popover-box="1">
        <div class="tr-popover-head">
          <button type="button" class="tr-toggle-pill" id="tr-pop-depth-btn" title="How much to learn">
             ${escapeHtml(depthName)} (${activeLines.length})
          </button>
          <button type="button" class="tr-toggle-pill ${showLinePgns ? 'is-on' : ''}" id="tr-toggle-pgns-btn">
            Show PGNs
          </button>
        </div>
        <div class="tr-popover-list">${rows}</div>
      </div>`;
  }

  function renderModesPopoverHtml(upward = true) {
    const rows = MODES.map(
      (m) => `
        <button type="button" class="tr-pop-item ${m.id === mode ? 'is-active' : ''}" data-pick-mode="${m.id}">
          <span style="font-size:17px">${m.icon}</span>
          <div class="tr-pop-meta">
            <div class="tr-pop-title">${escapeHtml(m.label)}</div>
            <div class="tr-pop-sub">${escapeHtml(m.desc)}</div>
          </div>
          ${m.id === mode ? '<span style="color:var(--accent);font-weight:900">✓</span>' : ''}
        </button>`
    ).join('');

    return `
      <div class="tr-popover ${upward ? 'pos-up' : ''}" data-popover-box="1">
        <div class="tr-popover-head"><span>Training Modes</span><span>7 Free Modes</span></div>
        <div class="tr-popover-list">${rows}</div>
      </div>`;
  }

  function wirePopoverEvents(scopeEl) {
    scopeEl.querySelectorAll('[data-popover-box]').forEach((box) => {
      box.addEventListener('click', (e) => e.stopPropagation());
    });

    scopeEl.querySelectorAll('[data-pick-course]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.pickCourse;
        openPopover = null;
        const suffix = !isGlobalReview && mode !== 'learn' ? `?mode=${mode}` : '';
        navigate(`/opening/${slug}${suffix}`);
      });
    });

    scopeEl.querySelectorAll('[data-pick-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchMode(btn.dataset.pickMode);
      });
    });

    scopeEl.querySelectorAll('[data-pick-puzzle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openPopover = null;
        loadPuzzle(parseInt(btn.dataset.pickPuzzle, 10) || 0);
      });
    });

    scopeEl.querySelector('#tr-toggle-pgns-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      showLinePgns = !showLinePgns;
      renderHeader();
    });

    scopeEl.querySelector('#tr-pop-depth-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPopover = null;
      renderHeader();
      triggerDepthModal();
    });

    scopeEl.querySelectorAll('[data-pick-line]').forEach((el) => {
      el.addEventListener('click', () => {
        const lid = el.dataset.pickLine;
        const idx = activeLines.findIndex((l) => l.id === lid);
        if (idx >= 0) {
          lineIndex = idx;
          openPopover = null;
          if (mode === 'practice') {
            const qIdx = practiceQueue.findIndex((q) => q.line.id === lid);
            if (qIdx >= 0) {
              practicePos = qIdx;
              startCurrentPracticeCard();
            } else {
              const cp = getCourseProgress(currentCourse.id);
              practiceQueue.unshift({
                course: currentCourse,
                line: activeLines[idx],
                card: cp.cards?.[lid] || createCard(Date.now()),
                isDue: true,
                isPriority: Boolean(cp.priorityLines?.[lid]),
              });
              practicePos = 0;
              startCurrentPracticeCard();
            }
          } else {
            loadLineSession(activeLines[idx], currentCourse);
          }
        }
      });
    });

    scopeEl.querySelectorAll('[data-toggle-star]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const lid = btn.dataset.toggleStar;
        const on = toggleLinePriority(currentCourse.id, lid);
        showToast(on ? 'Line starred as priority ' : 'Priority removed', 'info');
        renderHeader();
        renderModeHud();
      });
    });

    scopeEl.querySelectorAll('[data-toggle-pause]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const lid = btn.dataset.togglePause;
        const on = toggleLinePaused(currentCourse.id, lid);
        showToast(on ? 'Line paused in Practice & Drill ⏸' : 'Line resumed ▶', 'info');
        renderHeader();
        renderModeHud();
      });
    });
  }

  function renderLineSubtitle() {
    if (mode === 'puzzles') {
      const puz = coursePuzzles[puzzleIndex];
      lineSubEl.innerHTML = `
        <div class="tr-line-name">${escapeHtml(puz?.title || 'Opening Puzzles')}</div>
        <span class="tr-tier-chip" style="cursor:default">${escapeHtml(puz?.motif || 'Tactic')}</span>`;
      return;
    }
    if (mode === 'arena') {
      lineSubEl.innerHTML = `
        <div class="tr-line-name">${escapeHtml(arenaOpeningName || `${currentCourse.title} Sparring`)}</div>
        <span class="tr-tier-chip" style="cursor:default">${arenaInRepertoire ? ' In Repertoire' : ' Out of Book'}</span>`;
      return;
    }
    if (!currentLine) {
      lineSubEl.innerHTML = '';
      return;
    }
    const cp = getCourseProgress(currentCourse.id);
    const depthLabel = DEPTH_LABELS[cp.depth || 'essentials'] || 'Essentials';
    const displayLineName =
      mode === 'drill' && !lineCompleted && !drillFailed && livePly < 6
        ? 'Mystery Variation (Shuffle)'
        : currentLine.name;

    lineSubEl.innerHTML = `
      <div class="tr-line-name" title="${escapeHtml(displayLineName)}">${escapeHtml(displayLineName)}</div>
      ${
        isGlobalReview
          ? `<span class="tr-tier-chip" style="cursor:default">${currentCourse.color === 'w' ? 'White' : 'Black'}</span>`
          : `<button type="button" class="tr-tier-chip" id="tr-depth-chip" title="How much to learn">${escapeHtml(depthLabel)} ▾</button>`
      }`;

    lineSubEl.querySelector('#tr-depth-chip')?.addEventListener('click', triggerDepthModal);
  }

  function renderModeHud() {
    spaceKbdHintEl.style.display = mode === 'blindfold' ? '' : 'none';

    if (mode === 'practice' && !practiceSessionDone && practiceQueue[practicePos]) {
      const item = practiceQueue[practicePos];
      const cp = getCourseProgress(item.course.id);
      const card = cp.cards?.[item.line.id] || item.card || createCard(Date.now());
      const now = Date.now();
      const hasReview = card.reps > 0 && card.stability > 0;
      const retPct = hasReview ? Math.round(getRetrievability(card, now) * 100) : 0;
      const stabStr = hasReview ? `${card.stability.toFixed(1)}d` : 'New';
      const isStar = Boolean(cp.priorityLines?.[item.line.id]);
      const isPaused = Boolean(cp.pausedLines?.[item.line.id]);

      modeHudEl.innerHTML = `
        <div class="tr-hud-card">
          <div class="tr-hud-row">
            <div class="tr-fsrs-bar-wrap">
              <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:800">
                <span style="color:var(--fg-muted)">Memory Strength</span>
                <span style="color:${retPct >= 80 ? 'var(--good)' : 'var(--accent)'}">${hasReview ? `${retPct}%` : 'First Review'}</span>
              </div>
              <div class="tr-fsrs-bar">
                <div class="tr-fsrs-bar-fill" style="width:${hasReview ? retPct : 12}%"></div>
              </div>
            </div>
            <span class="tr-stat-pill" title="FSRS-5 Memory Stability"> ${stabStr}</span>
            <span class="tr-stat-pill" title="Queue Progress">${practicePos + 1}/${practiceQueue.length}</span>
            <div style="display:flex;gap:2px">
              <button type="button" class="tr-icon-mini-btn ${isStar ? 'is-on-star' : ''}" id="tr-hud-star" title="Toggle Priority" aria-label="Toggle priority">★</button>
              <button type="button" class="tr-icon-mini-btn ${isPaused ? 'is-on-pause' : ''}" id="tr-hud-pause" title="Pause Line">⏸</button>
            </div>
          </div>
          ${practiceEarlyMode ? '<div style="margin-top:6px;font-size:11px;color:var(--fg-muted);font-weight:700"> All due cards done — practicing ahead early!</div>' : ''}
        </div>`;

      modeHudEl.querySelector('#tr-hud-star')?.addEventListener('click', () => {
        const on = toggleLinePriority(item.course.id, item.line.id);
        showToast(on ? 'Starred as priority ' : 'Priority removed', 'info');
        renderModeHud();
      });
      modeHudEl.querySelector('#tr-hud-pause')?.addEventListener('click', () => {
        const on = toggleLinePaused(item.course.id, item.line.id);
        showToast(on ? 'Line paused ⏸' : 'Line resumed ▶', 'info');
        renderModeHud();
      });
      return;
    }

    if (mode === 'drill') {
      const best = getCourseProgress(currentCourse.id).drillBest || 0;
      modeHudEl.innerHTML = `
        <div class="tr-hud-card">
          <div class="tr-hud-row">
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-size:24px;line-height:1"></span>
              <div>
                <div class="tr-drill-streak">x${drillStreak}</div>
                <div style="font-size:11px;color:var(--fg-muted);font-weight:700">Sudden-Death Streak</div>
              </div>
            </div>
            <span class="tr-stat-pill"> Best: x${Math.max(best, drillStreak)}</span>
          </div>
        </div>`;
      return;
    }

    if (mode === 'time') {
      const secs = (timeRemainingMs / 1000).toFixed(1);
      const pct = Math.max(0, Math.min(100, (timeRemainingMs / 60000) * 100));
      const urgency = timeRemainingMs <= 7000 ? 'danger' : timeRemainingMs <= 15000 ? 'warn' : '';
      const best = getCourseProgress(currentCourse.id).timeBest || 0;

      modeHudEl.innerHTML = `
        <div class="tr-hud-card">
          <div class="tr-hud-row">
            <div style="display:flex;align-items:center;gap:8px">
              <span id="tr-time-clock" class="tr-time-clock ${urgency}">${secs}s</span>
              ${timeDeltaFlash ? `<span class="tr-time-delta ${timeDeltaFlash.type}">${timeDeltaFlash.text}</span>` : ''}
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              <span class="tr-stat-pill">✓ ${timeScore}</span>
              <span class="tr-stat-pill" style="${timeCombo >= 2 ? 'color:var(--warn);border:1px solid color-mix(in srgb, var(--warn) 35%, transparent)' : ''}"> x${timeCombo}</span>
              <span class="tr-stat-pill"> ${Math.max(best, timeScore)}</span>
            </div>
          </div>
          <div class="tr-time-bar">
            <div id="tr-time-bar-fill" class="tr-time-bar-fill ${urgency}" style="width:${pct.toFixed(1)}%"></div>
          </div>
        </div>`;
      updateTimeClockDom();
      return;
    }

    if (mode === 'puzzles') {
      const cp = getCourseProgress(currentCourse.id);
      const solvedCount = coursePuzzles.filter((p) => cp.puzzlesSolved?.[p.id]).length;
      const pills = coursePuzzles
        .map((p, idx) => {
          const solved = Boolean(cp.puzzlesSolved?.[p.id]);
          return `<button type="button" class="tr-puz-pill ${idx === puzzleIndex ? 'is-active' : ''} ${solved ? 'is-solved' : ''}" data-puz-idx="${idx}">${solved ? '✓ ' : ''}#${idx + 1}</button>`;
        })
        .join('');

      modeHudEl.innerHTML = `
        <div class="tr-hud-card">
          <div class="tr-hud-row">
            <span style="font-size:12.5px;font-weight:800;color:var(--accent)"> Course Tactical Traps</span>
            <span class="tr-stat-pill">${solvedCount} / ${coursePuzzles.length} Solved</span>
          </div>
          <div class="tr-puzzle-pills">${pills}</div>
        </div>`;

      modeHudEl.querySelectorAll('[data-puz-idx]').forEach((btn) => {
        btn.addEventListener('click', () => loadPuzzle(parseInt(btn.dataset.puzIdx, 10) || 0));
      });
      return;
    }

    if (mode === 'arena') {
      const cp = getCourseProgress(currentCourse.id);
      const elo = cp.arenaElo || 950;
      modeHudEl.innerHTML = `
        <div class="tr-hud-card">
          <div class="tr-hud-row">
            <span class="tr-stat-pill" style="color:var(--bad)"> ${elo} Elo</span>
            <span class="tr-stat-pill">${escapeHtml(arenaSourceLabel)}</span>
            <span class="tr-stat-pill">Move ${Math.min(arenaPlayerMoves, ARENA_TARGET_MOVES)}/${ARENA_TARGET_MOVES}</span>
          </div>
          ${arenaThinking ? '<div style="margin-top:6px;font-size:11.5px;color:var(--accent);font-weight:700">⏳ Opponent selecting practical move…</div>' : ''}
        </div>`;
      return;
    }

    if (mode === 'blindfold') {
      modeHudEl.innerHTML = `
        <div class="tr-hud-card">
          <div class="tr-blindfold-bar">
            <div>
              <div style="font-size:11px;font-weight:800;color:var(--fg-muted);text-transform:uppercase">Last Move</div>
              <div class="tr-last-move-big">${escapeHtml(blindfoldLastMoveText || 'Start Position')}</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              <span class="tr-stat-pill">Peeks: ${blindfoldPeeks}</span>
              <button type="button" class="tr-btn tr-btn-primary tr-btn-sm" id="tr-peek-btn">
                 Peek (2s) <kbd class="tr-kbd">Space</kbd>
              </button>
            </div>
          </div>
        </div>`;

      modeHudEl.querySelector('#tr-peek-btn')?.addEventListener('click', triggerBlindfoldPeek);
      return;
    }

    modeHudEl.innerHTML = '';
  }

  function triggerBlindfoldPeek() {
    if (mode !== 'blindfold') return;
    blindfoldPeeks += 1;
    board.peek(2000);
    renderModeHud();
  }

  function renderStreakBanner() {
    if (!streakBannerData) {
      streakSlotEl.innerHTML = '';
      return;
    }
    const { streak, ignited } = streakBannerData;
    streakSlotEl.innerHTML = `
      <div class="tr-streak-banner">
        <div class="tr-streak-flame"></div>
        <div>
          <div class="tr-streak-title">${ignited ? 'Streak Ignited!' : `${streak} Day Streak!`}</div>
          <div class="tr-streak-sub">You kept your daily opening habit alive — great consistency!</div>
        </div>
      </div>`;
  }

  function renderCoach() {
    const showInspectNote = viewPly < snapshots.length - 1;
    const snap = snapshots[viewPly];
    const title = showInspectNote
      ? `Move ${Math.ceil(viewPly / 2)} · Inspecting ${snap?.san || 'Start'}`
      : coachState.title;

    const rawText = showInspectNote
      ? snap?.note || `Viewing position after ${snap?.san || 'start of game'}.`
      : coachState.hiddenNote && noteTapRevealed
        ? coachState.hiddenNote
        : coachState.text;

    const defaultChipColor = showInspectNote ? snap?.color || playerColor : playerColor;
    const bodyHtml = formatCoachTextWithSanChips(rawText, defaultChipColor);

    const showTapReveal = !showInspectNote && coachState.hiddenNote && !noteTapRevealed;
    const showWrongHelpers =
      !showInspectNote &&
      coachState.mood === 'wrong' &&
      mode !== 'drill' &&
      mode !== 'arena' &&
      !lineCompleted &&
      !timeEnded;

    const showNextCta =
      !showInspectNote &&
      ((mode === 'learn' && lineCompleted) ||
        (mode === 'blindfold' && lineCompleted) ||
        (mode === 'puzzles' && puzzleSolvedNow));

    coachSlotEl.innerHTML = `
      <div class="tr-coach-card" data-mood="${showInspectNote ? 'idle' : coachState.mood}">
        <div class="tr-mascot-wrap">${MASCOT_SVG}</div>
        <div class="tr-coach-body">
          <div class="tr-coach-title">
            <span>${escapeHtml(title)}</span>
            ${coachState.subTag ? `<span class="tr-ret-pill due">${escapeHtml(coachState.subTag)}</span>` : ''}
          </div>
          <div class="tr-coach-text">${bodyHtml}</div>
          <div class="tr-coach-actions">
            ${showTapReveal ? '<button type="button" class="tr-btn tr-btn-sm" id="tr-tap-reveal-note"> Reveal Coach Note</button>' : ''}
            ${
              showWrongHelpers
                ? `<button type="button" class="tr-btn tr-btn-sm" id="tr-wrong-hint"> Hint</button>
                   <button type="button" class="tr-btn tr-btn-sm" id="tr-wrong-solve"> Solve</button>`
                : ''
            }
            ${
              showNextCta
                ? `<button type="button" class="tr-btn tr-btn-emerald tr-btn-sm" id="tr-coach-next">${
                    mode === 'puzzles' ? 'Next Puzzle →' : 'Next Line →'
                  }</button>
                   <button type="button" class="tr-btn tr-btn-sm" id="tr-coach-replay">↻ Replay</button>`
                : ''
            }
          </div>
        </div>
      </div>`;

    // Wire interactive SAN chip hover & click highlighting!
    coachSlotEl.querySelectorAll('.tr-san-chip').forEach((chip) => {
      const sq = chip.dataset.sq;
      const san = chip.dataset.san;
      const highlightChip = (persist = false) => {
        if (!sq) return;
        const disp = getDisplayedChess();
        const legalMatch = disp
          .moves({ verbose: true })
          .find((m) => m.san === san || normalizeSan(m.san) === normalizeSan(san));

        const nextHl = { ...activeHighlights, [sq]: 'selected' };
        const nextArrows = legalMatch
          ? [...activeArrows, { from: legalMatch.from, to: legalMatch.to, color: 'violet' }]
          : activeArrows;
        applyBoardAnnotations(nextArrows, nextHl, true);

        if (persist) {
          board.setBadge(sq, { symbol: '●', color: 'var(--accent-strong)', label: san || sq });
          setUiTimeout(() => {
            if (viewPly === snapshots.length - 1) applyBoardAnnotations();
          }, 1200);
        }
      };

      chip.addEventListener('mouseenter', () => highlightChip(false));
      chip.addEventListener('mouseleave', () => {
        if (viewPly === snapshots.length - 1) applyBoardAnnotations();
        else board.clearAnnotations();
      });
      chip.addEventListener('click', () => highlightChip(true));
    });

    coachSlotEl.querySelector('#tr-tap-reveal-note')?.addEventListener('click', () => {
      noteTapRevealed = true;
      renderCoach();
    });
    coachSlotEl.querySelector('#tr-wrong-hint')?.addEventListener('click', () => {
      hintStage = 0;
      handleHintOrSolve();
    });
    coachSlotEl.querySelector('#tr-wrong-solve')?.addEventListener('click', () => {
      hintStage = 1;
      handleHintOrSolve();
    });
    coachSlotEl.querySelector('#tr-coach-next')?.addEventListener('click', advanceNext);
    coachSlotEl.querySelector('#tr-coach-replay')?.addEventListener('click', restartCurrent);
  }

  function renderMiddlegamePlan() {
    const showPlan =
      lineCompleted &&
      !drillFailed &&
      !timeEnded &&
      !arenaFinished &&
      !practiceSessionDone &&
      mode !== 'puzzles' &&
      currentLine;

    if (!showPlan) {
      planSlotEl.innerHTML = '';
      return;
    }

    const plan =
      currentLine.plan ||
      currentCourse?.middlegamePlans?.[0] ||
      'Develop your remaining pieces smoothly, keep your king safe, and fight for the center.';

    planSlotEl.innerHTML = `
      <div class="tr-plan-box">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
          <div class="tr-plan-title" style="margin:0"> Middlegame Plan</div>
          <button type="button" class="tr-toggle-pill" id="tr-open-analysis-btn" title="Explore this line in Analysis Board">
             Analyze
          </button>
        </div>
        <div class="tr-plan-text">${formatCoachTextWithSanChips(plan, playerColor)}</div>
      </div>`;

    planSlotEl.querySelector('#tr-open-analysis-btn')?.addEventListener('click', () => {
      const mvs = encodeURIComponent(chess.getHistorySan().join(','));
      navigate(`/analysis?moves=${mvs}`);
    });

    planSlotEl.querySelectorAll('.tr-san-chip').forEach((chip) => {
      const sq = chip.dataset.sq;
      chip.addEventListener('mouseenter', () => {
        if (sq) applyBoardAnnotations(activeArrows, { ...activeHighlights, [sq]: 'correct' }, true);
      });
      chip.addEventListener('mouseleave', () => applyBoardAnnotations());
      chip.addEventListener('click', () => {
        if (sq) applyBoardAnnotations(activeArrows, { ...activeHighlights, [sq]: 'correct' }, true);
      });
    });
  }

  function renderFsrsRatingButtons() {
    if (mode !== 'practice' || !practiceAwaitingRating || !practiceQueue[practicePos]) {
      fsrsSlotEl.innerHTML = '';
      return;
    }

    const item = practiceQueue[practicePos];
    const cp = getCourseProgress(item.course.id);
    const existingCard = cp.cards?.[item.line.id] || createCard(Date.now());
    const now = Date.now();

    const options = [
      { rating: Rating.Again, key: '1', label: 'Again' },
      { rating: Rating.Hard, key: '2', label: 'Hard' },
      { rating: Rating.Good, key: '3', label: 'Good' },
      { rating: Rating.Easy, key: '4', label: 'Easy' },
    ].map((opt) => {
      const sim = reviewCard(existingCard, opt.rating, now);
      return { ...opt, interval: formatInterval(sim.scheduledDays) };
    });

    fsrsSlotEl.innerHTML = `
      <div class="tr-fsrs-ratings">
        ${options
          .map(
            (o) => `
          <button type="button" class="tr-rate-btn ${o.rating === practiceRecommendedRating ? 'is-rec' : ''}" data-rate="${o.rating}">
            <span class="tr-rate-label">${o.label}</span>
            <span class="tr-rate-int">${escapeHtml(o.interval)}</span>
            ${o.rating === practiceRecommendedRating ? '<span class="tr-rate-rec-tag">Suggested</span>' : `<span class="tr-rate-rec-tag" style="color:var(--fg-muted)">Key ${o.key}</span>`}
          </button>`
          )
          .join('')}
      </div>`;

    fsrsSlotEl.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        submitFsrsRating(parseInt(btn.dataset.rate, 10));
      });
    });
  }

  function renderSummaryCard() {
    // 1. Drill Over Summary
    if (mode === 'drill' && drillFailed) {
      const best = getCourseProgress(currentCourse.id).drillBest || 0;
      summarySlotEl.innerHTML = `
        <div class="tr-summary-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong style="font-size:15px"> Sudden-Death Summary</strong>
            ${drillNewBest ? '<span class="tr-ret-pill good"> New Personal Best!</span>' : ''}
          </div>
          <div class="tr-summary-grid">
            <div class="tr-metric-box">
              <div class="tr-metric-val">x${drillStreak}</div>
              <div class="tr-metric-lbl">Final Streak</div>
            </div>
            <div class="tr-metric-box">
              <div class="tr-metric-val">x${best}</div>
              <div class="tr-metric-lbl">Course Best</div>
            </div>
            <div class="tr-metric-box">
              <div class="tr-metric-val" style="color:var(--good)">${escapeHtml(drillFailedInfo?.expectedSan || '—')}</div>
              <div class="tr-metric-lbl">Right Move</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="tr-btn tr-btn-primary" style="flex:1" id="tr-drill-retry"> Try Again</button>
            <button type="button" class="tr-btn" id="tr-drill-study"> Study Line</button>
          </div>
        </div>`;

      summarySlotEl.querySelector('#tr-drill-retry')?.addEventListener('click', restartCurrent);
      summarySlotEl.querySelector('#tr-drill-study')?.addEventListener('click', () => {
        const failedLine = drillFailedInfo?.line;
        mode = 'learn';
        drillFailed = false;
        if (failedLine) {
          refreshActiveLines(failedLine.id);
          const idx = activeLines.findIndex((l) => l.id === failedLine.id);
          lineIndex = idx >= 0 ? idx : 0;
          loadLineSession(activeLines[lineIndex], currentCourse);
        } else {
          switchMode('learn');
        }
      });
      return;
    }

    // 2. Time Trial Summary
    if (mode === 'time' && timeEnded) {
      const best = getCourseProgress(currentCourse.id).timeBest || 0;
      summarySlotEl.innerHTML = `
        <div class="tr-summary-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong style="font-size:15px">⏱ Time Trial Results</strong>
            ${timeNewBest ? '<span class="tr-ret-pill good"> New Best Score!</span>' : ''}
          </div>
          <div class="tr-summary-grid">
            <div class="tr-metric-box">
              <div class="tr-metric-val">${timeScore}</div>
              <div class="tr-metric-lbl">Lines Done</div>
            </div>
            <div class="tr-metric-box">
              <div class="tr-metric-val">x${timePeakCombo}</div>
              <div class="tr-metric-lbl">Peak Combo</div>
            </div>
            <div class="tr-metric-box">
              <div class="tr-metric-val">${best}</div>
              <div class="tr-metric-lbl">Best Score</div>
            </div>
          </div>
          <button type="button" class="tr-btn tr-btn-primary" id="tr-time-retry">⏱ Play 60s Again</button>
        </div>`;

      summarySlotEl.querySelector('#tr-time-retry')?.addEventListener('click', resetTimeTrial);
      return;
    }

    // 3. Arena Post-Match Summary
    if (mode === 'arena' && arenaFinished && arenaSummary) {
      const sign = arenaSummary.delta >= 0 ? '+' : '';
      const deltaColor = arenaSummary.delta >= 0 ? 'var(--good)' : 'var(--bad)';
      summarySlotEl.innerHTML = `
        <div class="tr-summary-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong style="font-size:15px">${escapeHtml(arenaSummary.grade)}</strong>
            <span class="tr-ret-pill ${arenaSummary.delta >= 0 ? 'good' : 'warn'}">${sign}${arenaSummary.delta} Elo</span>
          </div>
          <div class="tr-summary-grid">
            <div class="tr-metric-box">
              <div class="tr-metric-val" style="color:${deltaColor}">${arenaSummary.newElo}</div>
              <div class="tr-metric-lbl">Arena Elo</div>
            </div>
            <div class="tr-metric-box">
              <div class="tr-metric-val">${escapeHtml(arenaSummary.evalText)}</div>
              <div class="tr-metric-lbl">Final Eval</div>
            </div>
            <div class="tr-metric-box">
              <div class="tr-metric-val">${arenaPlayerMoves}</div>
              <div class="tr-metric-lbl">Moves Played</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="tr-btn tr-btn-primary" style="flex:1" id="tr-arena-again"> Play Another</button>
            <button type="button" class="tr-btn" id="tr-arena-analyze"> Open Analysis</button>
          </div>
        </div>`;

      summarySlotEl.querySelector('#tr-arena-again')?.addEventListener('click', startArenaMatch);
      summarySlotEl.querySelector('#tr-arena-analyze')?.addEventListener('click', () => {
        const mvs = encodeURIComponent(chess.getHistorySan().join(','));
        navigate(`/analysis?moves=${mvs}`);
      });
      return;
    }

    // 4. Practice / Global Review Session Done
    if (mode === 'practice' && practiceSessionDone) {
      const acc = practiceCompletedCount > 0 ? Math.round((practiceCleanCount / practiceCompletedCount) * 100) : 100;
      const streak = getActiveStreak();
      summarySlotEl.innerHTML = `
        <div class="tr-summary-card">
          <strong style="font-size:15px">${practiceCompletedCount > 0 ? ' Spaced Repetition Complete!' : ' Zero Reviews Due'}</strong>
          ${
            practiceCompletedCount > 0
              ? `<div class="tr-summary-grid">
                  <div class="tr-metric-box">
                    <div class="tr-metric-val">${practiceCompletedCount}</div>
                    <div class="tr-metric-lbl">Reviewed</div>
                  </div>
                  <div class="tr-metric-box">
                    <div class="tr-metric-val">${acc}%</div>
                    <div class="tr-metric-lbl">Clean Recall</div>
                  </div>
                  <div class="tr-metric-box">
                    <div class="tr-metric-val"> ${streak}</div>
                    <div class="tr-metric-lbl">Day Streak</div>
                  </div>
                </div>`
              : ''
          }
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${
              isGlobalReview
                ? `<button type="button" class="tr-btn tr-btn-primary" style="flex:1" id="tr-rev-browse">Browse Courses</button>
                   <button type="button" class="tr-btn" id="tr-rev-italian"> Learn Italian</button>`
                : `<button type="button" class="tr-btn tr-btn-primary" style="flex:1" id="tr-prac-again"> Practice Ahead</button>
                   <button type="button" class="tr-btn" id="tr-prac-learn"> Learn More</button>`
            }
          </div>
        </div>`;

      summarySlotEl.querySelector('#tr-rev-browse')?.addEventListener('click', () => navigate('/'));
      summarySlotEl.querySelector('#tr-rev-italian')?.addEventListener('click', () => navigate('/opening/italian-game'));
      summarySlotEl.querySelector('#tr-prac-again')?.addEventListener('click', () => {
        buildPracticeQueue();
        startCurrentPracticeCard();
      });
      summarySlotEl.querySelector('#tr-prac-learn')?.addEventListener('click', () => switchMode('learn'));
      return;
    }

    summarySlotEl.innerHTML = '';
  }

  function renderInspectBanner() {
    if (viewPly < snapshots.length - 1) {
      inspectSlotEl.innerHTML = `
        <div class="tr-inspect-banner">
          <span>⏪ Inspecting ply ${viewPly} / ${snapshots.length - 1}</span>
          <button type="button" class="tr-btn tr-btn-sm" id="tr-resume-live">Resume Live ▸</button>
        </div>`;
      inspectSlotEl.querySelector('#tr-resume-live')?.addEventListener('click', () => {
        viewPly = snapshots.length - 1;
        syncBoardToViewPly();
        renderCoach();
      });
    } else {
      inspectSlotEl.innerHTML = '';
    }
  }

  function renderMovesStrip() {
    movesToggleIconEl.textContent = movesCollapsed ? '▸' : '▾';
    movesStripEl.classList.toggle('is-collapsed', movesCollapsed);

    if (snapshots.length <= 1) {
      movesStripEl.innerHTML = '<span style="color:var(--fg-muted);font-size:11.5px">No moves played yet…</span>';
      return;
    }

    const parts = [];
    for (let i = 1; i < snapshots.length; i++) {
      const s = snapshots[i];
      if (i % 2 === 1) {
        parts.push(`<span class="tr-move-num">${Math.floor((i - 1) / 2) + 1}.</span>`);
      }
      parts.push(
        `<button type="button" class="tr-move-tok ${i === viewPly ? 'is-current' : ''}" data-jump-ply="${i}">${escapeHtml(s.san)}</button>`
      );
    }
    movesStripEl.innerHTML = parts.join('');
    movesStripEl.scrollTop = movesStripEl.scrollHeight;

    movesStripEl.querySelectorAll('[data-jump-ply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewPly = parseInt(btn.dataset.jumpPly, 10) || 0;
        syncBoardToViewPly();
        renderCoach();
      });
    });
  }

  function renderModeLaunchGrid() {
    const showGrid =
      !isGlobalReview &&
      mode === 'learn' &&
      (livePly <= 2 || lineCompleted);

    if (!showGrid) {
      modeGridSlotEl.innerHTML = '';
      return;
    }

    const otherModes = MODES.filter((m) => m.id !== 'learn');
    modeGridSlotEl.innerHTML = `
      <details class="tr-more-ways">
        <summary>More ways to practice</summary>
        <div class="tr-mode-grid">
          ${otherModes
            .map(
              (m) => `
            <button type="button" class="tr-mode-tile" data-launch-mode="${m.id}">
              <div class="tr-mode-tile-top"><span>${m.icon}</span><span>${escapeHtml(m.short)}</span></div>
              <div class="tr-mode-tile-desc">${escapeHtml(m.desc)}</div>
            </button>`
            )
            .join('')}
        </div>
      </details>`;

    modeGridSlotEl.querySelectorAll('[data-launch-mode]').forEach((btn) => {
      btn.addEventListener('click', () => switchMode(btn.dataset.launchMode));
    });
  }

  function renderToolbar() {
    const curSettings = getSettings();
    const isZen = Boolean(curSettings.zenMode);
    const canBack = viewPly > 0;
    const canFwd = viewPly < snapshots.length - 1;

    let hintBtnClass = 'is-hint';
    let hintBtnLabel = ' Hint';
    let hintDisabled = false;

    if (mode === 'drill') {
      hintBtnLabel = drillFailed ? ' Retry' : ' No Hints';
      hintDisabled = !drillFailed;
      if (drillFailed) hintBtnClass = 'is-next';
    } else if (mode === 'time' && timeEnded) {
      hintBtnLabel = '↻ Play Again';
      hintBtnClass = 'is-next';
    } else if (mode === 'arena' && arenaFinished) {
      hintBtnLabel = ' Rematch';
      hintBtnClass = 'is-next';
    } else if (lineCompleted || puzzleSolvedNow) {
      hintBtnLabel = mode === 'puzzles' ? '↻ Next Puzzle' : '↻ Next Line';
      hintBtnClass = 'is-next';
    } else if (hintStage === 1) {
      hintBtnLabel = ' Solve';
      hintBtnClass = 'is-solve';
    }

    toolbarEl.innerHTML = `
      <button type="button" class="tr-tb-btn" id="tr-tb-settings" title="Settings">Settings</button>

      ${
        isGlobalReview
          ? ''
          : `<div class="tr-dropdown-wrap">
               <button type="button" class="tr-tb-btn ${openPopover === 'modes' ? 'is-active' : ''}" id="tr-tb-mode" title="Ways to practice">Ways to play</button>
               ${openPopover === 'modes' ? renderModesPopoverHtml(true) : ''}
             </div>`
      }

      <button type="button" class="tr-tb-btn ${hintBtnClass}" id="tr-tb-hint" ${hintDisabled ? 'disabled' : ''}>${hintBtnLabel}</button>

      <button type="button" class="tr-tb-btn" id="tr-tb-flip" title="Flip the board">Flip board</button>
      <button type="button" class="tr-tb-btn ${isZen ? 'is-active' : ''}" id="tr-tb-zen" title="Hide everything except the board">${isZen ? 'Show all' : 'Focus'}</button>

      <div class="tr-tb-nav">
        <button type="button" class="tr-tb-btn" id="tr-tb-prev" ${canBack ? '' : 'disabled'} title="Previous move">‹ Back</button>
        <button type="button" class="tr-tb-btn" id="tr-tb-next" ${canFwd ? '' : 'disabled'} title="Next move">Next ›</button>
      </div>`;

    toolbarEl.querySelector('#tr-tb-settings')?.addEventListener('click', openCourseSettings);

    toolbarEl.querySelector('#tr-tb-mode')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPopover = openPopover === 'modes' ? null : 'modes';
      renderHeader();
      renderToolbar();
    });

    toolbarEl.querySelector('#tr-tb-hint')?.addEventListener('click', () => {
      if (mode === 'drill' && drillFailed) {
        restartCurrent();
      } else if (mode === 'time' && timeEnded) {
        resetTimeTrial();
      } else if (mode === 'arena' && arenaFinished) {
        startArenaMatch();
      } else {
        handleHintOrSolve();
      }
    });

    toolbarEl.querySelector('#tr-tb-flip')?.addEventListener('click', flipBoard);

    toolbarEl.querySelector('#tr-tb-zen')?.addEventListener('click', toggleZenMode);

    toolbarEl.querySelector('#tr-tb-prev')?.addEventListener('click', stepBackward);
    toolbarEl.querySelector('#tr-tb-next')?.addEventListener('click', stepForward);

    wirePopoverEvents(toolbarEl);
  }

  function renderAll() {
    renderHeader();
    renderLineSubtitle();
    renderModeHud();
    renderStreakBanner();
    renderCoach();
    renderMiddlegamePlan();
    renderFsrsRatingButtons();
    renderSummaryCard();
    renderInspectBanner();
    renderMovesStrip();
    renderModeLaunchGrid();
    renderToolbar();
    renderEvalBarUi();
    updateTopProgressBar();
  }

  // ---- Toolbar / Modal / Keyboard Actions ----
  function flipBoard() {
    orientation = orientation === 'w' ? 'b' : 'w';
    board.setOrientation(orientation);
    renderMaterialRows(getDisplayedChess());
    renderEvalBarUi();
  }

  function toggleZenMode() {
    const next = !getSettings().zenMode;
    updateSettings({ zenMode: next });
    document.body.classList.toggle('zen-mode', next);
    renderToolbar();
    showToast(next ? 'Zen Focus Mode ON ' : 'Zen Focus Mode OFF', 'info');
  }

  function stepBackward() {
    if (viewPly > 0) {
      viewPly -= 1;
      syncBoardToViewPly();
      renderCoach();
    }
  }

  function stepForward() {
    if (viewPly < snapshots.length - 1) {
      viewPly += 1;
      syncBoardToViewPly();
      renderCoach();
    }
  }

  function applyLiveSettings() {
    settings = getSettings();
    Sound.enabled = settings.sound !== false;
    board.setTheme(settings.boardTheme || 'default');
    board.setPieceSet(settings.pieceSet || 'lichess');
    board.setShowCoords(settings.coordinates !== false);
    board.refreshAids();
    document.documentElement.dataset.boardTheme = settings.boardTheme || 'default';
    document.documentElement.dataset.boardSize = settings.boardSize || 'large';
    document.documentElement.dataset.coachTextSize = settings.coachTextSize || 'default';
    document.body.classList.toggle('zen-mode', Boolean(settings.zenMode));

    // Sync course depth if changed inside Settings modal
    if (!isGlobalReview && currentCourse) {
      const prevIds = activeLines.map((l) => l.id).join(',');
      refreshActiveLines();
      const nextIds = activeLines.map((l) => l.id).join(',');
      if (prevIds !== nextIds) {
        if (mode === 'practice') {
          buildPracticeQueue();
          startCurrentPracticeCard();
          return;
        }
        const stillIdx = activeLines.findIndex((l) => l.id === currentLine?.id);
        if (stillIdx >= 0) {
          lineIndex = stillIdx;
        } else if (mode === 'learn' || mode === 'blindfold') {
          lineIndex = 0;
          loadLineSession(activeLines[0], currentCourse);
          return;
        }
      }
    }

    // Re-evaluate guiding arrows, coach note mode, & eval bar immediately
    if (mode === 'learn' && !lineCompleted && chess.turn === playerColor) {
      setupPlayerPrompt();
      return;
    }
    renderHeader();
    renderLineSubtitle();
    renderEvalBarUi();
    if (settings.evalBar !== false) updateEvalForFen(getDisplayedChess().fen());
    renderToolbar();
  }

  function triggerDepthModal() {
    if (!currentCourse) return;
    const cp = getCourseProgress(currentCourse.id);
    openDepthModal(currentCourse, cp.depth || 'essentials', (chosenDepth) => {
      if (destroyed) return;
      setCourseDepth(currentCourse.id, chosenDepth);
      refreshActiveLines();
      lineIndex = 0;
      const counts = getDepthCounts(currentCourse);
      showToast(
        `Now learning: ${DEPTH_LABELS[chosenDepth] || chosenDepth} (${counts[chosenDepth] || activeLines.length} move lines)`,
        'success'
      );
      if (mode === 'practice') {
        buildPracticeQueue();
        startCurrentPracticeCard();
      } else if (mode === 'learn' || mode === 'blindfold') {
        loadLineSession(activeLines[0], currentCourse);
      } else {
        renderAll();
      }
    });
  }

  function copyToClipboard(text, successMsg) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(successMsg, 'success'))
        .catch(() => showToast('Could not access clipboard.', 'warning'));
    } else {
      showToast(successMsg, 'info');
    }
  }

  function openCourseSettings() {
    const activeCourseForModal = currentCourse || allCourses[0];
    openSettingsModal({
      course: activeCourseForModal,
      onChanged: () => {
        if (!destroyed) applyLiveSettings();
      },
      onSelectLine: (lineOrId) => {
        if (destroyed || !activeCourseForModal) return;
        const lid = typeof lineOrId === 'string' ? lineOrId : lineOrId?.id;
        if (!lid) {
          // Defer past current click bubble so document click listener does not immediately close it
          setUiTimeout(() => {
            if (!destroyed && !isGlobalReview && mode !== 'arena') {
              openPopover = 'lines';
              renderHeader();
              renderToolbar();
            }
          }, 0);
          return;
        }
        refreshActiveLines(lid);
        const idx = activeLines.findIndex((l) => l.id === lid);
        if (idx >= 0) {
          lineIndex = idx;
          mode = mode === 'puzzles' || mode === 'arena' ? 'learn' : mode;
          loadLineSession(activeLines[idx], activeCourseForModal);
        }
      },
      onResetCourse: () => {
        if (destroyed || !activeCourseForModal) return;
        resetCourseProgress(activeCourseForModal.id);
        refreshActiveLines();
        lineIndex = 0;
        if (mode === 'puzzles') {
          loadPuzzle(0);
        } else if (mode === 'arena') {
          startArenaMatch();
        } else if (mode === 'practice') {
          buildPracticeQueue();
          startCurrentPracticeCard();
        } else if (mode === 'time') {
          resetTimeTrial();
        } else {
          loadLineSession(activeLines[0], activeCourseForModal);
        }
      },
      onExportPgn: () => {
        const pgn = chess.pgn({
          Event: activeCourseForModal ? `OpenReps — ${activeCourseForModal.title}` : 'OpenReps Session',
          Site: 'OpenReps',
          Variation: currentLine?.name || mode,
        });
        copyToClipboard(pgn, 'PGN copied to clipboard!');
      },
      onCopyFen: () => {
        copyToClipboard(getDisplayedChess().fen(), 'FEN copied to clipboard!');
      },
      onOpenLichess: () => {
        const fen = getDisplayedChess().fen().replace(/ /g, '_');
        window.open(`https://lichess.org/analysis/${encodeURIComponent(fen)}`, '_blank', 'noopener');
      },
    });
  }

  // ---- DOM & Global Event Listeners ----
  movesHeadEl.addEventListener('click', () => {
    movesCollapsed = !movesCollapsed;
    renderMovesStrip();
  });

  function onDocumentClick() {
    if (openPopover !== null) {
      openPopover = null;
      renderHeader();
      renderToolbar();
    }
  }
  document.addEventListener('click', onDocumentClick);

  function onKeyDown(e) {
    if (destroyed) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (e.target?.closest?.('.chessboard')) return;
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && modalRoot.childElementCount > 0) return;

    if (e.key === 'Escape' && openPopover) {
      openPopover = null;
      renderHeader();
      renderToolbar();
      return;
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBackward();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepForward();
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const lower = e.key.toLowerCase();
    if (lower === 'f') {
      e.preventDefault();
      flipBoard();
    } else if (lower === 'h') {
      e.preventDefault();
      handleHintOrSolve();
    } else if (lower === 'r') {
      e.preventDefault();
      restartCurrent();
    } else if (lower === 'z') {
      e.preventDefault();
      toggleZenMode();
    } else if (e.code === 'Space') {
      if (mode === 'blindfold' && !lineCompleted) {
        e.preventDefault();
        triggerBlindfoldPeek();
      } else if (lineCompleted || puzzleSolvedNow || drillFailed || timeEnded || arenaFinished) {
        e.preventDefault();
        advanceNext();
      }
    } else if (mode === 'practice' && practiceAwaitingRating && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      submitFsrsRating(parseInt(e.key, 10));
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // ---- Initial Launch Sequence ----
  if (isGlobalReview) {
    buildPracticeQueue();
    startCurrentPracticeCard();
  } else {
    refreshActiveLines(paramLineId || null);

    // Resolve deep links (?line=... or ?moves=...)
    let startFastForward = 0;
    if (paramLineId) {
      const idx = activeLines.findIndex((l) => l.id === paramLineId);
      if (idx >= 0) lineIndex = idx;
    } else if (paramMoves.length > 0) {
      let bestIdx = 0;
      let bestMatchLen = -1;
      const searchPool = activeLines.length ? activeLines : currentCourse.lines;
      searchPool.forEach((l, idx) => {
        let matched = 0;
        while (
          matched < paramMoves.length &&
          matched < l.moves.length &&
          normalizeSan(l.moves[matched]) === normalizeSan(paramMoves[matched])
        ) {
          matched++;
        }
        if (matched > bestMatchLen) {
          bestMatchLen = matched;
          bestIdx = idx;
        }
      });
      lineIndex = bestIdx;
      startFastForward = Math.max(0, bestMatchLen);
    } else if (mode === 'learn') {
      // Auto-pick first undiscovered line so returning learners pick up smoothly!
      const cp = getCourseProgress(currentCourse.id);
      const firstUndisc = activeLines.findIndex((l) => !cp.discovered?.[l.id]);
      if (firstUndisc >= 0) lineIndex = firstUndisc;
    }

    if (mode === 'learn' || mode === 'blindfold') {
      loadLineSession(activeLines[lineIndex] || currentCourse.lines[0], currentCourse, {
        fastForwardMoves: startFastForward,
      });
    } else if (mode === 'practice') {
      buildPracticeQueue();
      startCurrentPracticeCard();
    } else if (mode === 'drill') {
      loadLineSession(pickRandomLine(null), currentCourse);
    } else if (mode === 'time') {
      resetTimeTrial();
    } else if (mode === 'puzzles') {
      loadPuzzle(0);
    } else if (mode === 'arena') {
      startArenaMatch();
    }

    // No depth-choice gate: first visit starts straight away on
    // "Start small" (essentials). "How much to learn" is a small
    // control inside the trainer (depth chip / settings).
    const cp = getCourseProgress(currentCourse.id);
    if (!cp.depthChosen && currentCourse) {
      setCourseDepth(currentCourse.id, cp.depth || 'essentials');
    }
  }

  // ---- Strict Unmount Cleanup Function ----
  return function cleanup() {
    destroyed = true;
    clearLineTimeouts();
    for (const id of uiTimeouts) window.clearTimeout(id);
    uiTimeouts.clear();
    clearTimeTrialClock();
    evalReqSeq++;
    arenaReqSeq++;
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('click', onDocumentClick);
    try {
      board.destroy();
    } catch {
      /* ignore */
    }
    if (progressBarRoot) progressBarRoot.innerHTML = '';
  };
}
