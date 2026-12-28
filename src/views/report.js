/**
 * "My games report" (Phase 3) — trends from your saved games only.
 *
 * Every number comes from core/report-stats.js over the games store:
 * results, stored review accuracy (labelled a built-in-engine estimate),
 * ratings and openings from import metadata, error counts and phases
 * from saved reviews. Small samples say so plainly and point at the
 * next step instead of drawing fake trends. Token colours only, so the
 * page follows light/dark theme and accent.
 */

import { listSavedGames, savedGamesCounts } from '../core/games-store.js?v=20261229-prismglass1';
import {
  computeReport,
  MIN_TREND_POINTS,
  MIN_OPENING_GAMES,
} from '../core/report-stats.js?v=20261229-prismglass1';

const STYLE_ID = 'or-view-report-css';
const PERIODS = [
  { id: 'all', label: 'All time', days: null },
  { id: '90', label: 'Last 90 days', days: 90 },
  { id: '30', label: 'Last 30 days', days: 30 },
];
const CLASS_LABELS = {
  bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical', daily: 'Daily',
};
const SERIES_COLORS = ['var(--accent)', 'var(--warn)', 'var(--info)', 'var(--bad)', 'var(--good)'];

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtPct(value) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : `${Math.round(value)}%`;
}

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .rp-page { max-width: 860px; margin: 0 auto; padding: 24px 18px 72px; color: var(--fg); }
    .rp-back { display: inline-flex; align-items: center; min-height: 48px; font-weight: 800;
      color: var(--accent); text-decoration: none; }
    .rp-title { font-size: clamp(1.9rem, 4.5vw, 2.6rem); margin: 0 0 6px; color: var(--fg); }
    .rp-sub { font-size: 1.05rem; color: var(--fg-muted); margin: 0 0 20px; line-height: 1.5; }
    .rp-card { background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 20px; margin-bottom: 18px; }
    .rp-card h2 { margin: 0 0 4px; font-size: 1.25rem; color: var(--fg); }
    .rp-card-sub { margin: 0 0 16px; color: var(--fg-muted); line-height: 1.5; }
    .rp-note { color: var(--fg-muted); line-height: 1.55; margin: 12px 0 0; }
    .rp-note:empty { display: none; }

    .rp-filters { display: flex; flex-direction: column; gap: 10px; margin-bottom: 18px; }
    .rp-filter-label { font-weight: 800; color: var(--fg); }
    .rp-seg { display: flex; flex-wrap: wrap; gap: 8px; }
    .rp-seg-btn { flex: 1 1 auto; min-height: 48px; min-width: 92px; padding: 10px 14px;
      font: inherit; font-weight: 800; cursor: pointer;
      background: var(--surface-2); color: var(--fg);
      border: 2px solid var(--border-strong); border-radius: var(--radius-md); }
    .rp-seg-btn:hover { background: var(--surface-3); }
    .rp-seg-btn[aria-pressed="true"] { background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); }
    .rp-page :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

    .rp-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px; margin-bottom: 18px; }
    .rp-kpi { background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 16px; min-width: 0; }
    .rp-kpi-val { font-size: 1.7rem; font-weight: 900; line-height: 1.1; color: var(--fg);
      overflow-wrap: anywhere; }
    .rp-kpi-lbl { font-weight: 800; color: var(--fg); margin-top: 4px; }
    .rp-kpi-sub { color: var(--fg-muted); margin-top: 2px; line-height: 1.45; }

    .rp-split-bar { display: flex; height: 26px; border-radius: var(--radius-pill);
      overflow: hidden; border: 1px solid var(--border-strong); margin: 6px 0 10px; }
    .rp-split-seg { min-width: 0; }
    .rp-split-win { background: var(--good-strong); }
    .rp-split-draw { background: var(--surface-3); }
    .rp-split-loss { background: var(--bad-strong); }
    .rp-legend { display: flex; flex-wrap: wrap; gap: 8px 18px; color: var(--fg);
      font-weight: 700; line-height: 1.5; }
    .rp-dot { display: inline-block; width: 12px; height: 12px; border-radius: 50%;
      margin-right: 6px; border: 1px solid var(--border-strong); vertical-align: -1px; }

    .rp-chart { width: 100%; height: auto; display: block; }
    .rp-chart text { fill: var(--fg-muted); font-size: 12px; font-weight: 700; }
    .rp-chart .rp-axis { stroke: var(--border-strong); stroke-width: 1; }
    .rp-chart .rp-grid { stroke: var(--border); stroke-width: 1; }

    .rp-table-wrap { overflow-x: auto; }
    .rp-table { width: 100%; border-collapse: collapse; }
    .rp-table th, .rp-table td { text-align: left; padding: 10px 8px; color: var(--fg);
      border-bottom: 1px solid var(--border); line-height: 1.4; vertical-align: top; }
    .rp-table th { font-weight: 900; }
    .rp-table td.rp-num, .rp-table th.rp-num { text-align: right;
      font-variant-numeric: tabular-nums; }
    .rp-table-phase { table-layout: fixed; font-size: 0.92rem; }
    .rp-table-phase th, .rp-table-phase td { overflow-wrap: anywhere; }
    .rp-table-phase th:first-child, .rp-table-phase td:first-child { width: 25%; }
    .rp-tag { display: inline-block; padding: 2px 10px; border-radius: var(--radius-pill);
      font-weight: 800; font-size: 0.88rem; }
    .rp-tag-good { background: var(--good-bg); color: var(--good); border: 1px solid var(--good-border); }
    .rp-tag-bad { background: var(--bad-bg); color: var(--bad); border: 1px solid var(--bad-border); }

    .rp-focus-list { display: flex; flex-direction: column; gap: 12px; }
    .rp-focus { background: var(--surface-2); border: 1px solid var(--border);
      border-radius: var(--radius-md); padding: 16px; }
    .rp-focus p { margin: 0 0 12px; color: var(--fg); line-height: 1.55; }

    .rp-btn { min-height: 52px; padding: 10px 18px; font: inherit; font-weight: 800; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      background: var(--surface-2); color: var(--fg); text-decoration: none;
      border: 2px solid var(--border-strong); border-radius: var(--radius-md);
      box-sizing: border-box; text-align: center; }
    .rp-btn:hover { background: var(--surface-3); color: var(--fg); }
    .rp-btn-primary { background: var(--accent-strong); color: var(--on-accent);
      border-color: var(--accent); }
    .rp-btn-primary:hover { background: var(--accent-strong-hover); color: var(--on-accent); }
    .rp-btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .rp-btn-row .rp-btn { flex: 1 1 200px; }

    .rp-empty { text-align: left; }
    .rp-empty p { color: var(--fg-muted); line-height: 1.55; margin: 0 0 6px; }
    @media (max-width: 560px) {
      .rp-card { padding: 16px; }
      .rp-table th, .rp-table td { padding: 9px 4px; font-size: 0.95rem; }
    }
    :root[data-reduce-motion="true"] .rp-page * { transition: none !important; animation: none !important; }
  `;
  document.head.appendChild(style);
}

/**
 * Inline SVG line chart. series: [{label, color, points:[{ts, value, title}]}]
 * Axes are labelled with min/max values and first/last dates; every point
 * carries a <title> for hover/tap values.
 */
function lineChart(series, { formatValue = (v) => String(Math.round(v)), ariaLabel = 'Trend chart' } = {}) {
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) return '';
  const width = 720;
  const height = 260;
  const pad = { left: 52, right: 16, top: 18, bottom: 36 };
  const minTs = Math.min(...all.map((p) => p.ts));
  const maxTs = Math.max(...all.map((p) => p.ts));
  let minV = Math.min(...all.map((p) => p.value));
  let maxV = Math.max(...all.map((p) => p.value));
  if (minV === maxV) { minV -= 1; maxV += 1; }
  const span = maxV - minV;
  minV -= span * 0.08;
  maxV += span * 0.08;
  const x = (ts) => pad.left + (maxTs === minTs ? 0.5 : (ts - minTs) / (maxTs - minTs)) * (width - pad.left - pad.right);
  const y = (v) => pad.top + (1 - (v - minV) / (maxV - minV)) * (height - pad.top - pad.bottom);
  const midV = (minV + maxV) / 2;

  const grid = [minV, midV, maxV].map((v) => `
    <line class="rp-grid" x1="${pad.left}" y1="${y(v).toFixed(1)}" x2="${width - pad.right}" y2="${y(v).toFixed(1)}" />
    <text x="${pad.left - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${escapeHtml(formatValue(v))}</text>`).join('');

  const lines = series.map((s) => {
    const pts = s.points.map((p) => `${x(p.ts).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
    const dots = s.points.map((p) => `
      <circle cx="${x(p.ts).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="5"
        style="fill:${s.color};stroke:var(--surface);stroke-width:2">
        <title>${escapeHtml(p.title || formatValue(p.value))}</title>
      </circle>`).join('');
    return `
      <polyline points="${pts}" fill="none" style="stroke:${s.color}" stroke-width="3"
        stroke-linejoin="round" stroke-linecap="round" />${dots}`;
  }).join('');

  return `
    <svg class="rp-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(ariaLabel)}">
      ${grid}
      <line class="rp-axis" x1="${pad.left}" y1="${height - pad.bottom}" x2="${width - pad.right}" y2="${height - pad.bottom}" />
      ${lines}
      <text x="${pad.left}" y="${height - 10}">${escapeHtml(fmtDate(minTs))}</text>
      <text x="${width - pad.right}" y="${height - 10}" text-anchor="end">${escapeHtml(fmtDate(maxTs))}</text>
    </svg>`;
}

function splitBar(overview) {
  const { wins, draws, losses, decided } = overview;
  if (!decided) return '<p class="rp-note">No finished games with a known result yet.</p>';
  const pct = (n) => ((n / decided) * 100).toFixed(1);
  return `
    <div class="rp-split-bar" role="img"
      aria-label="${wins} wins, ${draws} draws, ${losses} losses">
      ${wins ? `<div class="rp-split-seg rp-split-win" style="width:${pct(wins)}%"></div>` : ''}
      ${draws ? `<div class="rp-split-seg rp-split-draw" style="width:${pct(draws)}%"></div>` : ''}
      ${losses ? `<div class="rp-split-seg rp-split-loss" style="width:${pct(losses)}%"></div>` : ''}
    </div>
    <div class="rp-legend">
      <span><span class="rp-dot" style="background:var(--good-strong)"></span>${wins} win${wins === 1 ? '' : 's'}</span>
      <span><span class="rp-dot" style="background:var(--surface-3)"></span>${draws} draw${draws === 1 ? '' : 's'}</span>
      <span><span class="rp-dot" style="background:var(--bad-strong)"></span>${losses} loss${losses === 1 ? '' : 'es'}</span>
    </div>`;
}

function bucketRow(label, b) {
  if (!b || !b.games) {
    return `<tr><td>${escapeHtml(label)}</td><td class="rp-num">0</td><td class="rp-num">—</td><td class="rp-num">—</td></tr>`;
  }
  return `<tr>
    <td>${escapeHtml(label)}</td>
    <td class="rp-num">${b.games}</td>
    <td class="rp-num">${fmtPct(b.scorePct)}</td>
    <td class="rp-num">${b.avgAccuracy !== null ? fmtPct(b.avgAccuracy) : '—'}</td>
  </tr>`;
}

function splitsTable(title, rows) {
  return `
    <div class="rp-table-wrap"><table class="rp-table">
      <caption class="rp-filter-label" style="text-align:left;padding:0 0 8px">${escapeHtml(title)}</caption>
      <thead><tr><th scope="col">Group</th><th scope="col" class="rp-num">Games</th>
      <th scope="col" class="rp-num">Score</th><th scope="col" class="rp-num">Accuracy</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

export function renderReport(containerEl) {
  ensureStyles();
  let periodId = 'all';
  let timeClass = 'all';
  let destroyed = false;

  function render() {
    if (destroyed) return;
    let games = [];
    let counts = { total: 0, reviewed: 0, unreviewed: 0 };
    try {
      games = listSavedGames() || [];
      counts = savedGamesCounts() || counts;
    } catch { /* store unavailable: honest empty state below */ }

    const period = PERIODS.find((p) => p.id === periodId) || PERIODS[0];
    const report = computeReport(games, { timeClass, periodDays: period.days });
    const classesPresent = [...new Set(games.map((g) => g.timeClass).filter(Boolean))];

    const header = `
      <a class="rp-back" href="#/more">‹ More</a>
      <h1 class="rp-title">My games report</h1>
      <p class="rp-sub">Trends from your own saved games. Accuracy is an estimate
        from the built-in engine, not Stockfish.</p>`;

    if (!counts.total) {
      containerEl.innerHTML = `<div class="rp-page">${header}
        <section class="rp-card rp-empty">
          <h2>No games saved yet</h2>
          <p>Import your chess.com or lichess games, review a few, and this page
            fills in with your accuracy trend, best and worst openings, and
            where your errors happen.</p>
          <div class="rp-btn-row">
            <a class="rp-btn rp-btn-primary" href="#/games">Import my games</a>
            <a class="rp-btn" href="#/insights">See my training progress</a>
          </div>
        </section>
      </div>`;
      return;
    }

    const filters = `
      <div class="rp-filters">
        <span class="rp-filter-label" id="rp-period-label">Time period</span>
        <div class="rp-seg" role="group" aria-labelledby="rp-period-label">
          ${PERIODS.map((p) => `
            <button type="button" class="rp-seg-btn" data-period="${p.id}"
              aria-pressed="${periodId === p.id}">${p.label}</button>`).join('')}
        </div>
        ${classesPresent.length > 1 ? `
        <span class="rp-filter-label" id="rp-class-label">Time control</span>
        <div class="rp-seg" role="group" aria-labelledby="rp-class-label">
          <button type="button" class="rp-seg-btn" data-class="all"
            aria-pressed="${timeClass === 'all'}">All</button>
          ${classesPresent.map((cls) => `
            <button type="button" class="rp-seg-btn" data-class="${cls}"
              aria-pressed="${timeClass === cls}">${CLASS_LABELS[cls] || cls}</button>`).join('')}
        </div>` : ''}
      </div>`;

    if (!report.total) {
      containerEl.innerHTML = `<div class="rp-page">${header}${filters}
        <section class="rp-card rp-empty">
          <h2>No games in this slice</h2>
          <p>None of your ${counts.total} saved games match this filter.
            Widen the period or pick another time control.</p>
        </section>
      </div>`;
      wireFilters();
      return;
    }

    const { overview } = report;
    const kpis = `
      <div class="rp-kpi-grid">
        <div class="rp-kpi">
          <div class="rp-kpi-val">${report.total}</div>
          <div class="rp-kpi-lbl">Games</div>
          <div class="rp-kpi-sub">${report.reviewed} reviewed${report.unreviewed ? ` · ${report.unreviewed} to review` : ''}</div>
        </div>
        <div class="rp-kpi">
          <div class="rp-kpi-val">${fmtPct(overview.scorePct)}</div>
          <div class="rp-kpi-lbl">Score</div>
          <div class="rp-kpi-sub">Wins plus half the draws, over ${overview.decided} finished games.</div>
        </div>
        <div class="rp-kpi">
          <div class="rp-kpi-val">${report.avgAccuracy !== null ? fmtPct(report.avgAccuracy) : '—'}</div>
          <div class="rp-kpi-lbl">Average accuracy</div>
          <div class="rp-kpi-sub">${report.accuracyGames
            ? `Estimate over ${report.accuracyGames} reviewed game${report.accuracyGames === 1 ? '' : 's'}.`
            : 'Review a game to see this.'}</div>
        </div>
        <div class="rp-kpi">
          <div class="rp-kpi-val">${report.errors.games ? report.errors.perGame.blunder.toFixed(1) : '—'}</div>
          <div class="rp-kpi-lbl">Blunders per game</div>
          <div class="rp-kpi-sub">${report.errors.games
            ? `Across ${report.errors.games} reviewed games.`
            : 'Review a game to see this.'}</div>
        </div>
      </div>`;

    const overviewCard = `
      <section class="rp-card">
        <h2>Results</h2>
        <p class="rp-card-sub">How your ${overview.decided} finished games ended.</p>
        ${splitBar(overview)}
      </section>`;

    const accuracyCard = report.accuracyTrend.length >= MIN_TREND_POINTS
      ? `<section class="rp-card">
          <h2>Accuracy trend</h2>
          <p class="rp-card-sub">Your estimated accuracy in each reviewed game, oldest to newest.
            Tap or hover a point for the game.</p>
          ${lineChart([{
            label: 'Accuracy',
            color: 'var(--accent)',
            points: report.accuracyTrend.map((p) => ({
              ts: p.ts,
              value: p.accuracy,
              title: `${fmtDate(p.ts)} vs ${p.opponent}: ${Math.round(p.accuracy)}%${p.outcome ? ` (${p.outcome})` : ''}`,
            })),
          }], { formatValue: (v) => `${Math.round(v)}%`, ariaLabel: 'Accuracy trend chart' })}
        </section>`
      : `<section class="rp-card">
          <h2>Accuracy trend</h2>
          <p class="rp-note">Review at least ${MIN_TREND_POINTS} games to see a trend —
            ${report.accuracyTrend.length} reviewed so far in this slice.</p>
          <div class="rp-btn-row"><a class="rp-btn rp-btn-primary" href="#/games">Review my games</a></div>
        </section>`;

    const ratingCard = report.ratingTrend.length
      ? `<section class="rp-card">
          <h2>Rating trend</h2>
          <p class="rp-card-sub">Your rating at the time of each game, by time control.</p>
          ${lineChart(report.ratingTrend.map((series, i) => ({
            label: CLASS_LABELS[series.timeClass] || series.timeClass,
            color: SERIES_COLORS[i % SERIES_COLORS.length],
            points: series.points.map((p) => ({
              ts: p.ts,
              value: p.rating,
              title: `${CLASS_LABELS[series.timeClass] || series.timeClass} · ${fmtDate(p.ts)}: ${p.rating}`,
            })),
          })), { ariaLabel: 'Rating trend chart' })}
          <div class="rp-legend">
            ${report.ratingTrend.map((series, i) => `
              <span><span class="rp-dot" style="background:${SERIES_COLORS[i % SERIES_COLORS.length]}"></span>${escapeHtml(CLASS_LABELS[series.timeClass] || series.timeClass)} (${series.points.length} games)</span>`).join('')}
          </div>
        </section>`
      : '';

    const openingRows = report.openings.rows.map((row) => {
      const tag = report.openings.best === row
        ? ' <span class="rp-tag rp-tag-good">Best</span>'
        : report.openings.worst === row
          ? ' <span class="rp-tag rp-tag-bad">Weakest</span>'
          : '';
      const colour = [
        row.asWhite.games ? `White ${fmtPct(row.asWhite.scorePct)} (${row.asWhite.games})` : '',
        row.asBlack.games ? `Black ${fmtPct(row.asBlack.scorePct)} (${row.asBlack.games})` : '',
      ].filter(Boolean).join(' · ');
      return `<tr>
        <td>${escapeHtml(row.name)}${tag}${colour ? `<br><span style="color:var(--fg-muted)">${escapeHtml(colour)}</span>` : ''}</td>
        <td class="rp-num">${row.games}</td>
        <td class="rp-num">${fmtPct(row.scorePct)}</td>
        <td class="rp-num">${row.avgAccuracy !== null ? fmtPct(row.avgAccuracy) : '—'}</td>
      </tr>`;
    }).join('');
    const openingsCard = `
      <section class="rp-card">
        <h2>Openings</h2>
        <p class="rp-card-sub">Openings you have played at least ${MIN_OPENING_GAMES} times,
          best score first.</p>
        ${report.openings.rows.length
          ? `<div class="rp-table-wrap"><table class="rp-table">
              <thead><tr><th scope="col">Opening</th><th scope="col" class="rp-num">Games</th>
              <th scope="col" class="rp-num">Score</th><th scope="col" class="rp-num">Accuracy</th></tr></thead>
              <tbody>${openingRows}</tbody></table></div>`
          : `<p class="rp-note">No opening has ${MIN_OPENING_GAMES} games yet in this slice.
              Import more games and your best and weakest openings will show here.</p>`}
        ${report.openings.unnamed
          ? `<p class="rp-note">${report.openings.unnamed} game${report.openings.unnamed === 1 ? ' has' : 's have'} no opening name and ${report.openings.unnamed === 1 ? 'is' : 'are'} not listed.</p>`
          : ''}
      </section>`;

    const splitsCard = `
      <section class="rp-card">
        <h2>Where you score</h2>
        <p class="rp-card-sub">Score and estimated accuracy, split three ways.</p>
        ${splitsTable('By colour',
          bucketRow('As White', report.splits.color.white)
          + bucketRow('As Black', report.splits.color.black))}
        ${Object.keys(report.splits.timeClass).length > 1 ? splitsTable('By time control',
          Object.entries(report.splits.timeClass)
            .map(([cls, b]) => bucketRow(CLASS_LABELS[cls] || cls, b)).join('')) : ''}
        ${splitsTable('By opponent rating',
          bucketRow('Higher rated (50+ above you)', report.splits.opponentStrength.higher)
          + bucketRow('Similar rating (within 50)', report.splits.opponentStrength.similar)
          + bucketRow('Lower rated (50+ below you)', report.splits.opponentStrength.lower))}
      </section>`;

    const phaseLabels = { opening: 'Opening', middlegame: 'Middle', endgame: 'Endgame' };
    const phaseRows = Object.entries(report.phases).map(([key, p]) => `<tr>
      <td>${phaseLabels[key]}</td>
      <td class="rp-num">${p.moves}</td>
      <td class="rp-num">${p.inaccuracy}</td>
      <td class="rp-num">${p.mistake}</td>
      <td class="rp-num">${p.blunder}</td>
      <td class="rp-num">${p.moves ? p.errorsPer10.toFixed(1) : '—'}</td>
    </tr>`).join('');
    const errorsCard = report.errors.games
      ? `<section class="rp-card">
          <h2>Error patterns</h2>
          <p class="rp-card-sub">Per reviewed game you average
            ${report.errors.perGame.inaccuracy.toFixed(1)} inaccuracies,
            ${report.errors.perGame.mistake.toFixed(1)} mistakes and
            ${report.errors.perGame.blunder.toFixed(1)} blunders.</p>
          ${report.errors.trend.length >= MIN_TREND_POINTS ? `
            <p class="rp-card-sub">Mistakes plus blunders in each reviewed game:</p>
            ${lineChart([{
              label: 'Errors',
              color: 'var(--bad)',
              points: report.errors.trend.map((p) => ({
                ts: p.ts,
                value: p.errors,
                title: `${fmtDate(p.ts)} vs ${p.opponent}: ${p.errors} mistakes/blunders`,
              })),
            }], { ariaLabel: 'Errors per game trend chart' })}` : ''}
          <div class="rp-table-wrap"><table class="rp-table rp-table-phase">
            <caption class="rp-filter-label" style="text-align:left;padding:0 0 8px">Errors by phase</caption>
            <thead><tr><th scope="col">Phase</th><th scope="col" class="rp-num">Moves</th>
            <th scope="col" class="rp-num">Inacc.</th><th scope="col" class="rp-num">Mist.</th>
            <th scope="col" class="rp-num">Blund.</th><th scope="col" class="rp-num">Err/10</th></tr></thead>
            <tbody>${phaseRows}</tbody>
          </table></div>
          <p class="rp-note">Phases: opening is moves 1–10; endgame is after move 10 with
            queens off or little material left (combined non-pawn material 20 or less);
            everything else is middlegame. Counted over ${report.phaseGames} reviewed
            game${report.phaseGames === 1 ? '' : 's'}.</p>
          <div class="rp-btn-row">
            <a class="rp-btn rp-btn-primary" href="#/blunder-puzzles">Practise my blunders</a>
          </div>
        </section>`
      : `<section class="rp-card">
          <h2>Error patterns</h2>
          <p class="rp-note">Review some games and this shows where your mistakes
            happen — opening, middlegame or endgame.</p>
          <div class="rp-btn-row"><a class="rp-btn rp-btn-primary" href="#/games">Review my games</a></div>
        </section>`;

    const focusCard = report.trainingFocus.length
      ? `<section class="rp-card">
          <h2>Training focus</h2>
          <p class="rp-card-sub">Picked from the numbers above, nothing generic.</p>
          <div class="rp-focus-list">
            ${report.trainingFocus.map((item) => `
              <div class="rp-focus">
                <p>${escapeHtml(item.text)}</p>
                <a class="rp-btn" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>
              </div>`).join('')}
          </div>
        </section>`
      : '';

    containerEl.innerHTML = `<div class="rp-page">
      ${header}${filters}${kpis}${focusCard}${overviewCard}${accuracyCard}
      ${ratingCard}${openingsCard}${splitsCard}${errorsCard}
      <p class="rp-note">Looking for streaks and personal bests?
        <a href="#/insights" style="color:var(--accent);font-weight:800">See my training progress</a>.</p>
    </div>`;
    wireFilters();
  }

  function wireFilters() {
    containerEl.querySelectorAll('[data-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        periodId = btn.dataset.period;
        render();
      });
    });
    containerEl.querySelectorAll('[data-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        timeClass = btn.dataset.class;
        render();
      });
    });
  }

  render();
  return function cleanup() { destroyed = true; };
}
