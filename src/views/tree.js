/**
 * OpenReps Interactive Visual Repertoire Tree + Live Coverage Gap Finder
 * Signature feature combining transposition-aware hierarchical opening trees,
 * live Lichess human coverage benchmarking, course-wide Auto-Scan, and 1-click engine-assisted Gap Plugging.
 */

import { Chess, START_FEN, idxToSq } from '../core/chess.js?v=20261229-prismglass1';
import {
  getState,
  getSettings,
  updateSettings,
  getCourseProgress,
  getLastActiveCourseId,
  saveCustomCourse,
} from '../core/storage.js?v=20261229-prismglass1';
import { navigate } from '../core/router.js?v=20261229-prismglass1';
import { fetchOpeningExplorer } from '../core/lichess-api.js?v=20261229-prismglass1';
import { CardState, isCardDue } from '../core/fsrs.js?v=20261229-prismglass1';
import { Sound } from '../core/sound.js?v=20261229-prismglass1';
import {
  getAllCourses,
  getCourseBySlug,
  getLinesForDepth,
  buildRepertoireTree,
} from '../data/courses.js?v=20261229-prismglass1';
import { formatEval, evalToWhitePercent } from '../engine/chess-engine.js?v=20261229-prismglass1';
import { analyzeFen } from '../engine/engine-client.js?v=20261229-prismglass1';
import { Chessboard } from '../components/chessboard.js?v=20261229-prismglass1';
import { showToast } from '../components/modals.js?v=20261229-prismglass1';

const TREE_STYLE_ID = 'openreps-tree-view-styles';

function ensureTreeStyles() {
  if (document.getElementById(TREE_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = TREE_STYLE_ID;
  style.textContent = `
    :focus-visible { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
    .or-tree-page {
      max-width: 1380px;
      margin: 0 auto;
      padding: 20px 20px 56px;
      color: var(--fg);
      font-family: var(--font-sans, 'Inter', system-ui, sans-serif);
    }

    /* Top Course & Stats Bar */
    .or-tree-topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 18px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      margin-bottom: 18px;
    }
    .or-tree-topbar-left {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .or-tree-select {
      background: var(--surface-2);
      border: 1px solid var(--border-strong);
      color: var(--fg);
      font-family: inherit;
      font-size: 14.5px;
      font-weight: 800;
      padding: 8px 13px;
      border-radius: 11px;
      max-width: 300px;
      cursor: pointer;
    }
    .or-tree-select:focus { border-color: var(--accent-strong); }
    .or-tree-select option, .or-tree-select optgroup {
      background: var(--paper-raised);
      color: var(--ink);
    }
    .or-tree-stat-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 800;
      background: rgba(var(--ink-rgb), 0.045);
      border: 1px solid var(--border);
      color: var(--fg-soft);
      white-space: nowrap;
    }
    .or-tree-stat-pill.side-w {
      background: var(--eval-white);
      border: 1.5px solid var(--line-strong);
      color: var(--eval-black);
    }
    .or-tree-stat-pill.side-b {
      background: var(--eval-black);
      border: 1.5px solid var(--line-strong);
      color: var(--eval-white);
    }
    .or-tree-stat-pill.cyan {
      background: var(--cyan-bg);
      border-color: var(--cyan-border);
      color: var(--cyan);
      cursor: pointer;
    }
    .or-tree-stat-pill.cyan:hover {
      background: rgba(var(--cyan-rgb), 0.26);
    }
    .or-tree-cta {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 9px 16px;
      border-radius: 11px;
      background: var(--accent-strong);
      color: var(--on-accent);
      font-size: 13.5px;
      font-weight: 900;
      text-decoration: none;
      box-shadow: 0 4px 14px rgba(var(--accent-strong-rgb), 0.35);
      transition: transform 0.15s ease, filter 0.15s ease;
      white-space: nowrap;
    }
    .or-tree-cta:hover {
      
      filter: brightness(1.08);
    }

    /* Two-Column Split Workspace */
    .or-tree-workspace {
      display: grid;
      grid-template-columns: minmax(340px, 445px) minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 1020px) {
      .or-tree-workspace { grid-template-columns: 1fr; }
    }
    .or-tree-left {
      position: sticky;
      top: calc(var(--navbar-h, 64px) + 14px);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    @media (max-width: 1020px) {
      .or-tree-left { position: static; }
    }

    /* Board + Vertical Eval Bar Card */
    .or-tree-board-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .or-board-eval-row {
      display: flex;
      align-items: stretch;
      gap: 10px;
    }
    .or-eval-bar-wrap {
      width: 28px;
      flex-shrink: 0;
      border-radius: 8px;
      overflow: hidden;
      background: var(--eval-white);
      border: 1.5px solid var(--line-strong);
      position: relative;
      display: flex;
      flex-direction: column;
    }
    .or-eval-black-fill {
      background: var(--eval-black);
      width: 100%;
      
    }
    .or-eval-white-fill {
      background: var(--eval-white);
      width: 100%;
      flex: 1;
      
    }
    .or-eval-label {
      position: absolute;
      left: 0;
      right: 0;
      text-align: center;
      font-family: var(--font-mono);
      font-size: 10.5px;
      font-weight: 900;
      background: var(--paper-raised);
      color: var(--ink);
      font-weight: 700;
      line-height: 1;
      padding: 4px 1px;
      pointer-events: none;
      letter-spacing: -0.04em;
    }
    .or-eval-label.bottom { bottom: 3px; color: var(--ink); }
    .or-eval-label.top { top: 3px; color: var(--ink); }
    .or-tree-board-shell {
      flex: 1;
      min-width: 0;
    }

    /* Preview Banner */
    .or-preview-banner {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 11px;
      border-radius: 10px;
      background: var(--amber-bg);
      border: 1px solid var(--amber-border);
      font-size: 12px;
      font-weight: 800;
      color: var(--warn);
    }
    .or-preview-banner.visible { display: flex; }

    /* Breadcrumbs & Board Action Buttons */
    .or-crumbs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      padding: 7px 9px;
      border-radius: 10px;
      background: var(--surface-2);
      border: 1px solid var(--border-subtle);
      max-height: 76px;
      overflow-y: auto;
    }
    .or-crumb-btn {
      border: none;
      background: transparent;
      color: var(--ink-muted);
      font-family: var(--font-mono);
      font-size: 11.5px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 6px;
      cursor: pointer;
    }
    .or-crumb-btn:hover { background: rgba(var(--ink-rgb), 0.08); color: var(--ink); }
    .or-crumb-btn.active {
      background: var(--accent-strong);
      color: var(--on-accent);
      border: 1px solid var(--accent-deep);
    }
    .or-crumb-sep { color: var(--ink-muted); font-weight: 700; font-size: 11px; }

    .or-tree-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      align-items: center;
    }
    .or-tbtn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 7px 10px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      color: var(--fg-soft);
      font-family: inherit;
      font-size: 12px;
      font-weight: 800;
      text-decoration: none;
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
    }
    .or-tbtn:hover {
      background: var(--surface-hover);
      border-color: rgba(var(--ink-rgb), 0.22);
      color: var(--ink);
    }
    .or-tbtn.primary {
      background: var(--violet-bg);
      border-color: var(--violet-border);
      color: var(--accent);
    }
    .or-tbtn.primary:hover {
      background: var(--accent-strong);
      color: var(--on-accent);
    }
    .or-tbtn.emerald {
      background: var(--emerald-bg);
      border-color: var(--emerald-border);
      color: var(--good);
    }
    .or-tbtn.emerald:hover {
      background: var(--good-strong);
      color: var(--on-solid);
    }
    .or-tbtn.rose {
      background: var(--rose-bg);
      border-color: var(--rose-border);
      color: var(--bad);
    }
    .or-tbtn.rose:hover {
      background: var(--bad-strong);
      color: var(--on-solid);
    }
    .or-engine-line-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11.5px;
      color: var(--ink-muted);
      padding: 4px 2px 0;
    }
    .or-engine-pv {
      font-family: var(--font-mono);
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ink-soft);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Coach Note & Transposition Panel */
    .or-tree-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 15px;
      padding: 13px 15px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .or-card-title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12.5px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--ink-muted);
    }
    .or-transpo-alert {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 11px;
      border-radius: 10px;
      background: var(--cyan-bg);
      border: 1px solid var(--cyan-border);
      color: var(--cyan);
      font-size: 12px;
      font-weight: 800;
    }
    .or-coach-note-item {
      font-size: 13px;
      line-height: 1.52;
      color: var(--fg-soft);
      background: rgba(var(--ink-rgb), 0.03);
      border-left: 3px solid var(--accent-strong);
      padding: 7px 10px;
      border-radius: 0 8px 8px 0;
    }
    .or-line-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .or-line-tag {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(var(--ink-rgb), 0.05);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      color: var(--ink-muted);
    }

    /* LIVE COVERAGE GAP FINDER PANEL */
    .or-gap-card {
      background: var(--surface);
      border: 1px solid rgba(var(--bad-rgb), 0.28);
      border-radius: 15px;
      padding: 14px 15px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .or-gap-controls {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .or-gap-select {
      background: var(--surface-2);
      border: 1px solid var(--border-strong);
      color: var(--fg);
      font-size: 11.5px;
      font-weight: 800;
      padding: 4px 7px;
      border-radius: 8px;
    }
    .or-gap-select option { background: var(--paper-raised); }
    .or-cov-meter-box {
      background: var(--surface-2);
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 9px 11px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .or-cov-meter-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      font-weight: 800;
    }
    .or-cov-track {
      width: 100%;
      height: 8px;
      border-radius: 999px;
      background: var(--paper-raised);
      overflow: hidden;
    }
    .or-cov-fill {
      height: 100%;
      border-radius: 999px;
      
    }
    .or-gap-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .or-gap-row {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid rgba(var(--ink-rgb), 0.07);
      background: rgba(var(--ink-rgb), 0.025);
      transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
    }
    .or-gap-row.covered {
      border-color: rgba(var(--good-rgb), 0.25);
      background: rgba(var(--good-rgb), 0.06);
      cursor: pointer;
    }
    .or-gap-row.covered:hover {
      border-color: rgba(var(--good-rgb), 0.55);
      background: rgba(var(--good-rgb), 0.13);
    }
    .or-gap-row.is-gap {
      border-color: rgba(var(--bad-rgb), 0.34);
      background: rgba(var(--bad-rgb), 0.07);
    }
    .or-gap-row-top {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .or-gap-san {
      font-family: var(--font-mono);
      font-size: 13.5px;
      font-weight: 800;
      color: var(--ink, #1a1d16);
      min-width: 44px;
      background: none;
      border: none;
      padding: 0;
      text-align: left;
      cursor: pointer;
    }
    .or-gap-san:hover { color: var(--accent); text-decoration: underline; }
    .or-gap-freq {
      font-size: 11.5px;
      font-weight: 800;
      color: var(--ink-muted);
      font-variant-numeric: tabular-nums;
    }
    .or-gap-status-badge {
      margin-left: auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 900;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .or-gap-status-badge.covered {
      background: rgba(var(--good-rgb), 0.10);
      border: 1px solid rgba(var(--good-rgb), 0.42);
      color: var(--good);
    }
    .or-gap-status-badge.gap {
      background: rgba(var(--bad-rgb), 0.2);
      border: 1px solid rgba(var(--bad-rgb), 0.48);
      color: var(--bad);
    }
    .or-gap-status-badge.muted {
      background: rgba(var(--ink-faint-rgb), 0.12);
      border: 1px solid rgba(var(--ink-faint-rgb), 0.25);
      color: var(--ink-faint);
    }
    .or-plug-btn {
      padding: 3px 9px;
      border-radius: 8px;
      border: 1px solid rgba(var(--bad-rgb), 0.55);
      background: var(--bad-strong);
      color: var(--on-solid);
      font-family: inherit;
      font-size: 11.5px;
      font-weight: 900;
      cursor: pointer;
      white-space: nowrap;
      transition: transform 0.12s ease, filter 0.12s ease;
    }
    .or-plug-btn:hover {  filter: brightness(1.1); }
    .or-plug-btn.subtle {
      background: rgba(var(--ink-rgb), 0.06);
      border-color: rgba(var(--ink-rgb), 0.16);
      color: var(--ink-soft);
    }
    .or-gap-wdl {
      display: flex;
      height: 11px;
      border-radius: 5px;
      overflow: hidden;
      border: 1px solid rgba(var(--ink-rgb), 0.16);
    }
    .or-gap-wdl-w { background: var(--eval-white); }
    .or-gap-wdl-d { background: #8c8a7e; }
    .or-gap-wdl-b { background: var(--eval-black); }

    /* Inline Plug Gap Studio Drawer */
    .or-plug-drawer {
      background: rgba(var(--good-rgb), 0.11);
      border: 1px solid rgba(var(--good-rgb), 0.45);
      border-radius: 12px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .or-plug-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 13px;
      font-weight: 900;
      color: var(--good);
    }
    .or-plug-suggestions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .or-plug-cand {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid rgba(var(--ink-rgb), 0.14);
      background: rgba(var(--ink-rgb), 0.05);
      color: var(--ink);
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .or-plug-cand.selected {
      background: var(--accent-strong);
      border-color: var(--accent-deep);
      color: var(--on-solid);
    }
    .or-plug-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11.5px;
      font-weight: 800;
      color: var(--ink-muted);
    }
    .or-plug-input {
      background: var(--surface-2);
      border: 1px solid var(--border-strong);
      color: var(--ink);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      padding: 7px 10px;
      border-radius: 8px;
    }
    .or-plug-input:focus { border-color: var(--good); }

    /* Right Column: Repertoire Tree Panel */
    .or-tree-right {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .or-tree-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 9px;
    }
    .or-tree-search {
      flex: 1 1 200px;
      background: var(--surface-2);
      border: 1px solid var(--border-strong);
      color: var(--fg);
      font-size: 13px;
      font-weight: 700;
      padding: 8px 12px;
      border-radius: 10px;
    }
    .or-tree-search:focus { border-color: var(--accent-strong); }
    .or-depth-tabs {
      display: inline-flex;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 3px;
      gap: 2px;
    }
    .or-depth-tab {
      border: none;
      background: transparent;
      color: var(--ink-muted);
      font-family: inherit;
      font-size: 12px;
      font-weight: 800;
      padding: 5px 10px;
      border-radius: 7px;
      cursor: pointer;
    }
    .or-depth-tab.active {
      background: var(--accent-strong);
      color: var(--on-accent);
    }
    .or-legend-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--surface-2);
      border: 1px solid var(--border-subtle);
      font-size: 11.5px;
      font-weight: 800;
      color: var(--ink-muted);
    }
    .or-legend-items {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .or-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .or-status-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      display: inline-block;
      flex-shrink: 0;
    }
    .or-status-dot.mastered { background: var(--good-strong); box-shadow: none; }
    .or-status-dot.learning { background: var(--warn-strong); box-shadow: none; }
    .or-status-dot.due { background: var(--bad-strong); box-shadow: none; }
    .or-status-dot.undiscovered { background: var(--eval-draw); }

    /* Auto-Scan Course Gaps Report Banner */
    .or-scan-report {
      display: none;
      flex-direction: column;
      gap: 10px;
      padding: 13px 15px;
      border-radius: 13px;
      background: rgba(var(--bad-rgb), 0.14), var(--rose-bg, #f2ddd8);
      border: 1px solid rgba(var(--bad-rgb), 0.34);
    }
    .or-scan-report.visible { display: flex; }
    .or-scan-item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 11px;
      border-radius: 10px;
      background: rgba(var(--paper-raised-rgb), 0.65);
      border: 1px solid rgba(var(--ink-rgb), 0.07);
    }

    /* Visual Branching Tree with Elbow Connectors */
    .or-tree-canvas {
      display: flex;
      flex-direction: column;
      gap: 4px;
      overflow-x: auto;
      padding-bottom: 8px;
    }
    .or-tree-root-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 13px;
      border-radius: 11px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease, opacity 0.14s ease;
    }
    .or-tree-root-card:hover { border-color: var(--violet-border); }
    .or-tree-root-card.selected {
      border-color: var(--accent-strong);
      background: rgba(var(--accent-rgb), 0.14);
      box-shadow: none;
    }

    .or-branch-children {
      position: relative;
      margin-left: 16px;
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin-top: 7px;
    }
    .or-branch-children::before {
      content: '';
      position: absolute;
      left: 0;
      top: 0;
      bottom: 18px;
      width: 2px;
      background: rgba(var(--accent-rgb), 0.45);
      border-radius: 2px;
    }
    .or-branch-item {
      position: relative;
    }
    .or-branch-item::before {
      content: '';
      position: absolute;
      left: -18px;
      top: 20px;
      width: 18px;
      height: 2px;
      background: rgba(var(--ink-faint-rgb), 0.28);
    }
    .or-branch-item::after {
      content: '';
      position: absolute;
      left: -21px;
      top: 17px;
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--surface-3);
      border: 2px solid rgba(var(--accent-rgb), 0.55);
    }
    .or-branch-card {
      background: rgba(var(--paper-rgb), 0.72);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      border-radius: 12px;
      padding: 8px 11px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      transition: border-color 0.14s ease, background 0.14s ease;
    }
    .or-branch-card:hover {
      border-color: rgba(var(--ink-faint-rgb), 0.28);
      background: rgba(var(--paper-deep-rgb), 0.78);
    }
    .or-branch-card.has-selected {
      border-color: rgba(var(--accent-rgb), 0.55);
      background: rgba(var(--accent-rgb), 0.09);
    }
    .or-branch-header {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .or-collapse-btn {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      border: 1px solid rgba(var(--ink-rgb), 0.12);
      background: rgba(var(--ink-rgb), 0.05);
      color: var(--fg-soft);
      font-size: 11px;
      font-weight: 900;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
    }
    .or-collapse-btn:hover { background: rgba(var(--accent-rgb), 0.25); border-color: var(--accent-strong); }
    .or-ribbon-moves {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      flex: 1;
      min-width: 0;
    }
    .or-move-node-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 8px;
      border-radius: 8px;
      border: 1px solid rgba(var(--ink-rgb), 0.09);
      background: rgba(var(--paper-raised-rgb), 0.65);
      color: var(--ink);
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      transition: background-color 0.13s ease, color 0.13s ease, border-color 0.13s ease, opacity 0.13s ease;
    }
    .or-move-node-pill:hover {
      border-color: var(--accent);
      background: var(--accent-strong);
      color: var(--on-accent);
    }
    .or-move-node-pill.selected {
      background: var(--accent-strong);
      border-color: var(--accent);
      color: var(--on-solid);
      box-shadow: none;
    }
    .or-move-node-pill.user-move {
      border-color: rgba(var(--accent-rgb), 0.28);
    }
    .or-move-num {
      font-size: 10.5px;
      opacity: 0.65;
      font-weight: 600;
    }
    .or-transpo-chip {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 1px 5px;
      border-radius: 5px;
      background: rgba(var(--cyan-rgb), 0.12);
      border: 1px solid rgba(var(--cyan-rgb), 0.45);
      color: var(--cyan);
      font-size: 10px;
      font-weight: 900;
    }
    .or-branch-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-left: auto;
      flex-shrink: 0;
    }
    .or-lines-pill {
      font-size: 10.5px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(var(--ink-rgb), 0.06);
      border: 1px solid rgba(var(--ink-rgb), 0.08);
      color: var(--ink-muted);
      white-space: nowrap;
    }
    .or-leaf-name {
      font-size: 12px;
      font-weight: 800;
      color: var(--accent);
      padding-left: 2px;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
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

function formatPlyLabel(ply, san) {
  const moveNum = Math.ceil(ply / 2);
  return ply % 2 === 1 ? `${moveNum}. ${san}` : `${moveNum}... ${san}`;
}

function formatCompactCount(n) {
  if (!n || n <= 0) return '—';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function getTurnFromFen(fen) {
  return (fen || START_FEN).split(' ')[1] === 'b' ? 'b' : 'w';
}

function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove();
}

export function renderRepertoireTree(containerEl, route) {
  ensureTreeStyles();

  let destroyed = false;
  let evalReqToken = 0;
  let explorerReqToken = 0;
  let plugReqToken = 0;
  let scanReqToken = 0;
  let evalDebounceTimer = null;

  const initialSlug = route?.segments?.[1] || getLastActiveCourseId() || 'italian-game';
  let currentCourse = getCourseBySlug(initialSlug) || getAllCourses()[0];
  let boardOrientation = currentCourse?.color === 'b' ? 'b' : 'w';
  let depthFilter = 'all'; // 'all' | 'essentials' | 'advanced'
  let searchFilter = '';

  const settings = getSettings();
  let explorerSource = settings.explorerSource || 'lichess';
  let explorerRating = settings.ratingBracket || '1400';

  // Tree index structures
  let treeData = null;
  let nodeById = new Map();
  let parentById = new Map();
  let pathById = new Map();
  let lastMoveById = new Map();
  let lineById = new Map();
  let transpositionNodes = [];
  let collapsedBranchIds = new Set();

  // Selection & preview state
  let selectedNodeId = 'root';
  let previewState = null; // null | { moves: string[], fen: string, lastMove: {from, to}, checkSq: string|null }
  let plugState = null; // null | { gapSan, playRate, afterGapFen, gapLastMove, suggestions: [], selectedReplySan, loading }
  let scanState = { running: false, progress: 0, total: 0, results: null, avgCoverage: 0 };
  let lastEval = { evalCp: 0, mateIn: null };

  let board = null;

  function buildScopedCourse() {
    if (depthFilter === 'all') return currentCourse;
    return {
      ...currentCourse,
      lines: getLinesForDepth(currentCourse, depthFilter),
    };
  }

  function rebuildTreeIndex(preserveNodePathSans = null) {
    const scoped = buildScopedCourse();
    treeData = buildRepertoireTree(scoped);
    nodeById = new Map();
    parentById = new Map();
    pathById = new Map();
    lastMoveById = new Map();
    lineById = new Map();
    transpositionNodes = [];

    for (const l of currentCourse.lines || []) {
      lineById.set(l.id, l);
    }

    function walk(node, parent, pathSoFar) {
      nodeById.set(node.id, node);
      parentById.set(node.id, parent);
      const curPath = [...pathSoFar, node];
      pathById.set(node.id, curPath);

      if (parent && node.san) {
        const g = new Chess(parent.fen);
        const mv = g.move(node.san);
        lastMoveById.set(node.id, mv ? { from: mv.from, to: mv.to } : null);
      } else {
        lastMoveById.set(node.id, null);
      }

      if (node.transposesTo) transpositionNodes.push(node);
      for (const ch of node.children || []) {
        walk(ch, node, curPath);
      }
    }

    walk(treeData.root, null, []);

    // Resolve selection cleanly
    if (preserveNodePathSans && preserveNodePathSans.length) {
      let cur = treeData.root;
      for (const san of preserveNodePathSans) {
        const next = cur.children.find((c) => c.san === san);
        if (!next) break;
        cur = next;
      }
      selectedNodeId = cur.id;
    } else if (!nodeById.has(selectedNodeId)) {
      // Auto-select the end of the shared trunk (first decision point!) so user immediately sees rich opening position + live gaps!
      let cur = treeData.root;
      while (cur.children.length === 1 && cur.ply < 6) {
        cur = cur.children[0];
      }
      selectedNodeId = cur.id;
    }
  }

  function getSelectedNode() {
    return nodeById.get(selectedNodeId) || treeData.root;
  }

  function getPathSans(nodeId) {
    const nodes = pathById.get(nodeId) || [];
    return nodes.slice(1).map((n) => n.san);
  }

  function getNodeMasteryStatus(node) {
    const cp = getCourseProgress(currentCourse.id);
    const now = Date.now();
    const ids = node.lineIds || [];
    if (!ids.length) return { status: 'undiscovered', discovered: 0, mastered: 0, total: 0 };

    let discovered = 0;
    let mastered = 0;
    let hasDue = false;
    for (const id of ids) {
      if (cp.discovered?.[id]) {
        discovered++;
        const card = cp.cards?.[id];
        if (card) {
          if (isCardDue(card, now)) hasDue = true;
          if (card.state === CardState.Review && card.stability >= 5) mastered++;
        } else {
          hasDue = true;
        }
      }
    }

    let status = 'undiscovered';
    if (mastered === ids.length && ids.length > 0) status = 'mastered';
    else if (hasDue) status = 'due';
    else if (discovered > 0) status = 'learning';
    return { status, discovered, mastered, total: ids.length };
  }

  function buildCourseOptionsHtml() {
    const all = getAllCourses();
    const customIds = new Set((getState().customCourses || []).map((c) => c.id));
    const customs = all.filter((c) => customIds.has(c.id));
    const whites = all.filter((c) => !customIds.has(c.id) && c.color === 'w');
    const blacks = all.filter((c) => !customIds.has(c.id) && c.color === 'b');

    let html = '';
    if (customs.length) {
      html += `<optgroup label="My Custom Repertoires">${customs.map((c) => `
        <option value="${escapeHtml(c.slug)}" ${c.id === currentCourse.id ? 'selected' : ''}> ${escapeHtml(c.title)} (${c.color === 'w' ? 'White' : 'Black'})</option>
      `).join('')}</optgroup>`;
    }
    html += `<optgroup label="White Opening Courses">${whites.map((c) => `
      <option value="${escapeHtml(c.slug)}" ${c.id === currentCourse.id ? 'selected' : ''}>♔ ${escapeHtml(c.title)}</option>
    `).join('')}</optgroup>`;
    html += `<optgroup label="Play as Black">${blacks.map((c) => `
      <option value="${escapeHtml(c.slug)}" ${c.id === currentCourse.id ? 'selected' : ''}>♚ ${escapeHtml(c.title)}</option>
    `).join('')}</optgroup>`;
    return html;
  }

  rebuildTreeIndex();

  containerEl.innerHTML = `
    <div class="or-tree-page">
      <div class="page-intro"><a class="page-back" href="#/more">&larr; Back to More</a><h1 class="page-intro-title">Opening tree</h1><p class="page-intro-line">Tap a move to see what can happen next. Green moves are ones you know.</p></div>
      <!-- TOP COURSE & STATS BAR -->
      <header class="or-tree-topbar">
        <div class="or-tree-topbar-left">
          <select id="or-tree-course-select" class="or-tree-select" aria-label="Select repertoire course">
            ${buildCourseOptionsHtml()}
          </select>
          <span id="or-tree-side-badge" class="or-tree-stat-pill"></span>
          <span id="or-tree-positions-stat" class="or-tree-stat-pill"></span>
          <span id="or-tree-lines-stat" class="or-tree-stat-pill"></span>
          <button type="button" id="or-tree-transpo-stat" class="or-tree-stat-pill cyan" title="Jump to next transposition"></button>
        </div>
        <a id="or-tree-train-cta" class="or-tree-cta" href="#/opening/${escapeHtml(currentCourse.slug)}">
          Start learning &rarr;
        </a>
      </header>

      <!-- TWO-COLUMN SPLIT WORKSPACE -->
      <div class="or-tree-workspace">
        <!-- LEFT STICKY COLUMN -->
        <aside class="or-tree-left" aria-label="Interactive Board and Live Coverage Gap Finder">
          <div class="or-tree-board-card">
            <div class="or-board-eval-row">
              <div class="or-eval-bar-wrap" aria-label="Engine evaluation bar" title="Live PeSTO Engine Evaluation">
                <div id="or-eval-black" class="or-eval-black-fill" style="height:50%;"></div>
                <div id="or-eval-white" class="or-eval-white-fill"></div>
                <span id="or-eval-text" class="or-eval-label bottom">0.0</span>
              </div>
              <div id="or-tree-board-mount" class="or-tree-board-shell"></div>
            </div>

            <div class="or-engine-line-bar">
              <span id="or-engine-depth" style="font-weight:800;white-space:nowrap;">Engine ready</span>
              <span id="or-engine-pv" class="or-engine-pv">Analyzing position...</span>
            </div>

            <div id="or-preview-banner" class="or-preview-banner">
              <span id="or-preview-text">Previewing move</span>
              <div style="display:flex;gap:6px;">
                <button type="button" id="or-preview-plug" class="or-plug-btn">+ Plug Gap</button>
                <button type="button" id="or-preview-back" class="or-tbtn" style="padding:3px 8px;font-size:11px;">Back</button>
              </div>
            </div>

            <div id="or-tree-crumbs" class="or-crumbs" aria-label="Move breadcrumb sequence"></div>

            <div class="or-tree-actions">
              <button type="button" id="or-tree-flip" class="or-tbtn">⇅ Flip</button>
              <button type="button" id="or-tree-copy-fen" class="or-tbtn"> Copy FEN</button>
              <a id="or-tree-practice-here" class="or-tbtn primary" href="#/opening/${escapeHtml(currentCourse.slug)}"> Practice From Here</a>
              <a id="or-tree-analyze-link" class="or-tbtn" href="#/analysis" title="Open position in full Analysis Board">Analyse position</a>
            </div>
          </div>

          <!-- SELECTED NODE COACH NOTE & TRANSPOSITION ALERT -->
          <section class="or-tree-card" aria-label="Selected node coach notes">
            <div class="or-card-title-row">
              <span>Coach Note &amp; Branch Context</span>
              <span id="or-node-ply-label" style="font-family:var(--font-mono,monospace);color:var(--accent);"></span>
            </div>
            <div id="or-node-notes-body"></div>
          </section>

          <!-- LIVE COVERAGE GAP FINDER PANEL -->
          <section class="or-gap-card" aria-label="Live Coverage Gap Finder">
            <div class="or-card-title-row">
              <span style="color:var(--bad);"> Live Coverage Gap Finder</span>
              <div class="or-gap-controls">
                <select id="or-gap-source" class="or-gap-select" aria-label="Explorer source">
                  <option value="lichess" ${explorerSource === 'lichess' ? 'selected' : ''}>Lichess</option>
                  <option value="masters" ${explorerSource === 'masters' ? 'selected' : ''}>Masters</option>
                </select>
                <select id="or-gap-rating" class="or-gap-select" aria-label="Rating bracket" style="${explorerSource === 'masters' ? 'display:none;' : ''}">
                  ${['1000', '1200', '1400', '1600', '1800', '2000', '2200'].map((r) => `
                    <option value="${r}" ${String(explorerRating) === r ? 'selected' : ''}>${r}+</option>
                  `).join('')}
                </select>
              </div>
            </div>

            <div id="or-plug-drawer-slot"></div>
            <div id="or-gap-finder-body">
              <div style="font-size:12.5px;color:var(--ink-faint);">Loading live human games from Lichess Explorer...</div>
            </div>
          </section>
        </aside>

        <!-- RIGHT COLUMN: INTERACTIVE VISUAL BRANCHING REPERTOIRE TREE -->
        <section class="or-tree-right" aria-label="Visual Branching Repertoire Tree">
          <div class="or-tree-toolbar">
            <input id="or-tree-search" type="search" class="or-tree-search" placeholder="Filter lines, moves, or coach notes..." aria-label="Filter repertoire lines" />
            <div class="or-depth-tabs" role="tablist" aria-label="Filter tree depth">
              <button type="button" class="or-depth-tab active" data-depth="all">All</button>
              <button type="button" class="or-depth-tab" data-depth="essentials">Essentials</button>
              <button type="button" class="or-depth-tab" data-depth="advanced">Advanced</button>
            </div>
            <button type="button" id="or-tree-expand-all" class="or-tbtn" title="Expand all branches">Expand All</button>
            <button type="button" id="or-tree-collapse-all" class="or-tbtn" title="Collapse deep branches">Collapse</button>
            <button type="button" id="or-tree-autoscan" class="or-tbtn rose"> Auto-Scan Course Gaps</button>
          </div>

          <div class="or-legend-bar">
            <div class="or-legend-items">
              <span class="or-legend-item"><span class="or-status-dot mastered"></span> Mastered</span>
              <span class="or-legend-item"><span class="or-status-dot learning"></span> Learning</span>
              <span class="or-legend-item"><span class="or-status-dot due"></span> Due</span>
              <span class="or-legend-item"><span class="or-status-dot undiscovered"></span> Undiscovered</span>
              <span class="or-legend-item"><span class="or-transpo-chip">⇄</span> Transposition</span>
            </div>
            <span style="font-size:11px;color:var(--ink-faint);">Use ← → ↑ ↓ to navigate</span>
          </div>

          <div id="or-scan-report" class="or-scan-report" aria-live="polite"></div>

          <div id="or-tree-canvas" class="or-tree-canvas"></div>
        </section>
      </div>
    </div>
  `;

  // DOM References
  const courseSelectEl = containerEl.querySelector('#or-tree-course-select');
  const sideBadgeEl = containerEl.querySelector('#or-tree-side-badge');
  const posStatEl = containerEl.querySelector('#or-tree-positions-stat');
  const linesStatEl = containerEl.querySelector('#or-tree-lines-stat');
  const transpoStatEl = containerEl.querySelector('#or-tree-transpo-stat');
  const trainCtaEl = containerEl.querySelector('#or-tree-train-cta');
  const evalBlackEl = containerEl.querySelector('#or-eval-black');
  const evalTextEl = containerEl.querySelector('#or-eval-text');
  const engineDepthEl = containerEl.querySelector('#or-engine-depth');
  const enginePvEl = containerEl.querySelector('#or-engine-pv');
  const boardMountEl = containerEl.querySelector('#or-tree-board-mount');
  const previewBannerEl = containerEl.querySelector('#or-preview-banner');
  const previewTextEl = containerEl.querySelector('#or-preview-text');
  const previewPlugBtn = containerEl.querySelector('#or-preview-plug');
  const previewBackBtn = containerEl.querySelector('#or-preview-back');
  const crumbsEl = containerEl.querySelector('#or-tree-crumbs');
  const flipBtn = containerEl.querySelector('#or-tree-flip');
  const copyFenBtn = containerEl.querySelector('#or-tree-copy-fen');
  const practiceHereEl = containerEl.querySelector('#or-tree-practice-here');
  const analyzeLinkEl = containerEl.querySelector('#or-tree-analyze-link');
  const nodePlyLabelEl = containerEl.querySelector('#or-node-ply-label');
  const nodeNotesBodyEl = containerEl.querySelector('#or-node-notes-body');
  const gapSourceEl = containerEl.querySelector('#or-gap-source');
  const gapRatingEl = containerEl.querySelector('#or-gap-rating');
  const plugDrawerSlotEl = containerEl.querySelector('#or-plug-drawer-slot');
  const gapFinderBodyEl = containerEl.querySelector('#or-gap-finder-body');
  const treeSearchEl = containerEl.querySelector('#or-tree-search');
  const depthTabBtns = Array.from(containerEl.querySelectorAll('.or-depth-tab'));
  const expandAllBtn = containerEl.querySelector('#or-tree-expand-all');
  const collapseAllBtn = containerEl.querySelector('#or-tree-collapse-all');
  const autoscanBtn = containerEl.querySelector('#or-tree-autoscan');
  const scanReportEl = containerEl.querySelector('#or-scan-report');
  const treeCanvasEl = containerEl.querySelector('#or-tree-canvas');

  let transpoCursor = 0;

  function renderTopStats() {
    const customIds = new Set((getState().customCourses || []).map((c) => c.id));
    const isCustom = customIds.has(currentCourse.id);
    const isWhite = currentCourse.color === 'w';
    sideBadgeEl.className = `or-tree-stat-pill ${isWhite ? 'side-w' : 'side-b'}`;
    sideBadgeEl.textContent = `${isWhite ? '♔ White' : '♚ Black'}${isCustom ? ' · Custom' : ''}`;
    posStatEl.textContent = `⬡ ${treeData.totalPositions} unique positions`;
    linesStatEl.textContent = `☰ ${treeData.root.lineIds.length} lines`;
    transpoStatEl.textContent = `⇄ ${transpositionNodes.length} ${transpositionNodes.length === 1 ? 'transposition' : 'transpositions'}`;
    transpoStatEl.disabled = transpositionNodes.length === 0;
    trainCtaEl.href = `#/opening/${encodeURIComponent(currentCourse.slug)}`;
  }

  function getActiveDisplayPosition() {
    if (plugState) {
      const g = new Chess(plugState.afterGapFen);
      return {
        fen: plugState.afterGapFen,
        lastMove: plugState.gapLastMove,
        checkSq: g.inCheck() ? idxToSq(g.findKing(g.turn)) : null,
      };
    }
    if (previewState) {
      return {
        fen: previewState.fen,
        lastMove: previewState.lastMove,
        checkSq: previewState.checkSq,
      };
    }
    const node = getSelectedNode();
    const g = new Chess(node.fen);
    return {
      fen: node.fen,
      lastMove: lastMoveById.get(node.id) || null,
      checkSq: g.inCheck() ? idxToSq(g.findKing(g.turn)) : null,
    };
  }

  function syncBoardAndEval() {
    const pos = getActiveDisplayPosition();
    if (board) {
      board.setPosition(pos.fen, { lastMove: pos.lastMove, checkSq: pos.checkSq });
      board.clearAnnotations?.();
      if (plugState && plugState.selectedReplySan) {
        const g = new Chess(plugState.afterGapFen);
        const mv = g.move(plugState.selectedReplySan);
        if (mv) {
          board.setArrows?.([{ from: mv.from, to: mv.to, color: 'var(--good)' }]);
        }
      }
    }

    // Preview banner
    if (previewState && !plugState) {
      previewBannerEl.classList.add('visible');
      previewTextEl.textContent = `Previewing ${previewState.moves.join(' ')} (not in repertoire)`;
      const nodeTurn = getTurnFromFen(getSelectedNode().fen);
      const isFirstOppGap = previewState.moves.length === 1 && nodeTurn !== currentCourse.color;
      previewPlugBtn.style.display = isFirstOppGap ? 'inline-flex' : 'none';
    } else {
      previewBannerEl.classList.remove('visible');
    }

    analyzeLinkEl.href = `#/analysis?fen=${encodeURIComponent(pos.fen)}`;

    // Debounced live engine evaluation
    clearTimeout(evalDebounceTimer);
    const token = ++evalReqToken;
    engineDepthEl.textContent = 'Analyzing...';
    evalDebounceTimer = setTimeout(async () => {
      try {
        const res = await analyzeFen(pos.fen, { maxDepth: 3, timeLimitMs: 320, multiPv: 2 });
        if (destroyed || token !== evalReqToken) return;
        updateEvalBar(res.evalCp, res.mateIn);
        engineDepthEl.textContent = `PeSTO d${res.depth}`;
        const best = res.lines?.[0];
        enginePvEl.textContent = best ? `Best: ${best.pvSan.slice(0, 5).join(' ')}` : 'Game over';
      } catch {
        if (destroyed || token !== evalReqToken) return;
        engineDepthEl.textContent = 'Engine standby';
      }
    }, 110);
  }

  function updateEvalBar(evalCp, mateIn) {
    lastEval = { evalCp, mateIn };
    const whitePct = evalToWhitePercent(evalCp, mateIn);
    const formatted = formatEval(evalCp, mateIn);
    // White bar sits on bottom when oriented White, on top when oriented Black
    if (boardOrientation === 'w') {
      evalBlackEl.style.order = '0';
      evalBlackEl.style.height = `${100 - whitePct}%`;
    } else {
      evalBlackEl.style.order = '2';
      evalBlackEl.style.height = `${100 - whitePct}%`;
    }
    const whiteAdvantage = (mateIn !== null && mateIn !== undefined) ? mateIn > 0 : evalCp >= 0;
    const labelAtBottom = boardOrientation === 'w' ? whiteAdvantage : !whiteAdvantage;
    evalTextEl.className = `or-eval-label ${labelAtBottom ? 'bottom' : 'top'}`;
    evalTextEl.style.color = 'var(--ink)';
    evalTextEl.textContent = formatted;
  }

  function renderBreadcrumbs() {
    const pathNodes = pathById.get(selectedNodeId) || [treeData.root];
    const pathSans = pathNodes.slice(1).map((n) => n.san);
    const practiceUrl = pathSans.length
      ? `#/opening/${encodeURIComponent(currentCourse.slug)}?moves=${encodeURIComponent(pathSans.join(','))}`
      : `#/opening/${encodeURIComponent(currentCourse.slug)}`;
    practiceHereEl.href = practiceUrl;

    crumbsEl.innerHTML = pathNodes.map((n, idx) => {
      const label = idx === 0 ? 'Start' : formatPlyLabel(n.ply, n.san);
      const isActive = n.id === selectedNodeId;
      return `${idx > 0 ? '<span class="or-crumb-sep">›</span>' : ''}<button type="button" class="or-crumb-btn ${isActive ? 'active' : ''}" data-jump-node="${escapeHtml(n.id)}">${escapeHtml(label)}</button>`;
    }).join('');
    crumbsEl.scrollTop = crumbsEl.scrollHeight;
  }

  function renderNodeNotes() {
    const node = getSelectedNode();
    nodePlyLabelEl.textContent = node.ply === 0 ? 'Start Position' : `Move ${formatPlyLabel(node.ply, node.san)}`;

    const parts = [];
    if (node.transposesTo) {
      const primary = nodeById.get(node.transposesTo);
      const primaryLabel = primary ? formatPlyLabel(primary.ply, primary.san) : 'Primary branch';
      parts.push(`
        <div class="or-transpo-alert">
          <span>⇄ Transposition detected — identical position via another move order!</span>
          <button type="button" class="or-tbtn" style="padding:4px 8px;font-size:11px;border-color:rgba(var(--cyan-rgb), 0.5);color:var(--cyan);" data-jump-node="${escapeHtml(node.transposesTo)}">
            Jump to ${escapeHtml(primaryLabel)} &rarr;
          </button>
        </div>
      `);
    }

    if (node.notes && node.notes.length) {
      for (const note of node.notes.slice(0, 3)) {
        parts.push(`<div class="or-coach-note-item">${escapeHtml(note)}</div>`);
      }
    } else if (node.ply === 0 && currentCourse.middlegamePlans?.length) {
      parts.push(`<div class="or-coach-note-item"><strong>Core Plan:</strong> ${escapeHtml(currentCourse.middlegamePlans[0])}</div>`);
    } else {
      const turnText = getTurnFromFen(node.fen) === currentCourse.color ? 'Your turn to choose a repertoire reply.' : 'Opponent decision point — check Live Coverage Gaps below!';
      parts.push(`<div style="font-size:12.5px;color:var(--ink-faint);">${turnText}</div>`);
    }

    const linesHere = (node.lineIds || []).map((id) => lineById.get(id)).filter(Boolean);
    if (linesHere.length) {
      parts.push(`
        <div class="or-line-tags">
          ${linesHere.slice(0, 5).map((l) => `<span class="or-line-tag">${escapeHtml(l.name)}</span>`).join('')}
          ${linesHere.length > 5 ? `<span class="or-line-tag">+${linesHere.length - 5} more lines</span>` : ''}
        </div>
      `);
    }

    nodeNotesBodyEl.innerHTML = parts.join('');
  }

  function renderPlugDrawer() {
    if (!plugState) {
      plugDrawerSlotEl.innerHTML = '';
      return;
    }
    const node = getSelectedNode();
    const nextPly = node.ply + 1;
    const gapLabel = formatPlyLabel(nextPly, plugState.gapSan);
    const defaultBranchName = `Gap Plug: vs ${gapLabel}`;
    const selectedSuggestion = plugState.suggestions.find((s) => s.san === plugState.selectedReplySan);
    const autoNote = selectedSuggestion
      ? `Engine-backed reply (${formatEval(selectedSuggestion.evalCp, selectedSuggestion.mateIn)}): ${selectedSuggestion.pvSan.slice(0, 4).join(' ')}`
      : `Prepared response against ${gapLabel}.`;

    plugDrawerSlotEl.innerHTML = `
      <div class="or-plug-drawer">
        <div class="or-plug-head">
          <span> Plug Gap: vs ${escapeHtml(gapLabel)} (${(plugState.playRate * 100).toFixed(1)}% play rate)</span>
          <button type="button" id="or-plug-cancel-x" class="or-tbtn" style="padding:2px 7px;font-size:11px;">✕</button>
        </div>

        <div style="font-size:11.5px;color:var(--ink-muted);font-weight:700;">
          ${plugState.loading
            ? ' PeSTO Engine analyzing top replies...'
            : (plugState.suggestions.length
              ? 'Top engine-recommended replies (click to choose):'
              : 'Enter your preferred legal reply below:')}
        </div>

        ${plugState.suggestions.length ? `
          <div class="or-plug-suggestions">
            ${plugState.suggestions.map((s, idx) => `
              <button type="button" class="or-plug-cand ${s.san === plugState.selectedReplySan ? 'selected' : ''}" data-plug-cand="${escapeHtml(s.san)}">
                <span>#${idx + 1} ${escapeHtml(s.san)}</span>
                <span style="color:var(--good);font-size:11px;">${escapeHtml(formatEval(s.evalCp, s.mateIn))}</span>
              </button>
            `).join('')}
          </div>
        ` : ''}

        <div style="display:grid;grid-template-columns:110px 1fr;gap:8px;">
          <label class="or-plug-field">
            Your Reply (SAN)
            <input id="or-plug-reply-input" class="or-plug-input" type="text" value="${escapeHtml(plugState.selectedReplySan || '')}" placeholder="e.g. d3" />
          </label>
          <label class="or-plug-field">
            Branch Name
            <input id="or-plug-name-input" class="or-plug-input" type="text" value="${escapeHtml(plugState.branchName || defaultBranchName)}" />
          </label>
        </div>

        <label class="or-plug-field">
          Coach Note (optional)
          <input id="or-plug-note-input" class="or-plug-input" type="text" value="${escapeHtml(plugState.coachNote ?? autoNote)}" placeholder="Why this reply works..." />
        </label>

        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" id="or-plug-cancel" class="or-tbtn">Cancel</button>
          <button type="button" id="or-plug-save" class="or-tbtn emerald">✓ Save Branch to Repertoire</button>
        </div>
      </div>
    `;

    // Wire drawer events
    const replyInput = plugDrawerSlotEl.querySelector('#or-plug-reply-input');
    const nameInput = plugDrawerSlotEl.querySelector('#or-plug-name-input');
    const noteInput = plugDrawerSlotEl.querySelector('#or-plug-note-input');

    plugDrawerSlotEl.querySelectorAll('[data-plug-cand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        plugState.selectedReplySan = btn.dataset.plugCand;
        const hit = plugState.suggestions.find((s) => s.san === plugState.selectedReplySan);
        plugState.branchName = nameInput.value;
        plugState.coachNote = hit
          ? `Engine-backed reply (${formatEval(hit.evalCp, hit.mateIn)}): ${hit.pvSan.slice(0, 4).join(' ')}`
          : noteInput.value;
        renderPlugDrawer();
        syncBoardAndEval();
      });
    });

    replyInput.addEventListener('input', () => {
      plugState.selectedReplySan = replyInput.value.trim();
      syncBoardAndEval();
    });

    const cancelPlug = () => {
      plugState = null;
      plugReqToken++;
      renderPlugDrawer();
      syncBoardAndEval();
    };
    plugDrawerSlotEl.querySelector('#or-plug-cancel').addEventListener('click', cancelPlug);
    plugDrawerSlotEl.querySelector('#or-plug-cancel-x').addEventListener('click', cancelPlug);

    plugDrawerSlotEl.querySelector('#or-plug-save').addEventListener('click', () => {
      const replySanRaw = replyInput.value.trim();
      if (!replySanRaw) {
        showToast('Enter or select a legal reply move first.', 'error');
        return;
      }
      const testGame = new Chess(plugState.afterGapFen);
      const replyMove = testGame.move(replySanRaw);
      if (!replyMove) {
        showToast(`"${replySanRaw}" is not a legal move in this position.`, 'error');
        return;
      }

      const parentPathSans = getPathSans(selectedNodeId);
      const newLineMoves = [...parentPathSans, plugState.gapSan, replyMove.san];
      const gapPlyIdx = parentPathSans.length;
      const replyPlyIdx = parentPathSans.length + 1;
      const branchName = nameInput.value.trim() || defaultBranchName;
      const coachNote = noteInput.value.trim() || `Prepared reply ${replyMove.san} against ${plugState.gapSan}.`;

      const newLine = {
        id: `gap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: branchName,
        tier: 'essentials',
        moves: newLineMoves,
        notes: {
          [gapPlyIdx]: `Opponent sideline (${(plugState.playRate * 100).toFixed(1)}% play rate in explorer).`,
          [replyPlyIdx]: coachNote,
        },
        plan: coachNote,
      };

      const customCourses = getState().customCourses || [];
      const existingCustom = customCourses.find((c) => c.id === currentCourse.id);
      let savedCourse;

      if (existingCustom) {
        savedCourse = {
          ...existingCustom,
          lines: [...existingCustom.lines, newLine],
        };
      } else {
        // Fork built-in course into a custom repertoire (or reuse existing fork slug cleanly)
        const baseForkSlug = `custom-${currentCourse.slug}`;
        const existingFork = customCourses.find((c) => c.slug === baseForkSlug);
        if (existingFork) {
          savedCourse = {
            ...existingFork,
            lines: [...existingFork.lines, newLine],
          };
        } else {
          savedCourse = {
            ...currentCourse,
            id: `custom-${currentCourse.id}`,
            slug: baseForkSlug,
            title: `${currentCourse.title} (Custom)`,
            badge: 'Custom',
            isCustom: true,
            lines: [...currentCourse.lines, newLine],
          };
        }
      }

      saveCustomCourse(savedCourse);
      currentCourse = savedCourse;
      window.history.replaceState(null, '', `#/tree/${savedCourse.slug}`);
      courseSelectEl.innerHTML = buildCourseOptionsHtml();

      const gapSanSaved = plugState.gapSan;
      plugState = null;
      previewState = null;
      plugReqToken++;
      renderPlugDrawer();

      // Rebuild tree & jump directly to the newly added reply node!
      depthFilter = 'all';
      depthTabBtns.forEach((b) => b.classList.toggle('active', b.dataset.depth === 'all'));
      rebuildTreeIndex(newLineMoves);
      expandAncestorsOf(selectedNodeId);

      Sound.correct();
      showToast(`Gap plugged! Saved ${gapSanSaved} ${replyMove.san} into "${savedCourse.title}".`, 'success');
      renderAllForSelection();
    });
  }

  async function startPlugGapFlow(gapSan, playRate = 0.05) {
    const node = getSelectedNode();
    const g = new Chess(node.fen);
    const played = g.move(gapSan);
    if (!played) {
      showToast(`Cannot play ${gapSan} from this position.`, 'error');
      return;
    }

    previewState = null;
    plugState = {
      gapSan: played.san,
      playRate,
      afterGapFen: g.fen(),
      gapLastMove: { from: played.from, to: played.to },
      suggestions: [],
      selectedReplySan: '',
      branchName: '',
      coachNote: null,
      loading: true,
    };

    renderPlugDrawer();
    syncBoardAndEval();

    const token = ++plugReqToken;
    try {
      const analysis = await analyzeFen(g.fen(), { maxDepth: 3, timeLimitMs: 460, multiPv: 3 });
      if (destroyed || token !== plugReqToken || !plugState) return;
      plugState.loading = false;
      plugState.suggestions = analysis.lines || [];
      if (plugState.suggestions.length) {
        plugState.selectedReplySan = plugState.suggestions[0].san;
      }
      renderPlugDrawer();
      syncBoardAndEval();
    } catch {
      if (destroyed || token !== plugReqToken || !plugState) return;
      plugState.loading = false;
      renderPlugDrawer();
    }
  }

  async function renderGapFinder() {
    const node = getSelectedNode();
    const token = ++explorerReqToken;
    gapFinderBodyEl.innerHTML = `<div style="font-size:12.5px;color:var(--ink-faint);padding:6px 0;">Querying live Lichess human games...</div>`;

    const data = await fetchOpeningExplorer(node.fen, {
      source: explorerSource,
      ratingBand: explorerRating,
    });
    if (destroyed || token !== explorerReqToken) return;

    const turnColor = getTurnFromFen(node.fen);
    const isOpponentTurn = turnColor !== currentCourse.color;
    const hasRealStats = data.total > 0;
    const moves = (data.moves || []).slice(0, 8);
    const childBySan = new Map((node.children || []).map((c) => [c.san, c]));

    let coveredWeight = 0;
    let totalWeight = 0;
    let gapCount = 0;
    for (const m of moves) {
      const rate = m.playRate || 0;
      totalWeight += rate;
      if (childBySan.has(m.san)) coveredWeight += rate;
      else if (hasRealStats && isOpponentTurn && rate >= 0.03) gapCount++;
    }
    const coveragePct = totalWeight > 0 ? Math.min(100, Math.round((coveredWeight / totalWeight) * 100)) : 0;
    const meterColor = coveragePct >= 80 ? 'var(--good)' : coveragePct >= 45 ? 'var(--warn)' : 'var(--bad)';

    const offlineNote = data.error === 'auth_required'
      ? 'Live Lichess Explorer requires sign-in/token · showing local book only'
      : data.error === 'rate_limited'
        ? 'Lichess Explorer rate-limited · try again shortly'
        : 'Offline mode · not in local opening book';

    const openingInfo = data.opening
      ? `<div style="font-size:11.5px;color:var(--cyan);font-weight:800;">${escapeHtml(data.opening.eco || '')} ${escapeHtml(data.opening.name || '')} · ${formatCompactCount(data.total)} games (${data.live ? 'Live' : 'Offline Book'})</div>`
      : `<div style="font-size:11.5px;color:var(--ink-faint);font-weight:700;">${hasRealStats ? `${formatCompactCount(data.total)} games · ${data.live ? 'Live Lichess Explorer' : 'Offline Book'}` : offlineNote}</div>`;

    const meterHtml = `
      <div class="or-cov-meter-box">
        <div class="or-cov-meter-top">
          <span style="color:${isOpponentTurn ? 'var(--ink)' : 'var(--accent)'};">
            ${isOpponentTurn ? 'Opponent Decision Point' : 'Your Turn to Move'}
          </span>
          <span style="color:${meterColor};">
            ${isOpponentTurn
              ? (hasRealStats
                ? `${coveragePct}% covered${gapCount > 0 ? ` · ${gapCount} ${gapCount === 1 ? 'gap' : 'gaps'}` : ' ✓'}`
                : `${node.children.length} ${node.children.length === 1 ? 'reply' : 'replies'} prepared`)
              : (node.children.length ? `Repertoire plays: ${node.children.map((c) => c.san).join(', ')}` : 'Leaf position')}
          </span>
        </div>
        ${isOpponentTurn && hasRealStats ? `
          <div class="or-cov-track" role="progressbar" aria-valuenow="${coveragePct}" aria-valuemin="0" aria-valuemax="100">
            <div class="or-cov-fill" style="width:${coveragePct}%;background:${meterColor};"></div>
          </div>
        ` : ''}
        ${openingInfo}
      </div>
    `;

    if (!moves.length) {
      const emptyDetail = !data.live
        ? 'No local book frequencies are stored at this depth. Live Lichess stats are unavailable right now.'
        : 'No human game data available at this depth.';
      gapFinderBodyEl.innerHTML = `${meterHtml}<div style="font-size:12px;color:var(--ink-faint);">${emptyDetail}</div>`;
      return;
    }

    const rowsHtml = moves.map((m) => {
      const childNode = childBySan.get(m.san);
      const pct = ((m.playRate || 0) * 100);
      const isGap = !childNode && hasRealStats && isOpponentTurn && (m.playRate || 0) >= 0.03;

      let statusHtml = '';
      if (childNode) {
        statusHtml = `<span class="or-gap-status-badge covered">✓ Covered</span>`;
      } else if (isGap) {
        statusHtml = `
          <span class="or-gap-status-badge gap"> Unprepared Gap</span>
          <button type="button" class="or-plug-btn" data-plug-san="${escapeHtml(m.san)}" data-plug-rate="${m.playRate || 0}">+ Plug Gap</button>
        `;
      } else if (isOpponentTurn) {
        statusHtml = `
          <span class="or-gap-status-badge muted">${hasRealStats ? 'Rare' : 'Sideline'}</span>
          <button type="button" class="or-plug-btn subtle" data-plug-san="${escapeHtml(m.san)}" data-plug-rate="${m.playRate || 0}">+ Add</button>
        `;
      } else {
        statusHtml = `<span class="or-gap-status-badge muted">Alternative</span>`;
      }

      return `
        <div class="or-gap-row ${childNode ? 'covered' : ''} ${isGap ? 'is-gap' : ''}" ${childNode ? `data-jump-node="${escapeHtml(childNode.id)}"` : ''}>
          <div class="or-gap-row-top">
            <button type="button" class="or-gap-san" ${childNode ? `data-jump-node="${escapeHtml(childNode.id)}"` : `data-preview-san="${escapeHtml(m.san)}"`}>${escapeHtml(m.san)}</button>
            <span class="or-gap-freq">${hasRealStats ? `${pct.toFixed(1)}% · ${formatCompactCount(m.total)}` : 'Legal move'}</span>
            ${statusHtml}
          </div>
          ${hasRealStats ? `
            <div class="or-gap-wdl" title="White ${m.whitePct}% · Draw ${m.drawPct}% · Black ${m.blackPct}%">
              <div class="or-gap-wdl-w" style="width:${m.whitePct}%;"></div>
              <div class="or-gap-wdl-d" style="width:${m.drawPct}%;"></div>
              <div class="or-gap-wdl-b" style="width:${m.blackPct}%;"></div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    gapFinderBodyEl.innerHTML = `${meterHtml}<div class="or-gap-list">${rowsHtml}</div>`;
  }

  function expandAncestorsOf(nodeId) {
    const path = pathById.get(nodeId) || [];
    for (const n of path) {
      collapsedBranchIds.delete(n.id);
    }
  }

  // Collapse a linear chain of single-child nodes into one clean horizontal move ribbon,
  // stopping at any branch fork (>1 child) or transposition node so forks are visually vivid.
  function collectLinearChain(startNode) {
    const chain = [startNode];
    let cur = startNode;
    while (cur.children && cur.children.length === 1 && !cur.transposesTo) {
      const next = cur.children[0];
      chain.push(next);
      cur = next;
      if (next.transposesTo) break;
    }
    return chain;
  }

  function buildSearchMatchSet() {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return null;
    const matchedNodeIds = new Set();

    function dfs(node) {
      const lineNames = (node.lineIds || []).map((id) => lineById.get(id)?.name || '').join(' ');
      const notesText = (node.notes || []).join(' ');
      const selfHit =
        (node.san || '').toLowerCase().includes(q) ||
        lineNames.toLowerCase().includes(q) ||
        notesText.toLowerCase().includes(q);

      let anyChildHit = false;
      for (const ch of node.children || []) {
        if (dfs(ch)) anyChildHit = true;
      }
      if (selfHit || anyChildHit) {
        matchedNodeIds.add(node.id);
        return true;
      }
      return false;
    }
    dfs(treeData.root);
    return matchedNodeIds;
  }

  function renderTreeBranch(startNode, matchSet) {
    if (matchSet && !matchSet.has(startNode.id)) return '';

    const chain = collectLinearChain(startNode);
    const tail = chain[chain.length - 1];
    const children = (tail.children || []).filter((c) => !matchSet || matchSet.has(c.id));
    const hasChildren = children.length > 0;
    const isCollapsed = collapsedBranchIds.has(tail.id);
    const hasSelectedInChain = chain.some((n) => n.id === selectedNodeId);
    const tailMastery = getNodeMasteryStatus(tail);

    const pillsHtml = chain.map((n) => {
      const st = getNodeMasteryStatus(n);
      const isSelected = n.id === selectedNodeId;
      const isUserMove = n.color === currentCourse.color;
      const moveNum = Math.ceil(n.ply / 2);
      const numText = n.ply % 2 === 1 ? `${moveNum}.` : `${moveNum}...`;
      return `
        <button type="button"
          class="or-move-node-pill ${isSelected ? 'selected' : ''} ${isUserMove ? 'user-move' : ''}"
          data-select-node="${escapeHtml(n.id)}"
          title="${escapeHtml(formatPlyLabel(n.ply, n.san))} · ${st.discovered}/${st.total} discovered, ${st.mastered} mastered">
          <span class="or-status-dot ${st.status}"></span>
          <span class="or-move-num">${numText}</span>
          <span>${escapeHtml(n.san)}</span>
          ${n.transposesTo ? '<span class="or-transpo-chip" title="Transposition detected">⇄</span>' : ''}
        </button>
      `;
    }).join('');

    // Show variation name clearly when chain belongs to a single leaf line
    let leafLabelHtml = '';
    if (tail.lineIds.length === 1) {
      const lineObj = lineById.get(tail.lineIds[0]);
      if (lineObj) {
        leafLabelHtml = `
          <div class="or-leaf-name">
            <span>▸ ${escapeHtml(lineObj.name)}</span>
            ${lineObj.tier ? `<span class="or-lines-pill" style="font-size:10px;text-transform:uppercase;">${escapeHtml(lineObj.tier)}</span>` : ''}
          </div>
        `;
      }
    }

    const childrenHtml = hasChildren && !isCollapsed
      ? `<div class="or-branch-children">${children.map((ch) => renderTreeBranch(ch, matchSet)).join('')}</div>`
      : '';

    return `
      <div class="or-branch-item">
        <div class="or-branch-card ${hasSelectedInChain ? 'has-selected' : ''}">
          <div class="or-branch-header">
            ${hasChildren ? `
              <button type="button" class="or-collapse-btn" data-toggle-collapse="${escapeHtml(tail.id)}" aria-label="${isCollapsed ? 'Expand branch' : 'Collapse branch'}">
                ${isCollapsed ? '▸' : '▾'}
              </button>
            ` : ''}
            <div class="or-ribbon-moves">${pillsHtml}</div>
            <div class="or-branch-meta">
              <span class="or-lines-pill" title="${tailMastery.mastered} mastered / ${tailMastery.discovered} discovered / ${tailMastery.total} total">
                ${tail.lineIds.length} ${tail.lineIds.length === 1 ? 'line' : 'lines'}${tailMastery.discovered > 0 ? ` · ${tailMastery.mastered}/${tailMastery.total} ✓` : ''}
              </span>
            </div>
          </div>
          ${leafLabelHtml}
        </div>
        ${childrenHtml}
      </div>
    `;
  }

  function renderVisualTree() {
    const matchSet = buildSearchMatchSet();
    const root = treeData.root;
    const rootMastery = getNodeMasteryStatus(root);
    const visibleTopChildren = (root.children || []).filter((c) => !matchSet || matchSet.has(c.id));

    if (matchSet && visibleTopChildren.length === 0) {
      treeCanvasEl.innerHTML = `
        <div style="text-align:center;padding:34px 16px;color:var(--ink-faint);font-size:13.5px;">
          No branches match "<strong>${escapeHtml(searchFilter)}</strong>". Try another move or variation keyword.
        </div>
      `;
      return;
    }

    treeCanvasEl.innerHTML = `
      <div class="or-tree-root-card ${selectedNodeId === 'root' ? 'selected' : ''}" data-select-node="root">
        <div style="display:flex;align-items:center;gap:8px;font-weight:900;font-size:13.5px;">
          <span class="or-status-dot ${rootMastery.status}"></span>
          <span>♟ Start Position — ${escapeHtml(currentCourse.title)}</span>
        </div>
        <span class="or-lines-pill">${root.lineIds.length} lines · ${rootMastery.mastered}/${rootMastery.total} mastered</span>
      </div>
      <div class="or-branch-children">
        ${visibleTopChildren.map((ch) => renderTreeBranch(ch, matchSet)).join('')}
      </div>
    `;
  }

  function renderScanReport() {
    if (!scanState.running && !scanState.results) {
      scanReportEl.classList.remove('visible');
      scanReportEl.innerHTML = '';
      return;
    }
    scanReportEl.classList.add('visible');

    if (scanState.running) {
      scanReportEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;font-weight:900;color:var(--bad);">
          <span> Scanning key opponent decision points against Lichess (${scanState.progress}/${scanState.total})...</span>
        </div>
      `;
      return;
    }

    const topGaps = scanState.results || [];
    if (!topGaps.length) {
      scanReportEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <span style="font-size:13px;font-weight:900;color:var(--good);">✓ Impressive! No major unprepared opponent replies (≥3%) found across ${scanState.total} scanned decision points (avg ${scanState.avgCoverage}% coverage).</span>
          <button type="button" id="or-close-scan" class="or-tbtn" style="padding:3px 8px;font-size:11px;">Dismiss</button>
        </div>
      `;
    } else {
      scanReportEl.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="font-size:13px;font-weight:900;color:var(--bad);">
             Top ${topGaps.length} Biggest Unprepared Opponent Replies (${scanState.total} key nodes · ${scanState.avgCoverage}% avg coverage)
          </div>
          <button type="button" id="or-close-scan" class="or-tbtn" style="padding:3px 8px;font-size:11px;">Dismiss</button>
        </div>
        ${topGaps.map((g, idx) => `
          <div class="or-scan-item">
            <div style="display:flex;flex-direction:column;gap:2px;">
              <div style="font-size:13px;font-weight:900;color:var(--ink);">
                #${idx + 1} <span style="font-family:var(--font-mono,monospace);color:var(--bad);">${escapeHtml(formatPlyLabel(g.parentNode.ply + 1, g.gapSan))}</span>
                <span style="font-size:11.5px;color:var(--warn);margin-left:6px;">${(g.playRate * 100).toFixed(1)}% play rate (${formatCompactCount(g.games)} games)</span>
              </div>
              <div style="font-size:11.5px;color:var(--ink-faint);font-family:var(--font-mono,monospace);">After: ${escapeHtml(g.contextMoves || 'Start')}</div>
            </div>
            <button type="button" class="or-plug-btn" data-scan-jump-node="${escapeHtml(g.parentNode.id)}" data-scan-plug-san="${escapeHtml(g.gapSan)}" data-scan-plug-rate="${g.playRate}">
              Jump &amp; Plug &rarr;
            </button>
          </div>
        `).join('')}
      `;
    }

    const closeBtn = scanReportEl.querySelector('#or-close-scan');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        scanState = { running: false, progress: 0, total: 0, results: null, avgCoverage: 0 };
        renderScanReport();
      });
    }
  }

  async function runAutoScanCourseGaps() {
    const token = ++scanReqToken;
    // Collect candidate opponent decision nodes (where opponent is to move and node has at least 1 child)
    const oppNodes = [];
    for (const node of nodeById.values()) {
      if (node.children && node.children.length > 0 && getTurnFromFen(node.fen) !== currentCourse.color) {
        oppNodes.push(node);
      }
    }
    // Prioritize shallow, high-traffic decision points (most lines passing through, earliest plies)
    oppNodes.sort((a, b) => {
      if (b.lineIds.length !== a.lineIds.length) return b.lineIds.length - a.lineIds.length;
      return a.ply - b.ply;
    });
    const targets = oppNodes.slice(0, 6);

    if (!targets.length) {
      showToast('No opponent decision points found to scan in this course.', 'info');
      return;
    }

    scanState = { running: true, progress: 0, total: targets.length, results: [], avgCoverage: 0 };
    autoscanBtn.disabled = true;
    renderScanReport();

    const foundGaps = [];
    let covSum = 0;

    for (let i = 0; i < targets.length; i++) {
      const node = targets[i];
      const data = await fetchOpeningExplorer(node.fen, {
        source: explorerSource,
        ratingBand: explorerRating,
      });
      if (destroyed || token !== scanReqToken) return;

      const childSans = new Set(node.children.map((c) => c.san));
      const moves = (data.moves || []).slice(0, 8);
      let coveredW = 0;
      let totalW = 0;
      const pathSans = getPathSans(node.id);
      const contextMoves = pathSans.map((s, idx) => (idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}.${s}` : s)).join(' ');

      if (data.total > 0) {
        for (const m of moves) {
          const rate = m.playRate || 0;
          totalW += rate;
          if (childSans.has(m.san)) {
            coveredW += rate;
          } else if (rate >= 0.03) {
            // Weight by playRate and slightly by reachability (earlier plies happen more often!)
            const reachWeight = rate * (1 / (1 + node.ply * 0.12));
            foundGaps.push({
              parentNode: node,
              gapSan: m.san,
              playRate: rate,
              games: m.total || 0,
              score: reachWeight,
              contextMoves,
            });
          }
        }
      }
      covSum += totalW > 0 ? Math.min(100, (coveredW / totalW) * 100) : 100;
      scanState.progress = i + 1;
      renderScanReport();
    }

    foundGaps.sort((a, b) => b.score - a.score);
    // Deduplicate same parent+san
    const uniqueTop = [];
    const seen = new Set();
    for (const item of foundGaps) {
      const k = `${item.parentNode.id}|${item.gapSan}`;
      if (seen.has(k)) continue;
      seen.add(k);
      uniqueTop.push(item);
      if (uniqueTop.length >= 5) break;
    }

    scanState = {
      running: false,
      progress: targets.length,
      total: targets.length,
      results: uniqueTop,
      avgCoverage: Math.round(covSum / targets.length),
    };
    autoscanBtn.disabled = false;
    renderScanReport();
  }

  function selectNode(nodeId, { scrollIntoView = false } = {}) {
    if (!nodeById.has(nodeId)) return;
    selectedNodeId = nodeId;
    previewState = null;
    plugState = null;
    plugReqToken++;
    expandAncestorsOf(nodeId);
    renderPlugDrawer();
    renderAllForSelection();

    if (scrollIntoView) {
      const pill = treeCanvasEl.querySelector(`[data-select-node="${CSS.escape(nodeId)}"]`);
      if (pill) pill.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function renderAllForSelection() {
    renderTopStats();
    renderBreadcrumbs();
    renderNodeNotes();
    renderVisualTree();
    syncBoardAndEval();
    renderGapFinder();
  }

  // Mount Interactive Chessboard
  board = new Chessboard(boardMountEl, {
    orientation: boardOrientation,
    interactive: true,
    showCoords: settings.coordinates !== false,
    theme: settings.boardTheme || 'default',
    pieceSet: settings.pieceSet || 'lichess',
    onMove: (a, b, c) => {
      const mvInput = typeof a === 'object' && a !== null
        ? a
        : { from: a, to: b, promotion: c || undefined };
      const pos = getActiveDisplayPosition();
      const g = new Chess(pos.fen);
      const played = g.move(mvInput);
      if (!played) {
        syncBoardAndEval();
        return false;
      }

      if (played.captured) Sound.capture();
      else Sound.move();

      // If in Plug Gap drawer, playing a move on the board fills in Your Reply SAN!
      if (plugState) {
        plugState.selectedReplySan = played.san;
        renderPlugDrawer();
        syncBoardAndEval();
        return true;
      }

      // If at a repertoire tree node (not already previewing), check if move matches a child branch
      const node = getSelectedNode();
      if (!previewState) {
        const matchingChild = (node.children || []).find((ch) => ch.san === played.san);
        if (matchingChild) {
          selectNode(matchingChild.id, { scrollIntoView: true });
          return true;
        }
      }

      // Otherwise preview the non-repertoire move cleanly
      previewState = {
        moves: [...(previewState?.moves || []), played.san],
        fen: g.fen(),
        lastMove: { from: played.from, to: played.to },
        checkSq: g.inCheck() ? idxToSq(g.findKing(g.turn)) : null,
      };
      syncBoardAndEval();
      return true;
    },
  });

  // Event Listeners
  courseSelectEl.addEventListener('change', () => {
    const targetSlug = courseSelectEl.value;
    if (targetSlug) navigate(`/tree/${targetSlug}`);
  });

  transpoStatEl.addEventListener('click', () => {
    if (!transpositionNodes.length) return;
    const target = transpositionNodes[transpoCursor % transpositionNodes.length];
    transpoCursor++;
    selectNode(target.id, { scrollIntoView: true });
  });

  flipBtn.addEventListener('click', () => {
    boardOrientation = boardOrientation === 'w' ? 'b' : 'w';
    board.setOrientation(boardOrientation);
    updateEvalBar(lastEval.evalCp, lastEval.mateIn);
  });

  copyFenBtn.addEventListener('click', () => {
    const { fen } = getActiveDisplayPosition();
    copyTextToClipboard(fen).then(() => {
      showToast('FEN copied to clipboard!', 'success');
    });
  });

  previewBackBtn.addEventListener('click', () => {
    previewState = null;
    syncBoardAndEval();
  });

  previewPlugBtn.addEventListener('click', () => {
    if (previewState && previewState.moves.length === 1) {
      startPlugGapFlow(previewState.moves[0], 0.05);
    }
  });

  crumbsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-jump-node]');
    if (btn) selectNode(btn.dataset.jumpNode, { scrollIntoView: true });
  });

  nodeNotesBodyEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-jump-node]');
    if (btn) selectNode(btn.dataset.jumpNode, { scrollIntoView: true });
  });

  gapSourceEl.addEventListener('change', () => {
    explorerSource = gapSourceEl.value;
    gapRatingEl.style.display = explorerSource === 'masters' ? 'none' : '';
    updateSettings({ explorerSource });
    renderGapFinder();
  });

  gapRatingEl.addEventListener('change', () => {
    explorerRating = gapRatingEl.value;
    updateSettings({ ratingBracket: explorerRating });
    renderGapFinder();
  });

  gapFinderBodyEl.addEventListener('click', (e) => {
    const plugBtn = e.target.closest('[data-plug-san]');
    if (plugBtn) {
      e.stopPropagation();
      startPlugGapFlow(plugBtn.dataset.plugSan, parseFloat(plugBtn.dataset.plugRate) || 0);
      return;
    }
    const prevBtn = e.target.closest('[data-preview-san]');
    if (prevBtn) {
      e.stopPropagation();
      const node = getSelectedNode();
      const g = new Chess(node.fen);
      const played = g.move(prevBtn.dataset.previewSan);
      if (played) {
        Sound.move();
        previewState = {
          moves: [played.san],
          fen: g.fen(),
          lastMove: { from: played.from, to: played.to },
          checkSq: g.inCheck() ? idxToSq(g.findKing(g.turn)) : null,
        };
        syncBoardAndEval();
      }
      return;
    }
    const jumpEl = e.target.closest('[data-jump-node]');
    if (jumpEl) {
      Sound.move();
      selectNode(jumpEl.dataset.jumpNode, { scrollIntoView: true });
    }
  });

  treeSearchEl.addEventListener('input', () => {
    searchFilter = treeSearchEl.value;
    renderVisualTree();
  });

  depthTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      depthFilter = btn.dataset.depth || 'all';
      depthTabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      const curPathSans = getPathSans(selectedNodeId);
      rebuildTreeIndex(curPathSans);
      renderAllForSelection();
    });
  });

  expandAllBtn.addEventListener('click', () => {
    collapsedBranchIds.clear();
    renderVisualTree();
  });

  collapseAllBtn.addEventListener('click', () => {
    collapsedBranchIds.clear();
    for (const node of nodeById.values()) {
      if (node.ply >= 2 && node.children && node.children.length > 0) {
        collapsedBranchIds.add(node.id);
      }
    }
    expandAncestorsOf(selectedNodeId);
    renderVisualTree();
  });

  autoscanBtn.addEventListener('click', () => {
    runAutoScanCourseGaps();
  });

  scanReportEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-scan-jump-node]');
    if (!btn) return;
    const parentId = btn.dataset.scanJumpNode;
    const gapSan = btn.dataset.scanPlugSan;
    const rate = parseFloat(btn.dataset.scanPlugRate) || 0;
    selectNode(parentId, { scrollIntoView: true });
    startPlugGapFlow(gapSan, rate);
  });

  treeCanvasEl.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('[data-toggle-collapse]');
    if (toggleBtn) {
      e.stopPropagation();
      const id = toggleBtn.dataset.toggleCollapse;
      if (collapsedBranchIds.has(id)) collapsedBranchIds.delete(id);
      else collapsedBranchIds.add(id);
      renderVisualTree();
      return;
    }
    const nodeBtn = e.target.closest('[data-select-node]');
    if (nodeBtn) {
      Sound.move();
      selectNode(nodeBtn.dataset.selectNode);
    }
  });

  function onKeyDown(e) {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target?.closest?.('.chessboard') || document.activeElement?.closest?.('.chessboard')) return;

    const cur = getSelectedNode();
    if (e.key === 'ArrowLeft') {
      const parent = parentById.get(cur.id);
      if (parent) {
        e.preventDefault();
        selectNode(parent.id, { scrollIntoView: true });
      }
    } else if (e.key === 'ArrowRight') {
      if (cur.children && cur.children.length) {
        e.preventDefault();
        Sound.move();
        selectNode(cur.children[0].id, { scrollIntoView: true });
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const parent = parentById.get(cur.id);
      if (parent && parent.children.length > 1) {
        const idx = parent.children.findIndex((c) => c.id === cur.id);
        const nextIdx = e.key === 'ArrowDown'
          ? (idx + 1) % parent.children.length
          : (idx - 1 + parent.children.length) % parent.children.length;
        e.preventDefault();
        Sound.move();
        selectNode(parent.children[nextIdx].id, { scrollIntoView: true });
      }
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      flipBtn.click();
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // Initial render
  renderAllForSelection();

  return function cleanup() {
    destroyed = true;
    evalReqToken++;
    explorerReqToken++;
    plugReqToken++;
    scanReqToken++;
    clearTimeout(evalDebounceTimer);
    window.removeEventListener('keydown', onKeyDown);
    if (board) {
      try { board.destroy(); } catch { /* ignore */ }
      board = null;
    }
  };
}
