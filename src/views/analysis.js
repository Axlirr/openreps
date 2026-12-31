/**
 * OpenReps Analysis Board & Free Full Game Review (Accuracy Analyzer)
 * Features:
 * - Vertical animated Eval Bar + Captured Material + Interactive Chessboard
 * - Best-move green engine arrow toggle + move quality badges
 * - Tab 1: Engine & Explorer (3-line Multi-PV PeSTO engine + Live Lichess/Masters Explorer + Move List + PGN/FEN import)
 * - Tab 2: Full Game Review (Ply-by-ply accuracy analyzer, SVG Eval Advantage Graph, Mistakes list, 1-click Custom Drill Course)
 * - Tab 3: PGN / FEN Studio (Drag-and-drop .pgn, multi-game selector, export, & instant sample games)
 */

import { Chess, START_FEN, idxToSq, parsePgnGames } from '../core/chess.js';
import {
  analyzeFen,
  analyzeBatchFens,
  ensureStockfishReady,
  isStockfishReady,
  getCloudEngineConfig,
  checkCloudHealth,
} from '../engine/engine-client.js';
import { analyzeOptions } from '../core/engine-presets.js';
import { formatEval, evalToWhitePercent, evalToWinPercent, classifyMove, detectMaterialSacrifice } from '../engine/chess-engine.js';
import { fetchOpeningExplorer } from '../core/lichess-api.js';
import { getSettings, saveCustomCourse, subscribe } from '../core/storage.js';
import { Sound } from '../core/sound.js';
import { navigate } from '../core/router.js';
import { getMiniPieceIcon } from '../data/pieces.js';
import { Chessboard } from '../components/chessboard.js';
import { showToast } from '../components/modals.js';
import { getSavedGame, saveGameReview } from '../core/games-store.js';
import { syncBlunderPuzzlesFromGames } from '../core/blunder-puzzles.js';
import {
  reviewDataFromStored,
  storedReviewFromData,
  currentEnginePreset,
  computeWinPctAccuracy,
} from '../core/review-runner.js';
import { explainMove, isOpeningBookFen, lookupBookOpening } from '../core/coach-explainer.js';
import {
  renderCavalierCoachCrest,
  renderGradeIconSvg,
  GRADE_MEDALLIONS,
  GRADE_ORDER,
  renderPlaybackScanHtml,
  updatePlaybackScanUi,
  renderMatchReportHtml,
} from '../components/match-review-stage.js';

const SAMPLE_GAMES = [
  {
    label: 'Morphy’s Opera Game (1858)',
    pgn: `[Event "Opera Game"]\n[White "Paul Morphy"]\n[Black "Duke Karl / Count Isouard"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    label: 'Fried Liver Club Blunder',
    pgn: `[Event "Club Rapid"]\n[White "OpenReps Student"]\n[Black "Opponent"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nb4 9. a3 Nxc2+ 10. Kd1 Nxa1 11. Nxd5 Kd7 12. Qf7+ Be7 13. Qe6+ Ke8 14. Nf6+ gxf6 15. Qf7+ Kd7 16. Be6+ Kd6 17. Bxc8`,
  },
  {
    label: 'Caro-Kann Trap & Counterattack',
    pgn: `[Event "Caro-Kann Study"]\n[White "Club Player"]\n[Black "Solid Defender"]\n[Result "0-1"]\n\n1. e4 c6 2. d4 d5 3. e5 Bf5 4. h4 e6 5. g4 Be4 6. f3 Bg6 7. h5 Bxh5 8. gxh5 c5 9. c3 Nc6 10. Be3 Qb6`,
  },
];

const STYLE_ID = 'or-view-analysis-css';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    :focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
    .an-page { max-width: 1280px; width: 100%; box-sizing: border-box; margin: 0 auto; padding: 16px 18px 64px; color: var(--fg); overflow-x: clip; }
    .an-stage-section[hidden] { display: none !important; }

    /* Top Cavalier Mode Header & Segmented Switcher */
    .cv-an-topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      flex-wrap: wrap; margin-bottom: 14px;
    }
    .cv-an-topbar-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
    .cv-back-circle {
      width: 36px; height: 36px; flex: 0 0 auto; border-radius: 999px;
      display: inline-flex; align-items: center; justify-content: center;
      background: color-mix(in srgb, var(--surface) 82%, transparent);
      backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
      border: 1px solid color-mix(in srgb, var(--fg) 11%, transparent);
      color: var(--fg); text-decoration: none; font-size: 16px; font-weight: 800;
      transition: background-color 140ms ease, border-color 140ms ease;
    }
    .cv-back-circle:hover { background: var(--surface-2); border-color: color-mix(in srgb, var(--fg) 22%, transparent); }
    .cv-an-title-wrap { min-width: 0; }
    .cv-an-title { margin: 0; font-size: clamp(1.05rem, 2.4vw, 1.45rem); font-weight: 900; letter-spacing: -0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cv-an-sub { font-size: 12px; color: var(--fg-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .cv-mode-bar {
      display: flex; align-items: center; gap: 4px; padding: 4px; border-radius: 999px;
      background: color-mix(in srgb, var(--surface) 78%, transparent);
      backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      margin-bottom: 14px; max-width: 100%; overflow-x: auto; scrollbar-width: none;
    }
    .cv-mode-bar::-webkit-scrollbar { display: none; }
    .cv-mode-bar[hidden] { display: none !important; }
    .cv-mode-pill {
      flex: 1 0 auto; padding: 8px 14px; border: none; border-radius: 999px;
      background: transparent; color: var(--fg-muted); font-family: inherit;
      font-size: 12.5px; font-weight: 700; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      transition: background-color 150ms ease, color 150ms ease; white-space: nowrap;
      touch-action: manipulation;
    }
    .cv-mode-pill:hover { color: var(--fg); }
    .cv-mode-pill.active {
      background: color-mix(in srgb, var(--accent-strong) 22%, var(--surface-2));
      color: var(--fg);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 42%, transparent);
    }
    .cv-pill-count {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px;
      background: #ef4444; color: #fff; font-size: 10.5px; font-weight: 800; line-height: 1;
    }

    /* Stage 1: Live Match Playback Scan Cinema */
    .cv-scan-shell { max-width: 540px; margin: 4px auto 24px; }
    .cv-scan-card {
      padding: 18px; border-radius: 22px;
      background: color-mix(in srgb, var(--surface) 84%, transparent);
      backdrop-filter: blur(24px) saturate(165%); -webkit-backdrop-filter: blur(24px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 11%, transparent);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.08), 0 22px 54px rgba(0, 0, 0, 0.36);
      display: flex; flex-direction: column; gap: 14px;
    }
    .cv-scan-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .cv-scan-head-copy { min-width: 0; }
    .cv-scan-kicker {
      display: inline-flex; align-items: center; gap: 7px;
      font-size: 10.5px; font-weight: 800; letter-spacing: 0.11em; color: var(--accent);
    }
    .cv-scan-pulse-dot {
      width: 7px; height: 7px; border-radius: 50%; background: #38bdf8;
      box-shadow: 0 0 10px #38bdf8; animation: cvPulse 1.2s ease-in-out infinite;
    }
    @keyframes cvPulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.8); } }
    .cv-scan-title { margin: 4px 0 0; font-size: 17px; font-weight: 900; letter-spacing: -0.02em; }
    .cv-scan-sub { font-size: 12px; color: var(--fg-muted); margin-top: 2px; }
    .cv-glass-pill-btn {
      flex: 0 0 auto; padding: 7px 14px; border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--fg) 14%, transparent);
      background: color-mix(in srgb, var(--fg) 6%, transparent);
      color: var(--fg); font-family: inherit; font-size: 12px; font-weight: 700;
      cursor: pointer; touch-action: manipulation;
    }
    .cv-glass-pill-btn:hover { background: color-mix(in srgb, var(--fg) 12%, transparent); }

    .cv-scan-stage { display: flex; gap: 10px; align-items: stretch; }
    .cv-scan-eval {
      width: 22px; min-width: 22px; border-radius: 8px; overflow: hidden;
      background: #141821; border: 1px solid rgba(255,255,255,0.14);
      position: relative; display: flex; flex-direction: column; justify-content: flex-end;
    }
    .cv-scan-eval-fill { width: 100%; background: #f8fafc; transition: height 140ms ease; }
    .cv-scan-eval-tag {
      position: absolute; left: 0; right: 0; bottom: 3px; text-align: center;
      font-family: 'JetBrains Mono', monospace; font-size: 9px; font-weight: 900;
      color: #0f172a; background: rgba(248,250,252,0.92); padding: 1px 0;
    }
    .cv-scan-board-wrap { flex: 1; min-width: 0; position: relative; border-radius: 12px; overflow: hidden; }
    .cv-scan-sweep-glow {
      position: absolute; inset: 0; pointer-events: none; z-index: 9;
      background: linear-gradient(115deg, transparent 35%, rgba(56,189,248,0.16) 50%, transparent 65%);
      transform: translateX(-100%); animation: cvSweep 1.6s ease-in-out infinite;
    }
    @keyframes cvSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }

    .cv-scan-telemetry { display: flex; flex-direction: column; gap: 8px; }
    .cv-scan-telem-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .cv-scan-move-pill {
      font-family: 'JetBrains Mono', monospace; font-size: 12.5px; font-weight: 800;
      padding: 4px 10px; border-radius: 8px;
      background: color-mix(in srgb, var(--accent) 16%, transparent);
      border: 1px solid color-mix(in srgb, var(--accent) 32%, transparent);
      color: var(--fg);
    }
    .cv-scan-counter { font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 700; color: var(--fg-muted); }
    .cv-scan-wave-box { width: 100%; }
    .cv-scan-bar-track { width: 100%; height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--fg) 10%, transparent); overflow: hidden; }
    .cv-scan-bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #38bdf8, #6366f1); transition: width 120ms ease; }
    .cv-scan-foot { font-size: 12px; color: var(--fg-muted); text-align: center; }

    /* Stage 2: Cavalier Match Report */
    .cv-report-shell { max-width: 680px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    .cv-report-card {
      padding: 15px 16px; border-radius: 18px;
      background: color-mix(in srgb, var(--surface) 88%, transparent);
      backdrop-filter: blur(22px) saturate(150%); -webkit-backdrop-filter: blur(22px) saturate(150%);
      border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.05), 0 10px 28px rgba(0, 0, 0, 0.22);
    }
    .cv-grade-icon {
      display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: center;
      vertical-align: middle; line-height: 0;
    }
    .cv-grade-icon svg { display: block; width: 100%; height: 100%; }
    .cv-coach-crest { display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: center; filter: drop-shadow(0 4px 10px rgba(0,0,0,0.28)); }
    .cv-debrief-row { display: flex; align-items: flex-start; gap: 12px; }
    .cv-debrief-body { flex: 1; min-width: 0; }
    .cv-debrief-kicker {
      display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
      font-size: 10.5px; font-weight: 800; letter-spacing: 0.09em; color: #81b64c;
    }
    .cv-opening-chip {
      font-size: 11px; font-weight: 700; letter-spacing: 0; color: var(--fg-muted);
      background: color-mix(in srgb, var(--fg) 6%, transparent); padding: 2px 8px; border-radius: 999px;
    }
    .cv-debrief-head { margin: 4px 0 6px; font-size: 15.5px; font-weight: 800; line-height: 1.35; letter-spacing: -0.015em; }
    .cv-debrief-sub { font-size: 12.5px; color: var(--fg-muted); line-height: 1.55; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    .cv-phase-note { display: inline-flex; align-items: center; gap: 5px; }
    .cv-inline-stat {
      display: inline-flex; align-items: center; gap: 3px;
      font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 800; color: var(--fg);
    }
    .cv-sep { margin: 0 3px; opacity: 0.45; }

    .cv-turning-strip {
      display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
      margin-top: 11px; padding-top: 11px;
      border-top: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
    }
    .cv-turning-lbl { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--fg-muted); }
    .cv-turning-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .cv-tp-chip {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 6px; border-radius: 999px;
      background: color-mix(in srgb, var(--fg) 5%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      color: var(--fg); font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer;
    }
    .cv-tp-chip:hover { background: color-mix(in srgb, var(--fg) 10%, transparent); border-color: color-mix(in srgb, var(--fg) 22%, transparent); }

    .cv-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 9px; }
    .cv-card-kicker { font-size: 10.5px; font-weight: 800; letter-spacing: 0.09em; color: var(--fg-muted); }
    .cv-card-hint { font-size: 11.5px; color: var(--fg-muted); }
    .cv-wave-svg { width: 100%; height: 118px; display: block; border-radius: 10px; }
    .cv-wave-svg.interactive { cursor: pointer; }

    /* Unified Realistic 4-Column Scorecard (Players + Accuracy Tiles + Dead-Straight Medallion Spine) */
    .cv-scorecard { padding: 14px 14px 12px; }
    .cv-sc-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 72px 36px 72px;
      align-items: center;
      column-gap: 4px;
    }
    .cv-sc-players {
      padding: 2px 4px 12px;
      border-bottom: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
      align-items: start;
    }
    .cv-sc-col-title {
      font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
      color: var(--fg-muted); padding-top: 8px;
    }
    .cv-sc-player {
      display: flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; text-align: center;
    }
    .cv-side-king {
      width: 28px; height: 28px; border-radius: 8px; border: 1px solid transparent;
      display: inline-flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
    }
    .cv-sc-player-name {
      font-size: 12px; font-weight: 800; color: var(--fg); max-width: 100%;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .cv-sc-player-meta {
      display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap;
      font-family: 'JetBrains Mono', monospace; font-size: 10.5px; font-weight: 700; color: var(--fg-muted);
      min-height: 15px;
    }
    .cv-you-pill {
      font-family: inherit; font-size: 9px; font-weight: 900; padding: 1px 5px; border-radius: 4px;
      background: #81b64c; color: #0f1608; letter-spacing: 0.04em;
    }

    .cv-sc-acc-row {
      padding: 12px 4px;
      border-bottom: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
    }
    .cv-sc-acc-label { font-size: 14px; font-weight: 800; color: var(--fg); letter-spacing: -0.01em; }
    .cv-sc-acc-cell { display: flex; justify-content: center; }
    .cv-acc-tile {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 62px; height: 32px; padding: 0 10px; border-radius: 8px;
      font-family: 'JetBrains Mono', monospace; font-size: 15px; font-weight: 900;
      letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
    }
    .cv-acc-tile.white {
      background: #f4f1ea; color: #1a1d21;
      border: 1px solid #d7d1c5;
      box-shadow: inset 0 -1px 0 rgba(0,0,0,0.08), 0 2px 6px rgba(0,0,0,0.16);
    }
    .cv-acc-tile.black {
      background: #23262b; color: #f6f4ee;
      border: 1px solid #40454f;
      box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 2px 6px rgba(0,0,0,0.24);
    }

    .cv-sc-ledger { display: flex; flex-direction: column; padding: 6px 0 4px; }
    .cv-sc-row {
      padding: 7px 4px; border-radius: 9px;
      transition: background-color 120ms ease;
    }
    .cv-sc-row:nth-child(odd) { background: color-mix(in srgb, var(--fg) 2.5%, transparent); }
    .cv-sc-row-label {
      font-size: 13.5px; font-weight: 600; color: var(--fg);
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-left: 4px;
    }
    .cv-sc-count {
      text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 14px;
      font-weight: 700; font-variant-numeric: tabular-nums;
      color: color-mix(in srgb, var(--fg-muted) 68%, transparent);
    }
    .cv-sc-count.has-val { font-weight: 900; }
    :root[data-theme="light"] .cv-sc-count.has-val { filter: brightness(0.76) saturate(1.25); }
    .cv-sc-spine { display: flex; align-items: center; justify-content: center; }

    .cv-sc-acpl-row {
      margin-top: 4px; padding: 10px 4px 6px;
      border-top: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
    }
    .cv-sc-acpl-label { font-size: 12px; font-weight: 700; color: var(--fg-muted); padding-left: 4px; }
    .cv-sc-acpl-val {
      text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 12.5px;
      font-weight: 800; color: var(--fg); font-variant-numeric: tabular-nums;
    }
    .cv-sc-acpl-dot { color: var(--fg-muted); font-size: 12px; }

    .cv-sc-footnote {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      padding: 6px 4px 0; font-size: 11px; font-weight: 600; color: var(--fg-muted); opacity: 0.82;
    }

    /* Match Performance Rating Card */
    .cv-perf-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .cv-perf-side {
      padding: 10px 11px; border-radius: 12px;
      background: color-mix(in srgb, var(--fg) 3%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 7%, transparent);
      display: flex; flex-direction: column; gap: 8px; min-width: 0;
    }
    .cv-perf-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
    .cv-perf-name { font-size: 12px; font-weight: 800; color: var(--fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cv-perf-delta {
      font-family: 'JetBrains Mono', monospace; font-size: 10.5px; font-weight: 800;
      padding: 1px 6px; border-radius: 999px; flex: 0 0 auto;
    }
    .cv-perf-delta.pos { background: rgba(129, 182, 76, 0.18); color: #96cc5c; }
    .cv-perf-delta.neg { background: rgba(229, 143, 42, 0.16); color: #f4a340; }
    .cv-perf-elo-row { display: flex; justify-content: flex-start; }
    .cv-elo-tile { min-width: 72px; height: 34px; font-size: 16px; }
    .cv-elo-meter { display: grid; grid-template-columns: repeat(14, 1fr); gap: 2.5px; height: 9px; }
    .cv-elo-seg { border-radius: 2px; background: color-mix(in srgb, var(--fg) 10%, transparent); }
    .cv-elo-seg.on { background: #81b64c; }
    .cv-elo-scale {
      display: flex; justify-content: space-between; margin-top: 8px; padding: 0 2px;
      font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 700; color: var(--fg-muted); opacity: 0.72;
    }

    /* Phase Mastery & 4-Pillar Match DNA Card */
    .cv-dna-switch {
      display: inline-flex; padding: 2px; border-radius: 8px;
      background: color-mix(in srgb, var(--fg) 6%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
    }
    .cv-dna-tab {
      border: none; background: transparent; color: var(--fg-muted); font-family: inherit;
      font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 6px; cursor: pointer;
    }
    .cv-dna-tab.active { background: var(--surface-2); color: var(--fg); box-shadow: 0 1px 3px rgba(0,0,0,0.22); }
    .cv-dna-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
    .cv-dna-grid[hidden] { display: none !important; }
    .cv-dna-tile {
      padding: 10px 11px; border-radius: 12px;
      background: color-mix(in srgb, var(--fg) 3%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 7%, transparent);
      display: flex; flex-direction: column; gap: 6px; min-width: 0;
    }
    .cv-dna-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .cv-dna-name { font-size: 12px; font-weight: 800; color: var(--fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cv-dna-na { font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--fg-muted); }
    .cv-dna-score-row { display: flex; align-items: center; gap: 8px; }
    .cv-dna-val { font-family: 'JetBrains Mono', monospace; font-size: 13.5px; font-weight: 900; color: var(--fg); min-width: 34px; }
    .cv-dna-bar-track { flex: 1; height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--fg) 10%, transparent); overflow: hidden; }
    .cv-dna-bar-fill { display: block; height: 100%; border-radius: 999px; }
    .cv-dna-note { font-size: 11px; color: var(--fg-muted); line-height: 1.35; }

    .cv-phase-bars {
      display: flex; flex-direction: column; gap: 7px; padding-top: 10px;
      border-top: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
    }
    .cv-phase-row {
      display: grid; grid-template-columns: 36px 1fr 94px 1fr 36px; align-items: center; gap: 6px;
    }
    .cv-phase-pct { font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 800; color: var(--fg); }
    .cv-phase-pct.right { text-align: right; }
    .cv-phase-mid { text-align: center; font-size: 10.5px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-muted); white-space: nowrap; }
    .cv-phase-track {
      height: 7px; border-radius: 999px; background: color-mix(in srgb, var(--fg) 9%, transparent);
      overflow: hidden; display: flex;
    }
    .cv-phase-track.left { justify-content: flex-end; }
    .cv-phase-fill { height: 100%; border-radius: 999px; }
    .cv-phase-fill.white { background: #e6e2d8; }
    .cv-phase-fill.black { background: #81b64c; }

    /* Clock Tempo & Combat Telemetry Card */
    .cv-tempo-svg { width: 100%; height: 84px; display: block; border-radius: 10px; margin-bottom: 10px; }
    .cv-clock-phases { display: flex; flex-direction: column; gap: 5px; margin-bottom: 11px; }
    .cv-clock-row {
      display: grid; grid-template-columns: 72px 1fr 72px; align-items: center;
      padding: 4px 6px; border-radius: 7px;
      background: color-mix(in srgb, var(--fg) 2.5%, transparent);
    }
    .cv-clock-val { font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 800; color: var(--fg); }
    .cv-clock-val.right { text-align: right; }
    .cv-clock-lbl { text-align: center; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--fg-muted); }

    .cv-combat-strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .cv-combat-stat {
      padding: 9px 8px; border-radius: 11px; text-align: center;
      background: color-mix(in srgb, var(--fg) 3.5%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent);
      display: flex; flex-direction: column; align-items: center; gap: 3px;
      color: var(--fg); font-family: inherit;
    }
    .cv-combat-stat.clickable { cursor: pointer; touch-action: manipulation; }
    .cv-combat-stat.clickable:hover { background: color-mix(in srgb, var(--fg) 8%, transparent); border-color: color-mix(in srgb, var(--fg) 18%, transparent); }
    .cv-combat-lbl { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--fg-muted); }
    .cv-combat-val { font-family: 'JetBrains Mono', monospace; font-size: 13px; font-weight: 900; color: var(--fg); white-space: nowrap; }
    .cv-combat-val.accent { color: #96cc5c; }
    .cv-combat-sep { opacity: 0.45; font-weight: 600; }

    /* Clean In-Flow Action Dock (never collides with iOS/Android bottom tab bar) */
    .cv-report-dock {
      padding: 14px; border-radius: 18px;
      background: color-mix(in srgb, var(--surface) 88%, transparent);
      backdrop-filter: blur(22px) saturate(150%); -webkit-backdrop-filter: blur(22px) saturate(150%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24);
      display: flex; flex-direction: column; gap: 10px;
    }
    .cv-start-review-btn {
      width: 100%; min-height: 50px; border: none; border-radius: 12px;
      background: linear-gradient(180deg, #8cc353 0%, #75a93f 100%);
      color: #ffffff; font-family: inherit; font-size: 16px; font-weight: 800;
      letter-spacing: -0.01em; text-shadow: 0 1px 1px rgba(0,0,0,0.22);
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      cursor: pointer;
      box-shadow: 0 3px 0 #537c28, 0 10px 24px rgba(117, 169, 63, 0.28);
      transition: transform 100ms ease, filter 140ms ease, box-shadow 100ms ease;
      touch-action: manipulation;
    }
    .cv-start-review-btn:hover { filter: brightness(1.06); }
    .cv-start-review-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #537c28, 0 4px 12px rgba(117, 169, 63, 0.24); }
    .cv-dock-secondary { display: flex; align-items: center; justify-content: center; gap: 12px; flex-wrap: wrap; }
    .cv-dock-link {
      border: none; background: transparent; color: var(--fg-muted); font-family: inherit;
      font-size: 12.5px; font-weight: 700; cursor: pointer; padding: 5px 8px; border-radius: 8px;
      display: inline-flex; align-items: center; gap: 6px; touch-action: manipulation;
    }
    .cv-dock-link:hover { color: var(--fg); background: color-mix(in srgb, var(--fg) 5%, transparent); }
    .cv-dock-link.accent { color: var(--fg); }

    /* Stage 3: Interactive Board Review Workbench */
    .an-layout { display: grid; grid-template-columns: minmax(320px, 600px) minmax(340px, 1fr); gap: 22px; align-items: start; width: 100%; max-width: 100%; }
    @media (max-width: 980px) { .an-layout { grid-template-columns: minmax(0, 1fr); gap: 14px; } }

    .an-board-col { display: flex; flex-direction: column; gap: 8px; min-width: 0; max-width: 100%; }
    .an-board-stage { display: flex; gap: 8px; align-items: stretch; min-width: 0; max-width: 100%; }
    .an-eval-wrap { width: 26px; min-width: 26px; border-radius: 8px; overflow: hidden; background: #1a1d16; border: 1.5px solid #1a1d16; position: relative; display: flex; flex-direction: column; justify-content: flex-end; user-select: none; }
    .an-eval-fill { width: 100%; background: #fbf8f0; transition: height 180ms ease; }
    .an-eval-wrap.flipped { justify-content: flex-start; }
    .an-eval-label { position: absolute; left: 0; right: 0; text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 900; padding: 3px 1px; letter-spacing: -0.03em; z-index: 2; }
    .an-eval-label:empty { display: none; }
    .an-eval-label.top { top: 0; color: #1a1d16; background: #fbf8f0; border-bottom: 1.5px solid #1a1d16; }
    .an-eval-label.bot { bottom: 0; color: #1a1d16; background: #fbf8f0; border-top: 1.5px solid #1a1d16; }
    .an-board-box { flex: 1; min-width: 0; max-width: 100%; }

    .an-cap-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 30px; padding: 4px 10px; background: color-mix(in srgb, var(--surface) 82%, transparent); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 10px; font-size: 12px; color: var(--fg-muted); min-width: 0; max-width: 100%; box-sizing: border-box; }
    .an-cap-left { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; overflow: hidden; }
    .an-cap-name { font-weight: 800; color: var(--fg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 150px; }
    .an-cap-pieces { display: flex; align-items: center; gap: 1px; flex-wrap: nowrap; overflow: hidden; }
    .an-cap-pieces .mini-piece-icon { width: 17px; height: 17px; display: inline-block; flex-shrink: 0; }
    .an-cap-adv { font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700; color: var(--good); background: color-mix(in srgb, var(--good) 14%, transparent); padding: 1px 6px; border-radius: 999px; flex-shrink: 0; }

    /* Horizontal Move Filmstrip beneath board */
    .cv-filmstrip-wrap {
      display: flex; align-items: center; gap: 6px; min-width: 0; width: 100%; max-width: 100%; overflow: hidden;
    }
    .cv-film-arrow {
      width: 36px; height: 36px; flex: 0 0 auto; border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      background: color-mix(in srgb, var(--surface) 84%, transparent);
      color: var(--fg); font-size: 16px; font-weight: 800;
      display: inline-flex; align-items: center; justify-content: center;
      cursor: pointer; touch-action: manipulation;
    }
    .cv-film-arrow:hover { background: var(--surface-2); }
    .cv-filmstrip {
      flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px;
      overflow-x: auto; scrollbar-width: none; padding: 4px 8px; border-radius: 999px;
      background: color-mix(in srgb, var(--surface) 80%, transparent);
      border: 1px solid color-mix(in srgb, var(--fg) 9%, transparent);
      scroll-behavior: smooth;
    }
    .cv-filmstrip::-webkit-scrollbar { display: none; }
    .cv-film-num { font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700; color: var(--fg-muted); padding-left: 4px; flex: 0 0 auto; }
    .cv-film-chip {
      flex: 0 0 auto; display: inline-flex; align-items: center; gap: 4px;
      padding: 4px 9px; border-radius: 999px; border: 1px solid transparent;
      background: transparent; color: var(--fg); font-family: 'JetBrains Mono', monospace;
      font-size: 12px; font-weight: 700; cursor: pointer; touch-action: manipulation;
    }
    .cv-film-chip:hover { background: color-mix(in srgb, var(--fg) 7%, transparent); }
    .cv-film-chip.active { background: var(--accent-strong); color: #fff; }
    .cv-film-badge {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 16px; height: 16px; padding: 0 3px; border-radius: 5px;
      font-size: 9.5px; font-weight: 900; color: #fff; line-height: 1;
    }

    /* Thumb-Friendly Primary Review Action Row */
    .cv-review-actions {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) 1.5fr; gap: 7px;
    }
    .cv-act-btn {
      min-height: 44px; padding: 6px 10px; border-radius: 13px;
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      background: color-mix(in srgb, var(--surface) 84%, transparent);
      color: var(--fg); font-family: inherit; font-size: 12px; font-weight: 700;
      display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      cursor: pointer; touch-action: manipulation; transition: background-color 140ms ease, border-color 140ms ease;
    }
    .cv-act-btn:hover { background: var(--surface-2); }
    .cv-act-btn.active {
      background: color-mix(in srgb, var(--accent-strong) 20%, var(--surface-2));
      border-color: color-mix(in srgb, var(--accent) 45%, transparent);
    }
    .cv-act-btn.primary {
      background: linear-gradient(135deg, var(--accent-strong), #2563eb);
      border-color: transparent; color: #fff; font-size: 13.5px; font-weight: 800;
      box-shadow: 0 6px 18px color-mix(in srgb, var(--accent-strong) 34%, transparent);
    }
    .cv-act-btn.primary:hover { filter: brightness(1.07); }

    .an-board-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 10px; background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 10px; }
    .an-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 7px 11px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent); background: var(--surface); color: var(--fg); font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease; }
    .an-btn:hover { background: var(--surface-2); color: var(--fg); border-color: color-mix(in srgb, var(--fg) 20%, transparent); }
    .an-btn:disabled { opacity: 1; color: var(--fg-muted); background: var(--surface-2); border-color: var(--border); box-shadow: none; cursor: not-allowed; }
    .an-btn.primary { background: var(--accent-strong); border-color: color-mix(in srgb, var(--accent) 40%, transparent); color: #fff; }
    .an-btn.primary:hover { filter: brightness(1.08); }
    .an-btn.emerald { background: var(--good-strong); border-color: color-mix(in srgb, var(--good) 40%, transparent); color: #fff; }
    .an-btn.emerald:hover { filter: brightness(1.08); }
    .an-btn.active { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; }
    .an-btn.sm { padding: 5px 9px; font-size: 12px; }

    .an-panel { background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 12px 32px rgba(0,0,0,0.32); min-width: 0; max-width: 100%; }
    .an-tabs { display: grid; grid-template-columns: repeat(3, 1fr); background: var(--surface); border-bottom: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); padding: 6px; gap: 6px; }
    .an-tab { padding: 9px 10px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: var(--fg-muted); font-family: inherit; font-size: 13px; font-weight: 800; cursor: pointer; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease; text-align: center; }
    .an-tab:hover { color: var(--fg); background: color-mix(in srgb, var(--fg) 4%, transparent); }
    .an-tab.active { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; }

    .an-tab-body { padding: 14px; display: flex; flex-direction: column; gap: 14px; max-height: 760px; overflow-y: auto; }
    .an-card { background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 7%, transparent); border-radius: 12px; padding: 12px; }
    .an-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; }
    .an-card-title { font-size: 12.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--fg-muted); display: flex; align-items: center; gap: 6px; }

    .an-switch { display: inline-flex; align-items: center; gap: 7px; cursor: pointer; font-size: 12px; font-weight: 700; color: var(--fg-muted); user-select: none; }
    .an-switch input { accent-color: var(--accent); width: 15px; height: 15px; cursor: pointer; }
    .an-mono { font-family: 'JetBrains Mono', monospace; }
    .an-meta-pill { font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 700; color: var(--fg); background: color-mix(in srgb, var(--fg) 5%, transparent); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); padding: 2px 7px; border-radius: 999px; }

    .an-pv-list { display: flex; flex-direction: column; gap: 6px; }
    .an-pv-row { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: 8px; background: color-mix(in srgb, var(--fg) 3%, transparent); border: 1px solid color-mix(in srgb, var(--fg) 5%, transparent); cursor: pointer; transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, opacity 120ms ease; text-align: left; width: 100%; color: inherit; font-family: inherit; }
    .an-pv-row:hover { background: color-mix(in srgb, var(--accent) 14%, transparent); border-color: color-mix(in srgb, var(--accent) 40%, transparent); }
    .an-eval-pill { min-width: 50px; text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 800; padding: 3px 6px; border-radius: 6px; }
    .an-eval-pill.white { background: var(--eval-white); color: var(--eval-black); border: 1.5px solid var(--eval-black); }
    .an-eval-pill.black { background: var(--eval-black); color: var(--eval-white); border: 1.5px solid var(--eval-black); }
    .an-pv-moves { font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }

    .an-seg { display: inline-flex; background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 8px; padding: 2px; gap: 2px; }
    .an-seg-btn { padding: 4px 9px; border: none; border-radius: 6px; background: transparent; color: var(--fg-muted); font-family: inherit; font-size: 11.5px; font-weight: 800; cursor: pointer; }
    .an-seg-btn.active { background: var(--accent-strong); color: #fff; }

    .an-opening-banner { font-size: 12.5px; font-weight: 700; color: var(--fg); margin-bottom: 8px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .an-eco-badge { font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 800; background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); padding: 2px 7px; border-radius: 6px; }

    .an-exp-list { display: flex; flex-direction: column; gap: 5px; }
    .an-exp-row { display: grid; grid-template-columns: 56px 64px 1fr; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; background: color-mix(in srgb, var(--fg) 2.5%, transparent); border: 1px solid transparent; cursor: pointer; color: inherit; font-family: inherit; text-align: left; width: 100%; }
    .an-exp-row:hover { background: color-mix(in srgb, var(--fg) 6%, transparent); border-color: color-mix(in srgb, var(--fg) 10%, transparent); }
    .an-exp-san { font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 13px; color: var(--accent); }
    .an-exp-count { font-size: 11px; color: var(--fg-muted); text-align: right; font-family: 'JetBrains Mono', monospace; }
    .an-wdl-bar { display: flex; height: 18px; border-radius: 6px; overflow: hidden; font-size: 10px; font-weight: 800; font-family: 'JetBrains Mono', monospace; border: 1px solid rgba(26,29,22,0.1); }
    .an-wdl-w { background: #fbf8f0; color: #1a1d16; display: flex; align-items: center; justify-content: center; overflow: hidden; border-right: 1px solid rgba(26,29,22,0.12); }
    .an-wdl-d { background: #5c6252; color: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .an-wdl-b { background: #1a1d16; color: #f4efe3; display: flex; align-items: center; justify-content: center; overflow: hidden; }

    .an-moves-strip { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; max-height: 168px; overflow-y: auto; padding: 6px; background: var(--surface-2); border: 1px solid color-mix(in srgb, var(--fg) 7%, transparent); border-radius: 8px; }
    .an-move-num { font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 700; color: var(--fg-muted); padding: 3px 2px 3px 4px; }
    .an-move-chip { font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; padding: 3px 7px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--fg); cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
    .an-move-chip:hover { background: color-mix(in srgb, var(--fg) 8%, transparent); }
    .an-move-chip.active { background: var(--accent-strong); border-color: var(--accent-deep); color: var(--on-accent); }
    .an-var-group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 1px 5px; margin: 1px 2px; border-radius: 6px; background: rgba(var(--cyan-rgb), 0.09); border: 1px solid rgba(var(--cyan-rgb), 0.22); font-size: 11px; }
    .an-var-paren { font-family: 'JetBrains Mono', monospace; font-weight: 800; color: var(--cyan); font-size: 11px; }
    .an-move-comment { width: 100%; margin-top: 6px; padding: 6px 9px; border-radius: 7px; background: rgba(var(--accent-rgb), 0.08); border-left: 3px solid var(--accent-strong); font-size: 12px; color: var(--fg-soft); line-height: 1.45; }
    .an-badge-dot { font-size: 10px; font-weight: 900; padding: 0 4px; border-radius: 4px; color: #f4efe3; }

    .an-textarea { width: 100%; box-sizing: border-box; min-height: 76px; padding: 9px 11px; border-radius: 9px; background: var(--surface-2); border: 1px solid color-mix(in srgb, var(--fg) 11%, transparent); color: var(--fg); font-family: 'JetBrains Mono', monospace; font-size: 12px; resize: vertical; }
    .an-textarea:focus { outline: 3px solid var(--focus-ring); outline-offset: 1px; border-color: var(--accent); }
    .an-dropzone { border: 1.5px dashed color-mix(in srgb, var(--accent) 40%, transparent); border-radius: 10px; padding: 14px; text-align: center; background: color-mix(in srgb, var(--accent) 5%, transparent); cursor: pointer; transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease; font-size: 12.5px; color: var(--fg-muted); }
    .an-dropzone.dragover, .an-dropzone:hover { background: color-mix(in srgb, var(--accent) 14%, transparent); border-color: var(--accent); }

    .an-acc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .an-acc-card { background: var(--surface); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 10px; padding: 12px; text-align: center; }
    .an-acc-val { font-family: 'JetBrains Mono', monospace; font-size: 28px; font-weight: 900; line-height: 1.1; }
    .an-acc-sub { font-size: 12px; font-weight: 700; color: var(--fg-muted); margin-top: 4px; }

    .an-progress { width: 100%; height: 8px; border-radius: 999px; background: var(--surface-3); overflow: hidden; margin-top: 8px; }
    .an-progress-bar { height: 100%; background: var(--accent-strong); }

    .an-graph-wrap { background: var(--surface-2); border: 1px solid color-mix(in srgb, var(--fg) 8%, transparent); border-radius: 10px; padding: 8px; }
    .an-graph-svg { width: 100%; height: 124px; display: block; cursor: pointer; }

    .an-qual-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(132px, 1fr)); gap: 6px; margin-top: 8px; }
    .an-qual-pill { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; white-space: nowrap; padding: 5px 8px; border-radius: 7px; background: color-mix(in srgb, var(--fg) 3%, transparent); border: 1px solid color-mix(in srgb, var(--fg) 6%, transparent); font-size: 11.5px; }

    .an-mistake-list { display: flex; flex-direction: column; gap: 6px; max-height: 220px; overflow-y: auto; }
    .an-mistake-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 9px; background: color-mix(in srgb, var(--fg) 3%, transparent); border: 1px solid color-mix(in srgb, var(--fg) 7%, transparent); cursor: pointer; text-align: left; width: 100%; color: inherit; font-family: inherit; }
    .an-mistake-item:hover { background: color-mix(in srgb, var(--bad) 10%, transparent); border-color: color-mix(in srgb, var(--bad) 35%, transparent); }
    .an-row-actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .an-saved-meta { font-size: 13px; color: var(--fg-muted); margin-top: 4px; line-height: 1.55; overflow-wrap: anywhere; }
    .an-saved-meta a { color: var(--accent); font-weight: 800; }
    .an-review-note { font-size: 12.5px; color: var(--fg-muted); line-height: 1.55; margin: 0; overflow-wrap: anywhere; }

    /* Cavalier Coach Frosted Card */
    .an-coach-banner {
      display: flex; align-items: flex-start; gap: 12px;
      padding: 12px 14px; border-radius: 16px;
      background: color-mix(in srgb, var(--surface) 82%, transparent);
      backdrop-filter: blur(20px) saturate(165%); -webkit-backdrop-filter: blur(20px) saturate(165%);
      border: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.18);
    }
    .an-coach-banner[hidden] { display: none !important; }
    .an-coach-badge {
      flex: 0 0 auto; min-width: 24px; height: 22px; padding: 0 6px;
      border-radius: 7px; display: inline-flex; align-items: center; justify-content: center;
      font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 900; color: #fff;
    }
    .an-coach-copy { flex: 1; min-width: 0; }
    .an-coach-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13.5px; font-weight: 800; color: var(--fg); line-height: 1.3; }
    .an-coach-detail { font-size: 12.5px; color: var(--fg-muted); margin-top: 4px; line-height: 1.48; }
    .an-coach-motifs { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; align-items: center; }
    .an-coach-chip { font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--fg) 6%, transparent); color: var(--fg-muted); }

    @media (max-width: 900px) {
      .an-page { padding: 10px 12px calc(env(safe-area-inset-bottom, 0px) + 108px); }
      .an-eval-wrap { width: 22px; min-width: 22px; }
      .an-board-controls { display: none; }
      .cv-scan-card { padding: 14px; border-radius: 16px; }
      .cv-report-card { padding: 13px 12px; border-radius: 16px; }
      .cv-scorecard { padding: 12px 10px 10px; }
      .cv-sc-grid { grid-template-columns: minmax(0, 1fr) 66px 34px 66px; }
      .cv-acc-tile { min-width: 58px; height: 30px; font-size: 14px; }
      .cv-report-dock { padding: 12px; border-radius: 16px; }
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

function parseMoveEvent(a, b, c) {
  if (a && typeof a === 'object') {
    return { from: a.from, to: a.to, promotion: a.promotion || 'q' };
  }
  return { from: a, to: b, promotion: c || 'q' };
}

function getCheckSquare(chess) {
  if (!chess.inCheck()) return null;
  const idx = chess.findKing(chess.turn);
  return idx >= 0 ? idxToSq(idx) : null;
}

function playMoveSfx(mv, chess) {
  if (!mv) return;
  if (chess.inCheck()) Sound.check();
  else if (mv.flags === 'k' || mv.flags === 'q') Sound.castle();
  else if (mv.captured) Sound.capture();
  else Sound.move();
}

function formatCompactCount(n) {
  if (!n) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function computeAccuracy(cpls) {
  if (!cpls.length) return null;
  const capped = cpls.map((c) => Math.min(600, Math.max(0, c)));
  const avg = capped.reduce((a, b) => a + b, 0) / capped.length;
  const acc = 103.1668 * Math.exp(-0.004 * avg) - 3.1669;
  return Math.max(5, Math.min(100, Math.round(acc * 10) / 10));
}

function presetLabel(preset) {
  let raw = '';
  if (typeof preset === 'string') raw = preset;
  else if (preset && typeof preset === 'object') raw = preset.label || preset.name || preset.id || '';
  raw = String(raw || '').trim();
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '';
}

function savedGameDateLabel(game) {
  const ts = Number(game?.dateTs);
  const ms = Number.isFinite(ts) && ts > 0 ? (ts < 1e12 ? ts * 1000 : ts) : Date.parse(game?.date || '');
  if (!Number.isFinite(ms)) return game?.date ? String(game.date) : '';
  return new Date(ms).toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function savedTimeControlLabel(game) {
  const tc = String(game?.timeControl ?? '').trim();
  const klass = String(game?.timeClass ?? '').trim();
  const klassLabel = klass ? klass.charAt(0).toUpperCase() + klass.slice(1) : '';
  if (!tc) return klassLabel;
  if (/[a-z]/i.test(tc)) return tc; // already a label, e.g. "Blitz 5+3"
  const daily = tc.match(/^1\/(\d+)$/);
  if (daily) return 'Daily';
  const base = tc.match(/^(\d+)\+(\d+)$/);
  if (base) {
    const first = Number(base[1]);
    const minutes = first > 60 ? Math.round(first / 60) : first;
    const label = `${minutes}+${base[2]}`;
    return klassLabel ? `${klassLabel} ${label}` : label;
  }
  return klassLabel ? `${klassLabel} ${tc}` : tc;
}

function reviewedDateLabel(review) {
  const ts = Number(review?.reviewedAt);
  const ms = Number.isFinite(ts) && ts > 0
    ? (ts < 1e12 ? ts * 1000 : ts)
    : Date.parse(review?.reviewedAt || '');
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function renderCapturedHtml(chess, sideColor, playerLabel = '') {
  const mat = chess.getMaterialInfo();
  const captured = sideColor === 'w' ? mat.capturedByWhite : mat.capturedByBlack;
  const victimColor = sideColor === 'w' ? 'b' : 'w';
  const adv = sideColor === 'w' ? mat.balance : -mat.balance;
  const icons = captured.map((t) => getMiniPieceIcon(victimColor, t, getSettings().pieceSet || 'lichess')).join('');
  const label = playerLabel || (sideColor === 'w' ? 'White' : 'Black');
  return `
    <div class="an-cap-left">
      <span class="an-cap-name" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
      <div class="an-cap-pieces">${icons || '<span style="color:var(--fg-muted);font-size:11.5px;font-weight:600;opacity:0.75;">—</span>'}</div>
    </div>
    ${adv > 0 ? `<span class="an-cap-adv">+${adv}</span>` : '<span></span>'}
  `;
}

export function renderAnalysis(containerEl, route) {
  ensureStyles();
  const settings = getSettings();
  let destroyed = false;

  // Non-destructive branching move tree state
  let baseFen = START_FEN;
  let nodeSeq = 1;
  let rootNode = null;
  let currentNode = null;
  const nodeById = new Map();

  function initTree(fen = START_FEN) {
    baseFen = fen || START_FEN;
    nodeById.clear();
    const g = new Chess(baseFen);
    rootNode = {
      id: 'root',
      ply: 0,
      san: null,
      from: null,
      to: null,
      uci: null,
      flags: null,
      captured: null,
      color: null,
      fenAfter: g.fen(),
      comment: '',
      parent: null,
      children: [],
    };
    nodeById.set(rootNode.id, rootNode);
    currentNode = rootNode;
  }

  function getMainlineNodes() {
    const list = [];
    let cur = rootNode;
    while (cur && cur.children.length) {
      cur = cur.children[0];
      list.push(cur);
    }
    return list;
  }

  function isOnMainline(node) {
    let cur = node;
    while (cur && cur.parent) {
      if (cur.parent.children[0] !== cur) return false;
      cur = cur.parent;
    }
    return true;
  }

  function getPathToNode(node) {
    const path = [];
    let cur = node;
    while (cur && cur.parent) {
      path.push(cur);
      cur = cur.parent;
    }
    path.reverse();
    return path;
  }

  function getChessAtNode(node = currentNode) {
    const g = new Chess(baseFen);
    for (const step of getPathToNode(node)) {
      g.move(step.san);
    }
    return g;
  }

  function addMoveChild(parentNode, played, comment = '') {
    const existing = parentNode.children.find((c) => c.uci === played.uci || c.san === played.san);
    if (existing) {
      if (comment && !existing.comment) existing.comment = comment;
      return existing;
    }
    const child = {
      id: `n${nodeSeq++}`,
      ply: parentNode.ply + 1,
      san: played.san,
      from: played.from,
      to: played.to,
      uci: played.uci,
      flags: played.flags,
      captured: played.captured,
      color: played.color,
      fenAfter: played.fenAfter,
      comment: comment || '',
      parent: parentNode,
      children: [],
    };
    parentNode.children.push(child);
    nodeById.set(child.id, child);
    return child;
  }

  function loadParsedLinesIntoTree(linesArr) {
    if (!linesArr || !linesArr.length) return;
    detachSavedGame();
    initTree(linesArr[0].fen || START_FEN);
    if (linesArr[0].notes?.[-1]) {
      rootNode.comment = linesArr[0].notes[-1];
    }
    let mainEnd = rootNode;
    linesArr.forEach((lineObj, lineIdx) => {
      const g = new Chess(baseFen);
      let cursor = rootNode;
      for (let i = 0; i < (lineObj.moves || []).length; i++) {
        const mv = g.move(lineObj.moves[i]);
        if (!mv) break;
        const note = lineObj.notes?.[i] || '';
        cursor = addMoveChild(cursor, mv, note);
      }
      if (lineIdx === 0) mainEnd = cursor;
    });
    currentNode = mainEnd;
    reviewData = null;
  }

  initTree(START_FEN);

  let orientation = 'w';
  let activeTab = 'engine'; // 'engine' | 'review' | 'studio'

  // Engine & Explorer state
  let engineEnabled = true;
  let showBestArrow = settings.arrows !== 'off';
  let explorerSource = settings.explorerSource || 'lichess';
  let ratingBand = settings.ratingBracket || '1400';
  let analysisSeq = 0;
  let queryDebounceTimer = null;
  let lastEngineResult = null;
  let lastExplorerResult = null;

  // Game Review state
  let reviewRunning = false;
  let reviewSeq = 0;
  let reviewProgress = 0;
  let reviewTotal = 0;
  let reviewData = null; // { evals: number[], moves: [...], whiteAcc, blackAcc, counts }

  // Saved game from My games (#/analysis?game=<id>&tab=review). When set,
  // a finished review is persisted back to the store. Editing the mainline
  // (or loading something else) detaches it: the stored review is never
  // overwritten by a changed game.
  let savedGame = null;
  let savedGameId = null;
  let savedReviewMeta = null; // stored review { whiteAcc, blackAcc, counts, reviewedAt, preset, ... }
  let savedGameDetached = false;

  function detachSavedGame() {
    if (savedGameId) savedGameDetached = true;
  }

  // Multi-game PGN studio state
  let importedGames = [];

  // Load query params (?fen=... or ?pgn=...)
  function loadPositionFromText(rawText, { silent = false } = {}) {
    const text = (rawText || '').trim();
    if (!text) return false;

    // Try FEN first
    const fenTest = new Chess();
    if (text.split('/').length === 8 && fenTest.load(text)) {
      detachSavedGame();
      initTree(fenTest.fen());
      reviewData = null;
      importedGames = [];
      if (!silent) showToast('Loaded FEN position', 'success');
      return true;
    }

    // Try PGN (preserving all variations & move comments!)
    const parsed = parsePgnGames(text);
    if (parsed.length && parsed[0].lines.length) {
      detachSavedGame();
      importedGames = parsed;
      loadParsedLinesIntoTree(parsed[0].lines);
      const mainLen = getMainlineNodes().length;
      const varCount = parsed[0].lines.length - 1;
      if (!silent) {
        const varNote = varCount > 0 ? ` + ${varCount} variation${varCount === 1 ? '' : 's'}` : '';
        const extra = parsed.length > 1 ? ` (${parsed.length} games in Studio tab)` : '';
        showToast(`Loaded PGN (${mainLen} plies${varNote})${extra}`, 'success');
      }
      return true;
    }

    // Fallback: raw space-separated SAN moves
    const fallback = new Chess();
    const tokens = text
      .replace(/\{[^}]*\}/g, ' ')
      .split(/\s+/)
      .map((t) => t.replace(/^\d+\.+/, '').trim())
      .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
    const built = [];
    for (const tok of tokens) {
      const mv = fallback.move(tok);
      if (!mv) break;
      built.push(mv);
    }
    if (built.length) {
      detachSavedGame();
      initTree(START_FEN);
      let cursor = rootNode;
      for (const mv of built) cursor = addMoveChild(cursor, mv);
      currentNode = cursor;
      reviewData = null;
      if (!silent) showToast(`Loaded ${built.length} moves`, 'success');
      return true;
    }

    if (!silent) showToast('Could not parse PGN or FEN. Check the format and try again.', 'error');
    return false;
  }

  const qFen = route?.params?.get('fen');
  const qPgn = route?.params?.get('pgn');
  const qMoves = route?.params?.get('moves');
  const qGameId = route?.params?.get('game');
  const qTab = route?.params?.get('tab');
  if (qGameId) {
    let game = null;
    try { game = getSavedGame(qGameId); } catch { game = null; }
    if (game) {
      const loaded = game.pgn ? loadPositionFromText(game.pgn, { silent: true }) : false;
      savedGame = game;
      savedGameId = game.id;
      savedReviewMeta = game.review || null;
      orientation = game.userColor === 'b' ? 'b' : 'w';
      activeTab = ['engine', 'review', 'studio'].includes(qTab) ? qTab : 'review';
      if (savedReviewMeta) {
        try {
          reviewData = reviewDataFromStored(savedReviewMeta, getMainlineNodes()) || null;
        } catch {
          reviewData = null;
        }
      }
      if (!loaded) {
        showToast('That saved game has no moves we could load. You can still use the board.', 'error');
      }
    } else {
      showToast('That saved game could not be found on this device.', 'error');
    }
  } else if (qFen) {
    loadPositionFromText(qFen, { silent: true });
  } else if (qPgn) {
    loadPositionFromText(qPgn, { silent: true });
  } else if (qMoves) {
    const tokens = qMoves.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
    const g = new Chess();
    initTree(START_FEN);
    let cursor = rootNode;
    for (const tok of tokens) {
      const mv = g.move(tok);
      if (!mv) break;
      cursor = addMoveChild(cursor, mv);
    }
    currentNode = cursor;
  }

  function buildPgnString() {
    const startChess = new Chess(baseFen);
    const startIsBlack = startChess.turn === 'b';
    const startFullmove = startChess.fullmove;
    const headers = [];
    if (baseFen !== START_FEN) {
      headers.push('[SetUp "1"]', `[FEN "${baseFen}"]`);
    }

    function moveNumFor(ply) {
      return startFullmove + Math.floor((ply - 1 + (startIsBlack ? 1 : 0)) / 2);
    }

    function serializeLine(node, forceMoveNum = false) {
      const tokens = [];
      let cur = node;
      let force = forceMoveNum;
      while (cur) {
        const mn = moveNumFor(cur.ply);
        if (cur.color === 'w') {
          tokens.push(`${mn}. ${cur.san}`);
        } else if (force) {
          tokens.push(`${mn}... ${cur.san}`);
        } else {
          tokens.push(cur.san);
        }
        if (cur.comment) {
          tokens.push(`{${cur.comment.replace(/[{}]/g, '')}}`);
        }
        force = false;
        const siblings = cur.parent ? cur.parent.children : [];
        if (siblings.length > 1 && siblings[0] === cur) {
          for (let s = 1; s < siblings.length; s++) {
            tokens.push(`(${serializeLine(siblings[s], true)})`);
          }
          force = true;
        }
        cur = cur.children[0] || null;
      }
      return tokens.join(' ');
    }

    const body = rootNode.children[0] ? serializeLine(rootNode.children[0], true) : '';
    if (!headers.length) return body;
    return `${headers.join('\n')}\n\n${body}`.trim();
  }

  // Stage state: 'board' | 'scanning' | 'report'
  let stageMode = 'board';
  let scanSeq = 0;
  let scanBoard = null;

  function destroyScanBoard() {
    if (scanBoard) {
      try { scanBoard.destroy(); } catch { /* ignore */ }
      scanBoard = null;
    }
  }

  function matchHeaderTitle() {
    if (!savedGame) return 'Analysis Board';
    const opp = savedGame.userColor === 'w'
      ? (savedGame.black || 'Opponent')
      : savedGame.userColor === 'b'
        ? (savedGame.white || 'Opponent')
        : `${savedGame.white || 'White'} vs ${savedGame.black || 'Black'}`;
    return savedGame.userColor ? `vs ${opp}` : opp;
  }

  function matchHeaderSub() {
    if (!savedGame) return 'Interactive engine, opening explorer, and full game review.';
    const g = savedGame;
    const outcomeText = g.outcome === 'win' ? 'Victory'
      : g.outcome === 'loss' ? 'Defeat'
      : g.outcome === 'draw' ? 'Draw' : '';
    const opening = [g.openingEco, g.openingName].filter(Boolean).join(' ');
    return [
      g.result && g.result !== '*' ? g.result : '',
      outcomeText,
      opening,
      savedTimeControlLabel(g),
      savedGameDateLabel(g),
    ].filter(Boolean).join(' · ');
  }

  containerEl.innerHTML = `
    <div class="an-page">
      <div class="cv-an-topbar">
        <div class="cv-an-topbar-left">
          ${savedGame ? '<a class="cv-back-circle" href="#/games" aria-label="Back to My Games">&lsaquo;</a>' : ''}
          <div class="cv-an-title-wrap">
            <h1 class="cv-an-title">${escapeHtml(matchHeaderTitle())}</h1>
            <div class="cv-an-sub">${escapeHtml(matchHeaderSub())}</div>
          </div>
        </div>
        <div class="an-row-actions">
          <span class="an-meta-pill" id="an-turn-pill">White to move</span>
          ${savedGame ? '' : '<button class="an-btn sm" id="an-quick-sample">Try sample game</button>'}
        </div>
      </div>

      <div class="cv-mode-bar" id="cv-mode-bar" role="tablist" aria-label="Analysis stage" ${savedGame || reviewData ? '' : 'hidden'}>
        <button type="button" class="cv-mode-pill" data-stage="report" role="tab">Match Report</button>
        <button type="button" class="cv-mode-pill active" data-stage="board" role="tab">Board Review</button>
        <button type="button" class="cv-mode-pill" data-stage="engine" role="tab">Engine &amp; PGN</button>
      </div>

      <!-- Stage 1: Live Match Playback Scan Cinema -->
      <section class="an-stage-section" id="cv-scan-stage" hidden></section>

      <!-- Stage 2: Cavalier Match Report -->
      <section class="an-stage-section" id="cv-report-stage" hidden></section>

      <!-- Stage 3: Interactive Board Review & Engine Workbench -->
      <section class="an-stage-section" id="cv-board-stage">
        <div class="an-layout">
          <!-- Left Column: Eval Bar + Material + Chessboard + Filmstrip + Coach -->
          <div class="an-board-col">
            <div class="an-cap-bar" id="an-cap-top"></div>

            <div class="an-board-stage">
              <div class="an-eval-wrap" id="an-eval-bar" title="Engine Evaluation">
                <div class="an-eval-label top" id="an-eval-top"></div>
                <div class="an-eval-fill" id="an-eval-fill" style="height:50%;"></div>
                <div class="an-eval-label bot" id="an-eval-bot">0.0</div>
              </div>
              <div class="an-board-box" id="an-board-mount"></div>
            </div>

            <div class="an-cap-bar" id="an-cap-bot"></div>

            <div class="cv-filmstrip-wrap" aria-label="Game move filmstrip">
              <button type="button" class="cv-film-arrow" id="cv-film-prev" aria-label="Previous move">&lsaquo;</button>
              <div class="cv-filmstrip" id="cv-filmstrip"></div>
              <button type="button" class="cv-film-arrow" id="cv-film-next" aria-label="Next move">&rsaquo;</button>
            </div>

            <div class="cv-review-actions" aria-label="Board review actions">
              <button type="button" class="cv-act-btn active" id="cv-act-best" title="Toggle best-move engine arrow">↗ Best</button>
              <button type="button" class="cv-act-btn" id="cv-act-flip" title="Flip board (F)">⇅ Flip</button>
              <button type="button" class="cv-act-btn" id="cv-act-report" title="Match Report">Report</button>
              <button type="button" class="cv-act-btn primary" id="cv-act-next">Next &rarr;</button>
            </div>

            <div class="an-coach-banner" id="an-coach-banner" hidden></div>

            <div class="an-board-controls">
              <button class="an-btn sm" id="an-nav-start" title="First move (Home)">|&lt; Start</button>
              <button class="an-btn sm" id="an-nav-prev" title="Previous move (←)">&lt; Back</button>
              <button class="an-btn sm" id="an-nav-next" title="Next move (→)">Next &gt;</button>
              <button class="an-btn sm" id="an-nav-end" title="Last move (End)">End &gt;|</button>
              <span style="flex:1;"></span>
              <button class="an-btn sm active" id="an-toggle-arrow" title="Toggle best-move green arrow">↗ Best Arrow</button>
              <button class="an-btn sm" id="an-btn-flip" title="Flip Board (F)">⇅ Flip</button>
              <button class="an-btn sm" id="an-btn-reset" title="Reset to starting position">↺ Reset</button>
            </div>
          </div>

          <!-- Right Panel: 3 Crisp Tabs -->
          <div class="an-panel">
            <div class="an-tabs" role="tablist">
              <button class="an-tab${activeTab === 'engine' ? ' active' : ''}" data-tab="engine" role="tab" aria-selected="${activeTab === 'engine'}">Best moves</button>
              <button class="an-tab${activeTab === 'review' ? ' active' : ''}" data-tab="review" role="tab" aria-selected="${activeTab === 'review'}">Check a whole game</button>
              <button class="an-tab${activeTab === 'studio' ? ' active' : ''}" data-tab="studio" role="tab" aria-selected="${activeTab === 'studio'}">Paste a game</button>
            </div>
            <div class="an-tab-body" id="an-tab-body"></div>
          </div>
        </div>
      </section>
    </div>
  `;

  const modeBarEl = containerEl.querySelector('#cv-mode-bar');
  const scanStageEl = containerEl.querySelector('#cv-scan-stage');
  const reportStageEl = containerEl.querySelector('#cv-report-stage');
  const boardStageEl = containerEl.querySelector('#cv-board-stage');
  const filmstripEl = containerEl.querySelector('#cv-filmstrip');
  const actBestBtn = containerEl.querySelector('#cv-act-best');
  const actReportBtn = containerEl.querySelector('#cv-act-report');
  const actNextBtn = containerEl.querySelector('#cv-act-next');

  const boardMount = containerEl.querySelector('#an-board-mount');
  const capTopEl = containerEl.querySelector('#an-cap-top');
  const capBotEl = containerEl.querySelector('#an-cap-bot');
  const coachBannerEl = containerEl.querySelector('#an-coach-banner');
  const evalBarEl = containerEl.querySelector('#an-eval-bar');
  const evalFillEl = containerEl.querySelector('#an-eval-fill');
  const evalTopEl = containerEl.querySelector('#an-eval-top');
  const evalBotEl = containerEl.querySelector('#an-eval-bot');
  const turnPillEl = containerEl.querySelector('#an-turn-pill');
  const tabBodyEl = containerEl.querySelector('#an-tab-body');
  const arrowBtn = containerEl.querySelector('#an-toggle-arrow');

  evalBarEl.style.display = settings.evalBar === false ? 'none' : '';

  const board = new Chessboard(boardMount, {
    orientation,
    interactive: true,
    showCoords: settings.coordinates !== false,
    theme: settings.boardTheme || 'default',
    pieceSet: settings.pieceSet || 'lichess',
    onMove(a, b, c) {
      const { from, to, promotion } = parseMoveEvent(a, b, c);
      const g = getChessAtNode(currentNode);
      const played = g.move({ from, to, promotion });
      if (!played) {
        syncBoardDisplay();
        return false;
      }
      const isAppendingMainline = isOnMainline(currentNode) && currentNode.children.length === 0;
      currentNode = addMoveChild(currentNode, played);
      if (isAppendingMainline) {
        reviewData = null;
        detachSavedGame();
      }
      playMoveSfx(played, g);
      onPositionChanged({ immediate: true, moveListDirty: true });
      return true;
    },
  });

  arrowBtn.classList.toggle('active', showBestArrow);
  actBestBtn?.classList.toggle('active', showBestArrow);

  function updateEvalBar(evalCp, mateIn = null) {
    const whitePct = evalToWhitePercent(evalCp, mateIn);
    const label = formatEval(evalCp, mateIn);
    evalBarEl.classList.toggle('flipped', orientation === 'b');
    evalFillEl.style.height = `${whitePct}%`;

    const whiteAdvantage =
      mateIn !== null && mateIn !== undefined
        ? mateIn === 0
          ? evalCp > 0
          : mateIn > 0
        : evalCp >= 0;

    if (orientation === 'w') {
      evalTopEl.textContent = whiteAdvantage ? '' : label;
      evalBotEl.textContent = whiteAdvantage ? label : '';
    } else {
      evalTopEl.textContent = whiteAdvantage ? label : '';
      evalBotEl.textContent = whiteAdvantage ? '' : label;
    }
  }

  function computeBoardAnnotations() {
    const arrows = [];
    const badges = {};

    if (showBestArrow && engineEnabled && lastEngineResult?.lines?.length && lastEngineResult.fen === currentNode.fenAfter) {
      const top = lastEngineResult.lines[0];
      if (top.uci && top.uci.length >= 4) {
        arrows.push({
          from: top.uci.slice(0, 2),
          to: top.uci.slice(2, 4),
          color: 'emerald',
        });
      }
    }

    if (reviewData && currentNode.ply > 0 && isOnMainline(currentNode)) {
      const rm = reviewData.moves[currentNode.ply - 1];
      if (rm) {
        if (rm.classification && rm.to) {
          badges[rm.to] = {
            key: rm.classification.key,
            symbol: rm.classification.symbol,
            color: rm.classification.color,
            label: rm.classification.label,
            svg: renderGradeIconSvg(rm.classification.key, 24),
          };
        }
        if (
          showBestArrow &&
          rm.bestUci &&
          rm.bestUci.length >= 4 &&
          ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(rm.classification?.key) &&
          !arrows.length
        ) {
          // Also show what should have been played if viewing a mistake
          arrows.push({
            from: rm.bestUci.slice(0, 2),
            to: rm.bestUci.slice(2, 4),
            color: 'emerald',
          });
        }
      }
    }
    return { arrows, badges };
  }

  function applyAnnotations() {
    const { arrows, badges } = computeBoardAnnotations();
    board.setState({ arrows, badges, highlights: {} });
  }

  function playerLabelForSide(color) {
    if (!savedGame) return color === 'w' ? 'White' : 'Black';
    if (color === 'w') {
      return `${savedGame.white || 'White'}${savedGame.whiteRating ? ` (${savedGame.whiteRating})` : ''}`;
    }
    return `${savedGame.black || 'Black'}${savedGame.blackRating ? ` (${savedGame.blackRating})` : ''}`;
  }

  function renderMoveFilmstrip() {
    if (!filmstripEl) return;
    const mainline = getMainlineNodes();
    if (!mainline.length) {
      filmstripEl.innerHTML = `<span class="cv-film-num" style="padding:2px 6px;">Play moves or load a game</span>`;
      return;
    }
    const startChess = new Chess(baseFen);
    const startIsBlack = startChess.turn === 'b';
    const startFullmove = startChess.fullmove;
    const parts = [];
    for (let i = 0; i < mainline.length; i++) {
      const node = mainline[i];
      const mn = startFullmove + Math.floor((node.ply - 1 + (startIsBlack ? 1 : 0)) / 2);
      if (node.color === 'w') {
        parts.push(`<span class="cv-film-num">${mn}.</span>`);
      } else if (i === 0) {
        parts.push(`<span class="cv-film-num">${mn}...</span>`);
      }
      const cls = reviewData?.moves?.[i]?.classification;
      const badge = cls ? renderGradeIconSvg(cls.key, 15) : '';
      const isAct = currentNode.id === node.id;
      parts.push(`<button type="button" class="cv-film-chip${isAct ? ' active' : ''}" data-film-id="${node.id}">${escapeHtml(node.san)}${badge}</button>`);
    }
    filmstripEl.innerHTML = parts.join('');
    filmstripEl.querySelectorAll('[data-film-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = nodeById.get(btn.dataset.filmId);
        if (target) jumpToNode(target);
      });
    });
    const actEl = filmstripEl.querySelector('.cv-film-chip.active');
    if (actEl) {
      try { actEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch { /* ignore */ }
    }
  }

  function syncStageUi() {
    const showModeBar = Boolean(savedGame || reviewData || getMainlineNodes().length);
    if (modeBarEl) modeBarEl.hidden = !showModeBar || stageMode === 'scanning';
    if (scanStageEl) scanStageEl.hidden = stageMode !== 'scanning';
    if (reportStageEl) reportStageEl.hidden = stageMode !== 'report';
    if (boardStageEl) boardStageEl.hidden = stageMode !== 'board';

    modeBarEl?.querySelectorAll('[data-stage]').forEach((pill) => {
      const target = pill.dataset.stage;
      const isAct =
        (target === 'report' && stageMode === 'report') ||
        (target === 'board' && stageMode === 'board' && activeTab !== 'studio') ||
        (target === 'engine' && stageMode === 'board' && activeTab === 'studio');
      pill.classList.toggle('active', isAct);
      pill.setAttribute('aria-selected', String(isAct));
    });

    if (actReportBtn) {
      actReportBtn.textContent = reviewData ? 'Report' : 'Analyze';
    }
  }

  function openBoardAtPly(ply = 1) {
    scanSeq++;
    destroyScanBoard();
    stageMode = 'board';
    activeTab = 'engine';
    syncTabButtons();
    syncStageUi();
    const mainline = getMainlineNodes();
    const targetPly = mainline.length ? Math.max(0, Math.min(mainline.length, ply)) : 0;
    currentNode = targetPly === 0 ? rootNode : mainline[targetPly - 1];
    onPositionChanged({ immediate: true, moveListDirty: true });
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* ignore */ }
  }

  function renderReportStage() {
    if (!reportStageEl || !reviewData) return;
    const mainline = getMainlineNodes();
    reportStageEl.innerHTML = renderMatchReportHtml({
      savedGame,
      reviewData,
      mainlineNodes: mainline,
      baseFen,
      savedReviewMeta,
    });

    reportStageEl.querySelector('#cv-start-board-review')?.addEventListener('click', () => {
      openBoardAtPly(1);
    });
    reportStageEl.querySelector('#cv-report-replay-anim')?.addEventListener('click', () => {
      playHighlightSweep();
    });
    reportStageEl.querySelector('#cv-report-rescan')?.addEventListener('click', () => {
      runFullGameReview();
    });
    reportStageEl.querySelector('#cv-report-drills')?.addEventListener('click', () => {
      createDrillCourseFromReview();
    });
    reportStageEl.querySelectorAll('[data-report-jump-ply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openBoardAtPly(parseInt(btn.dataset.reportJumpPly, 10) || 1);
      });
    });
    reportStageEl.querySelectorAll('[data-dna-side]').forEach((tab) => {
      tab.addEventListener('click', () => {
        const side = tab.dataset.dnaSide;
        reportStageEl.querySelectorAll('[data-dna-side]').forEach((b) => {
          b.classList.toggle('active', b.dataset.dnaSide === side);
        });
        reportStageEl.querySelectorAll('[data-dna-panel]').forEach((panel) => {
          panel.hidden = panel.dataset.dnaPanel !== side;
        });
      });
    });

    const waveSvg = reportStageEl.querySelector('#cv-report-wave-svg');
    if (waveSvg && mainline.length) {
      waveSvg.addEventListener('click', (e) => {
        const rect = waveSvg.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const targetPly = Math.max(1, Math.round(ratio * mainline.length));
        openBoardAtPly(targetPly);
      });
    }
  }

  function mountPlaybackScanStage({ isHighlightReplay, animationSpeed = 'normal', kickerText = '', footText = '' }) {
    destroyScanBoard();
    const mainline = getMainlineNodes();
    stageMode = 'scanning';
    syncStageUi();
    scanStageEl.innerHTML = renderPlaybackScanHtml({
      title: matchHeaderTitle(),
      subtitle: matchHeaderSub(),
      isHighlightReplay,
      totalPlies: mainline.length,
      kickerText,
      footText,
    });
    const mount = scanStageEl.querySelector('#cv-scan-board-mount');
    if (mount) {
      const s = getSettings();
      scanBoard = new Chessboard(mount, {
        orientation,
        interactive: false,
        showCoords: s.coordinates !== false,
        theme: s.boardTheme || 'default',
        pieceSet: s.pieceSet || 'lichess',
        animations: true,
        animationSpeed,
      });
      scanBoard.setState({ orientation, fen: baseFen, lastMove: null, checkSq: null, arrows: [], badges: {} });
    }
    return scanStageEl.querySelector('#cv-scan-skip');
  }

  async function playHighlightSweep() {
    const mainline = getMainlineNodes();
    if (!reviewData || !mainline.length) {
      stageMode = reviewData ? 'report' : 'board';
      if (reviewData) renderReportStage();
      syncStageUi();
      return;
    }
    if (getSettings().reduceMotion) {
      stageMode = 'report';
      renderReportStage();
      syncStageUi();
      return;
    }

    const myScan = ++scanSeq;
    const skipBtn = mountPlaybackScanStage({ isHighlightReplay: true });
    const finishToReport = () => {
      if (destroyed || myScan !== scanSeq) return;
      scanSeq++;
      destroyScanBoard();
      stageMode = 'report';
      renderReportStage();
      syncStageUi();
    };
    skipBtn?.addEventListener('click', finishToReport);

    // Build ~14 smoothly spaced frames across the match (always including final ply)
    const total = mainline.length;
    const targetFrames = Math.min(total, 14);
    const pliesToShow = [];
    for (let k = 1; k <= targetFrames; k++) {
      const p = Math.min(total, Math.max(1, Math.round((k / targetFrames) * total)));
      if (!pliesToShow.length || pliesToShow[pliesToShow.length - 1] !== p) {
        pliesToShow.push(p);
      }
    }
    if (pliesToShow[pliesToShow.length - 1] !== total) pliesToShow.push(total);

    for (const ply of pliesToShow) {
      if (destroyed || myScan !== scanSeq) return;
      const node = mainline[ply - 1];
      const evalCp = reviewData.evals[ply] ?? 0;
      const rm = reviewData.moves[ply - 1];
      const badges = {};
      if (rm?.classification && rm.to && ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(rm.classification.key)) {
        badges[rm.to] = {
          key: rm.classification.key,
          symbol: rm.classification.symbol,
          color: rm.classification.color,
          label: rm.classification.label,
          svg: renderGradeIconSvg(rm.classification.key, 24),
        };
      }
      const g = new Chess(node.fenAfter);
      scanBoard?.setState({
        orientation,
        fen: node.fenAfter,
        lastMove: node.from && node.to ? { from: node.from, to: node.to } : null,
        checkSq: getCheckSquare(g),
        arrows: [],
        badges,
      });
      updatePlaybackScanUi(scanStageEl, {
        ply,
        totalPlies: total,
        san: node.san,
        color: node.color,
        evalCp,
        evals: reviewData.evals.slice(0, ply + 1),
        orientation,
      });
      await new Promise((r) => setTimeout(r, 95));
    }

    if (destroyed || myScan !== scanSeq) return;
    await new Promise((r) => setTimeout(r, 220));
    finishToReport();
  }

  function syncBoardDisplay() {
    const g = getChessAtNode(currentNode);
    const mainLen = getMainlineNodes().length;
    const { arrows, badges } = computeBoardAnnotations();

    const announceText = currentNode.san
      ? `${currentNode.san}${g.isCheckmate() ? ', Checkmate' : g.inCheck() ? ', Check' : ''}`
      : 'Starting position';

    board.setState({
      orientation,
      fen: g.fen(),
      lastMove: currentNode.from && currentNode.to ? { from: currentNode.from, to: currentNode.to } : null,
      checkSq: getCheckSquare(g),
      arrows,
      badges,
      highlights: {},
      announceText,
    });

    const topColor = orientation === 'w' ? 'b' : 'w';
    const botColor = orientation === 'w' ? 'w' : 'b';
    capTopEl.innerHTML = renderCapturedHtml(g, topColor, playerLabelForSide(topColor));
    capBotEl.innerHTML = renderCapturedHtml(g, botColor, playerLabelForSide(botColor));

    if (g.isCheckmate()) {
      turnPillEl.textContent = `Checkmate · ${g.turn === 'w' ? 'Black' : 'White'} wins`;
    } else if (g.isDraw()) {
      const reason = g.getDrawReason();
      turnPillEl.textContent = reason ? `Draw · ${reason}` : 'Draw';
    } else {
      const branchTag = isOnMainline(currentNode) ? `Ply ${currentNode.ply}/${mainLen}` : `Variation · Ply ${currentNode.ply}`;
      turnPillEl.textContent = `${g.turn === 'w' ? 'White' : 'Black'} to move · ${branchTag}`;
    }

    if (actNextBtn) {
      const atEnd = !currentNode.children.length;
      if (atEnd && reviewData && mainLen > 0) {
        actNextBtn.innerHTML = 'Report &rarr;';
      } else {
        actNextBtn.innerHTML = 'Next &rarr;';
      }
    }

    renderMoveFilmstrip();
    renderCoachBanner();
    syncStageUi();
  }

  function renderCoachBanner() {
    if (!coachBannerEl) return;
    if (reviewData && currentNode.ply > 0 && isOnMainline(currentNode)) {
      const rm = reviewData.moves[currentNode.ply - 1];
      if (rm) {
        const beforeFen = currentNode.parent ? currentNode.parent.fenAfter : baseFen;
        const afterFen = currentNode.fenAfter;
        const coach = explainMove({
          beforeFen,
          afterFen,
          san: rm.san,
          from: rm.from,
          to: rm.to,
          color: rm.color,
          bestSan: rm.bestSan,
          bestPv: rm.bestPv,
          beforeCp: rm.beforeCp,
          afterCp: rm.afterCp,
          classification: rm.classification,
          openingName: savedGame?.openingName || '',
        });
        const showTryBest = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(rm.classification?.key)
          && rm.bestSan && rm.bestSan !== rm.san && currentNode.parent;
        const mn = Math.floor((rm.ply - 1) / 2) + 1;
        const dot = rm.color === 'w' ? '.' : '...';
        coachBannerEl.hidden = false;
        coachBannerEl.style.borderColor = `${rm.classification.color}55`;
        coachBannerEl.innerHTML = `
          ${renderCavalierCoachCrest(40)}
          <div class="an-coach-copy">
            <div class="an-coach-head">
              ${renderGradeIconSvg(rm.classification.key, 20)}
              <span class="an-mono">${mn}${dot} ${escapeHtml(rm.san)}</span>
              <span>${escapeHtml(coach.headline.replace(new RegExp('^' + rm.san.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*'), ''))}</span>
            </div>
            <div class="an-coach-detail">${escapeHtml(coach.detail)}</div>
            <div class="an-coach-motifs">
              ${(coach.motifs || []).slice(0, 3).map((m) => `<span class="an-coach-chip">${escapeHtml(m)}</span>`).join('')}
              <span class="an-coach-chip an-mono">Win% ${Math.round(coach.winAfter)}%</span>
              ${showTryBest ? `<button class="an-btn sm emerald" id="an-coach-try-best" style="margin-left:auto;">Try ${escapeHtml(rm.bestSan)} &rarr;</button>` : ''}
            </div>
          </div>
        `;
        coachBannerEl.querySelector('#an-coach-try-best')?.addEventListener('click', () => {
          if (!currentNode.parent) return;
          currentNode = currentNode.parent;
          playSanOnBoard(rm.bestSan);
        });
        return;
      }
    }

    // Even before running Game Review, identify recognized opening book theory on the board
    if (currentNode.ply > 0 && currentNode.ply <= 14) {
      const bookHit = lookupBookOpening(currentNode.fenAfter);
      if (bookHit) {
        coachBannerEl.hidden = false;
        coachBannerEl.style.borderColor = 'rgba(168, 136, 101, 0.42)';
        coachBannerEl.innerHTML = `
          ${renderCavalierCoachCrest(40)}
          <div class="an-coach-copy">
            <div class="an-coach-head">
              ${renderGradeIconSvg('book', 20)}
              <span>${escapeHtml(bookHit.name)}</span>
            </div>
            <div class="an-coach-detail">Standard opening book theory${bookHit.eco ? ` (${escapeHtml(bookHit.eco)})` : ''}. Run Analyze for full move-by-move coaching.</div>
          </div>
        `;
        return;
      }
    }

    coachBannerEl.hidden = true;
    coachBannerEl.innerHTML = '';
  }

  function playSanOnBoard(san) {
    const g = getChessAtNode(currentNode);
    const played = g.move(san);
    if (!played) return;
    const isAppendingMainline = isOnMainline(currentNode) && currentNode.children.length === 0;
    currentNode = addMoveChild(currentNode, played);
    if (isAppendingMainline) {
      reviewData = null;
      detachSavedGame();
    }
    playMoveSfx(played, g);
    onPositionChanged({ immediate: true, moveListDirty: true });
  }

  function jumpToNode(node) {
    if (!node || node === currentNode) return;
    currentNode = node;
    Sound.move();
    onPositionChanged({ immediate: false, moveListDirty: false });
  }

  function jumpToPly(ply) {
    const mainline = getMainlineNodes();
    const clamped = Math.max(0, Math.min(mainline.length, ply));
    const target = clamped === 0 ? rootNode : mainline[clamped - 1];
    jumpToNode(target);
  }

  function stepPrev() {
    if (currentNode.parent) jumpToNode(currentNode.parent);
  }

  function stepNext() {
    if (currentNode.children.length) jumpToNode(currentNode.children[0]);
  }

  function jumpToLineEnd() {
    let cursor = currentNode;
    while (cursor.children.length) cursor = cursor.children[0];
    jumpToNode(cursor);
  }

  function scheduleLiveQueries(immediate = false) {
    if (queryDebounceTimer) {
      clearTimeout(queryDebounceTimer);
      queryDebounceTimer = null;
    }
    const delay = immediate ? 0 : 120;
    if (activeTab === 'engine') {
      renderEngineBlock();
    }
    queryDebounceTimer = setTimeout(() => {
      queryDebounceTimer = null;
      runLiveQueries();
    }, delay);
  }

  async function runLiveQueries() {
    if (stageMode === 'scanning' || reviewRunning) return;
    const seq = ++analysisSeq;
    const fen = currentNode.fenAfter;

    // Query Engine
    if (engineEnabled) {
      try {
        const res = await analyzeFen(fen, analyzeOptions('analysis'));
        if (destroyed || seq !== analysisSeq) return;
        lastEngineResult = res;
        updateEvalBar(res.evalCp, res.mateIn);
        applyAnnotations();
        if (activeTab === 'engine') renderEngineBlock();
      } catch {
        // Ignore superseded or transient worker errors
      }
    } else {
      lastEngineResult = null;
      applyAnnotations();
    }

    // Query Opening Explorer
    try {
      const exp = await fetchOpeningExplorer(fen, { source: explorerSource, ratingBand });
      if (destroyed || seq !== analysisSeq) return;
      lastExplorerResult = exp;
      if (activeTab === 'engine') renderExplorerBlock();
    } catch {
      // Fallback already handled inside fetchOpeningExplorer
    }
  }

  function refreshMoveListHighlight(rebuild = false) {
    const strip = tabBodyEl.querySelector('#an-moves-strip');
    const titleEl = tabBodyEl.querySelector('#an-moves-title');
    if (!strip) return;
    if (titleEl) {
      titleEl.textContent = `♟ Move List (${getMainlineNodes().length} plies)`;
    }
    if (rebuild) {
      strip.innerHTML = renderMoveListHtml();
      bindMoveChipClicks(strip);
    } else {
      strip.querySelectorAll('.an-move-chip.active').forEach((el) => el.classList.remove('active'));
      const activeChip = strip.querySelector(`[data-node-id="${currentNode.id}"]`);
      if (activeChip) {
        activeChip.classList.add('active');
        activeChip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      const commentBox = tabBodyEl.querySelector('#an-node-comment');
      if (commentBox) {
        if (currentNode.comment) {
          commentBox.textContent = currentNode.comment;
          commentBox.style.display = 'block';
        } else {
          commentBox.textContent = '';
          commentBox.style.display = 'none';
        }
      }
    }
  }

  function onPositionChanged({ immediate = false, moveListDirty = true } = {}) {
    syncBoardDisplay();
    if (reviewData && isOnMainline(currentNode) && reviewData.evals[currentNode.ply] !== undefined) {
      updateEvalBar(reviewData.evals[currentNode.ply], null);
    }
    if (activeTab === 'engine' && tabBodyEl.querySelector('#an-moves-strip')) {
      refreshMoveListHighlight(moveListDirty);
    } else {
      renderActiveTab();
    }
    scheduleLiveQueries(immediate);
  }

  // --- Partial renders for Engine & Explorer to prevent textarea focus loss ---
  function renderEngineBlock() {
    const mount = tabBodyEl.querySelector('#an-engine-lines-box');
    const meta = tabBodyEl.querySelector('#an-engine-meta');
    if (!mount) return;
    if (!engineEnabled) {
      if (meta) meta.textContent = 'Paused';
      mount.innerHTML = `<div style="font-size:12.5px;color:var(--fg-muted);padding:6px 0;">Engine paused. Toggle on to see 3 live Multi-PV candidate lines.</div>`;
      return;
    }
    const fen = currentNode.fenAfter;
    if (!lastEngineResult || lastEngineResult.fen !== fen) {
      if (meta) meta.textContent = 'Analyzing...';
      mount.innerHTML = `<div style="font-size:12.5px;color:var(--fg-muted);padding:6px 0;">Calculating Stockfish 19 Multi-PV lines…</div>`;
      return;
    }
    if (meta) {
      meta.textContent = `Depth ${lastEngineResult.depth} · ${formatCompactCount(lastEngineResult.nodes)} nodes`;
    }
    if (!lastEngineResult.lines.length) {
      mount.innerHTML = `<div style="font-size:12.5px;color:var(--fg-muted);padding:6px 0;">Game over — no legal moves.</div>`;
      return;
    }
    mount.innerHTML = `
      <div class="an-pv-list">
        ${lastEngineResult.lines
          .map((line, idx) => {
            const evalTxt = formatEval(line.evalCp, line.mateIn);
            const isWhiteFav =
              line.mateIn !== null && line.mateIn !== undefined
                ? line.mateIn === 0
                  ? line.evalCp > 0
                  : line.mateIn > 0
                : line.evalCp >= 0;
            const pvStr = line.pvSan.join(' ');
            return `
              <button class="an-pv-row" data-pv-san="${escapeHtml(line.san)}" title="Click to play ${escapeHtml(line.san)}">
                <span class="an-eval-pill ${isWhiteFav ? 'white' : 'black'}">${escapeHtml(evalTxt)}</span>
                <span class="an-pv-moves">${escapeHtml(pvStr)}</span>
                <span style="font-size:11px;color:var(--fg-muted);">#${idx + 1}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    `;
    mount.querySelectorAll('[data-pv-san]').forEach((btn) => {
      btn.addEventListener('click', () => playSanOnBoard(btn.dataset.pvSan));
    });
  }

  function renderExplorerBlock() {
    const mount = tabBodyEl.querySelector('#an-explorer-box');
    if (!mount) return;
    if (!lastExplorerResult) {
      mount.innerHTML = `<div style="font-size:12.5px;color:var(--fg-muted);padding:6px 0;">Loading opening explorer…</div>`;
      return;
    }
    const exp = lastExplorerResult;
    const statusLabel = exp.live
      ? 'Live'
      : exp.error === 'auth_required'
        ? 'Offline Book (API auth required)'
        : exp.error === 'rate_limited'
          ? 'Rate Limited'
          : 'Offline Book';
    const openingHtml = exp.opening
      ? `<div class="an-opening-banner">
           <span class="an-eco-badge">${escapeHtml(exp.opening.eco || 'ECO')}</span>
           <span>${escapeHtml(exp.opening.name)}</span>
           <span class="an-meta-pill" style="margin-left:auto;">${statusLabel}</span>
         </div>`
      : `<div class="an-opening-banner">
           <span style="color:var(--fg-muted);">${exp.live ? 'Out of opening book' : 'Live Lichess Explorer unavailable'}</span>
           <span class="an-meta-pill" style="margin-left:auto;">${statusLabel}</span>
         </div>`;

    if (!exp.moves.length) {
      const emptyMsg = !exp.live
        ? 'Could not reach Lichess Explorer for this position (showing local opening book only when available).'
        : 'No database games in this position.';
      mount.innerHTML = `${openingHtml}<div style="font-size:12px;color:var(--fg-muted);">${emptyMsg}</div>`;
      return;
    }

    mount.innerHTML = `
      ${openingHtml}
      <div class="an-exp-list">
        ${exp.moves
          .slice(0, 7)
          .map(
            (m) => `
          <button class="an-exp-row" data-exp-san="${escapeHtml(m.san)}" title="Play ${escapeHtml(m.san)}">
            <span class="an-exp-san">${escapeHtml(m.san)}</span>
            <span class="an-exp-count">${formatCompactCount(m.total)}</span>
            <div class="an-wdl-bar" title="White ${m.whitePct}% · Draw ${m.drawPct}% · Black ${m.blackPct}%">
              <div class="an-wdl-w" style="width:${m.whitePct}%;">${m.whitePct >= 14 ? `${m.whitePct}%` : ''}</div>
              <div class="an-wdl-d" style="width:${m.drawPct}%;">${m.drawPct >= 14 ? `${m.drawPct}%` : ''}</div>
              <div class="an-wdl-b" style="width:${m.blackPct}%;">${m.blackPct >= 14 ? `${m.blackPct}%` : ''}</div>
            </div>
          </button>
        `
          )
          .join('')}
      </div>
    `;
    mount.querySelectorAll('[data-exp-san]').forEach((btn) => {
      btn.addEventListener('click', () => playSanOnBoard(btn.dataset.expSan));
    });
  }

  function renderMoveListHtml() {
    if (!rootNode.children.length) {
      return `<span style="font-size:12px;color:var(--fg-muted);padding:3px 4px;">Make moves on the board or load a PGN/FEN below.</span>`;
    }
    const startChess = new Chess(baseFen);
    const startIsBlack = startChess.turn === 'b';
    const startFullmove = startChess.fullmove;

    function moveNumFor(ply) {
      return startFullmove + Math.floor((ply - 1 + (startIsBlack ? 1 : 0)) / 2);
    }

    function renderNodeSequence(startNode, isVariation = false) {
      const parts = [];
      let cur = startNode;
      let forceNum = isVariation;

      while (cur) {
        const mn = moveNumFor(cur.ply);
        if (cur.color === 'w') {
          parts.push(`<span class="an-move-num">${mn}.</span>`);
        } else if (forceNum || cur.ply === 1) {
          parts.push(`<span class="an-move-num">${mn}...</span>`);
        }
        forceNum = false;

        const cls = !isVariation && isOnMainline(cur) ? reviewData?.moves?.[cur.ply - 1]?.classification : null;
        const badgeHtml =
          cls && ['brilliant', 'inaccuracy', 'mistake', 'blunder'].includes(cls.key)
            ? `<span class="an-badge-dot" style="background:${cls.color};">${escapeHtml(cls.symbol)}</span>`
            : '';
        parts.push(
          `<button type="button" class="an-move-chip ${currentNode.id === cur.id ? 'active' : ''}" data-node-id="${cur.id}">${escapeHtml(cur.san)}${badgeHtml}</button>`
        );

        const siblings = cur.parent ? cur.parent.children : [];
        if (siblings.length > 1 && siblings[0] === cur) {
          for (let s = 1; s < siblings.length; s++) {
            parts.push(
              `<span class="an-var-group"><span class="an-var-paren">(</span>${renderNodeSequence(siblings[s], true)}<span class="an-var-paren">)</span></span>`
            );
          }
          forceNum = true;
        }
        cur = cur.children[0] || null;
      }
      return parts.join('');
    }

    return renderNodeSequence(rootNode.children[0], false);
  }

  function bindMoveChipClicks(scope) {
    scope.querySelectorAll('[data-node-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = nodeById.get(btn.dataset.nodeId);
        if (target) jumpToNode(target);
      });
    });
  }

  function renderEngineTab() {
    tabBodyEl.innerHTML = `
      <!-- Multi-PV Engine Card -->
      <div class="an-card">
        <div class="an-card-head">
          <div class="an-card-title"> Engine Analysis</div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="an-meta-pill" id="an-engine-meta">Ready</span>
            <label class="an-switch">
              <input type="checkbox" id="an-engine-toggle" ${engineEnabled ? 'checked' : ''} />
              <span>${engineEnabled ? 'ON' : 'OFF'}</span>
            </label>
          </div>
        </div>
        <div id="an-engine-lines-box"></div>
      </div>

      <!-- Opening Explorer Card -->
      <div class="an-card">
        <div class="an-card-head">
          <div class="an-card-title"> Live Opening Explorer</div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <div class="an-seg">
              <button class="an-seg-btn ${explorerSource === 'lichess' ? 'active' : ''}" data-exp-src="lichess">Lichess</button>
              <button class="an-seg-btn ${explorerSource === 'masters' ? 'active' : ''}" data-exp-src="masters">Masters</button>
            </div>
            ${
              explorerSource === 'lichess'
                ? `<select id="an-rating-sel" class="an-meta-pill" style="background:var(--surface);color:var(--fg);cursor:pointer;">
                    ${['1000', '1200', '1400', '1600', '1800', '2000', '2200']
                      .map((r) => `<option value="${r}" ${String(ratingBand) === r ? 'selected' : ''}>${r} Elo</option>`)
                      .join('')}
                  </select>`
                : `<span class="an-meta-pill">2200+ OTB</span>`
            }
          </div>
        </div>
        <div id="an-explorer-box"></div>
      </div>

      <!-- Move List + Quick PGN/FEN -->
      <div class="an-card">
        <div class="an-card-head">
          <div class="an-card-title" id="an-moves-title">♟ Move List (${getMainlineNodes().length} plies)</div>
          <div class="an-row-actions">
            <button class="an-btn sm" id="an-t1-prev" aria-label="Previous move">&lt;</button>
            <button class="an-btn sm" id="an-t1-next" aria-label="Next move">&gt;</button>
            <button class="an-btn sm" id="an-t1-flip">⇅ Flip</button>
            <button class="an-btn sm" id="an-t1-copy-fen">Copy FEN</button>
            <button class="an-btn sm" id="an-t1-copy-pgn">Copy PGN</button>
          </div>
        </div>
        <div class="an-moves-strip" id="an-moves-strip">${renderMoveListHtml()}</div>
        <div class="an-move-comment" id="an-node-comment" style="${currentNode.comment ? '' : 'display:none;'}">${escapeHtml(currentNode.comment || '')}</div>

        <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
          <textarea class="an-textarea" id="an-quick-input" aria-label="Paste PGN or FEN" placeholder="Paste PGN or FEN here, or drop a .pgn file below…"></textarea>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <label class="an-btn sm" style="cursor:pointer;">
               Upload .pgn
              <input type="file" id="an-quick-file" accept=".pgn,.txt" style="display:none;" />
            </label>
            <button class="an-btn primary sm" id="an-quick-load">Load PGN / FEN</button>
          </div>
        </div>
      </div>
    `;

    renderEngineBlock();
    renderExplorerBlock();
    bindMoveChipClicks(tabBodyEl.querySelector('#an-moves-strip'));

    tabBodyEl.querySelector('#an-engine-toggle')?.addEventListener('change', (e) => {
      engineEnabled = e.target.checked;
      renderActiveTab();
      scheduleLiveQueries(true);
    });

    tabBodyEl.querySelectorAll('[data-exp-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        explorerSource = btn.dataset.expSrc;
        lastExplorerResult = null;
        renderActiveTab();
        scheduleLiveQueries(true);
      });
    });

    tabBodyEl.querySelector('#an-rating-sel')?.addEventListener('change', (e) => {
      ratingBand = e.target.value;
      lastExplorerResult = null;
      scheduleLiveQueries(true);
    });

    tabBodyEl.querySelector('#an-t1-prev')?.addEventListener('click', stepPrev);
    tabBodyEl.querySelector('#an-t1-next')?.addEventListener('click', stepNext);
    tabBodyEl.querySelector('#an-t1-flip')?.addEventListener('click', flipBoard);
    tabBodyEl.querySelector('#an-t1-copy-fen')?.addEventListener('click', copyCurrentFen);
    tabBodyEl.querySelector('#an-t1-copy-pgn')?.addEventListener('click', copyCurrentPgn);

    const quickInput = tabBodyEl.querySelector('#an-quick-input');
    tabBodyEl.querySelector('#an-quick-load')?.addEventListener('click', () => {
      if (loadPositionFromText(quickInput.value)) {
        onPositionChanged({ immediate: true, moveListDirty: true });
      }
    });

    // Drag & drop on quick textarea
    quickInput?.addEventListener('dragover', (e) => {
      e.preventDefault();
      quickInput.style.borderColor = 'var(--accent)';
    });
    quickInput?.addEventListener('dragleave', () => {
      quickInput.style.borderColor = '';
    });
    quickInput?.addEventListener('drop', (e) => {
      e.preventDefault();
      quickInput.style.borderColor = '';
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        quickInput.value = txt;
        if (loadPositionFromText(txt)) onPositionChanged({ immediate: true, moveListDirty: true });
      });
    });

    tabBodyEl.querySelector('#an-quick-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        if (loadPositionFromText(txt)) onPositionChanged({ immediate: true, moveListDirty: true });
      });
    });
  }

  // --- Full Game Review Runner (Cloud Stockfish 19 stream, WASM fallback + Slow Warmup Playback) ---
  async function runFullGameReview() {
    const mainline = getMainlineNodes();
    if (!mainline.length) {
      showToast('Load a PGN or play some moves first to run Game Review.', 'info');
      return;
    }
    const mySeq = ++reviewSeq;
    const myScan = ++scanSeq;
    reviewRunning = true;
    reviewProgress = 0;
    reviewTotal = mainline.length + 1;
    reviewData = null;

    const cloud = getCloudEngineConfig();
    const needsWarmup = cloud.enabled || !isStockfishReady();
    const scanAbort = new AbortController();
    const cancelBtn = mountPlaybackScanStage({
      isHighlightReplay: false,
      animationSpeed: needsWarmup ? 'slow' : 'normal',
      kickerText: cloud.enabled
        ? 'LOADING CLOUD STOCKFISH 19'
        : (needsWarmup ? 'LOADING STOCKFISH 19 WASM' : 'STOCKFISH 19 WASM · LIVE SCAN'),
      footText: cloud.enabled ? 'Waking Stockfish 19 Cloud…' : '',
    });

    const handleCancel = () => {
      if (destroyed || mySeq !== reviewSeq) return;
      scanAbort.abort();
      reviewSeq++;
      scanSeq++;
      reviewRunning = false;
      destroyScanBoard();
      if (!reviewData && savedReviewMeta && !savedGameDetached) {
        try {
          reviewData = reviewDataFromStored(savedReviewMeta, getMainlineNodes()) || null;
        } catch { reviewData = null; }
      }
      stageMode = reviewData ? 'report' : 'board';
      if (reviewData) renderReportStage();
      syncStageUi();
      renderActiveTab();
    };
    cancelBtn?.addEventListener('click', handleCancel);

    // Phase 1: While the cloud server wakes (or WASM boots), glide slowly
    // through the match moves so the user watches a smooth slow-motion
    // replay instead of a spinner. A failed cloud health check is not
    // fatal: the batch stream gets its full wake budget, then WASM
    // finishes the sweep if the server never answers.
    if (needsWarmup) {
      let sfReadyDone = false;
      let sfReadyError = null;
      const bootPromise = (cloud.enabled
        ? checkCloudHealth(cloud.url).then(() => {})
        : ensureStockfishReady({ retry: true }))
        .then(() => { sfReadyDone = true; })
        .catch((err) => { sfReadyError = err; sfReadyDone = true; });
      const warmKicker = cloud.enabled ? 'LOADING CLOUD STOCKFISH 19' : 'LOADING STOCKFISH 19 WASM';
      const warmStatus = cloud.enabled
        ? 'Waking Stockfish 19 Cloud… playing match in slow motion'
        : 'Loading Stockfish 19 WASM… playing match in slow motion';

      let previewIdx = 0;
      let warmupTick = 0;
      updatePlaybackScanUi(scanStageEl, {
        ply: 0,
        totalPlies: mainline.length,
        orientation,
        kickerText: warmKicker,
        moveText: cloud.enabled ? 'Waking cloud engine…' : 'Warming up Stockfish 19…',
        counterText: cloud.enabled ? 'Waking cloud server…' : 'Loading neural engine…',
        progressPct: 6,
        statusText: warmStatus,
      });

      while (!sfReadyDone) {
        if (destroyed || mySeq !== reviewSeq || myScan !== scanSeq) return;
        const mvNode = mainline[previewIdx];
        if (mvNode && scanBoard) {
          const previewChess = new Chess(mvNode.fenAfter);
          scanBoard.setState({
            orientation,
            fen: mvNode.fenAfter,
            lastMove: mvNode.from && mvNode.to ? { from: mvNode.from, to: mvNode.to } : null,
            checkSq: getCheckSquare(previewChess),
            arrows: [],
            badges: {},
          });
          const mn = Math.floor((mvNode.ply - 1) / 2) + 1;
          const dot = mvNode.color === 'w' ? '.' : '...';
          updatePlaybackScanUi(scanStageEl, {
            ply: mvNode.ply,
            totalPlies: mainline.length,
            orientation,
            kickerText: warmKicker,
            moveText: `Preview · ${mn}${dot} ${mvNode.san}`,
            counterText: cloud.enabled ? 'Waking cloud server…' : 'Warming up engine…',
            progressPct: Math.min(16, 6 + warmupTick * 2),
            statusText: warmStatus,
          });
        }
        previewIdx = (previewIdx + 1) % mainline.length;
        warmupTick++;

        // Race a relaxed ~580ms slow-motion glide beat against Stockfish finishing boot
        await Promise.race([
          bootPromise,
          new Promise((r) => setTimeout(r, 580)),
        ]);
      }

      if (destroyed || mySeq !== reviewSeq || myScan !== scanSeq) return;

      if (sfReadyError && !cloud.enabled) {
        reviewRunning = false;
        destroyScanBoard();
        scanStageEl.innerHTML = `
          <div class="cv-scan-shell">
            <div class="cv-scan-card" style="text-align:center;padding:24px 18px;">
              <div class="cv-scan-kicker" style="justify-content:center;color:#f87171;">STOCKFISH 19 WASM UNAVAILABLE</div>
              <h2 class="cv-scan-title" style="margin-top:6px;">Couldn’t initialize Stockfish 19</h2>
              <p style="font-size:13px;color:var(--fg-muted);margin:6px auto 14px;max-width:360px;line-height:1.5;">
                Cavalier runs Game Reviews strictly on Stockfish 19 WASM so your accuracy matches real engine depth (no shallow fallback). Check your connection or tap Retry.
              </p>
              <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
                <button type="button" class="an-btn primary" id="cv-sf-retry">Retry Stockfish 19</button>
                <button type="button" class="an-btn" id="cv-sf-open-board">Open Board</button>
              </div>
            </div>
          </div>
        `;
        scanStageEl.querySelector('#cv-sf-retry')?.addEventListener('click', () => runFullGameReview());
        scanStageEl.querySelector('#cv-sf-open-board')?.addEventListener('click', () => openBoardAtPly(1));
        return;
      }

      // Reset board cleanly back to starting position for the real Stockfish 19 ply-by-ply scan
      scanBoard?.setState({ orientation, fen: baseFen, lastMove: null, checkSq: null, arrows: [], badges: {} });
      updatePlaybackScanUi(scanStageEl, {
        ply: 0,
        totalPlies: mainline.length,
        evalCp: 0,
        evals: [0],
        orientation,
        kickerText: cloud.enabled ? 'CLOUD STOCKFISH 19 · LIVE SCAN' : 'STOCKFISH 19 WASM · LIVE SCAN',
        moveText: 'Stockfish 19 Ready',
        counterText: `0 / ${mainline.length} plies`,
        progressPct: 10,
        statusText: cloud.enabled
          ? 'Waking Stockfish 19 Cloud…'
          : 'Stockfish 19 WASM ready — evaluating every ply…',
      });
    }

    const evals = new Array(mainline.length + 1).fill(null);
    const bestMoves = new Array(mainline.length + 1).fill(null);
    const scanOpts = analyzeOptions('scan');
    const fens = [baseFen, ...mainline.map((mv) => mv.fenAfter)];
    let engineUsed = 'stockfish19';
    let scanKicker = cloud.enabled ? 'CLOUD STOCKFISH 19 · LIVE SCAN' : 'STOCKFISH 19 WASM · LIVE SCAN';

    // Phase 2: Stream starting position + every mainline ply from Cloud
    // Stockfish when configured (board, eval bar and Momentum Wave update
    // ply-by-ply as results land); WASM finishes anything the cloud misses.
    try {
      const results = await analyzeBatchFens(fens, {
        ...scanOpts,
        signal: scanAbort.signal,
        onStatus: (statusText) => {
          if (destroyed || mySeq !== reviewSeq || myScan !== scanSeq) return;
          if (statusText.includes('WASM')) scanKicker = 'STOCKFISH 19 WASM · LIVE SCAN';
          updatePlaybackScanUi(scanStageEl, {
            ply: reviewProgress,
            totalPlies: mainline.length,
            orientation,
            kickerText: scanKicker,
            statusText,
          });
        },
        onItem: (ply, res) => {
          if (destroyed || mySeq !== reviewSeq || myScan !== scanSeq) return;
          // Clamp mate scores cleanly for eval graph — handle mateIn === 0 using evalCp sign!
          let cp = res?.evalCp || 0;
          if (res && res.mateIn !== null && res.mateIn !== undefined) {
            const whiteWinning = res.mateIn === 0 ? res.evalCp > 0 : res.mateIn > 0;
            cp = whiteWinning ? 1500 : -1500;
          }
          evals[ply] = cp;
          bestMoves[ply] = res?.lines?.[0] || null;
          reviewProgress = Math.max(reviewProgress, ply + 1);

          const mvNode = ply > 0 ? mainline[ply - 1] : null;
          if (scanBoard) {
            scanBoard.setState({
              orientation,
              fen: fens[ply],
              lastMove: mvNode?.from && mvNode?.to ? { from: mvNode.from, to: mvNode.to } : null,
              checkSq: getCheckSquare(new Chess(fens[ply])),
              arrows: [],
              badges: {},
            });
          }
          // Momentum Wave draws the contiguous evaluated prefix.
          let prefix = 0;
          while (prefix < evals.length && evals[prefix] !== null) prefix++;
          const depthTag = res?.depth ? ` · Depth ${res.depth}` : '';
          const engineTag = res?.engine === 'stockfish19-cloud' ? 'Cloud Stockfish 19' : 'Stockfish 19 WASM';
          updatePlaybackScanUi(scanStageEl, {
            ply,
            totalPlies: mainline.length,
            san: mvNode?.san || '',
            color: mvNode?.color || 'w',
            evalCp: cp,
            evals: evals.slice(0, Math.max(prefix, 1)),
            orientation,
            kickerText: scanKicker,
            statusText: `${engineTag} evaluating ply ${ply} of ${mainline.length}${depthTag}`,
          });
        },
      });
      engineUsed = results?.engine === 'stockfish19-cloud' ? 'stockfish19-cloud' : 'stockfish19';
      if (destroyed || mySeq !== reviewSeq || myScan !== scanSeq) return;
      for (let i = 0; i < evals.length; i++) if (evals[i] === null) evals[i] = 0;
    } catch (err) {
      if (destroyed || mySeq !== reviewSeq || myScan !== scanSeq) return;
      reviewRunning = false;
      destroyScanBoard();
      showToast(err?.message || 'Stockfish 19 scan interrupted. Tap Re-scan to retry.', 'error');
      stageMode = 'board';
      syncStageUi();
      renderActiveTab();
      return;
    }

    // Classify every mainline move (with opening book, sacrifice & swing detection + calibrated Win% accuracy)
    const counts = {
      w: { book: 0, brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
      b: { book: 0, brilliant: 0, great: 0, best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, miss: 0, blunder: 0 },
    };

    let inBook = baseFen === START_FEN;
    const reviewedMoves = mainline.map((mv, i) => {
      const beforeCp = evals[i];
      const afterCp = evals[i + 1];
      const best = bestMoves[i];
      const isTopMove = best && (best.san === mv.san || best.uci === mv.uci);

      let isBook = false;
      if (inBook && i < 14) {
        if (isOpeningBookFen(mv.fenAfter)) {
          isBook = true;
        } else {
          inBook = false;
        }
      } else {
        inBook = false;
      }

      const isSacrifice = !isBook && detectMaterialSacrifice(fens[i], fens[i + 1], mv.to, mv.color);
      let prevWinSwing = 0;
      if (i > 0) {
        const prevWBefore = evalToWinPercent(evals[i - 1]);
        const prevWAfter = evalToWinPercent(evals[i]);
        prevWinSwing = Math.abs(prevWAfter - prevWBefore);
      }

      const classification = classifyMove(beforeCp, afterCp, mv.color, isTopMove, {
        isBook,
        isSacrifice,
        prevWinSwing,
      });
      counts[mv.color][classification.key] = (counts[mv.color][classification.key] || 0) + 1;
      const bestPvList = best?.pvSan?.length ? [...best.pvSan] : (best?.pv?.length ? [...best.pv] : [best?.san || mv.san]);

      return {
        ply: i + 1,
        san: mv.san,
        from: mv.from,
        to: mv.to,
        color: mv.color,
        beforeCp,
        afterCp,
        bestSan: best?.san || mv.san,
        bestUci: best?.uci || '',
        bestPv: bestPvList,
        classification,
      };
    });

    reviewRunning = false;
    reviewData = {
      evals,
      moves: reviewedMoves,
      whiteAcc: computeWinPctAccuracy(reviewedMoves, 'w'),
      blackAcc: computeWinPctAccuracy(reviewedMoves, 'b'),
      counts,
      engine: engineUsed,
    };

    Sound.complete();
    if (savedGameId && !savedGameDetached) {
      let savedOk = false;
      let saveError = '';
      try {
        const stored = storedReviewFromData(reviewData, currentEnginePreset());
        if (!stored) throw new Error('that review data is invalid');
        const result = saveGameReview(savedGameId, stored);
        savedOk = !!result?.ok;
        if (savedOk && result.game) {
          // Mistakes/blunders from this review join the puzzle queue.
          try { syncBlunderPuzzlesFromGames([result.game]); } catch { /* best-effort */ }
        }
        if (savedOk) {
          savedReviewMeta = result.game?.review || stored;
          if (savedGame) savedGame.review = savedReviewMeta;
        } else {
          saveError = result?.error?.message || result?.error || 'storage is full';
        }
      } catch (err) {
        saveError = err?.message || String(err);
      }
      showToast(
        savedOk
          ? `${engineUsed === 'stockfish19-cloud' ? 'Stockfish 19 Cloud' : 'Stockfish 19 WASM'} Match Report ready — saved to My Games.`
          : `Match Report ready, but saving failed: ${saveError}`,
        savedOk ? 'success' : 'error'
      );
    } else {
      showToast(`${engineUsed === 'stockfish19-cloud' ? 'Stockfish 19 Cloud' : 'Stockfish 19 WASM'} Match Report ready!`, 'success');
    }

    // Brief beat on the completed final position before gliding into the Match Report
    await new Promise((r) => setTimeout(r, 280));
    if (destroyed || mySeq !== reviewSeq || myScan !== scanSeq) return;
    destroyScanBoard();
    stageMode = 'report';
    renderReportStage();
    syncBoardDisplay();
    renderActiveTab();
  }

  function createDrillCourseFromReview() {
    if (!reviewData) return;
    const mainline = getMainlineNodes();
    const issues = reviewData.moves.filter((m) =>
      ['blunder', 'miss', 'mistake', 'inaccuracy'].includes(m.classification.key)
    );
    if (!issues.length) {
      showToast('Clean game! No mistakes or inaccuracies detected to drill.', 'info');
      return;
    }

    const wIssues = issues.filter((m) => m.color === 'w');
    const bIssues = issues.filter((m) => m.color === 'b');
    const targetColor = bIssues.length > wIssues.length ? 'b' : 'w';
    const chosen = (targetColor === 'w' ? wIssues : bIssues).slice(0, 12);

    const lines = chosen.map((item, idx) => {
      const prefixMoves = mainline.slice(0, item.ply - 1).map((m) => m.san);
      const pvAddition = (item.bestPv && item.bestPv.length ? item.bestPv : [item.bestSan]).slice(0, 4);

      const g = new Chess(baseFen);
      const validMoves = [];
      for (const s of [...prefixMoves, ...pvAddition]) {
        const played = g.move(s);
        if (!played) break;
        validMoves.push(played.san);
      }

      const moveNum = Math.floor((item.ply - 1) / 2) + 1;
      const prefixDot = item.color === 'w' ? `${moveNum}.` : `${moveNum}...`;
      const cplStr = (item.classification.cpl / 100).toFixed(1);
      const notes = {};
      notes[item.ply - 1] = `Game Review Fix: You played ${prefixDot} ${item.san} (${item.classification.label}, -${cplStr}). Find the engine's best move ${item.bestSan}!`;

      return {
        id: `rev-line-${Date.now()}-${idx}`,
        name: `Fix ${prefixDot} ${item.san} → ${item.bestSan}`,
        tier: 'essentials',
        fen: baseFen !== START_FEN ? baseFen : undefined,
        moves: validMoves,
        notes,
        plan: `Remember ${prefixDot} ${item.bestSan} instead of ${item.san} (${item.classification.label}).`,
      };
    }).filter((l) => l.moves.length > 0);

    if (!lines.length) {
      showToast('Could not construct drill lines from this game.', 'error');
      return;
    }

    const id = `review-drill-${Date.now()}`;
    const course = {
      id,
      slug: id,
      title: `Game Review Mistakes (${targetColor === 'w' ? 'White' : 'Black'})`,
      color: targetColor,
      author: 'Game Review',
      badge: 'Custom',
      style: 'Mistake Fix · Personalized',
      level: 'Personalized',
      isCustom: true,
      sharedPrefix: [],
      previewMoves: lines[0].moves.slice(0, 8),
      description: `Auto-generated from Full Game Review: ${lines.length} critical ${targetColor === 'w' ? 'White' : 'Black'} mistake fixes ready for FSRS spaced repetition.`,
      middlegamePlans: [
        'Drill every inaccuracy and blunder until the winning tactical or positional refutation becomes automatic.',
      ],
      lines,
    };

    saveCustomCourse(course);
    showToast(`Created "${course.title}" with ${lines.length} drill lines!`, 'success');
    navigate(`/opening/${course.slug}`);
  }

  function renderEvalGraphSvg() {
    if (!reviewData || !reviewData.evals.length) return '';
    const evals = reviewData.evals;
    const mainLen = getMainlineNodes().length;
    const activePly = isOnMainline(currentNode) ? currentNode.ply : 0;
    const W = 480;
    const H = 120;
    const midY = H / 2;
    const n = evals.length;
    const stepX = n > 1 ? W / (n - 1) : W;

    const pts = evals.map((cp, i) => {
      const clamped = Math.max(-700, Math.min(700, cp));
      const y = midY - (clamped / 700) * (midY - 8);
      const x = n > 1 ? i * stepX : W / 2;
      return { x, y, i, cp };
    });

    const linePath = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    // White area fills BELOW the curve to bottom (so White rising fills light paper, Black dropping exposes dark ink above)
    const whiteAreaPath = `${linePath} L${W},${H} L0,${H} Z`;
    const curPt = pts[Math.min(activePly, pts.length - 1)];

    const markers = reviewData.moves
      .filter((m) => ['blunder', 'mistake', 'brilliant'].includes(m.classification.key))
      .map((m) => {
        const pt = pts[m.ply];
        if (!pt) return '';
        return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4" fill="${m.classification.color}" stroke="var(--surface)" stroke-width="1.5" />`;
      })
      .join('');

    return `
      <div class="an-graph-wrap">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--fg-muted);margin-bottom:4px;">
          <span>Evaluation Advantage Graph (White ↑ / Black ↓ · click to jump)</span>
          <span class="an-mono">Ply ${activePly}/${mainLen}</span>
        </div>
        <svg viewBox="0 0 ${W} ${H}" class="an-graph-svg" id="an-eval-svg" preserveAspectRatio="none">
          <rect x="0" y="0" width="${W}" height="${H}" fill="var(--eval-black)" rx="6" />
          <path d="${whiteAreaPath}" fill="var(--eval-white)" />
          <line x1="0" y1="${midY}" x2="${W}" y2="${midY}" stroke="color-mix(in srgb, var(--eval-white) 55%, var(--eval-black))" stroke-dasharray="3,3" stroke-width="1" />
          <path d="${linePath}" fill="none" stroke="var(--eval-white)" stroke-width="4" stroke-linejoin="round" />
          <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" />
          ${markers}
          ${
            curPt
              ? `<line x1="${curPt.x.toFixed(1)}" y1="0" x2="${curPt.x.toFixed(1)}" y2="${H}" stroke="var(--accent)" stroke-width="1.8" />
                 <circle cx="${curPt.x.toFixed(1)}" cy="${curPt.y.toFixed(1)}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5" />`
              : ''
          }
        </svg>
      </div>
    `;
  }

  function renderReviewTab() {
    const mainLen = getMainlineNodes().length;
    if (reviewRunning) {
      const pct = reviewTotal > 0 ? Math.round((reviewProgress / reviewTotal) * 100) : 0;
      tabBodyEl.innerHTML = `
        <div class="an-card" style="text-align:center;padding:24px 16px;">
          <div style="font-size:16px;font-weight:800;margin-bottom:4px;"> Running Full Game Review…</div>
          <div id="an-rev-prog-txt" style="font-size:12.5px;color:var(--fg-muted);">Analyzing ply ${reviewProgress} of ${reviewTotal}…</div>
          <div class="an-progress"><div class="an-progress-bar" id="an-rev-bar" style="width:${pct}%;"></div></div>
          <button class="an-btn sm" id="an-rev-cancel" style="margin-top:14px;">Cancel</button>
        </div>
      `;
      tabBodyEl.querySelector('#an-rev-cancel')?.addEventListener('click', () => {
        reviewSeq++;
        reviewRunning = false;
        if (!reviewData && savedReviewMeta && !savedGameDetached) {
          try {
            reviewData = reviewDataFromStored(savedReviewMeta, getMainlineNodes()) || null;
          } catch { reviewData = null; }
        }
        renderActiveTab();
      });
      return;
    }

    if (!reviewData) {
      tabBodyEl.innerHTML = `
        <div class="an-card" style="text-align:center;padding:24px 16px;">
          <div style="font-size:28px;margin-bottom:6px;"></div>
          <div style="font-size:16px;font-weight:900;margin-bottom:6px;">Free Full Game Review</div>
          <p style="font-size:13px;color:var(--fg-muted);margin:0 auto 14px;max-width:360px;line-height:1.5;">
            Walk every move with our in-browser engine to compute White &amp; Black Accuracy %, classify every move (!! ✓ + ?! ? ??), chart the eval swing, and turn your mistakes into a spaced-repetition course.
          </p>
          ${savedGame && !savedGameDetached ? `
          <p class="an-review-note" style="margin:0 auto 14px;max-width:360px;">
            Accuracy is an estimate from the built-in engine. The result is saved
            with this game in My games.
          </p>` : ''}
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            <button class="an-btn primary" id="an-start-review" ${mainLen ? '' : 'disabled'}>
               Review Game (${mainLen} plies)
            </button>
            ${
              !mainLen
                ? `<button class="an-btn emerald" id="an-load-and-review">Load Sample Game &amp; Review</button>`
                : ''
            }
          </div>
        </div>
      `;
      tabBodyEl.querySelector('#an-start-review')?.addEventListener('click', runFullGameReview);
      tabBodyEl.querySelector('#an-load-and-review')?.addEventListener('click', () => {
        loadPositionFromText(SAMPLE_GAMES[1].pgn, { silent: true });
        syncBoardDisplay();
        runFullGameReview();
      });
      return;
    }

    const mistakes = reviewData.moves.filter((m) =>
      ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(m.classification.key)
    );
    const qualDefs = GRADE_ORDER.map((key) => GRADE_MEDALLIONS[key]);

    const curMoveReview = currentNode.ply > 0 && isOnMainline(currentNode) ? reviewData.moves[currentNode.ply - 1] : null;

    const reviewedOn = savedReviewMeta ? reviewedDateLabel(savedReviewMeta) : '';
    const reviewedPreset = savedReviewMeta ? presetLabel(savedReviewMeta.preset) : '';
    const savedReviewNote = savedGame && !savedGameDetached
      ? `<p class="an-review-note">${[
          reviewedOn ? `Reviewed ${escapeHtml(reviewedOn)}` : '',
          reviewedPreset ? `${escapeHtml(reviewedPreset)} preset` : '',
          'Accuracy computed from fixed-node Stockfish 19.',
        ].filter(Boolean).join(' · ')}</p>`
      : '';

    tabBodyEl.innerHTML = `
      ${savedReviewNote}
      <div class="an-acc-grid">
        <div class="an-acc-card">
          <div class="an-acc-val" style="color:var(--fg);">${reviewData.whiteAcc !== null && reviewData.whiteAcc !== undefined ? `${escapeHtml(reviewData.whiteAcc)}%` : '—'}</div>
          <div class="an-acc-sub">White Accuracy</div>
        </div>
        <div class="an-acc-card">
          <div class="an-acc-val" style="color:var(--fg);">${reviewData.blackAcc !== null && reviewData.blackAcc !== undefined ? `${escapeHtml(reviewData.blackAcc)}%` : '—'}</div>
          <div class="an-acc-sub">Black Accuracy</div>
        </div>
      </div>

      ${renderEvalGraphSvg()}

      ${
        curMoveReview
          ? `<div class="an-card" style="border-color:${curMoveReview.classification.color}55;padding:10px 12px;">
               <div style="display:flex;align-items:center;gap:8px;justify-content:space-between;">
                 <div style="display:flex;align-items:center;gap:7px;">
                   ${renderGradeIconSvg(curMoveReview.classification.key, 20)}
                   <strong class="an-mono">${Math.floor((curMoveReview.ply - 1) / 2) + 1}${curMoveReview.color === 'w' ? '.' : '...'} ${escapeHtml(curMoveReview.san)}</strong>
                   <span style="color:var(--fg-muted);font-size:12.5px;">${escapeHtml(curMoveReview.classification.label)}</span>
                 </div>
                 <span class="an-meta-pill">Best: ${escapeHtml(curMoveReview.bestSan)}</span>
               </div>
             </div>`
          : ''
      }

      <div class="an-card">
        <div class="an-card-head" style="margin-bottom:6px;">
          <div class="an-card-title">Move Quality Breakdown (W / B)</div>
          <button class="an-btn sm" id="an-rerun-review">${savedGame && !savedGameDetached ? 'Review again' : '↻ Re-run'}</button>
        </div>
        <div class="an-qual-grid">
          ${qualDefs
            .map(
              (q) => `
            <div class="an-qual-pill">
              <span style="display:inline-flex;align-items:center;gap:6px;font-weight:700;">${renderGradeIconSvg(q.key, 17)}<span>${escapeHtml(q.label)}</span></span>
              <span class="an-mono" style="font-weight:800;">${reviewData.counts?.w?.[q.key] || 0} / ${reviewData.counts?.b?.[q.key] || 0}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="an-card">
        <div class="an-card-head">
          <div class="an-card-title">Key Mistakes &amp; Blunders (${mistakes.length})</div>
        </div>
        ${
          mistakes.length
            ? `<div class="an-mistake-list">
                ${mistakes
                  .map((m) => {
                    const mn = Math.floor((m.ply - 1) / 2) + 1;
                    const dot = m.color === 'w' ? '.' : '...';
                    return `
                      <button class="an-mistake-item" data-jump-ply="${m.ply}">
                        <div style="display:flex;align-items:center;gap:8px;">
                          ${renderGradeIconSvg(m.classification.key, 18)}
                          <span class="an-mono" style="font-weight:800;">${mn}${dot} ${escapeHtml(m.san)}</span>
                          <span style="font-size:12px;color:var(--fg-muted);">${escapeHtml(m.classification.label)}</span>
                        </div>
                        <span class="an-mono" style="font-size:12px;color:var(--good);">Best: ${escapeHtml(m.bestSan)}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>`
            : `<div style="font-size:12.5px;color:var(--good);">Flawless play! Zero mistakes or blunders detected.</div>`
        }
        <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
          <button class="an-btn emerald" id="an-make-drill" style="width:100%;" ${mistakes.length ? '' : 'disabled'}>
             Turn Mistakes into Custom Drill Course
          </button>
        </div>
      </div>
    `;

    // Interactive SVG click -> jump to ply
    const svgEl = tabBodyEl.querySelector('#an-eval-svg');
    if (svgEl) {
      svgEl.addEventListener('click', (e) => {
        const rect = svgEl.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const targetPly = Math.round(ratio * mainLen);
        jumpToPly(targetPly);
      });
    }

    tabBodyEl.querySelectorAll('[data-jump-ply]').forEach((btn) => {
      btn.addEventListener('click', () => jumpToPly(parseInt(btn.dataset.jumpPly, 10)));
    });
    tabBodyEl.querySelector('#an-rerun-review')?.addEventListener('click', runFullGameReview);
    tabBodyEl.querySelector('#an-make-drill')?.addEventListener('click', createDrillCourseFromReview);
  }

  function renderStudioTab() {
    const curFen = currentNode.fenAfter;
    const curPgn = buildPgnString();

    tabBodyEl.innerHTML = `
      <div class="an-card">
        <div class="an-card-head">
          <div class="an-card-title"> Drag &amp; Drop .PGN or Paste PGN / FEN</div>
        </div>
        <div class="an-dropzone" id="an-dropzone">
          Drop a <strong>.pgn</strong> file here, or click to browse
          <input type="file" id="an-studio-file" accept=".pgn,.txt" style="display:none;" />
        </div>
        <textarea class="an-textarea" id="an-studio-input" aria-label="Paste PGN or FEN to analyse" style="margin-top:10px;min-height:110px;" placeholder="Paste full PGN (headers + moves + variations) or a FEN string…">${escapeHtml(curPgn)}</textarea>
        <div class="an-row-actions" style="margin-top:8px;justify-content:space-between;">
          <div class="an-row-actions">
            <button class="an-btn sm" id="an-st-copy-fen">Copy FEN</button>
            <button class="an-btn sm" id="an-st-copy-pgn">Copy PGN</button>
            <button class="an-btn sm" id="an-st-dl-pgn"> Download .pgn</button>
          </div>
          <button class="an-btn primary sm" id="an-st-load">Load PGN / FEN</button>
        </div>
      </div>

      <div class="an-card">
        <div class="an-card-head">
          <div class="an-card-title">Current FEN</div>
        </div>
        <input type="text" readonly class="an-textarea" style="min-height:auto;padding:8px 10px;" value="${escapeHtml(curFen)}" id="an-fen-readonly" />
      </div>

      ${
        importedGames.length > 1
          ? `<div class="an-card">
               <div class="an-card-head">
                 <div class="an-card-title"> Multi-Game PGN Chapters (${importedGames.length})</div>
               </div>
               <div class="an-mistake-list">
                 ${importedGames
                   .map(
                     (g, idx) => `
                   <button class="an-pv-row" data-imp-idx="${idx}">
                     <span class="an-eco-badge">#${idx + 1}</span>
                     <span style="font-size:12.5px;font-weight:700;flex:1;">${escapeHtml(g.headers.Event || g.headers.White || `Game ${idx + 1}`)}</span>
                     <span class="an-meta-pill">${g.lines[0]?.moves?.length || 0} plies</span>
                   </button>
                 `
                   )
                   .join('')}
               </div>
             </div>`
          : ''
      }

      <div class="an-card">
        <div class="an-card-head">
          <div class="an-card-title"> Classic Sample Games</div>
        </div>
        <div class="an-pv-list">
          ${SAMPLE_GAMES.map(
            (sg, idx) => `
            <button class="an-pv-row" data-sample-idx="${idx}">
              <span style="font-weight:700;font-size:12.5px;flex:1;">${escapeHtml(sg.label)}</span>
              <span class="an-meta-pill">Load →</span>
            </button>
          `
          ).join('')}
        </div>
      </div>
    `;

    const dropzone = tabBodyEl.querySelector('#an-dropzone');
    const fileInput = tabBodyEl.querySelector('#an-studio-file');
    const studioInput = tabBodyEl.querySelector('#an-studio-input');

    dropzone?.addEventListener('click', () => fileInput?.click());
    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        studioInput.value = txt;
        if (loadPositionFromText(txt)) onPositionChanged({ immediate: true, moveListDirty: true });
      });
    });
    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        studioInput.value = txt;
        if (loadPositionFromText(txt)) onPositionChanged({ immediate: true, moveListDirty: true });
      });
    });

    tabBodyEl.querySelector('#an-st-load')?.addEventListener('click', () => {
      if (loadPositionFromText(studioInput.value)) onPositionChanged({ immediate: true, moveListDirty: true });
    });
    tabBodyEl.querySelector('#an-st-copy-fen')?.addEventListener('click', copyCurrentFen);
    tabBodyEl.querySelector('#an-st-copy-pgn')?.addEventListener('click', copyCurrentPgn);
    tabBodyEl.querySelector('#an-st-dl-pgn')?.addEventListener('click', () => {
      const blob = new Blob([buildPgnString()], { type: 'application/x-chess-pgn' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'openreps-analysis.pgn';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded openreps-analysis.pgn', 'success');
    });

    tabBodyEl.querySelectorAll('[data-imp-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = importedGames[parseInt(btn.dataset.impIdx, 10)];
        if (g?.lines?.length) {
          loadParsedLinesIntoTree(g.lines);
          activeTab = 'engine';
          syncTabButtons();
          onPositionChanged({ immediate: true, moveListDirty: true });
        }
      });
    });

    tabBodyEl.querySelectorAll('[data-sample-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sg = SAMPLE_GAMES[parseInt(btn.dataset.sampleIdx, 10)];
        if (sg && loadPositionFromText(sg.pgn)) {
          activeTab = 'engine';
          syncTabButtons();
          onPositionChanged({ immediate: true, moveListDirty: true });
        }
      });
    });
  }

  function renderActiveTab() {
    if (activeTab === 'engine') renderEngineTab();
    else if (activeTab === 'review') renderReviewTab();
    else renderStudioTab();
  }

  function syncTabButtons() {
    containerEl.querySelectorAll('.an-tab').forEach((t) => {
      const isAct = t.dataset.tab === activeTab;
      t.classList.toggle('active', isAct);
      t.setAttribute('aria-selected', String(isAct));
    });
  }

  function flipBoard() {
    orientation = orientation === 'w' ? 'b' : 'w';
    syncBoardDisplay();
    if (lastEngineResult) updateEvalBar(lastEngineResult.evalCp, lastEngineResult.mateIn);
  }

  async function copyCurrentFen() {
    const fen = currentNode.fenAfter;
    try {
      await navigator.clipboard.writeText(fen);
      showToast('FEN copied to clipboard!', 'success');
    } catch {
      showToast(fen, 'info');
    }
  }

  async function copyCurrentPgn() {
    const pgn = buildPgnString();
    try {
      await navigator.clipboard.writeText(pgn || START_FEN);
      showToast('PGN copied to clipboard!', 'success');
    } catch {
      showToast('Could not copy PGN automatically.', 'error');
    }
  }

  // Bind persistent shell events
  modeBarEl?.querySelectorAll('[data-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.stage;
      if (target === 'report') {
        if (reviewData) {
          scanSeq++;
          destroyScanBoard();
          stageMode = 'report';
          renderReportStage();
          syncStageUi();
        } else {
          runFullGameReview();
        }
      } else if (target === 'board') {
        scanSeq++;
        destroyScanBoard();
        stageMode = 'board';
        activeTab = 'engine';
        syncTabButtons();
        syncStageUi();
        onPositionChanged({ immediate: true, moveListDirty: false });
      } else if (target === 'engine') {
        scanSeq++;
        destroyScanBoard();
        stageMode = 'board';
        activeTab = 'studio';
        syncTabButtons();
        syncStageUi();
        renderActiveTab();
      }
    });
  });

  containerEl.querySelectorAll('.an-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      syncTabButtons();
      syncStageUi();
      renderActiveTab();
    });
  });

  function toggleBestArrow() {
    showBestArrow = !showBestArrow;
    arrowBtn?.classList.toggle('active', showBestArrow);
    actBestBtn?.classList.toggle('active', showBestArrow);
    applyAnnotations();
  }

  containerEl.querySelector('#an-nav-start')?.addEventListener('click', () => jumpToNode(rootNode));
  containerEl.querySelector('#an-nav-prev')?.addEventListener('click', stepPrev);
  containerEl.querySelector('#an-nav-next')?.addEventListener('click', stepNext);
  containerEl.querySelector('#an-nav-end')?.addEventListener('click', jumpToLineEnd);
  containerEl.querySelector('#an-btn-flip')?.addEventListener('click', flipBoard);

  containerEl.querySelector('#cv-film-prev')?.addEventListener('click', stepPrev);
  containerEl.querySelector('#cv-film-next')?.addEventListener('click', stepNext);
  actBestBtn?.addEventListener('click', toggleBestArrow);
  containerEl.querySelector('#cv-act-flip')?.addEventListener('click', flipBoard);
  actReportBtn?.addEventListener('click', () => {
    if (reviewData) {
      stageMode = 'report';
      renderReportStage();
      syncStageUi();
    } else {
      runFullGameReview();
    }
  });
  actNextBtn?.addEventListener('click', () => {
    if (!currentNode.children.length && reviewData && getMainlineNodes().length > 0) {
      stageMode = 'report';
      renderReportStage();
      syncStageUi();
      return;
    }
    stepNext();
  });

  containerEl.querySelector('#an-btn-reset')?.addEventListener('click', () => {
    detachSavedGame();
    initTree(START_FEN);
    reviewData = null;
    reviewSeq++;
    scanSeq++;
    destroyScanBoard();
    reviewRunning = false;
    stageMode = 'board';
    onPositionChanged({ immediate: true, moveListDirty: true });
    showToast('Board reset', 'info');
  });
  arrowBtn?.addEventListener('click', toggleBestArrow);
  containerEl.querySelector('#an-quick-sample')?.addEventListener('click', () => {
    loadPositionFromText(SAMPLE_GAMES[0].pgn);
    onPositionChanged({ immediate: true, moveListDirty: true });
  });

  function onKeyDown(e) {
    if (stageMode !== 'board') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.activeElement?.closest?.('.chessboard')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepPrev(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepNext(); }
    else if (e.key === 'Home') { e.preventDefault(); jumpToNode(rootNode); }
    else if (e.key === 'End') { e.preventDefault(); jumpToLineEnd(); }
    else if (e.key === 'f' || e.key === 'F') { flipBoard(); }
  }
  window.addEventListener('keydown', onKeyDown);

  const unsubscribe = subscribe((st) => {
    if (destroyed) return;
    const s = st.settings || {};
    board.setTheme(s.boardTheme || 'default');
    board.setPieceSet(s.pieceSet || 'lichess');
    board.setShowCoords(s.coordinates !== false);
    board.refreshAids();
    evalBarEl.style.display = s.evalBar === false ? 'none' : '';
    if (s.arrows === 'off' && showBestArrow) {
      showBestArrow = false;
      arrowBtn?.classList.toggle('active', false);
      actBestBtn?.classList.toggle('active', false);
      applyAnnotations();
    }
    const nextSrc = s.explorerSource || 'lichess';
    const nextBand = s.ratingBracket && s.ratingBracket !== 'Masters' ? String(s.ratingBracket) : ratingBand;
    if (nextSrc !== explorerSource || nextBand !== ratingBand) {
      explorerSource = nextSrc;
      ratingBand = nextBand;
      lastExplorerResult = null;
      scheduleLiveQueries(true);
    }
  });

  // Initial render: when opening a saved game to analyze/review, run Stockfish 19 Playback Scan -> Match Report!
  // Legacy pre-Stockfish-19 (PeSTO) cached reviews automatically upgrade to real Stockfish 19 WASM.
  const initialMainline = getMainlineNodes();
  if (savedGame && activeTab === 'review' && initialMainline.length > 0) {
    syncBoardDisplay();
    if (reviewData && ['stockfish19', 'stockfish19-cloud'].includes(savedReviewMeta?.engine)) {
      playHighlightSweep();
    } else {
      runFullGameReview();
    }
  } else {
    onPositionChanged({ immediate: true, moveListDirty: true });
  }

  return () => {
    destroyed = true;
    analysisSeq++;
    reviewSeq++;
    scanSeq++;
    destroyScanBoard();
    if (queryDebounceTimer) {
      clearTimeout(queryDebounceTimer);
      queryDebounceTimer = null;
    }
    unsubscribe();
    window.removeEventListener('keydown', onKeyDown);
    board.destroy();
  };
}
