/**
 * OpenReps Player Command Hub (Home View)
 * Features: Smart FSRS Command Strip, Live Position + Lichess Explorer Search,
 * 2-Column Interactive Course Catalog, Platform Highlights, Opening Chip Cloud, FAQ & Footer.
 */

import { Chess, START_FEN, parsePgnGames, idxToSq } from '../core/chess.js?v=20261229-landing2';
import {
  getState,
  getSettings,
  updateSettings,
  getActiveStreak,
  isStreakDoneToday,
  getCourseStats,
  getTotalDueCount,
  getLastActiveCourseId,
} from '../core/storage.js?v=20261229-landing2';
import { fetchOpeningExplorer } from '../core/lichess-api.js?v=20261229-landing2';
import { Sound } from '../core/sound.js?v=20261229-landing2';
import {
  getAllCourses,
  getCourseBySlug,
  searchCoursesByPosition,
} from '../data/courses.js?v=20261229-landing2';
import { Chessboard, renderMiniBoardHtml } from '../components/chessboard.js?v=20261229-landing2';
import { showToast } from '../components/modals.js?v=20261229-landing2';
import { landingHeroHtml, wireLandingHero } from './landing.js?v=20261229-landing2';

const HUB_STYLE_ID = 'openreps-home-hub-styles';

const PLAIN_LINES = {
  'italian-game': 'A friendly first opening. Bring your pieces out and aim at the king.',
  'ruy-lopez': 'Pin the knight and build a big, strong centre.',
  'london-system': 'The same safe set-up every game. Easy to remember.',
  'queens-gambit': 'Offer a pawn to win the middle of the board.',
  'vienna-gambit': 'Push your pawns fast and attack the king.',
  'fried-liver': 'A bold knight jump that can win the game early.',
  'scotch-game': 'Open the middle early and fight for space.',
  'caro-kann': 'A calm, solid wall against White\'s first pawn.',
  'sicilian-defense': 'Fight back at once. The most popular reply for Black.',
  'french-defense': 'Build a pawn wall, then break out.',
  'kings-indian': 'Let White build, then strike back hard.',
  'petroff-defense': 'Copy White\'s moves and stay very solid.',
  'scandinavian-defense': 'Challenge the middle on move one.',
  'gambit-traps': 'Learn the tricks other players may try on you.',
};


function ensureHubStyles() {
  if (document.getElementById(HUB_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HUB_STYLE_ID;
  style.textContent = `
    :focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
    .or-home {
      max-width: var(--container-max, 1260px);
      margin: 0 auto;
      padding: 26px 24px 64px;
      color: var(--fg);
      font-family: var(--font-sans, 'Inter', system-ui, -apple-system, sans-serif);
    }

    /* Hero */
    .or-home-hero {
      position: relative;
      padding: 28px 28px 26px;
      border-radius: 20px;
      background: var(--surface);
      border: 1px solid var(--border);
      margin-bottom: 24px;
      overflow: hidden;
    }
    .or-home-hero-top {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 14px;
      margin-bottom: 22px;
    }
    .or-home-eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--accent);
      background: rgba(var(--accent-rgb), 0.16);
      border: 1px solid rgba(var(--accent-rgb), 0.32);
      padding: 4px 11px;
      border-radius: 999px;
      margin-bottom: 10px;
    }
    .or-home-title {
      margin: 0 0 8px;
      font-size: clamp(1.75rem, 3.2vw, 2.55rem);
      font-weight: 900;
      letter-spacing: -0.025em;
      line-height: 1.12;
      color: var(--ink);
    }
    .or-home-subtitle {
      margin: 0;
      font-size: 0.98rem;
      color: var(--fg-muted);
      font-weight: 600;
      line-height: 1.5;
    }

    /* Smart Training Strip (4 metric/action cards) */
    .or-cmd-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }
    @media (max-width: 1020px) {
      .or-cmd-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 580px) {
      .or-cmd-strip { grid-template-columns: 1fr; }
    }
    .or-cmd-card {
      background: rgba(var(--paper-raised-rgb), 0.85);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      border-radius: 14px;
      padding: 15px 16px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      transition: border-color 0.18s ease, transform 0.18s ease, background 0.18s ease;
    }
    .or-cmd-card:hover {
      border-color: rgba(var(--accent-rgb), 0.35);
      background: rgba(var(--paper-sunk-rgb), 0.92);
    }
    .or-cmd-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--ink-muted);
    }
    .or-cmd-value-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      flex-wrap: wrap;
    }
    .or-cmd-big {
      font-size: 1.65rem;
      font-weight: 900;
      color: var(--ink);
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .or-cmd-sub {
      font-size: 12.5px;
      color: var(--ink-muted);
      font-weight: 600;
    }
    .or-cmd-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 100%;
      padding: 9px 12px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 800;
      border: 1px solid transparent;
      cursor: pointer;
      text-decoration: none;
      transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease, opacity 0.16s ease;
    }
    .or-cmd-btn-primary {
      background: var(--accent-strong);
      color: var(--on-solid);
      box-shadow: 0 4px 14px rgba(var(--accent-strong-rgb), 0.3);
    }
    .or-cmd-btn-primary:hover {
      background: var(--accent-strong);
      
    }
    .or-cmd-btn-emerald {
      background: rgba(var(--good-rgb), 0.14);
      border-color: rgba(var(--good-rgb), 0.34);
      color: var(--good);
    }
    .or-cmd-btn-emerald:hover {
      background: rgba(var(--good-rgb), 0.24);
      color: var(--good);
    }
    .or-streak-dots {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding-top: 2px;
    }
    .or-streak-day {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      flex: 1;
    }
    .or-streak-dot {
      width: 22px;
      height: 22px;
      border-radius: 7px;
      background: rgba(var(--ink-rgb), 0.06);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 800;
      color: var(--ink-faint);
    }
    .or-streak-dot.active {
      background: rgba(var(--warn-rgb), 0.3);
      border-color: rgba(var(--warn-rgb), 0.65);
      color: var(--warn);
    }
    .or-streak-dot.today {
      box-shadow: none;
    }
    .or-streak-lbl {
      font-size: 10px;
      font-weight: 700;
      color: var(--ink-faint);
    }
    .or-progress-mini-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      color: var(--ink-muted);
      font-weight: 700;
    }
    .or-elo-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
      flex-shrink: 0;
      background: rgba(var(--cyan-rgb), 0.14);
      border: 1px solid rgba(var(--cyan-rgb), 0.32);
      color: var(--cyan);
      font-family: var(--font-mono);
      font-size: 11.5px;
      font-weight: 600;
    }

    /* Filter, Search & Tool Strip */
    .or-controls-wrap {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px 16px;
      margin-bottom: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .or-controls-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .or-side-tabs {
      display: inline-flex;
      background: rgba(var(--ink-rgb), 0.04);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      border-radius: 11px;
      padding: 3px;
      gap: 2px;
    }
    .or-side-tab {
      background: transparent;
      border: none;
      color: var(--ink-muted);
      font-family: inherit;
      font-size: 13px;
      font-weight: 800;
      padding: 7px 12px;
      border-radius: 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }
    .or-side-tab:hover { color: var(--ink); }
    .or-side-tab.active {
      background: var(--accent-strong);
      color: var(--on-solid);
      box-shadow: 0 2px 8px rgba(var(--accent-strong-rgb), 0.35);
    }
    .or-tab-count {
      font-size: 11px;
      font-weight: 800;
      color: var(--ink);
      background: var(--paper-sunk);
      border: 1px solid var(--border-strong);
      padding: 1px 6px;
      border-radius: 999px;
      font-variant-numeric: tabular-nums;
    }
    .or-select, .or-input {
      background: rgba(var(--ink-rgb), 0.04);
      border: 1px solid rgba(var(--ink-rgb), 0.1);
      color: var(--ink);
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 600;
      border-radius: 10px;
      padding: 8px 12px;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .or-select option {
      background: var(--paper-raised);
      color: var(--ink);
    }
    .or-select:focus, .or-input:focus {
      border-color: var(--accent);
      background: rgba(var(--accent-rgb), 0.08);
    }
    .or-search-box {
      flex: 1 1 230px;
      position: relative;
      display: flex;
      align-items: center;
    }
    .or-search-box svg {
      position: absolute;
      left: 11px;
      width: 16px;
      height: 16px;
      color: var(--ink-faint);
      pointer-events: none;
    }
    .or-search-box .or-input {
      width: 100%;
      padding-left: 34px;
    }
    .or-pos-toggle {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 8px 14px;
      border-radius: 10px;
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 800;
      border: 1px solid rgba(var(--accent-rgb), 0.35);
      background: rgba(var(--accent-rgb), 0.14);
      color: var(--accent);
      cursor: pointer;
      transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease, opacity 0.16s ease;
    }
    .or-pos-toggle:hover {
      background: var(--accent-strong);
      color: var(--on-accent);
    }
    .or-pos-toggle.open {
      background: var(--accent-strong);
      border-color: var(--accent);
      color: var(--on-solid);
      box-shadow: 0 4px 14px rgba(var(--accent-strong-rgb), 0.35);
    }
    .or-tools-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding-top: 10px;
      border-top: 1px solid rgba(var(--ink-rgb), 0.06);
    }
    .or-tools-label {
      font-size: 11.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--ink-faint);
      margin-right: 4px;
    }
    .or-tool-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 800;
      text-decoration: none;
      color: var(--ink-muted);
      background: rgba(var(--ink-rgb), 0.04);
      border: 1px solid rgba(var(--ink-rgb), 0.09);
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }
    .or-tool-pill:hover {
      border-color: var(--accent-strong);
      background: var(--accent-strong);
      color: var(--on-accent);
    }

    /* Expandable Position + Live Lichess Explorer Panel */
    .or-pos-panel {
      display: none;
      margin-bottom: 22px;
      background: var(--surface);
      border: 1px solid var(--violet-border);
      border-radius: 18px;
      padding: 18px;
      box-shadow: var(--shadow-lg, 0 18px 48px rgba(0, 0, 0, 0.42));
    }
    .or-pos-panel.open { display: block; }
    .or-pos-grid {
      display: grid;
      grid-template-columns: minmax(290px, 370px) minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 900px) {
      .or-pos-grid { grid-template-columns: 1fr; }
    }
    .or-pos-board-col {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .or-pos-board-shell {
      width: 100%;
    }
    .or-pos-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .or-btn-sm {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 7px 11px;
      border-radius: 9px;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 800;
      background: rgba(var(--ink-rgb), 0.06);
      border: 1px solid rgba(var(--ink-rgb), 0.1);
      color: var(--ink-soft);
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
    }
    .or-btn-sm:hover {
      background: rgba(var(--ink-rgb), 0.12);
      border-color: rgba(var(--ink-rgb), 0.22);
    }
    .or-btn-sm.accent {
      background: rgba(var(--accent-rgb), 0.22);
      border-color: rgba(var(--accent-rgb), 0.45);
      color: var(--accent);
    }
    .or-btn-sm.accent:hover {
      background: var(--accent-strong);
      border-color: var(--accent-deep);
      color: var(--on-accent);
    }
    .or-fen-row {
      display: flex;
      gap: 6px;
    }
    .or-fen-row .or-input {
      flex: 1;
      font-family: var(--font-mono);
      font-size: 11.5px;
      padding: 7px 10px;
    }
    .or-pos-presets {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .or-preset-chip {
      padding: 4px 9px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 800;
      border: 1px solid rgba(var(--ink-rgb), 0.1);
      background: rgba(var(--ink-rgb), 0.04);
      color: var(--ink-muted);
      cursor: pointer;
    }
    .or-preset-chip:hover {
      border-color: var(--accent-deep);
      color: var(--on-accent);
      background: var(--accent-strong);
    }
    .or-pos-right {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .or-pos-section {
      background: rgba(var(--ink-rgb), 0.025);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      border-radius: 14px;
      padding: 14px 16px;
    }
    .or-pos-section-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
    }
    .or-pos-section-title {
      font-size: 13.5px;
      font-weight: 900;
      color: var(--ink);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .or-moves-ribbon {
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--accent);
      background: rgba(var(--accent-rgb), 0.1);
      border: 1px solid rgba(var(--accent-rgb), 0.22);
      border-radius: 9px;
      padding: 7px 11px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .or-move-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
    }
    .or-next-move-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 11px;
      border-radius: 9px;
      border: 1px solid rgba(var(--accent-rgb), 0.32);
      background: rgba(var(--accent-rgb), 0.12);
      color: var(--ink);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 800;
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
    }
    .or-next-move-pill:hover {
      background: var(--accent-strong);
      border-color: var(--accent);
      color: var(--on-accent);
    }
    .or-next-move-san {
      font-family: var(--font-mono);
      font-weight: 700;
      color: var(--ink);
    }
    .or-next-move-pill:hover .or-next-move-san { color: #fff; }
    .or-next-move-meta {
      font-size: 11px;
      color: var(--accent);
      font-weight: 700;
    }
    .or-next-move-pill:hover .or-next-move-meta,
    .or-next-move-pill:hover .or-next-move-san { color: var(--on-accent); }
    .or-match-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid rgba(var(--ink-rgb), 0.06);
    }
    .or-match-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: 999px;
      text-decoration: none;
      background: rgba(var(--good-rgb), 0.12);
      border: 1px solid rgba(var(--good-rgb), 0.28);
      color: var(--good);
    }
    .or-match-chip:hover {
      background: var(--accent-strong);
      color: var(--on-solid);
    }

    /* Lichess Explorer Rows */
    .or-exp-eco {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 800;
      color: var(--cyan);
      background: rgba(var(--cyan-rgb), 0.12);
      border: 1px solid rgba(var(--cyan-rgb), 0.25);
      padding: 3px 9px;
      border-radius: 8px;
      margin-bottom: 10px;
    }
    .or-exp-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .or-exp-row {
      display: grid;
      grid-template-columns: 58px 74px minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      padding: 7px 10px;
      border-radius: 9px;
      border: 1px solid rgba(var(--ink-rgb), 0.06);
      background: rgba(var(--ink-rgb), 0.025);
      cursor: pointer;
      text-align: left;
      font-family: inherit;
      color: inherit;
      transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
    }
    .or-exp-row:hover {
      border-color: rgba(var(--accent-rgb), 0.45);
      background: rgba(var(--accent-rgb), 0.12);
    }
    .or-exp-san {
      font-family: var(--font-mono);
      font-size: 13.5px;
      font-weight: 700;
      color: var(--ink);
    }
    .or-exp-freq {
      font-size: 11.5px;
      color: var(--ink-muted);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .or-wdl-bar {
      display: flex;
      height: 18px;
      border-radius: 6px;
      overflow: hidden;
      font-size: 10px;
      font-weight: 900;
      border: 1px solid rgba(var(--ink-rgb), 0.18);
    }
    .or-wdl-w {
      background: var(--eval-white);
      color: var(--eval-black);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      white-space: nowrap;
    }
    .or-wdl-d {
      background: var(--eval-draw);
      color: var(--on-solid);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      white-space: nowrap;
    }
    .or-wdl-b {
      background: var(--eval-black);
      color: var(--eval-white);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      white-space: nowrap;
    }

    /* Catalog Header & 2-Column Course Grid */
    .or-section-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin: 26px 0 14px;
    }
    .or-section-title {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 900;
      color: var(--ink);
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .or-count-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--paper-sunk);
      color: var(--ink-soft);
      border: 1.5px solid var(--border-strong);
    }
    .or-course-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }
    @media (max-width: 860px) {
      .or-course-grid { grid-template-columns: 1fr; }
    }
    .or-course-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      display: flex;
      gap: 16px;
      align-items: stretch;
      transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
    }
    .or-course-card:hover {
      border-color: var(--violet-border);
      
      box-shadow: var(--shadow-md, 0 12px 30px rgba(0, 0, 0, 0.35));
    }
    @media (max-width: 520px) {
      .or-course-card { flex-direction: column; }
    }
    .or-mini-board-wrap {
      width: 124px;
      height: 124px;
      flex-shrink: 0;
      align-self: center;
      position: relative;
      display: block;
    }
    .or-mini-board-wrap .mini-board {
      width: 100%;
      height: 100%;
    }
    .or-course-body {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
    }
    .or-course-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
    }
    .or-course-name {
      margin: 0;
      font-size: 1.08rem;
      font-weight: 900;
      color: var(--ink);
      margin-right: auto;
    }
    .or-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .or-pill-white {
      background: rgba(var(--ink-rgb), 0.14);
      border: 1px solid rgba(var(--ink-rgb), 0.28);
      color: var(--ink);
    }
    .or-pill-black {
      background: rgba(var(--paper-deep-rgb), 0.85);
      border: 1px solid rgba(var(--ink-faint-rgb), 0.3);
      color: var(--ink-muted);
    }
    .or-pill-badge-gm {
      background: rgba(var(--accent-rgb), 0.16);
      border: 1px solid rgba(var(--accent-rgb), 0.35);
      color: var(--accent);
    }
    .or-pill-badge-solid {
      background: rgba(var(--good-rgb), 0.14);
      border: 1px solid rgba(var(--good-rgb), 0.34);
      color: var(--good);
    }
    .or-pill-badge-gambit {
      background: rgba(var(--bad-rgb), 0.16);
      border: 1px solid rgba(var(--bad-rgb), 0.35);
      color: var(--bad);
    }
    .or-pill-badge-tactical {
      background: rgba(var(--warn-rgb), 0.16);
      border: 1px solid rgba(var(--warn-rgb), 0.35);
      color: var(--warn);
    }
    .or-pill-badge-custom {
      background: rgba(var(--cyan-rgb), 0.16);
      border: 1px solid rgba(var(--cyan-rgb), 0.35);
      color: var(--cyan);
    }
    .or-pill-due {
      background: rgba(var(--warn-rgb), 0.18);
      border: 1px solid rgba(var(--warn-rgb), 0.45);
      color: var(--warn);
    }
    .or-course-desc {
      margin: 0;
      font-size: 13px;
      color: var(--ink-muted);
      line-height: 1.48;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .or-course-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink-muted);
    }
    /* 3-Segment Mastery Bar */
    .or-mastery-track {
      width: 100%;
      height: 7px;
      border-radius: 999px;
      background: var(--paper-sunk);
      overflow: hidden;
      display: flex;
      border: 1px solid rgba(var(--ink-rgb), 0.05);
    }
    .or-mastery-seg-mastered {
      background: var(--good-strong);
      height: 100%;
      
    }
    .or-mastery-seg-discovered {
      background: var(--accent-strong);
      height: 100%;
      
    }
    .or-course-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding-top: 2px;
    }
    .or-act-primary {
      flex: 1 1 135px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 12px;
      border-radius: 10px;
      font-size: 12.5px;
      font-weight: 800;
      text-decoration: none;
      background: var(--accent-strong);
      color: var(--on-solid);
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }
    .or-act-primary:hover {
      background: var(--accent-strong);
      
    }
    .or-act-soft {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 8px 11px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 800;
      text-decoration: none;
      color: var(--ink-muted);
      background: rgba(var(--ink-rgb), 0.05);
      border: 1px solid rgba(var(--ink-rgb), 0.09);
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }
    .or-act-soft:hover {
      background: rgba(var(--ink-rgb), 0.11);
      border-color: rgba(var(--ink-rgb), 0.2);
      color: var(--ink);
    }

    /* Empty State */
    .or-empty-state {
      grid-column: 1 / -1;
      text-align: center;
      padding: 40px 24px;
      border-radius: 16px;
      background: var(--bg-surface);
      border: 1px dashed rgba(var(--ink-rgb), 0.14);
      color: var(--ink-muted);
    }

    /* Why OpenReps Grid */
    .or-why-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
      margin-bottom: 24px;
    }
    @media (max-width: 980px) {
      .or-why-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      .or-why-grid { grid-template-columns: 1fr; }
    }
    .or-why-card {
      background: var(--bg-surface);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      border-radius: 15px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .or-why-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      margin-bottom: 2px;
    }
    .or-why-card h3 {
      margin: 0;
      font-size: 0.98rem;
      font-weight: 900;
      color: var(--ink);
    }
    .or-why-card p {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--ink-muted);
    }

    /* Opening Chip Cloud */
    .or-chip-cloud {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      background: var(--bg-surface);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      border-radius: 15px;
      padding: 16px;
      margin-bottom: 28px;
    }
    .or-opening-chip {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 12px;
      border-radius: 999px;
      text-decoration: none;
      font-size: 12.5px;
      font-weight: 800;
      color: var(--ink-soft);
      background: rgba(var(--ink-rgb), 0.04);
      border: 1px solid rgba(var(--ink-rgb), 0.09);
      transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
    }
    .or-opening-chip:hover {
      border-color: var(--accent-deep);
      background: var(--accent-strong);
      color: var(--on-accent);
      
    }
    .or-side-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      display: inline-block;
      flex-shrink: 0;
    }
    .or-side-dot.w { background: var(--eval-white); border: 1.5px solid var(--line-strong); }
    .or-side-dot.b { background: var(--eval-black); border: 1.5px solid var(--line-strong); }
    .or-chip-eco {
      font-family: var(--font-mono);
      font-size: 10.5px;
      color: var(--ink-muted);
    }

    /* FAQ Accordion */
    .or-faq-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 36px;
    }
    .or-faq-item {
      background: var(--bg-surface);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      border-radius: 13px;
      overflow: hidden;
      transition: border-color 0.15s ease;
    }
    .or-faq-item.open {
      border-color: rgba(var(--accent-rgb), 0.4);
    }
    .or-faq-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 14px 18px;
      background: transparent;
      border: none;
      color: var(--ink);
      font-family: inherit;
      font-size: 14.5px;
      font-weight: 800;
      text-align: left;
      cursor: pointer;
    }
    .or-faq-btn:hover { background: rgba(var(--ink-rgb), 0.025); }
    .or-faq-chev {
      transition: transform 0.2s ease;
      color: var(--ink-muted);
      flex-shrink: 0;
    }
    .or-faq-item.open .or-faq-chev {
      transform: rotate(180deg);
      color: var(--accent);
    }
    .or-faq-body {
      display: none;
      padding: 0 18px 15px;
      font-size: 13.5px;
      line-height: 1.62;
      color: var(--ink-muted);
    }
    .or-faq-item.open .or-faq-body { display: block; }

    /* Footer */
    .or-footer {
      border-top: 1px solid rgba(var(--ink-rgb), 0.08);
      padding-top: 26px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .or-footer-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .or-footer-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .or-footer-logo {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--accent-strong);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      color: var(--on-solid);
      font-weight: 900;
    }
    .or-footer-nav {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }
    .or-footer-nav a {
      color: var(--ink-muted);
      text-decoration: none;
      font-size: 13px;
      font-weight: 700;
    }
    .or-footer-nav a:hover { color: var(--good); text-decoration: underline; }
    .or-footer-bottom {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      color: var(--ink-faint);
    }
    .or-kbd {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 5px;
      background: rgba(var(--ink-rgb), 0.07);
      border: 1px solid rgba(var(--ink-rgb), 0.14);
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--ink-muted);
    }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const previewFenCache = new Map();

function getCoursePreviewFen(course) {
  const key = `${course.id}:${course.previewMoves?.length || 0}:${course.lines?.length || 0}`;
  if (previewFenCache.has(key)) return previewFenCache.get(key);
  const startFen = course.lines?.[0]?.fen || START_FEN;
  const chess = new Chess(startFen);
  const moves = (course.previewMoves && course.previewMoves.length)
    ? course.previewMoves
    : (course.lines?.[0]?.moves?.slice(0, 8) || []);
  for (const m of moves) {
    if (!chess.move(m)) break;
  }
  const fen = chess.fen();
  previewFenCache.set(key, fen);
  return fen;
}

function formatCompactCount(n) {
  if (!n || n <= 0) return '—';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function formatMoveList(movesSan) {
  if (!movesSan.length) return 'Starting position (play a move on the board)';
  const out = [];
  for (let i = 0; i < movesSan.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    out.push(`${moveNum}. ${movesSan[i]}${movesSan[i + 1] ? ' ' + movesSan[i + 1] : ''}`);
  }
  return out.join(' ');
}

function getLast7DaysStreak(history = {}) {
  const days = [];
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${day}`;
    days.push({
      key,
      label: letters[d.getDay()],
      count: history[key] || 0,
      isToday: i === 0,
    });
  }
  return days;
}

function matchesStyleFilter(course, styleFilter) {
  if (!styleFilter || styleFilter === 'all') return true;
  const hay = `${course.style || ''} ${course.badge || ''} ${course.title || ''}`.toLowerCase();
  if (styleFilter === 'classical') {
    return hay.includes('classical') || hay.includes('strategic') || hay.includes('positional');
  }
  if (styleFilter === 'aggressive') {
    return hay.includes('aggressive') || hay.includes('fighting') || hay.includes('attacking') || hay.includes('sharp') || hay.includes('dynamic');
  }
  if (styleFilter === 'solid') {
    return hay.includes('solid') || hay.includes('counterattack') || hay.includes('principled') || hay.includes('practical') || hay.includes('universal');
  }
  if (styleFilter === 'gambit') {
    return hay.includes('gambit') || hay.includes('tricks');
  }
  if (styleFilter === 'tactical') {
    return hay.includes('tactical') || hay.includes('open') || hay.includes('refutation') || hay.includes('king hunt');
  }
  return hay.includes(styleFilter);
}

function getBadgeClass(course, isCustom) {
  if (isCustom) return 'or-pill-badge-custom';
  const b = (course.badge || '').toLowerCase();
  if (b.includes('gambit') || b.includes('aggressive')) return 'or-pill-badge-gambit';
  if (b.includes('solid')) return 'or-pill-badge-solid';
  if (b.includes('tactical')) return 'or-pill-badge-tactical';
  return 'or-pill-badge-gm';
}

function searchCoursesByExactFen(fen, movesSan) {
  // When exploring from standard start with recorded SANs, use the canonical helper
  if (movesSan !== null) {
    return searchCoursesByPosition(movesSan);
  }
  const targetChess = new Chess(fen);
  const targetKey = targetChess.positionKey();
  const matchingCourses = [];
  const nextMoveCounts = new Map();

  for (const course of getAllCourses()) {
    let courseMatched = false;
    for (const line of course.lines) {
      const g = new Chess(line.fen || START_FEN);
      if (g.positionKey() === targetKey) {
        courseMatched = true;
        if (line.moves[0]) {
          const entry = nextMoveCounts.get(line.moves[0]) || { courses: new Set(), lines: 0 };
          entry.courses.add(course.id);
          entry.lines += 1;
          nextMoveCounts.set(line.moves[0], entry);
        }
      }
      for (let i = 0; i < line.moves.length; i++) {
        if (!g.move(line.moves[i])) break;
        if (g.positionKey() === targetKey) {
          courseMatched = true;
          const nextSan = line.moves[i + 1];
          if (nextSan) {
            const entry = nextMoveCounts.get(nextSan) || { courses: new Set(), lines: 0 };
            entry.courses.add(course.id);
            entry.lines += 1;
            nextMoveCounts.set(nextSan, entry);
          }
        }
      }
    }
    if (courseMatched) matchingCourses.push(course);
  }

  const nextMoves = Array.from(nextMoveCounts.entries())
    .map(([san, data]) => ({ san, courseCount: data.courses.size, lineCount: data.lines }))
    .sort((a, b) => b.lineCount - a.lineCount);

  return { matchingCourses, nextMoves, fen: targetChess.fen() };
}

const FAQ_ITEMS = [
  {
    q: 'What is OpenReps and is it really 100% free?',
    a: 'OpenReps is a free, open-source chess opening mastery platform combining interactive move-by-move coaching, FSRS-5 spaced repetition, a visual repertoire tree with live coverage gap detection, an engine analysis board, endgame drills, and game mistake review. There are zero paywalls, zero daily rep caps, and zero locked courses.',
  },
  {
    q: 'How does FSRS-5 spaced repetition beat ordinary flashcards?',
    a: 'Instead of repeating every opening line blindly, OpenReps runs the scientific 19-parameter FSRS-5 memory scheduler. It models both memory stability and difficulty for each line based on your mistakes, hints, and recall speed — surfacing lines right before you would forget them.',
  },
  {
    q: 'How does the Visual Repertoire Tree & Coverage Gap Finder work?',
    a: 'Open any course in Tree & Gaps mode to explore every branch visually, spot move-order transpositions automatically, and compare your repertoire directly against live Lichess human statistics at your rating bracket. Any popular opponent reply you have not prepared lights up as a Gap that you can plug in 1 click with an engine-checked response.',
  },
  {
    q: 'Is my progress private? Do I need to create an account?',
    a: 'No account is required. Every review card, streak, custom repertoire, and setting is stored locally in your browser (local-first privacy). Whenever you switch devices, you can export or import a complete JSON backup in one click from your Profile panel.',
  },
  {
    q: 'Can I import my Chess.com or Lichess games and Studies?',
    a: 'Yes! Use Opening Review to fetch your recent public Chess.com or Lichess games automatically and see exactly where you left theory or blundered in the opening. You can also import public Lichess Studies or multi-variation PGN files directly into Course Studio.',
  },
  {
    q: 'Does OpenReps work offline and how does the chess engine run?',
    a: 'OpenReps runs a built-in PeSTO tapered alpha-beta chess engine inside a local Web Worker directly in your browser — giving instant Multi-PV evaluations, move classification, and rating-scaled Arena & Endgame bots without any server dependency. Even the Opening Explorer falls back cleanly to a local book if you go offline.',
  },
  {
    q: 'Can I build or customize my own opening courses?',
    a: 'Absolutely. You can build custom repertoires from scratch, import PGN/Lichess Studies in Course Studio, or fork any built-in course automatically when you plug a coverage gap inside the Repertoire Tree.',
  },
  {
    q: 'What open-source license does OpenReps use?',
    a: 'OpenReps is released under the permissive MIT License with 100% original instructional lines, coach notes, and code — free to study, self-host, fork, and contribute to forever.',
  },
];

const POSITION_PRESETS = [
  { label: '1. e4', moves: ['e4'] },
  { label: '1. d4', moves: ['d4'] },
  { label: 'Italian', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { label: 'Sicilian', moves: ['e4', 'c5'] },
  { label: 'Caro-Kann', moves: ['e4', 'c6'] },
  { label: 'London', moves: ['d4', 'd5', 'Bf4'] },
];

export function renderHome(containerEl, route) {
  const isLearn = route?.segments?.[0] === 'learn';
  ensureHubStyles();

  let destroyed = false;
  let explorerReqToken = 0;

  // View state
  let sideFilter = 'w'; // 'all' | 'w' | 'b' | 'custom' — one colour at a time up front
  let styleFilter = 'all';
  let searchQuery = '';
  let positionOpen = false;
  let filterCatalogByPos = true;

  // Position Explorer board state
  const posChess = new Chess();
  let posMovesSan = []; // null when custom non-start FEN loaded
  let posOrientation = 'w';
  let posBoard = null;
  let posMatchingCourseIds = null; // Set<string> | null
  let explorerSource = getSettings().explorerSource || 'lichess';
  let explorerRating = getSettings().ratingBracket || '1400';

  // Aggregate live stats
  const state = getState();
  const settings = getSettings();
  const allCourses = getAllCourses();
  const customIds = new Set((state.customCourses || []).map((c) => c.id));
  const dueCount = getTotalDueCount(allCourses);
  const streakCount = getActiveStreak();
  const streakToday = isStreakDoneToday();
  const streakDays = getLast7DaysStreak(state.streak?.history || {});

  let totalLines = 0;
  let totalDiscovered = 0;
  let totalMastered = 0;
  let arenaEloSum = 0;
  let arenaEloCount = 0;

  const statsMap = new Map();
  for (const c of allCourses) {
    const st = getCourseStats(c);
    statsMap.set(c.id, st);
    totalLines += st.total;
    totalDiscovered += st.discovered;
    totalMastered += st.mastered;
    const cp = state.courses?.[c.id];
    if (cp && cp.arenaGames > 0) {
      arenaEloSum += cp.arenaElo || 950;
      arenaEloCount += 1;
    }
  }
  const avgArenaElo = arenaEloCount > 0 ? Math.round(arenaEloSum / arenaEloCount) : 950;
  const lastCourseId = getLastActiveCourseId();
  const lastCourse = getCourseBySlug(lastCourseId) || allCourses[0];
  const lastCourseStats = lastCourse ? statsMap.get(lastCourse.id) : null;

  const whiteCount = allCourses.filter((c) => c.color === 'w').length;
  const blackCount = allCourses.filter((c) => c.color === 'b').length;
  const customCount = (state.customCourses || []).length;

  if (totalDiscovered > 0 && lastCourse?.color) sideFilter = lastCourse.color;
  const hasProgress = totalDiscovered > 0;
  const primaryHref = `#/opening/${escapeHtml(lastCourse?.slug || 'italian-game')}`;
  const primaryLabel = hasProgress
    ? `Continue ${escapeHtml(lastCourse?.title || 'learning')}`
    : 'Start with the Italian Game';
  const quietLine = [
    totalDiscovered > 0 ? `You have learned ${totalDiscovered} ${totalDiscovered === 1 ? 'move line' : 'move lines'}` : '',
    streakCount > 0 ? `${streakCount}-day streak` : '',
  ].filter(Boolean).join(' · ');

  const profile = state.profile || {};
  const lastPlayer = profile.lastPlayerUser || '';
  const continueStrip = !isLearn && (hasProgress || dueCount > 0 || lastPlayer) ? `
      <section class="or-continue-strip" aria-label="Continue where you left off">
        <div class="or-continue-text">
          <strong>${hasProgress ? `Continue ${escapeHtml(lastCourse?.title || 'learning')}` : 'Your chess, at a glance'}</strong>
          <span>${[
            quietLine,
            dueCount > 0 ? `${dueCount} ${dueCount === 1 ? 'line' : 'lines'} due for review` : '',
            lastPlayer ? `Stats loaded for ${escapeHtml(lastPlayer)}` : '',
          ].filter(Boolean).join(' · ') || 'Pick up right where you left off.'}</span>
        </div>
        <div class="or-continue-actions">
          ${hasProgress ? `<a class="or-continue-btn primary" href="${primaryHref}">Continue learning</a>` : ''}
          ${dueCount > 0 ? `<a class="or-continue-btn" href="#/review">Review due</a>` : ''}
          ${lastPlayer ? `<a class="or-continue-btn" href="#/player">See my stats</a>` : ''}
        </div>
      </section>` : '';

  containerEl.innerHTML = `
    ${isLearn ? '' : landingHeroHtml()}
    <div class="or-home" ${isLearn ? '' : 'id="or-below-hero"'}>
      ${continueStrip}
      <!-- INSTANT PLAYABLE HERO + CLEAR DIFFERENTIATION -->
      <section class="or-hero-split${isLearn ? '' : ' or-hero-split--board-only'}" aria-label="Start learning">
        <div class="or-hero-copy">
          <div class="or-hero-pills">
            <span class="or-hero-pill">FSRS-5 Spaced Repetition</span>
            <span class="or-hero-pill">Free Game Review</span>
            <span class="or-hero-pill">Local-First · MIT Open Source</span>
          </div>
          <h1 class="or-simple-title" style="margin:0;">Pick an opening.<br />Learn it move by move.</h1>
          <p class="or-simple-sub" style="margin:0;">No account, no paywalls, no daily caps. Drill repertoires with FSRS-5 memory scheduling or play a move on the board right now.</p>
          <div class="or-hero-ctas">
            <a class="or-big-start" href="${primaryHref}">${primaryLabel}&nbsp;&rarr;</a>
            <a class="or-secondary-cta" href="#/analysis">Open Analysis Board</a>
          </div>
          ${dueCount > 0 ? `<a class="or-review-banner" href="#/review">Time to review ${dueCount} ${dueCount === 1 ? 'move line' : 'move lines'} &rarr;</a>` : ''}
          ${quietLine ? `<p class="or-quiet-line" style="margin:0;">${escapeHtml(quietLine)}</p>` : ''}
        </div>

        <div class="or-hero-board-card" aria-label="Interactive opening board preview">
          <div class="or-hero-board-head">
            <span id="or-hero-board-title">Try a move: 1. e4, 1. d4, or 1. c4</span>
            <button type="button" id="or-hero-board-reset" class="or-btn-sm" style="padding:4px 8px;font-size:11.5px;">↺ Reset</button>
          </div>
          <div id="or-hero-board-mount"></div>
          <div class="or-hero-board-foot">
            <span id="or-hero-board-status">Drag or click any piece — zero sign-up needed.</span>
            <a id="or-hero-board-cta" class="or-hero-try-link" href="#/opening/italian-game">Train Italian Game &rarr;</a>
          </div>
        </div>
      </section>

      <section class="or-colour-choice" id="or-learn" aria-label="Choose your colour">
        <h2 class="or-colour-title">Do you want to play as White or Black?</h2>
        <div class="or-colour-row" role="tablist" aria-label="Play as White or Black">
          <button type="button" class="or-colour-btn or-side-tab ${sideFilter === 'w' ? 'active' : ''}" data-side="w" role="tab" aria-selected="${sideFilter === 'w'}">
            <span class="or-colour-glyph" aria-hidden="true">♔</span> Play as White
          </button>
          <button type="button" class="or-colour-btn or-side-tab ${sideFilter === 'b' ? 'active' : ''}" data-side="b" role="tab" aria-selected="${sideFilter === 'b'}">
            <span class="or-colour-glyph" aria-hidden="true">♚</span> Play as Black
          </button>
        </div>
      </section>

      <!-- COURSE CATALOG SECTION -->
      <section aria-label="Opening Course Catalog">
        <div class="or-section-head">
          <h2 class="or-section-title">
            <span>Tap Start on one opening</span>
            <span id="or-catalog-count" class="or-count-pill">${allCourses.length} courses</span>
          </h2>
          <div id="or-active-pos-pill" style="display:none;align-items:center;gap:8px;font-size:12.5px;font-weight:800;color:var(--accent);">
            <span>Filtered by board position</span>
            <button type="button" id="or-clear-pos-filter" class="or-btn-sm">Clear position</button>
          </div>
        </div>
        <div id="or-course-grid" class="or-course-grid"></div>
      </section>

      <!-- FIND AN OPENING (grown-up tools, collapsed) -->
      <details class="or-find">
        <summary>Find an opening</summary>
        <div class="or-find-body">
          <div class="or-controls-row">
            <div class="or-side-tabs" role="tablist" aria-label="Show more openings">
              <button type="button" class="or-side-tab" data-side="all" role="tab" aria-selected="false">Show all ${allCourses.length}</button>
              <button type="button" class="or-side-tab" data-side="custom" role="tab" aria-selected="false">My own courses (${customCount})</button>
            </div>
            <select id="or-style-filter" class="or-select" aria-label="Filter by opening style">
              <option value="all">All styles</option>
              <option value="classical">Classical</option>
              <option value="aggressive">Aggressive</option>
              <option value="solid">Solid</option>
              <option value="gambit">Gambit</option>
              <option value="tactical">Tactical</option>
            </select>
            <div class="or-search-box">
              <input id="or-course-search" type="search" class="or-input" placeholder="Type an opening name" aria-label="Search openings by name" />
            </div>
            <button type="button" id="or-pos-toggle-btn" class="or-pos-toggle" aria-expanded="false" aria-controls="or-pos-explorer-panel">
              <span>Find by board position</span>
              <span id="or-pos-badge" class="or-tab-count" style="display:none;">0</span>
            </button>
          </div>
        </div>
      <!-- EXPANDABLE SEARCH BY POSITION + LIVE LICHESS EXPLORER PANEL -->
      <section id="or-pos-explorer-panel" class="or-pos-panel" aria-label="Search by Position and Live Lichess Explorer">
        <div class="or-pos-grid">
          <div class="or-pos-board-col">
            <div id="or-pos-board-mount" class="or-pos-board-shell"></div>
            <div class="or-pos-actions">
              <button type="button" id="or-pos-flip" class="or-btn-sm">⇅ Flip</button>
              <button type="button" id="or-pos-back" class="or-btn-sm">← Back</button>
              <button type="button" id="or-pos-reset" class="or-btn-sm">↺ Reset</button>
              <label style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--ink-muted);cursor:pointer;">
                <input id="or-pos-filter-toggle" type="checkbox" checked />
                Filter catalog
              </label>
            </div>
            <div class="or-fen-row">
              <input id="or-pos-fen-input" type="text" class="or-input" placeholder="Paste FEN or PGN moves..." aria-label="Paste FEN or PGN" />
              <button type="button" id="or-pos-fen-load" class="or-btn-sm accent">Load</button>
            </div>
            <div class="or-pos-presets">
              <span style="font-size:11px;font-weight:800;color:var(--ink-faint);text-transform:uppercase;">Try:</span>
              ${POSITION_PRESETS.map((p, idx) => `
                <button type="button" class="or-preset-chip" data-preset="${idx}">${escapeHtml(p.label)}</button>
              `).join('')}
            </div>
          </div>

          <div class="or-pos-right">
            <div class="or-moves-ribbon">
              <span id="or-pos-moves-text">Starting position (play a move on the board)</span>
              <a id="or-pos-open-analysis" href="#/analysis" style="color:var(--cyan);font-size:11.5px;font-weight:800;text-decoration:none;white-space:nowrap;">Open in Analysis &rarr;</a>
            </div>

            <!-- Section 1: Matching OpenReps Courses & Next Moves -->
            <div class="or-pos-section">
              <div class="or-pos-section-head">
                <div class="or-pos-section-title">
                  <span></span>
                  <span>Matching OpenReps Courses &amp; Next Moves</span>
                </div>
                <span id="or-pos-course-count" class="or-count-pill"></span>
              </div>
              <div id="or-pos-next-moves" class="or-move-pills"></div>
              <div id="or-pos-matching-courses" class="or-match-chips"></div>
            </div>

            <!-- Section 2: Live Lichess Explorer Stats -->
            <div class="or-pos-section">
              <div class="or-pos-section-head">
                <div class="or-pos-section-title">
                  <span></span>
                  <span>Live Lichess Explorer Stats</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <select id="or-exp-source" class="or-select" style="padding:4px 8px;font-size:12px;" aria-label="Explorer database">
                    <option value="lichess" ${explorerSource === 'lichess' ? 'selected' : ''}>Lichess Players</option>
                    <option value="masters" ${explorerSource === 'masters' ? 'selected' : ''}>Masters DB</option>
                  </select>
                  <select id="or-exp-rating" class="or-select" style="padding:4px 8px;font-size:12px;${explorerSource === 'masters' ? 'display:none;' : ''}" aria-label="Explorer rating bracket">
                    ${['1000', '1200', '1400', '1600', '1800', '2000', '2200'].map((r) => `
                      <option value="${r}" ${String(explorerRating) === r ? 'selected' : ''}>${r}+</option>
                    `).join('')}
                  </select>
                </div>
              </div>
              <div id="or-exp-content"></div>
            </div>
          </div>
        </div>
      </section>

      </details>


      <details class="or-find or-about">
        <summary>About OpenReps (for grown-ups)</summary>
      <!-- WHY OPENREPS HIGHLIGHTS -->
      <section aria-label="Why OpenReps">
        <div class="or-section-head">
          <h2 class="or-section-title">About OpenReps</h2>
          
        </div>
        <div class="or-why-grid">
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(var(--accent-rgb), 0.18);color:var(--accent);"></div>
            <h3>FSRS-5 Spaced Repetition</h3>
            <p>Scientific 19-parameter memory scheduling adapts to your exact recall speed and error rate — locking lines into long-term memory with zero daily limits.</p>
          </article>
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(var(--bad-rgb), 0.16);color:var(--bad);"></div>
            <h3>Live Coverage Gap Finder</h3>
            <p>Inspect your entire repertoire as an interactive transposition-aware tree, benchmark every branch against live Lichess human stats, and plug gaps in 1 click.</p>
          </article>
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(var(--cyan-rgb), 0.16);color:var(--cyan);"></div>
            <h3>Live Explorer &amp; Engine Lab</h3>
            <p>Built-in local Multi-PV PeSTO engine, live evaluation bar, Lichess/Masters explorer, and automated Chess.com &amp; Lichess opening mistake detection.</p>
          </article>
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(var(--good-rgb), 0.16);color:var(--good);"></div>
            <h3>Model Games &amp; 100% Free</h3>
            <p>Annotated grandmaster model games, Endgame Arena, Time Trials, and custom PGN/Study studio — local-first, privacy-respecting, and MIT open source forever.</p>
          </article>
        </div>

      </section>

      <!-- FAQ ACCORDION -->
      <section aria-label="Frequently Asked Questions">
        <div class="or-section-head">
          <h2 class="or-section-title">Frequently Asked Questions</h2>
        </div>
        <div id="or-faq-list" class="or-faq-list">
          ${FAQ_ITEMS.map((item, idx) => `
            <div class="or-faq-item ${idx === 0 ? 'open' : ''}" data-faq="${idx}">
              <button type="button" class="or-faq-btn" aria-expanded="${idx === 0 ? 'true' : 'false'}">
                <span>${escapeHtml(item.q)}</span>
                <svg class="or-faq-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </button>
              <div class="or-faq-body">${escapeHtml(item.a)}</div>
            </div>
          `).join('')}
        </div>
      </section>

      </details>

      <!-- CLEAN OPEN-SOURCE FOOTER -->
      <footer class="or-footer">
        <div class="or-footer-top">
          <div class="or-footer-brand">
            <div class="or-footer-logo">♞</div>
            <div>
              <div style="font-weight:900;font-size:1rem;color:var(--ink);">OpenReps</div>
              <div style="font-size:12px;color:var(--ink-muted);">Learn chess openings by playing them. Free &amp; open source.</div>
            </div>
          </div>
          <nav class="or-footer-nav" aria-label="Footer navigation">
            <a href="#/analysis">Analysis Board</a>
            <a href="#/tree">Repertoire Tree</a>
            <a href="#/more">All Tools</a>
            <a href="https://github.com/Axlirr/openreps" target="_blank" rel="noopener noreferrer">GitHub Repo</a>
            <a href="https://github.com/Axlirr/openreps/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer">Contribute</a>
            <a href="https://github.com/Axlirr/openreps/issues" target="_blank" rel="noopener noreferrer">Issues</a>
          </nav>
        </div>
        <div class="or-footer-bottom">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <a class="or-pill or-pill-badge-solid" href="https://github.com/Axlirr/openreps/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">MIT License</a>
            <span>Zero build step, local-first storage. Fork or self-host anytime.</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
            <span>Shortcuts:</span>
            <span class="or-kbd">←</span><span class="or-kbd">→</span><span>moves</span>
            <span class="or-kbd">F</span><span>flip</span>
            <span class="or-kbd">H</span><span>hint</span>
            <span class="or-kbd">Space</span><span>next</span>
          </div>
        </div>
      </footer>
    </div>
  `;

  // DOM References
  const gridEl = containerEl.querySelector('#or-course-grid');
  const catalogCountEl = containerEl.querySelector('#or-catalog-count');
  const activePosPillEl = containerEl.querySelector('#or-active-pos-pill');
  const clearPosFilterBtn = containerEl.querySelector('#or-clear-pos-filter');
  const sideTabs = Array.from(containerEl.querySelectorAll('.or-side-tab'));
  const styleSelect = containerEl.querySelector('#or-style-filter');
  const searchInput = containerEl.querySelector('#or-course-search');
  const posToggleBtn = containerEl.querySelector('#or-pos-toggle-btn');
  const posBadgeEl = containerEl.querySelector('#or-pos-badge');
  const posPanelEl = containerEl.querySelector('#or-pos-explorer-panel');
  const posBoardMount = containerEl.querySelector('#or-pos-board-mount');
  const posFlipBtn = containerEl.querySelector('#or-pos-flip');
  const posBackBtn = containerEl.querySelector('#or-pos-back');
  const posResetBtn = containerEl.querySelector('#or-pos-reset');
  const posFilterToggle = containerEl.querySelector('#or-pos-filter-toggle');
  const posFenInput = containerEl.querySelector('#or-pos-fen-input');
  const posFenLoadBtn = containerEl.querySelector('#or-pos-fen-load');
  const posMovesTextEl = containerEl.querySelector('#or-pos-moves-text');
  const posOpenAnalysisEl = containerEl.querySelector('#or-pos-open-analysis');
  const posCourseCountEl = containerEl.querySelector('#or-pos-course-count');
  const posNextMovesEl = containerEl.querySelector('#or-pos-next-moves');
  const posMatchingCoursesEl = containerEl.querySelector('#or-pos-matching-courses');
  const expSourceSelect = containerEl.querySelector('#or-exp-source');
  const expRatingSelect = containerEl.querySelector('#or-exp-rating');
  const expContentEl = containerEl.querySelector('#or-exp-content');
  const faqListEl = containerEl.querySelector('#or-faq-list');

  function getFilteredCourses() {
    const q = searchQuery.trim().toLowerCase();
    const isFilteringByPosition = filterCatalogByPos && posMatchingCourseIds !== null && (
      (posMovesSan !== null && posMovesSan.length > 0) || posMovesSan === null
    );

    return allCourses.filter((c) => {
      if (sideFilter === 'w' && c.color !== 'w') return false;
      if (sideFilter === 'b' && c.color !== 'b') return false;
      if (sideFilter === 'custom' && !customIds.has(c.id)) return false;
      if (!matchesStyleFilter(c, styleFilter)) return false;
      if (isFilteringByPosition && !posMatchingCourseIds.has(c.id)) return false;

      if (q) {
        const lineNames = (c.lines || []).map((l) => l.name).join(' ');
        const plans = (c.middlegamePlans || []).join(' ');
        const haystack = `${c.title} ${c.description || ''} ${c.style || ''} ${c.badge || ''} ${c.author || ''} ${lineNames} ${plans}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  function renderCourseCatalog() {
    const filtered = getFilteredCourses();
    const isFilteringByPos = filterCatalogByPos && posMatchingCourseIds !== null && (
      (posMovesSan !== null && posMovesSan.length > 0) || posMovesSan === null
    );
    catalogCountEl.textContent = `${filtered.length} to choose from`;
    activePosPillEl.style.display = isFilteringByPos ? 'inline-flex' : 'none';

    if (!filtered.length) {
      if (sideFilter === 'custom' && customCount === 0) {
        gridEl.innerHTML = `
          <div class="or-empty-state">
            <div style="font-size:2rem;margin-bottom:8px;"></div>
            <h3 style="margin:0 0 6px;color:var(--ink);font-weight:900;">You have not made a course yet</h3>
            <p style="margin:0 0 16px;font-size:13.5px;">Make your own set of moves to learn.</p>
            <a class="or-act-primary" href="#/course-creator/new" style="display:inline-flex;padding:10px 18px;">Make a course &rarr;</a>
          </div>
        `;
      } else {
        gridEl.innerHTML = `
          <div class="or-empty-state">
            <div style="font-size:2rem;margin-bottom:8px;">♟</div>
            <h3 style="margin:0 0 6px;color:var(--ink);font-weight:900;">No openings found</h3>
            <p style="margin:0 0 16px;font-size:13.5px;">Try a different name, or tap Show all.</p>
            <button type="button" id="or-reset-all-filters" class="or-btn-sm accent">Show all openings</button>
          </div>
        `;
        const resetBtn = gridEl.querySelector('#or-reset-all-filters');
        if (resetBtn) {
          resetBtn.addEventListener('click', () => {
            sideFilter = 'all';
            styleFilter = 'all';
            searchQuery = '';
            styleSelect.value = 'all';
            searchInput.value = '';
            sideTabs.forEach((b) => {
              const active = b.dataset.side === 'all';
              b.classList.toggle('active', active);
              b.setAttribute('aria-selected', String(active));
            });
            resetPositionBoard(false);
            renderCourseCatalog();
          });
        }
      }
      return;
    }

    const curSettings = getSettings();
    gridEl.innerHTML = filtered.map((course) => {
      const st = statsMap.get(course.id) || { total: course.lines.length, discovered: 0, due: 0, mastered: 0 };
      const isCustom = customIds.has(course.id);
      const previewFen = getCoursePreviewFen(course);
      const miniHtml = renderMiniBoardHtml(
        previewFen,
        course.color || 'w',
        curSettings.boardTheme || 'default',
        curSettings.pieceSet || 'lichess'
      );
      const masteredPct = st.total > 0 ? (st.mastered / st.total) * 100 : 0;
      const discoveredOnlyPct = st.total > 0 ? (Math.max(0, st.discovered - st.mastered) / st.total) * 100 : 0;
      const primaryLabel = st.discovered > 0 ? 'Keep learning' : 'Start';
      const plainLine = PLAIN_LINES[course.id] || 'Learn this opening move by move.';
      const progressWords = st.discovered > 0
        ? `You know ${st.discovered} of ${st.total} move lines`
        : 'Not started yet';
      const dots = Array.from({ length: Math.min(st.total, 14) }, (_, i) =>
        `<span class="or-dot${i < st.discovered ? ' done' : ''}"></span>`).join('');

      return `
        <article class="or-course-card">
          <div class="or-mini-board-wrap" aria-hidden="true">
            ${miniHtml}
          </div>
          <div class="or-course-body">
            <div>
              <div class="or-course-top">
                <h3 class="or-course-name">${escapeHtml(course.title)}</h3>
                ${st.due > 0 ? `<span class="or-pill or-pill-due">${st.due} to review</span>` : ''}
              </div>
              <p class="or-course-desc" style="margin-top:6px;">${escapeHtml(plainLine)}</p>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <div class="or-progress-words">${progressWords}</div>
              <div class="or-dots" aria-hidden="true">${dots}</div>
              <div class="or-course-actions">
                <a class="or-act-primary or-start-btn" href="#/opening/${escapeHtml(course.slug)}" aria-label="${primaryLabel}: ${escapeHtml(course.title)}">${primaryLabel} &rarr;</a>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function syncPosBoardVisual() {
    if (!posBoard) return;
    const lastRec = posChess.history[posChess.history.length - 1];
    const checkSq = posChess.inCheck() ? idxToSq(posChess.findKing(posChess.turn)) : null;
    posBoard.setPosition(posChess.fen(), {
      lastMove: lastRec ? { from: lastRec.fromSq, to: lastRec.toSq } : null,
      checkSq,
    });
  }

  function ensurePosBoardMounted() {
    if (posBoard || destroyed) return;
    const curSettings = getSettings();
    posBoard = new Chessboard(posBoardMount, {
      orientation: posOrientation,
      interactive: true,
      showCoords: curSettings.coordinates !== false,
      theme: curSettings.boardTheme || 'default',
      pieceSet: curSettings.pieceSet || 'lichess',
      onMove: (a, b, c) => {
        const mvInput = typeof a === 'object' && a !== null
          ? a
          : { from: a, to: b, promotion: c || undefined };
        const played = posChess.move(mvInput);
        if (!played) {
          syncPosBoardVisual();
          return false;
        }
        if (posMovesSan !== null) posMovesSan.push(played.san);
        if (played.captured) Sound.capture();
        else Sound.move();
        updatePositionSearchAndExplorer();
        return true;
      },
    });
    syncPosBoardVisual();
  }

  function playSanOnPosBoard(san) {
    const played = posChess.move(san);
    if (!played) return;
    if (posMovesSan !== null) posMovesSan.push(played.san);
    if (played.captured) Sound.capture();
    else Sound.move();
    updatePositionSearchAndExplorer();
  }

  function resetPositionBoard(triggerExplorer = true) {
    posChess.reset();
    posMovesSan = [];
    posMatchingCourseIds = null;
    if (posFenInput) posFenInput.value = '';
    if (triggerExplorer) updatePositionSearchAndExplorer();
    else {
      syncPosBoardVisual();
      posBadgeEl.style.display = 'none';
    }
  }

  async function updatePositionSearchAndExplorer() {
    syncPosBoardVisual();
    const fen = posChess.fen();
    const moveCount = posMovesSan !== null ? posMovesSan.length : 1;

    if (moveCount > 0) {
      posBadgeEl.style.display = 'inline-block';
      posBadgeEl.textContent = posMovesSan !== null ? `${posMovesSan.length}m` : 'FEN';
    } else {
      posBadgeEl.style.display = 'none';
    }

    posMovesTextEl.textContent = posMovesSan !== null
      ? formatMoveList(posMovesSan)
      : `Custom FEN: ${fen.split(' ').slice(0, 2).join(' ')}`;
    posOpenAnalysisEl.href = `#/analysis?fen=${encodeURIComponent(fen)}`;

    // 1. OpenReps Matching Courses & Candidate Next Moves
    const { matchingCourses, nextMoves } = searchCoursesByExactFen(fen, posMovesSan);
    posMatchingCourseIds = new Set(matchingCourses.map((c) => c.id));
    posCourseCountEl.textContent = `${matchingCourses.length} matching ${matchingCourses.length === 1 ? 'course' : 'courses'}`;

    if (nextMoves.length) {
      posNextMovesEl.innerHTML = nextMoves.slice(0, 12).map((nm) => `
        <button type="button" class="or-next-move-pill" data-san="${escapeHtml(nm.san)}" title="${nm.lineCount} ${nm.lineCount === 1 ? 'line' : 'lines'} across ${nm.courseCount} ${nm.courseCount === 1 ? 'course' : 'courses'}">
          <span class="or-next-move-san">${escapeHtml(nm.san)}</span>
          <span class="or-next-move-meta">· ${nm.courseCount} ${nm.courseCount === 1 ? 'course' : 'courses'} (${nm.lineCount}L)</span>
        </button>
      `).join('');
    } else {
      posNextMovesEl.innerHTML = `<span style="font-size:12.5px;color:var(--ink-faint);">No further OpenReps course continuations from this exact position. Explore Lichess stats below!</span>`;
    }

    if (matchingCourses.length) {
      posMatchingCoursesEl.style.display = 'flex';
      posMatchingCoursesEl.innerHTML = matchingCourses.slice(0, 10).map((c) => `
        <a class="or-match-chip" href="#/opening/${escapeHtml(c.slug)}">
          <span class="or-side-dot ${c.color === 'w' ? 'w' : 'b'}"></span>
          <span>${escapeHtml(c.title)}</span>
        </a>
      `).join('');
    } else {
      posMatchingCoursesEl.style.display = 'none';
      posMatchingCoursesEl.innerHTML = '';
    }

    // Re-filter main course grid live
    renderCourseCatalog();

    // 2. Live Lichess Explorer Stats (guarded by async token)
    const token = ++explorerReqToken;
    expContentEl.innerHTML = `<div style="font-size:12.5px;color:var(--ink-faint);padding:8px 0;">Querying Lichess Opening Explorer...</div>`;
    const data = await fetchOpeningExplorer(fen, { source: explorerSource, ratingBand: explorerRating });
    if (destroyed || token !== explorerReqToken) return;

    const offlineLabel = data.error === 'auth_required'
      ? 'Lichess Explorer requires auth · showing local book'
      : data.error === 'rate_limited'
        ? 'Lichess Explorer rate-limited'
        : 'Offline Book Fallback';

    const openingBanner = data.opening
      ? `<div class="or-exp-eco"><span>${escapeHtml(data.opening.eco || '')}</span><span>${escapeHtml(data.opening.name || '')}</span><span style="font-weight:700;color:var(--ink-muted);">· ${data.live ? 'Live' : 'Offline Book'}</span></div>`
      : `<div style="font-size:11.5px;color:var(--ink-faint);margin-bottom:8px;">${data.live ? 'Live Lichess Explorer' : offlineLabel}${data.total ? ` · ${formatCompactCount(data.total)} games` : ''}</div>`;

    if (!data.moves || !data.moves.length) {
      const emptyMsg = !data.live
        ? 'No local book moves stored for this position (live Lichess Explorer is currently unavailable).'
        : 'No database games found for this exact position.';
      expContentEl.innerHTML = `${openingBanner}<div style="font-size:12.5px;color:var(--ink-faint);">${emptyMsg}</div>`;
      return;
    }

    expContentEl.innerHTML = `
      ${openingBanner}
      <div class="or-exp-list">
        ${data.moves.slice(0, 6).map((m) => {
          const pct = Math.round((m.playRate || 0) * 1000) / 10;
          return `
            <button type="button" class="or-exp-row" data-exp-san="${escapeHtml(m.san)}" title="Play ${escapeHtml(m.san)} on board">
              <span class="or-exp-san">${escapeHtml(m.san)}</span>
              <span class="or-exp-freq">${pct.toFixed(1)}% <span style="color:var(--ink-muted);font-weight:700;">(${formatCompactCount(m.total)})</span></span>
              <div class="or-wdl-bar" aria-label="White ${m.whitePct}%, Draw ${m.drawPct}%, Black ${m.blackPct}%">
                <div class="or-wdl-w" style="width:${m.whitePct}%;">${m.whitePct >= 16 ? `${m.whitePct}%` : ''}</div>
                <div class="or-wdl-d" style="width:${m.drawPct}%;">${m.drawPct >= 16 ? `${m.drawPct}%` : ''}</div>
                <div class="or-wdl-b" style="width:${m.blackPct}%;">${m.blackPct >= 16 ? `${m.blackPct}%` : ''}</div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  // Event bindings
  sideTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      sideFilter = btn.dataset.side || 'all';
      sideTabs.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderCourseCatalog();
    });
  });

  styleSelect.addEventListener('change', () => {
    styleFilter = styleSelect.value;
    renderCourseCatalog();
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderCourseCatalog();
  });

  posToggleBtn.addEventListener('click', () => {
    positionOpen = !positionOpen;
    posPanelEl.classList.toggle('open', positionOpen);
    posToggleBtn.classList.toggle('open', positionOpen);
    posToggleBtn.setAttribute('aria-expanded', String(positionOpen));
    if (positionOpen) {
      ensurePosBoardMounted();
      updatePositionSearchAndExplorer();
    }
  });

  posFlipBtn.addEventListener('click', () => {
    posOrientation = posOrientation === 'w' ? 'b' : 'w';
    if (posBoard) posBoard.setOrientation(posOrientation);
  });

  posBackBtn.addEventListener('click', () => {
    if (posChess.undo()) {
      if (posMovesSan !== null && posMovesSan.length) posMovesSan.pop();
      updatePositionSearchAndExplorer();
    }
  });

  posResetBtn.addEventListener('click', () => {
    resetPositionBoard(true);
  });

  clearPosFilterBtn.addEventListener('click', () => {
    resetPositionBoard(true);
  });

  posFilterToggle.addEventListener('change', () => {
    filterCatalogByPos = posFilterToggle.checked;
    renderCourseCatalog();
  });

  posFenLoadBtn.addEventListener('click', () => {
    const raw = posFenInput.value.trim();
    if (!raw) {
      showToast('Paste a FEN string or PGN moves first.', 'info');
      return;
    }
    const testFen = new Chess();
    if (testFen.load(raw)) {
      posChess.load(raw);
      posMovesSan = raw.trim() === START_FEN ? [] : null;
      showToast('Loaded FEN position!', 'success');
      updatePositionSearchAndExplorer();
      return;
    }
    const parsedGames = parsePgnGames(raw);
    const firstMoves = parsedGames[0]?.lines?.[0]?.moves;
    if (firstMoves && firstMoves.length) {
      posChess.reset();
      const loaded = [];
      for (const m of firstMoves) {
        const res = posChess.move(m);
        if (!res) break;
        loaded.push(res.san);
      }
      if (loaded.length) {
        posMovesSan = loaded;
        showToast(`Loaded ${loaded.length} moves from PGN!`, 'success');
        updatePositionSearchAndExplorer();
        return;
      }
    }
    showToast('Could not parse FEN or PGN moves.', 'error');
  });

  posFenInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      posFenLoadBtn.click();
    }
  });

  posPanelEl.addEventListener('click', (e) => {
    const presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      const preset = POSITION_PRESETS[Number(presetBtn.dataset.preset)];
      if (!preset) return;
      posChess.reset();
      posMovesSan = [];
      for (const m of preset.moves) {
        const played = posChess.move(m);
        if (played) posMovesSan.push(played.san);
      }
      Sound.move();
      updatePositionSearchAndExplorer();
      return;
    }

    const nextPill = e.target.closest('[data-san]');
    if (nextPill) {
      playSanOnPosBoard(nextPill.dataset.san);
      return;
    }

    const expRow = e.target.closest('[data-exp-san]');
    if (expRow) {
      playSanOnPosBoard(expRow.dataset.expSan);
    }
  });

  expSourceSelect.addEventListener('change', () => {
    explorerSource = expSourceSelect.value;
    expRatingSelect.style.display = explorerSource === 'masters' ? 'none' : '';
    updateSettings({ explorerSource });
    updatePositionSearchAndExplorer();
  });

  expRatingSelect.addEventListener('change', () => {
    explorerRating = expRatingSelect.value;
    updateSettings({ ratingBracket: explorerRating });
    updatePositionSearchAndExplorer();
  });

  faqListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.or-faq-btn');
    if (!btn) return;
    const item = btn.closest('.or-faq-item');
    if (!item) return;
    const isOpen = item.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(isOpen));
  });

  // Interactive Hero Board (instant playability above the fold)
  const heroBoardMount = containerEl.querySelector('#or-hero-board-mount');
  const heroBoardTitleEl = containerEl.querySelector('#or-hero-board-title');
  const heroBoardStatusEl = containerEl.querySelector('#or-hero-board-status');
  const heroBoardCtaEl = containerEl.querySelector('#or-hero-board-cta');
  const heroBoardResetBtn = containerEl.querySelector('#or-hero-board-reset');
  const heroChess = new Chess();
  const heroMovesSan = [];
  let heroBoard = null;

  function syncHeroBoard() {
    if (!heroBoard) return;
    const lastRec = heroChess.history[heroChess.history.length - 1];
    const checkSq = heroChess.inCheck() ? idxToSq(heroChess.findKing(heroChess.turn)) : null;
    heroBoard.setState({
      fen: heroChess.fen(),
      lastMove: lastRec ? { from: lastRec.fromSq, to: lastRec.toSq } : null,
      checkSq,
    });
    if (!heroMovesSan.length) {
      if (heroBoardTitleEl) heroBoardTitleEl.textContent = 'Try a move: 1. e4, 1. d4, or 1. c4';
      if (heroBoardStatusEl) heroBoardStatusEl.textContent = 'Drag or click any piece — zero sign-up needed.';
      if (heroBoardCtaEl) {
        heroBoardCtaEl.href = primaryHref;
        heroBoardCtaEl.innerHTML = `Train ${escapeHtml(lastCourse?.title || 'Italian Game')} &rarr;`;
      }
      return;
    }
    const fen = heroChess.fen();
    const { matchingCourses } = searchCoursesByExactFen(fen, heroMovesSan);
    if (heroBoardTitleEl) heroBoardTitleEl.textContent = formatMoveList(heroMovesSan);
    if (matchingCourses.length) {
      const top = matchingCourses[0];
      if (heroBoardStatusEl) {
        heroBoardStatusEl.textContent = `${matchingCourses.length} matching ${matchingCourses.length === 1 ? 'course' : 'courses'} in OpenReps`;
      }
      if (heroBoardCtaEl) {
        heroBoardCtaEl.href = `#/opening/${encodeURIComponent(top.slug)}`;
        heroBoardCtaEl.innerHTML = `Train ${escapeHtml(top.title)} &rarr;`;
      }
    } else {
      if (heroBoardStatusEl) heroBoardStatusEl.textContent = 'Explore this position with our local PeSTO engine.';
      if (heroBoardCtaEl) {
        heroBoardCtaEl.href = `#/analysis?fen=${encodeURIComponent(fen)}`;
        heroBoardCtaEl.innerHTML = 'Analyze position &rarr;';
      }
    }
  }

  if (heroBoardMount) {
    const heroSettings = getSettings();
    heroBoard = new Chessboard(heroBoardMount, {
      orientation: 'w',
      interactive: true,
      showCoords: heroSettings.coordinates !== false,
      theme: heroSettings.boardTheme || 'default',
      pieceSet: heroSettings.pieceSet || 'lichess',
      onMove: (a, b, c) => {
        const mvInput = typeof a === 'object' && a !== null
          ? a
          : { from: a, to: b, promotion: c || undefined };
        const played = heroChess.move(mvInput);
        if (!played) {
          syncHeroBoard();
          return false;
        }
        heroMovesSan.push(played.san);
        if (played.captured) Sound.capture();
        else Sound.move();
        syncHeroBoard();
        return true;
      },
    });
    syncHeroBoard();
  }

  if (heroBoardResetBtn) {
    heroBoardResetBtn.addEventListener('click', () => {
      heroChess.reset();
      heroMovesSan.length = 0;
      syncHeroBoard();
    });
  }

  const cleanupLanding = isLearn ? null : wireLandingHero(containerEl);

  // Initial catalog render
  renderCourseCatalog();
  if (isLearn) {
    requestAnimationFrame(() => {
      containerEl.querySelector('#or-learn')?.scrollIntoView({ block: 'start' });
    });
  }

  return function cleanup() {
    destroyed = true;
    explorerReqToken++;
    if (cleanupLanding) cleanupLanding();
    if (heroBoard) {
      try { heroBoard.destroy(); } catch { /* ignore */ }
      heroBoard = null;
    }
    if (posBoard) {
      try { posBoard.destroy(); } catch { /* ignore */ }
      posBoard = null;
    }
  };
}
