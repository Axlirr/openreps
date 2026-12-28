/**
 * "My progress" — an honest report of your own training.
 *
 * OpenReps is local-first: there is no server and no other players to rank
 * against, so this page shows only numbers from your own saved state —
 * personal bests, streaks, lines learned, endgames won. Anything you have
 * not done yet says so plainly and offers the next step. No invented
 * scores, no fake rivals. (Routes #/insights and #/leaderboards both land
 * here; the export name is kept for the router.)
 * Colours are design tokens only, so the page follows theme and accent.
 */

import { getAllCourses } from '../data/courses.js?v=20261229-prismglass1';
import { ENDGAMES } from '../data/endgames.js?v=20261229-prismglass1';
import { PERSONAL_BESTS } from '../data/leaderboards.js?v=20261229-prismglass1';
import { getRetrievability } from '../core/fsrs.js?v=20261229-prismglass1';
import {
  getState,
  getCourseStats,
  getActiveStreak,
  getLastActiveCourseId,
  exportAllData,
  importAllData,
} from '../core/storage.js?v=20261229-prismglass1';
import { navigate } from '../core/router.js?v=20261229-prismglass1';
import { showToast } from '../components/modals.js?v=20261229-prismglass1';

const STYLE_ID = 'or-view-progress-css';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .pg-page { max-width: 1040px; margin: 0 auto; padding: 24px 18px 72px; color: var(--fg); }
    .pg-back { display: inline-flex; align-items: center; min-height: 48px; font-weight: 800;
      color: var(--accent); text-decoration: none; }
    .pg-title { font-size: clamp(1.9rem, 4.5vw, 2.6rem); margin: 0 0 6px; color: var(--fg); }
    .pg-sub { font-size: 1.05rem; color: var(--fg-muted); margin: 0 0 24px; line-height: 1.5; }
    .pg-card { background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 20px; margin-bottom: 18px; }
    .pg-card h2 { margin: 0 0 4px; font-size: 1.25rem; color: var(--fg); }
    .pg-card-sub { margin: 0 0 16px; color: var(--fg-muted); line-height: 1.5; }

    .pg-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px; margin-bottom: 18px; }
    .pg-kpi { background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 16px; }
    .pg-kpi-val { font-size: 1.7rem; font-weight: 900; line-height: 1.1; color: var(--fg); }
    .pg-kpi-val .pg-kpi-of { font-size: 1rem; color: var(--fg-subtle); font-weight: 700; }
    .pg-kpi-lbl { font-weight: 800; color: var(--fg); margin-top: 4px; }
    .pg-kpi-sub { color: var(--fg-muted); margin-top: 2px; line-height: 1.45; }
    .pg-kpi-sub a { color: var(--accent); font-weight: 800; }
    .pg-good { color: var(--good); }
    .pg-bad { color: var(--bad); }
    .pg-warn { color: var(--warn); }

    .pg-best-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
    .pg-best { background: var(--surface-2); border: 1px solid var(--border);
      border-radius: var(--radius-md); padding: 16px; display: flex; flex-direction: column; gap: 4px; }
    .pg-best-title { font-weight: 900; color: var(--fg); }
    .pg-best-val { font-size: 2rem; font-weight: 900; line-height: 1.1; color: var(--fg); }
    .pg-best-unit { color: var(--fg-muted); line-height: 1.45; }
    .pg-best-empty { color: var(--fg-muted); line-height: 1.5; flex: 1; }
    .pg-best .pg-btn { margin-top: 10px; align-self: flex-start; }

    .pg-btn { min-height: 52px; padding: 10px 18px; font: inherit; font-weight: 800; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      background: var(--surface-2); color: var(--fg); text-decoration: none;
      border: 2px solid var(--border-strong); border-radius: var(--radius-md); }
    .pg-btn:hover { background: var(--surface-3); }
    .pg-btn-primary { background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); }
    .pg-btn-primary:hover { background: var(--accent-strong, var(--accent)); color: var(--on-accent); }
    .pg-btn-sm { min-height: 48px; padding: 8px 14px; }
    .pg-btn-row { display: flex; flex-wrap: wrap; gap: 10px; }

    .pg-heat-grid { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 6px; }
    @media (max-width: 640px) { .pg-heat-grid { grid-template-columns: repeat(7, minmax(0, 1fr)); } }
    .pg-heat-cell { aspect-ratio: 1 / 1; border-radius: var(--radius-sm);
      border: 1px solid var(--border); display: flex; flex-direction: column;
      align-items: center; justify-content: center; font-size: 0.72rem; font-weight: 800; }
    .pg-heat-0 { background: var(--surface-2); color: var(--fg-subtle); }
    .pg-heat-1 { background: var(--accent-soft); color: var(--fg); }
    .pg-heat-2 { background: var(--accent-soft); color: var(--fg); border-color: var(--accent); }
    .pg-heat-3 { background: var(--accent-strong); color: var(--on-accent); border-color: var(--accent); }
    .pg-heat-4 { background: var(--accent-strong, var(--accent)); color: var(--on-accent);
      border-color: var(--accent); }
    .pg-heat-legend { display: flex; align-items: center; gap: 6px; color: var(--fg-muted);
      font-size: 0.85rem; margin-top: 12px; }
    .pg-heat-key { width: 14px; height: 14px; border-radius: var(--radius-sm);
      border: 1px solid var(--border); display: inline-block; }

    .pg-table-wrap { overflow-x: auto; }
    .pg-table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
    .pg-table th { text-align: left; color: var(--fg-muted); padding: 10px;
      border-bottom: 2px solid var(--border-strong); }
    .pg-table td { padding: 12px 10px; border-bottom: 1px solid var(--border);
      color: var(--fg); vertical-align: middle; }
    .pg-course-title { font-weight: 800; }
    .pg-course-sub { color: var(--fg-subtle); font-size: 0.85rem; }
    .pg-prog-track { width: 130px; height: 10px; border-radius: var(--radius-pill);
      background: var(--surface-3); border: 1px solid var(--border-strong);
      overflow: hidden; position: relative; display: inline-block; vertical-align: middle; }
    .pg-prog-disc { position: absolute; left: 0; top: 0; bottom: 0; background: var(--accent-soft); }
    .pg-prog-mast { position: absolute; left: 0; top: 0; bottom: 0; background: var(--accent); }
    .pg-empty { color: var(--fg-muted); line-height: 1.55; margin: 0 0 14px; }

    .pg-page :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    :root[data-reduce-motion="true"] .pg-page * { transition: none !important; animation: none !important; }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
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

export function renderLeaderboards(containerEl) {
  ensureStyles();
  let showAllCourses = false;

  function compute() {
    const state = getState();
    const allCourses = getAllCourses();
    const now = Date.now();

    let totalLines = 0;
    let totalDiscovered = 0;
    let totalMastered = 0;
    let totalDue = 0;
    let puzzlesSolved = 0;
    const retentions = [];

    const courseRows = allCourses.map((course) => {
      const stats = getCourseStats(course);
      const cp = state.courses[course.id];
      totalLines += stats.total;
      totalDiscovered += stats.discovered;
      totalMastered += stats.mastered;
      totalDue += stats.due;
      puzzlesSolved += Object.keys(cp?.puzzlesSolved || {}).length;
      if (cp?.cards) {
        for (const card of Object.values(cp.cards)) {
          const r = getRetrievability(card, now);
          if (r > 0) retentions.push(r);
        }
      }
      return {
        course,
        stats,
        started:
          stats.discovered > 0 ||
          (cp?.arenaGames || 0) > 0 ||
          (cp?.drillBest || 0) > 0 ||
          (cp?.timeBest || 0) > 0,
        drillBest: cp?.drillBest || 0,
        timeBest: cp?.timeBest || 0,
        arenaGames: cp?.arenaGames || 0,
        arenaElo: cp?.arenaElo || null,
      };
    });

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

    const endgameAttempts = state.endgames?.attempts || 0;
    return {
      state,
      streak: getActiveStreak(),
      bestStreak: state.streak?.best || 0,
      totalLines,
      totalDiscovered,
      totalMastered,
      totalDue,
      puzzlesSolved,
      avgRetention: retentions.length
        ? Math.round((retentions.reduce((a, b) => a + b, 0) / retentions.length) * 100)
        : null,
      drillBest: state.leaderboard?.drillBest || 0,
      drillBestCourse: state.leaderboard?.drillBestCourse || '',
      timeBest: state.leaderboard?.timeBest || 0,
      timeBestCourse: state.leaderboard?.timeBestCourse || '',
      endgameAttempts,
      endgameWins: state.endgames?.wins || 0,
      // The stored endgame Elo starts at a default before any game is played;
      // only present it once it reflects real games.
      endgameElo: endgameAttempts > 0 ? state.endgames?.elo || null : null,
      solvedEndgames: ENDGAMES.filter((e) => state.endgames?.solved?.[e.id]).length,
      days,
      totalReps28,
      courseRows,
    };
  }

  function bestCard(def, a) {
    let value = null;
    let detail = '';
    if (def.id === 'drill' && a.drillBest > 0) {
      value = a.drillBest;
      detail = a.drillBestCourse ? `Best run: ${escapeHtml(a.drillBestCourse)}` : '';
    } else if (def.id === 'time' && a.timeBest > 0) {
      value = a.timeBest;
      detail = a.timeBestCourse ? `Best run: ${escapeHtml(a.timeBestCourse)}` : '';
    } else if (def.id === 'streak' && (a.streak > 0 || a.bestStreak > 0)) {
      value = a.streak;
      detail = `Longest streak: ${a.bestStreak} ${a.bestStreak === 1 ? 'day' : 'days'}`;
    } else if (def.id === 'endgames' && a.endgameAttempts > 0) {
      value = a.endgameWins;
      detail =
        `${a.solvedEndgames} of ${ENDGAMES.length} endgames solved` +
        (a.endgameElo ? ` · rating ${a.endgameElo}` : '');
    }

    const action = def.mode
      ? `<button type="button" class="pg-btn pg-btn-sm" data-best-mode="${def.mode}">${def.actionLabel}</button>`
      : `<a class="pg-btn pg-btn-sm" href="${def.href}">${def.actionLabel}</a>`;

    if (value === null) {
      return `
        <div class="pg-best">
          <div class="pg-best-title">${def.title}</div>
          <p class="pg-best-empty">${def.emptyLine}</p>
          ${action}
        </div>`;
    }
    return `
      <div class="pg-best">
        <div class="pg-best-title">${def.title}</div>
        <div class="pg-best-val">${value}</div>
        <div class="pg-best-unit">${def.unit}${detail ? `<br />${detail}` : ''}</div>
        ${action}
      </div>`;
  }

  function render() {
    const a = compute();
    const startedRows = a.courseRows
      .filter((r) => r.started)
      .sort((x, y) => y.stats.discovered - x.stats.discovered);
    const matrixRows = showAllCourses
      ? [...a.courseRows].sort((x, y) => y.stats.discovered - x.stats.discovered)
      : startedRows;
    const hasAnyProgress =
      a.totalDiscovered > 0 || a.drillBest > 0 || a.timeBest > 0 ||
      a.endgameAttempts > 0 || a.bestStreak > 0;
    const retentionClass =
      a.avgRetention === null ? '' : a.avgRetention >= 85 ? 'pg-good' : a.avgRetention >= 70 ? 'pg-warn' : 'pg-bad';

    containerEl.innerHTML = `
      <div class="pg-page">
        <a class="pg-back" href="#/more">&larr; Back to More</a>
        <h1 class="pg-title">My progress</h1>
        <p class="pg-sub">Your own numbers, saved on this device. OpenReps has no
          leaderboard of other players, so there is nobody here but you —
          and that is the only comparison that helps.</p>

        ${
          hasAnyProgress
            ? ''
            : `<section class="pg-card">
                 <h2>Nothing here yet — and that is fine</h2>
                 <p class="pg-empty">You have not trained yet, so there are no scores to show.
                   Learn your first opening line and this page starts filling in:
                   streaks, best scores, and lines you know by heart.</p>
                 <a class="pg-btn pg-btn-primary" href="#/">Start training</a>
               </section>`
        }

        <div class="pg-kpi-grid">
          <div class="pg-kpi">
            <div class="pg-kpi-val">${a.streak}<span class="pg-kpi-of"> ${a.streak === 1 ? 'day' : 'days'}</span></div>
            <div class="pg-kpi-lbl">Current streak</div>
            <div class="pg-kpi-sub">Longest: ${a.bestStreak} ${a.bestStreak === 1 ? 'day' : 'days'}</div>
          </div>
          <div class="pg-kpi">
            <div class="pg-kpi-val">${a.totalDiscovered}<span class="pg-kpi-of"> / ${a.totalLines}</span></div>
            <div class="pg-kpi-lbl">Lines discovered</div>
            <div class="pg-kpi-sub">${a.totalMastered} learned well across ${startedRows.length} ${startedRows.length === 1 ? 'course' : 'courses'} started</div>
          </div>
          <div class="pg-kpi">
            <div class="pg-kpi-val ${a.totalDue > 0 ? 'pg-bad' : 'pg-good'}">${a.totalDue}</div>
            <div class="pg-kpi-lbl">Moves to review</div>
            <div class="pg-kpi-sub">${
              a.totalDue > 0
                ? '<a href="#/review">Review them now &rarr;</a>'
                : a.totalDiscovered > 0
                  ? 'All caught up. Nice.'
                  : 'Nothing due — nothing learned yet.'
            }</div>
          </div>
          <div class="pg-kpi">
            <div class="pg-kpi-val ${retentionClass}">${a.avgRetention !== null ? `${a.avgRetention}%` : '—'}</div>
            <div class="pg-kpi-lbl">How well you remember</div>
            <div class="pg-kpi-sub">${a.avgRetention !== null ? 'Estimated from your review schedule' : 'Appears after your first reviews'}</div>
          </div>
          <div class="pg-kpi">
            <div class="pg-kpi-val">${a.puzzlesSolved}</div>
            <div class="pg-kpi-lbl">Puzzles solved</div>
            <div class="pg-kpi-sub">${a.puzzlesSolved > 0 ? 'Tactical puzzles from your courses' : 'Find them inside any course'}</div>
          </div>
          <div class="pg-kpi">
            <div class="pg-kpi-val">${a.endgameElo !== null ? a.endgameElo : '—'}</div>
            <div class="pg-kpi-lbl">Endgame rating</div>
            <div class="pg-kpi-sub">${
              a.endgameAttempts > 0
                ? `${a.endgameWins} won of ${a.endgameAttempts} played · ${a.solvedEndgames}/${ENDGAMES.length} solved`
                : 'Play an endgame to earn a rating'
            }</div>
          </div>
        </div>

        <section class="pg-card" aria-labelledby="pg-h-bests">
          <h2 id="pg-h-bests">Your personal bests</h2>
          <p class="pg-card-sub">The only records to beat are your own.</p>
          <div class="pg-best-grid">
            ${PERSONAL_BESTS.map((def) => bestCard(def, a)).join('')}
          </div>
        </section>

        <section class="pg-card" aria-labelledby="pg-h-activity">
          <h2 id="pg-h-activity">Last 28 days</h2>
          <p class="pg-card-sub">${
            a.totalReps28 > 0
              ? `${a.totalReps28} completed ${a.totalReps28 === 1 ? 'rep' : 'reps'} in the last 4 weeks.`
              : 'No training in the last 4 weeks yet. One line today lights up the first square.'
          }</p>
          <div class="pg-heat-grid">
            ${a.days
              .map(
                (d) => `
              <div class="pg-heat-cell pg-heat-${d.level}" title="${escapeHtml(d.shortLabel)}: ${d.count} ${d.count === 1 ? 'rep' : 'reps'}">
                <span>${d.dayNum}</span>
                ${d.count > 0 ? `<span>${d.count}</span>` : ''}
              </div>`
              )
              .join('')}
          </div>
          <div class="pg-heat-legend" aria-hidden="true">
            <span>Less</span>
            <span class="pg-heat-key pg-heat-0"></span>
            <span class="pg-heat-key pg-heat-1"></span>
            <span class="pg-heat-key pg-heat-2"></span>
            <span class="pg-heat-key pg-heat-3"></span>
            <span class="pg-heat-key pg-heat-4"></span>
            <span>More</span>
          </div>
        </section>

        <section class="pg-card" aria-labelledby="pg-h-courses">
          <h2 id="pg-h-courses">Your courses</h2>
          <p class="pg-card-sub">${
            startedRows.length
              ? `${startedRows.length} ${startedRows.length === 1 ? 'course' : 'courses'} started. The bar shows lines discovered, with the solid part learned well.`
              : 'No courses started yet. Pick an opening you like and learn its first line.'
          }</p>
          ${
            matrixRows.length
              ? `<div class="pg-table-wrap">
                  <table class="pg-table">
                    <thead>
                      <tr>
                        <th>Course</th><th>Lines</th><th>Due</th>
                        <th>Drill best</th><th>Time best</th><th></th>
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
                                <div class="pg-course-title">${escapeHtml(course.title)}</div>
                                <div class="pg-course-sub">${escapeHtml(course.style || '')}</div>
                              </td>
                              <td>
                                <span class="pg-prog-track" aria-hidden="true">
                                  <span class="pg-prog-disc" style="width:${discPct}%"></span>
                                  <span class="pg-prog-mast" style="width:${mastPct}%"></span>
                                </span>
                                ${stats.discovered}/${stats.total} (${stats.mastered} learned well)
                              </td>
                              <td class="${stats.due > 0 ? 'pg-bad' : ''}"><strong>${stats.due}</strong></td>
                              <td>${drillBest || '—'}</td>
                              <td>${timeBest || '—'}</td>
                              <td>
                                <button type="button" class="pg-btn pg-btn-sm" data-train="${escapeHtml(course.slug)}">Train</button>
                              </td>
                            </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>`
              : `<a class="pg-btn pg-btn-primary" href="#/">Choose an opening</a>`
          }
          <div class="pg-btn-row" style="margin-top:14px;">
            <button type="button" class="pg-btn pg-btn-sm" id="pg-toggle-all">
              ${showAllCourses ? 'Show started courses only' : `Show all ${a.courseRows.length} courses`}
            </button>
          </div>
        </section>

        <section class="pg-card" aria-labelledby="pg-h-backup">
          <h2 id="pg-h-backup">Your data</h2>
          <p class="pg-card-sub">Everything above lives on this device only.
            Download a backup to keep it safe or move it.</p>
          <div class="pg-btn-row">
            <button type="button" class="pg-btn" id="pg-download">Download backup</button>
            <label class="pg-btn" for="pg-restore">Import backup</label>
            <input type="file" id="pg-restore" accept=".json,application/json" hidden />
          </div>
        </section>
      </div>
    `;

    containerEl.querySelectorAll('[data-best-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(`/opening/${getLastActiveCourseId()}?mode=${btn.dataset.bestMode}`);
      });
    });
    containerEl.querySelectorAll('[data-train]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/opening/${btn.dataset.train}`));
    });
    containerEl.querySelector('#pg-toggle-all')?.addEventListener('click', () => {
      showAllCourses = !showAllCourses;
      render();
    });
    containerEl.querySelector('#pg-download')?.addEventListener('click', () => {
      const blob = new Blob([exportAllData()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `openreps-backup-${formatDateKey(new Date())}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('Backup downloaded.', 'success');
    });
    const restoreEl = containerEl.querySelector('#pg-restore');
    restoreEl?.addEventListener('change', async () => {
      const file = restoreEl.files?.[0];
      if (!file) return;
      try {
        importAllData(await file.text());
        showToast('Backup imported. Everything is restored.', 'success');
        render();
      } catch (err) {
        showToast(err?.message || 'That file is not an OpenReps backup.', 'error');
      } finally {
        restoreEl.value = '';
      }
    });
  }

  render();
  return () => {};
}
