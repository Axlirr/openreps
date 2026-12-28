/**
 * OpenReps Player Command Hub (Home View)
 * Features: Smart FSRS Command Strip, Live Position + Lichess Explorer Search,
 * 2-Column Interactive Course Catalog, Platform Highlights, Opening Chip Cloud, FAQ & Footer.
 */

import { Chess, START_FEN, parsePgnGames, idxToSq } from '../core/chess.js';
import {
  getState,
  getSettings,
  updateSettings,
  getActiveStreak,
  isStreakDoneToday,
  getCourseStats,
  getTotalDueCount,
  getLastActiveCourseId,
} from '../core/storage.js';
import { fetchOpeningExplorer } from '../core/lichess-api.js';
import { Sound } from '../core/sound.js';
import {
  BUILTIN_COURSES,
  getAllCourses,
  getCourseBySlug,
  searchCoursesByPosition,
} from '../data/courses.js';
import { OPENING_GUIDES } from '../data/guides.js';
import { Chessboard, renderMiniBoardHtml } from '../components/chessboard.js';
import { showToast } from '../components/modals.js';

const HUB_STYLE_ID = 'openreps-home-hub-styles';

function ensureHubStyles() {
  if (document.getElementById(HUB_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HUB_STYLE_ID;
  style.textContent = `
    .or-home {
      max-width: var(--container-max, 1260px);
      margin: 0 auto;
      padding: 26px 24px 64px;
      color: var(--fg, #f8fafc);
      font-family: var(--font-sans, 'Nunito', system-ui, -apple-system, sans-serif);
    }

    /* Hero */
    .or-home-hero {
      position: relative;
      padding: 28px 28px 26px;
      border-radius: 20px;
      background:
        radial-gradient(900px 320px at 12% -10%, rgba(124, 92, 255, 0.22), transparent 60%),
        radial-gradient(700px 260px at 88% 0%, rgba(16, 185, 129, 0.14), transparent 60%),
        var(--surface, #11151e);
      border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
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
      color: #c4b5fd;
      background: rgba(124, 58, 237, 0.16);
      border: 1px solid rgba(139, 92, 246, 0.32);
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
      color: #fafafa;
    }
    .or-home-subtitle {
      margin: 0;
      font-size: 0.98rem;
      color: var(--fg-muted, #a1a1aa);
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
      background: rgba(18, 18, 25, 0.85);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 14px;
      padding: 15px 16px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      transition: border-color 0.18s ease, transform 0.18s ease, background 0.18s ease;
    }
    .or-cmd-card:hover {
      border-color: rgba(139, 92, 246, 0.35);
      background: rgba(24, 24, 34, 0.92);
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
      color: #a1a1aa;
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
      color: #fafafa;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .or-cmd-sub {
      font-size: 12.5px;
      color: #a1a1aa;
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
      transition: all 0.16s ease;
    }
    .or-cmd-btn-primary {
      background: linear-gradient(135deg, #7c3aed, #6d28d9);
      color: #fff;
      box-shadow: 0 4px 14px rgba(124, 58, 237, 0.3);
    }
    .or-cmd-btn-primary:hover {
      background: linear-gradient(135deg, #8b5cf6, #7c3aed);
      transform: translateY(-1px);
    }
    .or-cmd-btn-emerald {
      background: rgba(16, 185, 129, 0.14);
      border-color: rgba(16, 185, 129, 0.34);
      color: #6ee7b7;
    }
    .or-cmd-btn-emerald:hover {
      background: rgba(16, 185, 129, 0.24);
      color: #ecfdf5;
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
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 800;
      color: #71717a;
    }
    .or-streak-dot.active {
      background: linear-gradient(135deg, rgba(245, 158, 11, 0.3), rgba(249, 115, 22, 0.35));
      border-color: rgba(251, 191, 36, 0.65);
      color: #fde68a;
    }
    .or-streak-dot.today {
      box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.55);
    }
    .or-streak-lbl {
      font-size: 10px;
      font-weight: 700;
      color: #71717a;
    }
    .or-progress-mini-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      color: #a1a1aa;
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
      background: rgba(6, 182, 212, 0.14);
      border: 1px solid rgba(6, 182, 212, 0.32);
      color: #67e8f9;
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 11.5px;
      font-weight: 600;
    }

    /* Filter, Search & Tool Strip */
    .or-controls-wrap {
      background: var(--surface, #11151e);
      border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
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
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 11px;
      padding: 3px;
      gap: 2px;
    }
    .or-side-tab {
      background: transparent;
      border: none;
      color: #a1a1aa;
      font-family: inherit;
      font-size: 13px;
      font-weight: 800;
      padding: 7px 12px;
      border-radius: 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    .or-side-tab:hover { color: #f4f4f5; }
    .or-side-tab.active {
      background: #7c3aed;
      color: #fff;
      box-shadow: 0 2px 8px rgba(124, 58, 237, 0.35);
    }
    .or-tab-count {
      font-size: 11px;
      opacity: 0.85;
      background: rgba(0, 0, 0, 0.22);
      padding: 1px 6px;
      border-radius: 999px;
      font-variant-numeric: tabular-nums;
    }
    .or-select, .or-input {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.1);
      color: #f4f4f5;
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 600;
      border-radius: 10px;
      padding: 8px 12px;
      outline: none;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .or-select option {
      background: #14141b;
      color: #f4f4f5;
    }
    .or-select:focus, .or-input:focus {
      border-color: #8b5cf6;
      background: rgba(139, 92, 246, 0.08);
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
      color: #71717a;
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
      border: 1px solid rgba(139, 92, 246, 0.35);
      background: rgba(124, 58, 237, 0.14);
      color: #ddd6fe;
      cursor: pointer;
      transition: all 0.16s ease;
    }
    .or-pos-toggle:hover {
      background: rgba(124, 58, 237, 0.26);
      color: #fff;
    }
    .or-pos-toggle.open {
      background: #7c3aed;
      border-color: #8b5cf6;
      color: #fff;
      box-shadow: 0 4px 14px rgba(124, 58, 237, 0.35);
    }
    .or-tools-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding-top: 10px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }
    .or-tools-label {
      font-size: 11.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: #71717a;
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
      color: #d4d4d8;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.09);
      transition: all 0.15s ease;
    }
    .or-tool-pill:hover {
      border-color: rgba(139, 92, 246, 0.45);
      background: rgba(124, 58, 237, 0.14);
      color: #fff;
      transform: translateY(-1px);
    }

    /* Expandable Position + Live Lichess Explorer Panel */
    .or-pos-panel {
      display: none;
      margin-bottom: 22px;
      background: var(--surface, #11151e);
      border: 1px solid var(--violet-border, rgba(124, 92, 255, 0.36));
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
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.1);
      color: #e4e4e7;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .or-btn-sm:hover {
      background: rgba(255, 255, 255, 0.12);
      border-color: rgba(255, 255, 255, 0.22);
    }
    .or-btn-sm.accent {
      background: rgba(124, 58, 237, 0.22);
      border-color: rgba(139, 92, 246, 0.45);
      color: #ddd6fe;
    }
    .or-btn-sm.accent:hover {
      background: rgba(124, 58, 237, 0.36);
      color: #fff;
    }
    .or-fen-row {
      display: flex;
      gap: 6px;
    }
    .or-fen-row .or-input {
      flex: 1;
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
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
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(255, 255, 255, 0.04);
      color: #d4d4d8;
      cursor: pointer;
    }
    .or-preset-chip:hover {
      border-color: #8b5cf6;
      color: #fff;
      background: rgba(124, 58, 237, 0.18);
    }
    .or-pos-right {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .or-pos-section {
      background: rgba(255, 255, 255, 0.025);
      border: 1px solid rgba(255, 255, 255, 0.08);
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
      color: #fafafa;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .or-moves-ribbon {
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 12px;
      color: #c4b5fd;
      background: rgba(124, 58, 237, 0.1);
      border: 1px solid rgba(139, 92, 246, 0.22);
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
      border: 1px solid rgba(139, 92, 246, 0.32);
      background: rgba(124, 58, 237, 0.12);
      color: #f4f4f5;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 800;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .or-next-move-pill:hover {
      background: #7c3aed;
      border-color: #a78bfa;
      transform: translateY(-1px);
    }
    .or-next-move-san {
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-weight: 700;
      color: #fff;
    }
    .or-next-move-meta {
      font-size: 11px;
      color: #c4b5fd;
      font-weight: 700;
    }
    .or-next-move-pill:hover .or-next-move-meta { color: #f5f3ff; }
    .or-match-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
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
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.28);
      color: #a7f3d0;
    }
    .or-match-chip:hover {
      background: rgba(16, 185, 129, 0.24);
      color: #fff;
    }

    /* Lichess Explorer Rows */
    .or-exp-eco {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 800;
      color: #67e8f9;
      background: rgba(6, 182, 212, 0.12);
      border: 1px solid rgba(6, 182, 212, 0.25);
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
      border: 1px solid rgba(255, 255, 255, 0.06);
      background: rgba(255, 255, 255, 0.025);
      cursor: pointer;
      text-align: left;
      font-family: inherit;
      color: inherit;
      transition: all 0.14s ease;
    }
    .or-exp-row:hover {
      border-color: rgba(139, 92, 246, 0.45);
      background: rgba(124, 58, 237, 0.12);
    }
    .or-exp-san {
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 13.5px;
      font-weight: 700;
      color: #fff;
    }
    .or-exp-freq {
      font-size: 11.5px;
      color: #a1a1aa;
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
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    .or-wdl-w {
      background: #e4e4e7;
      color: #18181b;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      white-space: nowrap;
    }
    .or-wdl-d {
      background: #71717a;
      color: #fafafa;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      white-space: nowrap;
    }
    .or-wdl-b {
      background: #27272a;
      color: #e4e4e7;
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
      color: #fafafa;
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .or-count-pill {
      font-size: 12px;
      font-weight: 800;
      padding: 2px 9px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      color: #a1a1aa;
      border: 1px solid rgba(255, 255, 255, 0.08);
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
      background: var(--surface, #11151e);
      border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
      border-radius: 16px;
      padding: 16px;
      display: flex;
      gap: 16px;
      align-items: stretch;
      transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
    }
    .or-course-card:hover {
      border-color: var(--violet-border, rgba(124, 92, 255, 0.42));
      transform: translateY(-2px);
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
      color: #fafafa;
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
      background: rgba(244, 244, 245, 0.14);
      border: 1px solid rgba(244, 244, 245, 0.28);
      color: #fafafa;
    }
    .or-pill-black {
      background: rgba(39, 39, 42, 0.85);
      border: 1px solid rgba(161, 161, 170, 0.3);
      color: #d4d4d8;
    }
    .or-pill-badge-gm {
      background: rgba(139, 92, 246, 0.16);
      border: 1px solid rgba(139, 92, 246, 0.35);
      color: #c4b5fd;
    }
    .or-pill-badge-solid {
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.34);
      color: #6ee7b7;
    }
    .or-pill-badge-gambit {
      background: rgba(244, 63, 94, 0.16);
      border: 1px solid rgba(244, 63, 94, 0.35);
      color: #fda4af;
    }
    .or-pill-badge-tactical {
      background: rgba(245, 158, 11, 0.16);
      border: 1px solid rgba(245, 158, 11, 0.35);
      color: #fcd34d;
    }
    .or-pill-badge-custom {
      background: rgba(6, 182, 212, 0.16);
      border: 1px solid rgba(6, 182, 212, 0.35);
      color: #67e8f9;
    }
    .or-pill-due {
      background: rgba(245, 158, 11, 0.18);
      border: 1px solid rgba(245, 158, 11, 0.45);
      color: #fde68a;
    }
    .or-course-desc {
      margin: 0;
      font-size: 13px;
      color: #a1a1aa;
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
      color: #a1a1aa;
    }
    /* 3-Segment Mastery Bar */
    .or-mastery-track {
      width: 100%;
      height: 7px;
      border-radius: 999px;
      background: #1d1d26;
      overflow: hidden;
      display: flex;
      border: 1px solid rgba(255, 255, 255, 0.05);
    }
    .or-mastery-seg-mastered {
      background: linear-gradient(90deg, #10b981, #34d399);
      height: 100%;
      transition: width 0.25s ease;
    }
    .or-mastery-seg-discovered {
      background: linear-gradient(90deg, #7c3aed, #a78bfa);
      height: 100%;
      transition: width 0.25s ease;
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
      background: #7c3aed;
      color: #fff;
      transition: all 0.15s ease;
    }
    .or-act-primary:hover {
      background: #8b5cf6;
      transform: translateY(-1px);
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
      color: #d4d4d8;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.09);
      transition: all 0.15s ease;
    }
    .or-act-soft:hover {
      background: rgba(255, 255, 255, 0.11);
      border-color: rgba(255, 255, 255, 0.2);
      color: #fff;
    }

    /* Empty State */
    .or-empty-state {
      grid-column: 1 / -1;
      text-align: center;
      padding: 40px 24px;
      border-radius: 16px;
      background: var(--bg-surface, #111116);
      border: 1px dashed rgba(255, 255, 255, 0.14);
      color: #a1a1aa;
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
      background: var(--bg-surface, #111116);
      border: 1px solid rgba(255, 255, 255, 0.08);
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
      color: #fafafa;
    }
    .or-why-card p {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
      color: #a1a1aa;
    }

    /* Opening Chip Cloud */
    .or-chip-cloud {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      background: var(--bg-surface, #111116);
      border: 1px solid rgba(255, 255, 255, 0.08);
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
      color: #e4e4e7;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.09);
      transition: all 0.14s ease;
    }
    .or-opening-chip:hover {
      border-color: rgba(139, 92, 246, 0.5);
      background: rgba(124, 58, 237, 0.16);
      color: #fff;
      transform: translateY(-1px);
    }
    .or-side-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      display: inline-block;
      flex-shrink: 0;
    }
    .or-side-dot.w { background: #fafafa; border: 1px solid #71717a; }
    .or-side-dot.b { background: #27272a; border: 1px solid #a1a1aa; }
    .or-chip-eco {
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 10.5px;
      color: #a1a1aa;
    }

    /* FAQ Accordion */
    .or-faq-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 36px;
    }
    .or-faq-item {
      background: var(--bg-surface, #111116);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 13px;
      overflow: hidden;
      transition: border-color 0.15s ease;
    }
    .or-faq-item.open {
      border-color: rgba(139, 92, 246, 0.4);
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
      color: #fafafa;
      font-family: inherit;
      font-size: 14.5px;
      font-weight: 800;
      text-align: left;
      cursor: pointer;
    }
    .or-faq-btn:hover { background: rgba(255, 255, 255, 0.025); }
    .or-faq-chev {
      transition: transform 0.2s ease;
      color: #a1a1aa;
      flex-shrink: 0;
    }
    .or-faq-item.open .or-faq-chev {
      transform: rotate(180deg);
      color: #c4b5fd;
    }
    .or-faq-body {
      display: none;
      padding: 0 18px 15px;
      font-size: 13.5px;
      line-height: 1.62;
      color: #a1a1aa;
    }
    .or-faq-item.open .or-faq-body { display: block; }

    /* Footer */
    .or-footer {
      border-top: 1px solid rgba(255, 255, 255, 0.08);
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
      background: linear-gradient(135deg, #7c3aed, #10b981);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 18px;
      color: #fff;
      font-weight: 900;
    }
    .or-footer-nav {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }
    .or-footer-nav a {
      color: #a1a1aa;
      text-decoration: none;
      font-size: 13px;
      font-weight: 700;
    }
    .or-footer-nav a:hover { color: #fff; }
    .or-footer-bottom {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 12px;
      color: #71717a;
    }
    .or-kbd {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.14);
      font-family: var(--font-mono, 'JetBrains Mono', monospace);
      font-size: 11px;
      color: #d4d4d8;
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

export function renderHome(containerEl) {
  ensureHubStyles();

  let destroyed = false;
  let explorerReqToken = 0;

  // View state
  let sideFilter = 'all'; // 'all' | 'w' | 'b' | 'custom'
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

  const reviewHref = totalDiscovered === 0 ? '#/opening/italian-game' : '#/review';
  const reviewSub = dueCount > 0
    ? `${dueCount} ${dueCount === 1 ? 'line' : 'lines'} scheduled by FSRS-5`
    : (totalDiscovered === 0 ? 'Start Italian Game to build your deck' : 'All discovered lines caught up!');

  containerEl.innerHTML = `
    <div class="or-home">
      <!-- HERO & SMART TRAINING COMMAND STRIP -->
      <section class="or-home-hero" aria-label="Player Command Hub">
        <div class="or-home-hero-top">
          <div>
            <div class="or-home-eyebrow">
              <span>♟</span>
              <span>OpenReps Command Hub</span>
            </div>
            <h1 class="or-home-title">Master Chess Openings by Playing Them</h1>
            <p class="or-home-subtitle">100% Free &amp; Open Source · FSRS-5 Spaced Repetition · Live Lichess Gap Finder · Zero Paywalls</p>
          </div>
        </div>

        <div class="or-cmd-strip">
          <!-- Card 1: Due FSRS Reviews -->
          <div class="or-cmd-card">
            <div>
              <div class="or-cmd-card-head">
                <span>Due FSRS Reviews</span>
                <span style="color:${dueCount > 0 ? '#fbbf24' : '#34d399'};">${dueCount > 0 ? '● Ready' : '✓ Clear'}</span>
              </div>
              <div class="or-cmd-value-row" style="margin-top:8px;">
                <span class="or-cmd-big">${dueCount}</span>
                <span class="or-cmd-sub">${escapeHtml(reviewSub)}</span>
              </div>
            </div>
            <a class="or-cmd-btn or-cmd-btn-primary" href="${reviewHref}">Review Due &rarr;</a>
          </div>

          <!-- Card 2: Daily Streak -->
          <div class="or-cmd-card">
            <div>
              <div class="or-cmd-card-head">
                <span>Daily Streak</span>
                <span style="color:${streakToday ? '#34d399' : '#fbbf24'};">${streakToday ? 'Done today' : 'Keep it alive'}</span>
              </div>
              <div class="or-cmd-value-row" style="margin-top:8px;">
                <span class="or-cmd-big">🔥 ${streakCount}</span>
                <span class="or-cmd-sub">${streakCount === 1 ? 'day' : 'days'} · Best ${state.streak?.best || 0}</span>
              </div>
            </div>
            <div class="or-streak-dots" aria-label="7-day training activity">
              ${streakDays.map((d) => `
                <div class="or-streak-day" title="${escapeHtml(d.key)}: ${d.count} reps">
                  <span class="or-streak-dot ${d.count > 0 ? 'active' : ''} ${d.isToday ? 'today' : ''}">${d.count > 0 ? '✓' : ''}</span>
                  <span class="or-streak-lbl">${d.label}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <!-- Card 3: Repertoire Progress -->
          <div class="or-cmd-card">
            <div>
              <div class="or-cmd-card-head">
                <span>Repertoire Progress</span>
                <span class="or-elo-pill">Arena ${avgArenaElo}</span>
              </div>
              <div class="or-cmd-value-row" style="margin-top:8px;">
                <span class="or-cmd-big">${totalDiscovered}<span style="font-size:1rem;color:#71717a;font-weight:700;">/${totalLines}</span></span>
                <span class="or-cmd-sub">${totalMastered} mastered</span>
              </div>
            </div>
            <div>
              <div class="or-mastery-track" style="margin-bottom:6px;">
                <div class="or-mastery-seg-mastered" style="width:${totalLines ? (totalMastered / totalLines) * 100 : 0}%;"></div>
                <div class="or-mastery-seg-discovered" style="width:${totalLines ? (Math.max(0, totalDiscovered - totalMastered) / totalLines) * 100 : 0}%;"></div>
              </div>
              <div class="or-progress-mini-meta">
                <span>${totalLines ? Math.round((totalDiscovered / totalLines) * 100) : 0}% discovered</span>
                <a href="#/leaderboards" style="color:#c4b5fd;text-decoration:none;">Insights &rarr;</a>
              </div>
            </div>
          </div>

          <!-- Card 4: Quick Resume -->
          <div class="or-cmd-card">
            <div>
              <div class="or-cmd-card-head">
                <span>Quick Resume</span>
                <span class="or-pill ${lastCourse?.color === 'w' ? 'or-pill-white' : 'or-pill-black'}">${lastCourse?.color === 'w' ? 'White' : 'Black'}</span>
              </div>
              <div class="or-cmd-value-row" style="margin-top:8px;">
                <span style="font-size:1.05rem;font-weight:900;color:#fafafa;line-height:1.25;">${escapeHtml(lastCourse?.title || 'The Italian Game')}</span>
              </div>
              <div class="or-cmd-sub" style="margin-top:3px;">
                ${lastCourseStats ? `${lastCourseStats.discovered}/${lastCourseStats.total} discovered · ${lastCourseStats.mastered} mastered` : 'Ready to train'}
              </div>
            </div>
            <a class="or-cmd-btn or-cmd-btn-emerald" href="#/opening/${escapeHtml(lastCourse?.slug || 'italian-game')}">
              Continue ${escapeHtml(lastCourse?.title || 'Italian Game')} &rarr;
            </a>
          </div>
        </div>
      </section>

      <!-- FILTER, SEARCH & POSITION EXPLORER BAR -->
      <section class="or-controls-wrap" aria-label="Course filters and tools">
        <div class="or-controls-row">
          <div class="or-side-tabs" role="tablist" aria-label="Filter courses by side">
            <button type="button" class="or-side-tab active" data-side="all" role="tab" aria-selected="true">
              All <span class="or-tab-count">${allCourses.length}</span>
            </button>
            <button type="button" class="or-side-tab" data-side="w" role="tab" aria-selected="false">
              White <span class="or-tab-count">${whiteCount}</span>
            </button>
            <button type="button" class="or-side-tab" data-side="b" role="tab" aria-selected="false">
              Black <span class="or-tab-count">${blackCount}</span>
            </button>
            <button type="button" class="or-side-tab" data-side="custom" role="tab" aria-selected="false">
              My Custom <span class="or-tab-count">${customCount}</span>
            </button>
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
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input id="or-course-search" type="search" class="or-input" placeholder="Search openings, variations, plans..." aria-label="Search openings, variations, plans" />
          </div>

          <button type="button" id="or-pos-toggle-btn" class="or-pos-toggle" aria-expanded="false" aria-controls="or-pos-explorer-panel">
            <span>♟</span>
            <span>Search by Position</span>
            <span id="or-pos-badge" class="or-tab-count" style="display:none;">0</span>
          </button>
        </div>

        <div class="or-tools-row">
          <span class="or-tools-label">Quick Tools</span>
          <a class="or-tool-pill" href="#/tree"><span>🌳</span> Tree &amp; Gap Finder</a>
          <a class="or-tool-pill" href="#/analysis"><span>⚡</span> Analysis &amp; Explorer</a>
          <a class="or-tool-pill" href="#/opening-review"><span>🔎</span> Opening Review</a>
          <a class="or-tool-pill" href="#/endgames"><span>♔</span> Endgame Lab</a>
          <a class="or-tool-pill" href="#/course-creator/new"><span>✨</span> Course Studio</a>
        </div>
      </section>

      <!-- EXPANDABLE SEARCH BY POSITION + LIVE LICHESS EXPLORER PANEL -->
      <section id="or-pos-explorer-panel" class="or-pos-panel" aria-label="Search by Position and Live Lichess Explorer">
        <div class="or-pos-grid">
          <div class="or-pos-board-col">
            <div id="or-pos-board-mount" class="or-pos-board-shell"></div>
            <div class="or-pos-actions">
              <button type="button" id="or-pos-flip" class="or-btn-sm">⇅ Flip</button>
              <button type="button" id="or-pos-back" class="or-btn-sm">← Back</button>
              <button type="button" id="or-pos-reset" class="or-btn-sm">↺ Reset</button>
              <label style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#d4d4d8;cursor:pointer;">
                <input id="or-pos-filter-toggle" type="checkbox" checked />
                Filter catalog
              </label>
            </div>
            <div class="or-fen-row">
              <input id="or-pos-fen-input" type="text" class="or-input" placeholder="Paste FEN or PGN moves..." aria-label="Paste FEN or PGN" />
              <button type="button" id="or-pos-fen-load" class="or-btn-sm accent">Load</button>
            </div>
            <div class="or-pos-presets">
              <span style="font-size:11px;font-weight:800;color:#71717a;text-transform:uppercase;">Try:</span>
              ${POSITION_PRESETS.map((p, idx) => `
                <button type="button" class="or-preset-chip" data-preset="${idx}">${escapeHtml(p.label)}</button>
              `).join('')}
            </div>
          </div>

          <div class="or-pos-right">
            <div class="or-moves-ribbon">
              <span id="or-pos-moves-text">Starting position (play a move on the board)</span>
              <a id="or-pos-open-analysis" href="#/analysis" style="color:#67e8f9;font-size:11.5px;font-weight:800;text-decoration:none;white-space:nowrap;">Open in Analysis &rarr;</a>
            </div>

            <!-- Section 1: Matching OpenReps Courses & Next Moves -->
            <div class="or-pos-section">
              <div class="or-pos-section-head">
                <div class="or-pos-section-title">
                  <span>📚</span>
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
                  <span>🌐</span>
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

      <!-- COURSE CATALOG SECTION -->
      <section aria-label="Opening Course Catalog">
        <div class="or-section-head">
          <h2 class="or-section-title">
            <span>Opening Repertoire Catalog</span>
            <span id="or-catalog-count" class="or-count-pill">${allCourses.length} courses</span>
          </h2>
          <div id="or-active-pos-pill" style="display:none;align-items:center;gap:8px;font-size:12.5px;font-weight:800;color:#c4b5fd;">
            <span>Filtered by board position</span>
            <button type="button" id="or-clear-pos-filter" class="or-btn-sm">Clear position</button>
          </div>
        </div>
        <div id="or-course-grid" class="or-course-grid"></div>
      </section>

      <!-- WHY OPENREPS HIGHLIGHTS -->
      <section aria-label="Why OpenReps">
        <div class="or-section-head">
          <h2 class="or-section-title">Why Players Switch to OpenReps</h2>
          <span class="or-count-pill">Uniting the best of ChessReps, Chessbook &amp; Chessable — Free</span>
        </div>
        <div class="or-why-grid">
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(124,58,237,0.18);color:#c4b5fd;">🧠</div>
            <h3>FSRS-5 Spaced Repetition</h3>
            <p>Scientific 19-parameter memory scheduling adapts to your exact recall speed and error rate — locking lines into long-term memory with zero daily limits.</p>
          </article>
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(244,63,94,0.16);color:#fda4af;">🌳</div>
            <h3>Live Coverage Gap Finder</h3>
            <p>Inspect your entire repertoire as an interactive transposition-aware tree, benchmark every branch against live Lichess human stats, and plug gaps in 1 click.</p>
          </article>
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(6,182,212,0.16);color:#67e8f9;">⚡</div>
            <h3>Live Explorer &amp; Engine Lab</h3>
            <p>Built-in local Multi-PV PeSTO engine, live evaluation bar, Lichess/Masters explorer, and automated Chess.com &amp; Lichess opening mistake detection.</p>
          </article>
          <article class="or-why-card">
            <div class="or-why-icon" style="background:rgba(16,185,129,0.16);color:#6ee7b7;">🏆</div>
            <h3>Model Games &amp; 100% Free</h3>
            <p>Annotated grandmaster model games, Endgame Arena, Time Trials, and custom PGN/Study studio — local-first, privacy-respecting, and MIT open source forever.</p>
          </article>
        </div>

        <!-- OPENING CHIP CLOUD -->
        <div class="or-section-head" style="margin-top:18px;">
          <h2 class="or-section-title">Opening Guides &amp; Model Games Directory</h2>
          <a href="#/openings" style="color:#c4b5fd;font-size:13px;font-weight:800;text-decoration:none;">Browse all guides &rarr;</a>
        </div>
        <div class="or-chip-cloud">
          ${BUILTIN_COURSES.map((c) => {
            const eco = OPENING_GUIDES[c.id]?.eco || '';
            return `
              <a class="or-opening-chip" href="#/openings/${escapeHtml(c.slug)}">
                <span class="or-side-dot ${c.color === 'w' ? 'w' : 'b'}"></span>
                <span>${escapeHtml(c.title)}</span>
                ${eco ? `<span class="or-chip-eco">${escapeHtml(eco)}</span>` : ''}
              </a>
            `;
          }).join('')}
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

      <!-- CLEAN OPEN-SOURCE FOOTER -->
      <footer class="or-footer">
        <div class="or-footer-top">
          <div class="or-footer-brand">
            <div class="or-footer-logo">♞</div>
            <div>
              <div style="font-weight:900;font-size:1rem;color:#fafafa;">OpenReps</div>
              <div style="font-size:12px;color:#a1a1aa;">Free Open-Source Chess Opening Mastery</div>
            </div>
          </div>
          <nav class="or-footer-nav" aria-label="Footer navigation">
            <a href="#/">Courses</a>
            <a href="#/tree">Repertoire Tree</a>
            <a href="#/analysis">Analysis</a>
            <a href="#/opening-review">Opening Review</a>
            <a href="#/endgames">Endgame Lab</a>
            <a href="#/course-creator/new">Course Studio</a>
            <a href="#/openings">Guides</a>
            <a href="#/leaderboards">Insights</a>
          </nav>
        </div>
        <div class="or-footer-bottom">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span class="or-pill or-pill-badge-solid">MIT License</span>
            <span>Local-first storage · Zero paywalls · Powered by FSRS-5 &amp; Lichess Open API</span>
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
    catalogCountEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'course' : 'courses'}`;
    activePosPillEl.style.display = isFilteringByPos ? 'inline-flex' : 'none';

    if (!filtered.length) {
      if (sideFilter === 'custom' && customCount === 0) {
        gridEl.innerHTML = `
          <div class="or-empty-state">
            <div style="font-size:2rem;margin-bottom:8px;">✨</div>
            <h3 style="margin:0 0 6px;color:#fafafa;font-weight:900;">No custom courses yet</h3>
            <p style="margin:0 0 16px;font-size:13.5px;">Import a PGN or public Lichess Study, build lines from scratch, or plug a gap in the Repertoire Tree to create your first custom course.</p>
            <a class="or-act-primary" href="#/course-creator/new" style="display:inline-flex;padding:10px 18px;">Create Custom Course &rarr;</a>
          </div>
        `;
      } else {
        gridEl.innerHTML = `
          <div class="or-empty-state">
            <div style="font-size:2rem;margin-bottom:8px;">♟</div>
            <h3 style="margin:0 0 6px;color:#fafafa;font-weight:900;">No courses match those filters</h3>
            <p style="margin:0 0 16px;font-size:13.5px;">Try clearing your search query, style filter, or board position filter.</p>
            <button type="button" id="or-reset-all-filters" class="or-btn-sm accent">Reset Filters</button>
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
      const primaryLabel = st.discovered > 0
        ? `Continue (${st.discovered}/${st.total}) &rarr;`
        : 'Start Learning &rarr;';
      const badgeText = isCustom ? 'Custom' : (course.badge || 'Repertoire');

      return `
        <article class="or-course-card">
          <a class="or-mini-board-wrap" href="#/opening/${escapeHtml(course.slug)}" aria-label="Open ${escapeHtml(course.title)}">
            ${miniHtml}
          </a>
          <div class="or-course-body">
            <div>
              <div class="or-course-top">
                <h3 class="or-course-name">${escapeHtml(course.title)}</h3>
                <span class="or-pill ${course.color === 'w' ? 'or-pill-white' : 'or-pill-black'}">
                  <span class="or-side-dot ${course.color === 'w' ? 'w' : 'b'}"></span>
                  ${course.color === 'w' ? 'White' : 'Black'}
                </span>
                <span class="or-pill ${getBadgeClass(course, isCustom)}">${escapeHtml(badgeText)}</span>
                ${st.due > 0 ? `<span class="or-pill or-pill-due">🔔 ${st.due} due</span>` : ''}
              </div>
              <p class="or-course-desc" style="margin-top:6px;">${escapeHtml(course.description || 'Custom interactive opening repertoire.')}</p>
            </div>

            <div style="display:flex;flex-direction:column;gap:7px;">
              <div class="or-course-meta">
                <span>${st.total} lines${course.style ? ` · ${escapeHtml(course.style)}` : ''}</span>
                <span>
                  <span style="color:#c4b5fd;">${st.discovered}</span>/${st.total} discovered ·
                  <span style="color:#34d399;">${st.mastered}</span> mastered
                </span>
              </div>
              <div class="or-mastery-track" role="progressbar" aria-valuenow="${Math.round(masteredPct + discoveredOnlyPct)}" aria-valuemin="0" aria-valuemax="100" aria-label="Course mastery progress">
                <div class="or-mastery-seg-mastered" style="width:${masteredPct}%;"></div>
                <div class="or-mastery-seg-discovered" style="width:${discoveredOnlyPct}%;"></div>
              </div>
              <div class="or-course-actions">
                <a class="or-act-primary" href="#/opening/${escapeHtml(course.slug)}">${primaryLabel}</a>
                <a class="or-act-soft" href="#/tree/${escapeHtml(course.slug)}" title="Interactive Visual Repertoire Tree & Coverage Gap Finder">🌳 Tree &amp; Gaps</a>
                <a class="or-act-soft" href="#/openings/${escapeHtml(course.slug)}" title="Opening Guide, Traps & Grandmaster Model Games">📖 Guide &amp; Games</a>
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
      posNextMovesEl.innerHTML = `<span style="font-size:12.5px;color:#71717a;">No further OpenReps course continuations from this exact position. Explore Lichess stats below!</span>`;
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
    expContentEl.innerHTML = `<div style="font-size:12.5px;color:#71717a;padding:8px 0;">Querying Lichess Opening Explorer...</div>`;
    const data = await fetchOpeningExplorer(fen, { source: explorerSource, ratingBand: explorerRating });
    if (destroyed || token !== explorerReqToken) return;

    const openingBanner = data.opening
      ? `<div class="or-exp-eco"><span>${escapeHtml(data.opening.eco || '')}</span><span>${escapeHtml(data.opening.name || '')}</span><span style="opacity:0.65;font-weight:700;">· ${data.live ? 'Live' : 'Offline Book'}</span></div>`
      : `<div style="font-size:11.5px;color:#71717a;margin-bottom:8px;">${data.live ? 'Live Lichess Explorer' : 'Offline Book Fallback'} · ${formatCompactCount(data.total)} games</div>`;

    if (!data.moves || !data.moves.length) {
      expContentEl.innerHTML = `${openingBanner}<div style="font-size:12.5px;color:#71717a;">No database games found for this exact position.</div>`;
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
              <span class="or-exp-freq">${pct.toFixed(1)}% <span style="opacity:0.65;">(${formatCompactCount(m.total)})</span></span>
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

  // Initial catalog render
  renderCourseCatalog();

  return function cleanup() {
    destroyed = true;
    explorerReqToken++;
    if (posBoard) {
      try { posBoard.destroy(); } catch { /* ignore */ }
      posBoard = null;
    }
  };
}
