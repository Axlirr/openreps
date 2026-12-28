/**
 * OpenReps Personal Mastery Analytics (FSRS-5) & Community Leaderboards
 * Two crisp top tabs:
 * - Tab 1: Personal Mastery & FSRS Analytics (KPI cards, 28-Day Emerald Activity Heatmap,
 *          Course Mastery Matrix, & Data Portability Backup/Restore/Copy Summary)
 * - Tab 2: Leaderboards (Drill Mode / Time Trial, Weekly / Monthly / All Time,
 *          live-merged user rank, Gold/Silver/Bronze Podium, & Ranked Table)
 */

import { getAllCourses } from '../data/courses.js';
import { ENDGAMES } from '../data/endgames.js';
import { BENCHMARK_LEADERBOARD } from '../data/leaderboards.js';
import { getRetrievability } from '../core/fsrs.js';
import {
  getState,
  getCourseStats,
  getActiveStreak,
  getLastActiveCourseId,
  exportAllData,
  importAllData,
} from '../core/storage.js';
import { navigate } from '../core/router.js';
import { showToast } from '../components/modals.js';

const STYLE_ID = 'or-view-leaderboards-css';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .lb-page { max-width: 1160px; margin: 0 auto; padding: 20px 20px 64px; color: var(--text-primary, #f4f4f5); }
    .lb-top-tabs { display: inline-flex; gap: 6px; padding: 5px; background: #111114; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; margin-bottom: 20px; }
    .lb-top-tab { padding: 9px 18px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: #a1a1aa; font-family: inherit; font-size: 14px; font-weight: 800; cursor: pointer; transition: all 140ms ease; }
    .lb-top-tab:hover { color: #f4f4f5; }
    .lb-top-tab.active { background: rgba(139,92,246,0.22); border-color: rgba(167,139,250,0.5); color: #ede9fe; }

    .lb-card { background: var(--bg-surface, #18181b); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 18px; box-shadow: 0 10px 28px rgba(0,0,0,0.3); }
    .lb-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .lb-kpi { background: var(--bg-surface, #18181b); border: 1px solid rgba(255,255,255,0.08); border-radius: 13px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; }
    .lb-kpi-val { font-family: 'JetBrains Mono', monospace; font-size: 25px; font-weight: 900; line-height: 1.1; }
    .lb-kpi-lbl { font-size: 12px; font-weight: 700; color: #a1a1aa; }
    .lb-kpi-sub { font-size: 11.5px; color: #71717a; margin-top: 2px; }

    /* 28-Day Heatmap */
    .lb-heat-grid { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 6px; margin-top: 12px; }
    @media (max-width: 640px) { .lb-heat-grid { grid-template-columns: repeat(7, minmax(0, 1fr)); } }
    .lb-heat-cell { aspect-ratio: 1 / 1; border-radius: 6px; border: 1px solid rgba(255,255,255,0.06); display: flex; flex-direction: column; align-items: center; justify-content: center; font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 800; position: relative; transition: transform 120ms ease; }
    .lb-heat-cell:hover { transform: scale(1.08); z-index: 2; border-color: rgba(255,255,255,0.28); }
    .lb-heat-0 { background: #111114; color: #52525b; }
    .lb-heat-1 { background: rgba(16,185,129,0.22); color: #a7f3d0; border-color: rgba(16,185,129,0.35); }
    .lb-heat-2 { background: rgba(16,185,129,0.45); color: #ecfdf5; border-color: rgba(52,211,153,0.5); }
    .lb-heat-3 { background: rgba(16,185,129,0.72); color: #052e16; border-color: rgba(52,211,153,0.7); }
    .lb-heat-4 { background: #10b981; color: #022c22; border-color: #6ee7b7; box-shadow: 0 0 10px rgba(16,185,129,0.35); }

    /* Matrix Table */
    .lb-matrix { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    .lb-matrix th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #a1a1aa; padding: 9px 10px; border-bottom: 1px solid rgba(255,255,255,0.08); }
    .lb-matrix td { padding: 11px 10px; border-bottom: 1px solid rgba(255,255,255,0.05); vertical-align: middle; }
    .lb-matrix tr:hover td { background: rgba(255,255,255,0.025); }
    .lb-prog-track { width: 130px; height: 8px; border-radius: 999px; background: #27272a; overflow: hidden; position: relative; }
    .lb-prog-disc { position: absolute; left: 0; top: 0; bottom: 0; background: #8b5cf6; border-radius: 999px; }
    .lb-prog-mast { position: absolute; left: 0; top: 0; bottom: 0; background: #10b981; border-radius: 999px; }

    .lb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 13px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.1); background: #27272a; color: #f4f4f5; font-family: inherit; font-size: 13px; font-weight: 800; cursor: pointer; transition: all 140ms ease; }
    .lb-btn:hover { background: #3f3f46; }
    .lb-btn.primary { background: linear-gradient(135deg, #8b5cf6, #7c3aed); border-color: rgba(167,139,250,0.5); color: #fff; }
    .lb-btn.emerald { background: linear-gradient(135deg, #10b981, #059669); border-color: rgba(52,211,153,0.5); color: #fff; }
    .lb-btn.active { background: rgba(139,92,246,0.22); border-color: rgba(167,139,250,0.55); color: #ddd6fe; }
    .lb-btn.sm { padding: 5px 9px; font-size: 12px; }

    /* Leaderboard Podium */
    .lb-controls { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }
    .lb-podium { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; align-items: end; margin: 18px 0 24px; }
    @media (max-width: 680px) { .lb-podium { grid-template-columns: 1fr; } }
    .lb-pod-card { background: var(--bg-surface, #18181b); border-radius: 15px; padding: 18px 14px; text-align: center; border: 1px solid rgba(255,255,255,0.1); display: flex; flex-direction: column; align-items: center; gap: 6px; position: relative; }
    .lb-pod-1 { order: 2; padding: 24px 16px; background: linear-gradient(180deg, rgba(250,204,21,0.16), rgba(24,24,27,0.96)); border-color: rgba(250,204,21,0.55); box-shadow: 0 10px 30px rgba(250,204,21,0.12); }
    .lb-pod-2 { order: 1; background: linear-gradient(180deg, rgba(212,212,216,0.12), rgba(24,24,27,0.96)); border-color: rgba(212,212,216,0.4); }
    .lb-pod-3 { order: 3; background: linear-gradient(180deg, rgba(217,119,6,0.14), rgba(24,24,27,0.96)); border-color: rgba(217,119,6,0.45); }
    @media (max-width: 680px) { .lb-pod-1, .lb-pod-2, .lb-pod-3 { order: initial; } }
    .lb-pod-card.is-me { box-shadow: 0 0 0 2px #8b5cf6; }

    .lb-rank-table { width: 100%; border-collapse: collapse; }
    .lb-rank-table th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #a1a1aa; padding: 10px 12px; border-bottom: 1px solid rgba(255,255,255,0.08); }
    .lb-rank-table td { padding: 11px 12px; border-bottom: 1px solid rgba(255,255,255,0.05); font-size: 13.5px; }
    .lb-rank-row.is-me td { background: rgba(139,92,246,0.16); color: #fff; font-weight: 800; }
    .lb-you-pill { font-size: 10px; font-weight: 900; padding: 2px 6px; border-radius: 999px; background: #8b5cf6; color: #fff; margin-left: 6px; vertical-align: middle; }
    .lb-mono { font-family: 'JetBrains Mono', monospace; }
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

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function heatLevel(count) {
  if (!count) return 0;
  if (count <= 2) return 1;
  if (count <= 5) return 2;
  if (count <= 9) return 3;
  return 4;
}

export function renderLeaderboards(containerEl, route) {
  ensureStyles();

  const tabParam = route?.params?.get('tab');
  let activeTab = tabParam === 'leaderboards' ? 'leaderboards' : 'analytics';

  let showAllCourses = false;
  let lbMode = 'drill'; // 'drill' | 'time'
  let lbTimeframe = 'weekly'; // 'weekly' | 'monthly' | 'all'

  function computeAnalytics() {
    const state = getState();
    const allCourses = getAllCourses();
    const now = Date.now();

    let totalLines = 0;
    let totalDiscovered = 0;
    let totalMastered = 0;
    let totalDue = 0;
    const retentions = [];
    const arenaElos = [];

    const courseRows = allCourses.map((course) => {
      const stats = getCourseStats(course);
      const cp = state.courses[course.id];
      totalLines += stats.total;
      totalDiscovered += stats.discovered;
      totalMastered += stats.mastered;
      totalDue += stats.due;

      if (cp?.cards) {
        for (const card of Object.values(cp.cards)) {
          const r = getRetrievability(card, now);
          if (r > 0) retentions.push(r);
        }
      }
      if (cp && (cp.arenaGames > 0 || stats.discovered > 0)) {
        arenaElos.push(cp.arenaElo || 950);
      }

      return {
        course,
        stats,
        started: stats.discovered > 0 || (cp?.arenaGames || 0) > 0 || (cp?.drillBest || 0) > 0 || (cp?.timeBest || 0) > 0,
        drillBest: cp?.drillBest || 0,
        timeBest: cp?.timeBest || 0,
      };
    });

    const avgRetention = retentions.length
      ? Math.round((retentions.reduce((a, b) => a + b, 0) / retentions.length) * 100)
      : null;

    const avgArenaElo = arenaElos.length
      ? Math.round(arenaElos.reduce((a, b) => a + b, 0) / arenaElos.length)
      : 950;

    const solvedEndgames = ENDGAMES.filter((e) => state.endgames?.solved?.[e.id]).length;

    // 28-Day Heatmap data
    const days = [];
    let totalReps28 = 0;
    const history = state.streak?.history || {};
    for (let offset = 27; offset >= 0; offset--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - offset);
      const key = formatDateKey(dt);
      const count = history[key] || 0;
      totalReps28 += count;
      days.push({
        key,
        dayNum: dt.getDate(),
        shortLabel: dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        count,
        level: heatLevel(count),
      });
    }

    return {
      state,
      streak: getActiveStreak(),
      bestStreak: state.streak?.best || 0,
      totalLines,
      totalDiscovered,
      totalMastered,
      totalDue,
      avgRetention,
      avgArenaElo,
      endgameElo: state.endgames?.elo || 800,
      solvedEndgames,
      days,
      totalReps28,
      courseRows,
    };
  }

  function renderAnalyticsTab() {
    const a = computeAnalytics();
    const startedRows = a.courseRows.filter((r) => r.started).sort((x, y) => y.stats.discovered - x.stats.discovered);
    const matrixRows = showAllCourses
      ? [...a.courseRows].sort((x, y) => y.stats.discovered - x.stats.discovered)
      : (startedRows.length ? startedRows : a.courseRows.slice(0, 6));

    const retColor = a.avgRetention === null ? '#a1a1aa' : a.avgRetention >= 85 ? '#34d399' : a.avgRetention >= 70 ? '#fbbf24' : '#f87171';

    return `
      <!-- KPI Cards -->
      <div class="lb-kpi-grid">
        <div class="lb-kpi">
          <div class="lb-kpi-val" style="color:#fbbf24;">🔥 ${a.streak}d</div>
          <div class="lb-kpi-lbl">Active Streak</div>
          <div class="lb-kpi-sub">Best: ${a.bestStreak} ${a.bestStreak === 1 ? 'day' : 'days'}</div>
        </div>
        <div class="lb-kpi">
          <div class="lb-kpi-val" style="color:#c4b5fd;">${a.totalDiscovered}<span style="font-size:15px;color:#71717a;">/${a.totalLines}</span></div>
          <div class="lb-kpi-lbl">Lines Discovered</div>
          <div class="lb-kpi-sub" style="color:#6ee7b7;">${a.totalMastered} FSRS Mastered</div>
        </div>
        <div class="lb-kpi">
          <div class="lb-kpi-val" style="color:${a.totalDue > 0 ? '#f472b6' : '#34d399'};">${a.totalDue}</div>
          <div class="lb-kpi-lbl">Due FSRS Reviews</div>
          <div class="lb-kpi-sub">
            ${a.totalDue > 0 ? `<a href="#/review" style="color:#c4b5fd;font-weight:800;text-decoration:none;">Review Due Now →</a>` : 'All caught up!'}
          </div>
        </div>
        <div class="lb-kpi">
          <div class="lb-kpi-val" style="color:${retColor};">${a.avgRetention !== null ? `${a.avgRetention}%` : '—'}</div>
          <div class="lb-kpi-lbl">Avg FSRS Retention</div>
          <div class="lb-kpi-sub">Target: 90% recall</div>
        </div>
        <div class="lb-kpi">
          <div class="lb-kpi-val" style="color:#38bdf8;">${a.avgArenaElo}</div>
          <div class="lb-kpi-lbl">Avg Arena Elo</div>
          <div class="lb-kpi-sub">Opening sparring rating</div>
        </div>
        <div class="lb-kpi">
          <div class="lb-kpi-val" style="color:#34d399;">${a.endgameElo}</div>
          <div class="lb-kpi-lbl">Endgame Elo</div>
          <div class="lb-kpi-sub">${a.solvedEndgames} / ${ENDGAMES.length} solved</div>
        </div>
      </div>

      <!-- 28-Day Activity Heatmap -->
      <div class="lb-card" style="margin-bottom:20px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div>
            <h2 style="margin:0;font-size:17px;font-weight:900;">🟩 28-Day Training Activity Heatmap</h2>
            <div style="font-size:12.5px;color:#a1a1aa;margin-top:2px;">${a.totalReps28} completed reps over the last 4 weeks</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#a1a1aa;">
            <span>Less</span>
            <span style="width:13px;height:13px;border-radius:3px;display:inline-block;" class="lb-heat-0"></span>
            <span style="width:13px;height:13px;border-radius:3px;display:inline-block;" class="lb-heat-1"></span>
            <span style="width:13px;height:13px;border-radius:3px;display:inline-block;" class="lb-heat-2"></span>
            <span style="width:13px;height:13px;border-radius:3px;display:inline-block;" class="lb-heat-3"></span>
            <span style="width:13px;height:13px;border-radius:3px;display:inline-block;" class="lb-heat-4"></span>
            <span>More</span>
          </div>
        </div>
        <div class="lb-heat-grid">
          ${a.days
            .map(
              (d) => `
            <div class="lb-heat-cell lb-heat-${d.level}" title="${escapeHtml(d.shortLabel)} (${d.key}): ${d.count} ${d.count === 1 ? 'rep' : 'reps'}">
              <span>${d.dayNum}</span>
              ${d.count > 0 ? `<span style="font-size:9px;opacity:0.85;">${d.count}</span>` : ''}
            </div>
          `
            )
            .join('')}
        </div>
      </div>

      <!-- Course Mastery Matrix -->
      <div class="lb-card" style="margin-bottom:20px;overflow-x:auto;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div>
            <h2 style="margin:0;font-size:17px;font-weight:900;">🎯 Course Mastery Matrix</h2>
            <div style="font-size:12.5px;color:#a1a1aa;margin-top:2px;">
              ${startedRows.length ? `Showing ${showAllCourses ? a.courseRows.length : startedRows.length} courses (${startedRows.length} started)` : 'Start any course below to build your FSRS memory profile'}
            </div>
          </div>
          <button class="lb-btn sm" id="lb-toggle-all-courses">
            ${showAllCourses ? 'Show Started Only' : `Show All Courses (${a.courseRows.length})`}
          </button>
        </div>

        <table class="lb-matrix">
          <thead>
            <tr>
              <th>Course</th>
              <th>Discovered / Mastered</th>
              <th>Due</th>
              <th>Arena Elo</th>
              <th>🔥 Drill</th>
              <th>⏱️ Time</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${matrixRows
              .map(({ course, stats, drillBest, timeBest }) => {
                const discPct = stats.total > 0 ? Math.round((stats.discovered / stats.total) * 100) : 0;
                const mastPct = stats.total > 0 ? Math.round((stats.mastered / stats.total) * 100) : 0;
                return `
                  <tr>
                    <td>
                      <div style="font-weight:800;color:#f4f4f5;">${course.color === 'w' ? '⬜' : '⬛'} ${escapeHtml(course.title)}</div>
                      <div style="font-size:11px;color:#71717a;">${escapeHtml(course.style || '')}</div>
                    </td>
                    <td>
                      <div style="display:flex;align-items:center;gap:9px;">
                        <div class="lb-prog-track" title="Discovered: ${stats.discovered}/${stats.total} · Mastered: ${stats.mastered}">
                          <div class="lb-prog-disc" style="width:${discPct}%;"></div>
                          <div class="lb-prog-mast" style="width:${mastPct}%;"></div>
                        </div>
                        <span class="lb-mono" style="font-size:11.5px;color:#d4d4d8;">${stats.discovered}/${stats.total} <span style="color:#34d399;">(${stats.mastered}★)</span></span>
                      </div>
                    </td>
                    <td>
                      <span class="lb-mono" style="font-weight:800;color:${stats.due > 0 ? '#f472b6' : '#71717a'};">${stats.due}</span>
                    </td>
                    <td class="lb-mono" style="color:#7dd3fc;font-weight:700;">${stats.arenaElo}</td>
                    <td class="lb-mono" style="color:#fbbf24;font-weight:700;">${drillBest || '—'}</td>
                    <td class="lb-mono" style="color:#c4b5fd;font-weight:700;">${timeBest || '—'}</td>
                    <td style="text-align:right;white-space:nowrap;">
                      <button class="lb-btn emerald sm" data-m-train="${escapeHtml(course.slug)}">Train</button>
                      <button class="lb-btn sm" data-m-tree="${escapeHtml(course.slug)}">Tree</button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>

      <!-- Data Portability Bar -->
      <div class="lb-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-size:15px;font-weight:900;">💾 Local-First Data Portability</div>
          <div style="font-size:12.5px;color:#a1a1aa;">Your FSRS cards, custom courses, Elo ratings, and streaks live privately in your browser.</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="lb-btn primary sm" id="lb-dl-backup">⬇ Download JSON Backup</button>
          <label class="lb-btn sm" style="cursor:pointer;">
            ⬆ Restore Backup
            <input type="file" id="lb-restore-file" accept=".json" style="display:none;" />
          </label>
          <button class="lb-btn sm" id="lb-copy-stats">📋 Copy Stats Summary</button>
        </div>
      </div>
    `;
  }

  function renderLeaderboardTab() {
    const state = getState();
    const profile = state.profile || {};
    const myScore = lbMode === 'drill' ? (state.leaderboard?.drillBest || 0) : (state.leaderboard?.timeBest || 0);
    const myCourse =
      lbMode === 'drill'
        ? (state.leaderboard?.drillBestCourse || 'No Drill runs yet')
        : (state.leaderboard?.timeBestCourse || 'No Time Trial runs yet');

    const baseRows = (BENCHMARK_LEADERBOARD[lbMode]?.[lbTimeframe] || []).map((r) => ({ ...r, isMe: false }));
    const meEntry = {
      name: profile.name || 'Guest Player',
      badge: profile.avatar || '⚔️',
      score: myScore,
      course: myCourse,
      isMe: true,
    };

    const merged = [...baseRows, meEntry].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.isMe ? -1 : b.isMe ? 1 : 0;
    });

    const ranked = merged.map((entry, idx) => ({ ...entry, rank: idx + 1 }));
    const myRow = ranked.find((r) => r.isMe);
    const top3 = ranked.slice(0, 3);
    const scoreUnit = lbMode === 'drill' ? 'streak' : 'pts';
    const scoreIcon = lbMode === 'drill' ? '🔥' : '⏱️';

    const podiumOrder = [
      { item: top3[1], cls: 'lb-pod-2', medal: '🥈 #2', color: '#e4e4e7' },
      { item: top3[0], cls: 'lb-pod-1', medal: '👑 #1', color: '#fde047' },
      { item: top3[2], cls: 'lb-pod-3', medal: '🥉 #3', color: '#fdba74' },
    ].filter((p) => p.item);

    return `
      <div class="lb-controls">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="lb-btn ${lbMode === 'drill' ? 'active' : ''}" data-lb-mode="drill">🔥 Drill Mode</button>
          <button class="lb-btn ${lbMode === 'time' ? 'active' : ''}" data-lb-mode="time">⏱️ Time Trial</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="lb-btn sm ${lbTimeframe === 'weekly' ? 'active' : ''}" data-lb-tf="weekly">Weekly</button>
          <button class="lb-btn sm ${lbTimeframe === 'monthly' ? 'active' : ''}" data-lb-tf="monthly">Monthly</button>
          <button class="lb-btn sm ${lbTimeframe === 'all' ? 'active' : ''}" data-lb-tf="all">All Time</button>
        </div>
      </div>

      <!-- Your Current Rank Banner -->
      <div class="lb-card" style="margin-bottom:16px;background:linear-gradient(135deg, rgba(139,92,246,0.18), rgba(16,185,129,0.1));border-color:rgba(167,139,250,0.4);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="font-size:28px;">${escapeHtml(meEntry.badge)}</div>
          <div>
            <div style="font-size:15.5px;font-weight:900;">
              ${escapeHtml(meEntry.name)} <span class="lb-you-pill">YOU</span>
            </div>
            <div style="font-size:12.5px;color:#d4d4d8;">
              Current Rank: <strong class="lb-mono" style="color:#fde047;">#${myRow?.rank || '—'}</strong> · Best: <strong class="lb-mono">${scoreIcon} ${myScore} ${scoreUnit}</strong> (${escapeHtml(myCourse)})
            </div>
          </div>
        </div>
        <button class="lb-btn primary sm" id="lb-play-challenge">
          ${lbMode === 'drill' ? '🔥 Beat Your Drill Best →' : '⏱️ Beat Your Time Trial Best →'}
        </button>
      </div>

      <!-- Gold / Silver / Bronze Top 3 Podium -->
      <div class="lb-podium">
        ${podiumOrder
          .map(
            ({ item, cls, medal, color }) => `
          <div class="lb-pod-card ${cls} ${item.isMe ? 'is-me' : ''}">
            <div style="font-size:13px;font-weight:900;color:${color};letter-spacing:0.04em;">${medal}</div>
            <div style="font-size:32px;line-height:1;">${escapeHtml(item.badge)}</div>
            <div style="font-size:16px;font-weight:900;">
              ${escapeHtml(item.name)}${item.isMe ? '<span class="lb-you-pill">YOU</span>' : ''}
            </div>
            <div style="font-size:12px;color:#a1a1aa;">${escapeHtml(item.course)}</div>
            <div class="lb-mono" style="font-size:24px;font-weight:900;color:${color};margin-top:4px;">
              ${scoreIcon} ${item.score}
            </div>
          </div>
        `
          )
          .join('')}
      </div>

      <!-- Full Ranked Table -->
      <div class="lb-card" style="overflow-x:auto;">
        <table class="lb-rank-table">
          <thead>
            <tr>
              <th style="width:68px;">Rank</th>
              <th>Player</th>
              <th>Best Course</th>
              <th style="text-align:right;">${lbMode === 'drill' ? 'Best Streak' : 'Best Score'}</th>
            </tr>
          </thead>
          <tbody>
            ${ranked
              .map(
                (row) => `
              <tr class="lb-rank-row ${row.isMe ? 'is-me' : ''}">
                <td class="lb-mono" style="font-weight:900;color:${row.rank === 1 ? '#fde047' : row.rank === 2 ? '#e4e4e7' : row.rank === 3 ? '#fdba74' : '#a1a1aa'};">
                  #${row.rank}
                </td>
                <td>
                  <span style="margin-right:8px;">${escapeHtml(row.badge)}</span>
                  <span>${escapeHtml(row.name)}</span>
                  ${row.isMe ? '<span class="lb-you-pill">YOU</span>' : ''}
                </td>
                <td style="color:#a1a1aa;">${escapeHtml(row.course)}</td>
                <td class="lb-mono" style="text-align:right;font-weight:900;">${scoreIcon} ${row.score}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function render() {
    containerEl.innerHTML = `
      <div class="lb-page">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
          <div>
            <h1 style="margin:0;font-size:25px;font-weight:900;letter-spacing:-0.02em;">
              ${activeTab === 'analytics' ? '📈 Personal Mastery & FSRS Analytics' : '🏆 OpenReps Leaderboards'}
            </h1>
            <div style="font-size:13.5px;color:#a1a1aa;margin-top:2px;">
              ${
                activeTab === 'analytics'
                  ? 'Track spaced-repetition retention, 28-day consistency, course mastery, and portable local backups.'
                  : 'Compare your Drill Mode streaks and Time Trial sprints live against the community podium.'
              }
            </div>
          </div>

          <div class="lb-top-tabs" style="margin-bottom:0;">
            <button class="lb-top-tab ${activeTab === 'analytics' ? 'active' : ''}" data-top-tab="analytics">📊 Mastery & FSRS</button>
            <button class="lb-top-tab ${activeTab === 'leaderboards' ? 'active' : ''}" data-top-tab="leaderboards">🏆 Leaderboards</button>
          </div>
        </div>

        ${activeTab === 'analytics' ? renderAnalyticsTab() : renderLeaderboardTab()}
      </div>
    `;

    // Bind top tabs
    containerEl.querySelectorAll('[data-top-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.topTab;
        render();
      });
    });

    // Analytics tab events
    containerEl.querySelector('#lb-toggle-all-courses')?.addEventListener('click', () => {
      showAllCourses = !showAllCourses;
      render();
    });

    containerEl.querySelectorAll('[data-m-train]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/opening/${btn.dataset.mTrain}`));
    });
    containerEl.querySelectorAll('[data-m-tree]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/tree/${btn.dataset.mTree}`));
    });

    containerEl.querySelector('#lb-dl-backup')?.addEventListener('click', () => {
      const json = exportAllData();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `openreps-backup-${formatDateKey(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Downloaded OpenReps JSON backup!', 'success');
    });

    containerEl.querySelector('#lb-restore-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      file.text().then((txt) => {
        try {
          importAllData(txt);
          showToast('Backup restored successfully!', 'success');
          render();
        } catch (err) {
          showToast(err.message || 'Invalid backup file.', 'error');
        }
      });
    });

    containerEl.querySelector('#lb-copy-stats')?.addEventListener('click', async () => {
      const a = computeAnalytics();
      const summary = [
        `⚔️ OpenReps Mastery Summary — ${a.state.profile?.name || 'Player'}`,
        `🔥 Streak: ${a.streak} days (Best: ${a.bestStreak})`,
        `📚 Lines: ${a.totalDiscovered}/${a.totalLines} discovered (${a.totalMastered} FSRS mastered)`,
        `🧠 Avg Retention: ${a.avgRetention !== null ? `${a.avgRetention}%` : 'N/A'} · Due: ${a.totalDue}`,
        `⚡ Arena Elo: ${a.avgArenaElo} · Endgame Elo: ${a.endgameElo} (${a.solvedEndgames}/${ENDGAMES.length} solved)`,
        `🏆 Bests: Drill ${a.state.leaderboard?.drillBest || 0} | Time Trial ${a.state.leaderboard?.timeBest || 0}`,
      ].join('\n');
      try {
        await navigator.clipboard.writeText(summary);
        showToast('Stats summary copied to clipboard!', 'success');
      } catch {
        showToast('Could not access clipboard.', 'error');
      }
    });

    // Leaderboard tab events
    containerEl.querySelectorAll('[data-lb-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbMode = btn.dataset.lbMode;
        render();
      });
    });
    containerEl.querySelectorAll('[data-lb-tf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbTimeframe = btn.dataset.lbTf;
        render();
      });
    });
    containerEl.querySelector('#lb-play-challenge')?.addEventListener('click', () => {
      const lastId = getLastActiveCourseId();
      const modeQuery = lbMode === 'drill' ? 'drill' : 'time';
      navigate(`/opening/${lastId}?mode=${modeQuery}`);
    });
  }

  render();

  return () => {};
}
