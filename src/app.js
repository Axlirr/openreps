/**
 * OpenReps — Open-Source Chess Learning & Opening Mastery Platform
 * Application Bootstrap & SPA Router Dispatcher
 */

import { parseRoute, onRouteChange, navigate } from './core/router.js?v=20261229-landing2';
// Every module in the import chain carries the same ?v= cache-bust, so
// storage/sound resolve to one shared instance and settings changes made
// in the views apply live here.
import { subscribe, getSettings } from './core/storage.js?v=20261229-landing2';
import { Sound } from './core/sound.js?v=20261229-landing2';
import { renderNavbar } from './components/navbar.js?v=20261229-landing2';
import { closeModal } from './components/modals.js?v=20261229-landing2';
import { renderHome } from './views/home.js?v=20261229-landing2';
import { renderTrainer } from './views/trainer.js?v=20261229-landing2';
import { renderRepertoireTree } from './views/tree.js?v=20261229-landing2';
import { renderAnalysis } from './views/analysis.js?v=20261229-landing2';
import { renderEndgames } from './views/endgames.js?v=20261229-landing2';
import { renderOpeningReview } from './views/opening-review.js?v=20261229-landing2';
import { renderCourseCreator } from './views/course-creator.js?v=20261229-landing2';
import { renderGuides } from './views/guides.js?v=20261229-landing2';
import { renderLeaderboards } from './views/leaderboards.js?v=20261229-landing2';
import { renderMore } from './views/more.js?v=20261229-landing2';
import { renderSettings } from './views/settings.js?v=20261229-landing2';
import { renderGames } from './views/games.js?v=20261229-landing2';
import { renderPlayer } from './views/player.js?v=20261229-landing2';
import { renderReport } from './views/report.js?v=20261229-landing2';
import { renderBlunderPuzzles } from './views/blunder-puzzles.js?v=20261229-landing2';

const navbarRoot = document.getElementById('navbar-root');
const progressBarRoot = document.getElementById('trainer-progress-bar-root');
const pageRoot = document.getElementById('page-root');

let activeCleanup = null;
let currentRoute = parseRoute();

const systemThemeQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

function resolvedTheme(choice) {
  if (choice === 'light' || choice === 'dark') return choice;
  return systemThemeQuery?.matches ? 'dark' : 'light';
}

function applyGlobalSettings() {
  const s = getSettings();
  const root = document.documentElement;
  const themeChoice = ['light', 'dark', 'system'].includes(s.theme) ? s.theme : 'dark';
  const theme = resolvedTheme(themeChoice);
  root.dataset.theme = theme;
  root.dataset.themeChoice = themeChoice;
  root.dataset.accent = s.accent || 'blue';
  root.dataset.reduceMotion = s.reduceMotion ? 'true' : 'false';
  root.style.colorScheme = theme;
  Sound.enabled = s.sound !== false;
  const volume = Number(s.soundVolume);
  Sound.volume = Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) / 100 : 0.7;
  root.dataset.boardTheme = s.boardTheme || 'default';
  root.dataset.boardSize = s.boardSize || 'large';
  root.dataset.coachTextSize = s.coachTextSize || 'default';
  document.body.classList.toggle('zen-mode', !!s.zenMode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    // Read the live surface token so the browser chrome matches the theme.
    const surface = getComputedStyle(root).getPropertyValue('--surface').trim();
    if (surface) meta.setAttribute('content', surface);
  }
}

// Follow the device theme live while the user has chosen "System".
systemThemeQuery?.addEventListener?.('change', () => {
  if (getSettings().theme === 'system') applyGlobalSettings();
});

function renderChrome() {
  renderNavbar(navbarRoot, currentRoute);
}

function dispatchRoute(route) {
  currentRoute = route;
  if (typeof activeCleanup === 'function') {
    try { activeCleanup(); } catch { /* ignore */ }
    activeCleanup = null;
  }
  closeModal();
  progressBarRoot.innerHTML = '';
  pageRoot.innerHTML = '';
  window.scrollTo({ top: 0, behavior: 'instant' });

  applyGlobalSettings();
  renderChrome();

  const [first, second] = route.segments;

  if (!first) {
    activeCleanup = renderHome(pageRoot, route);
  } else if (first === 'learn') {
    activeCleanup = renderHome(pageRoot, route);
  } else if (first === 'more') {
    activeCleanup = renderMore(pageRoot, route);
  } else if (first === 'settings') {
    activeCleanup = renderSettings(pageRoot, route);
  } else if (first === 'games') {
    // Reached from More; the 4-button nav is unchanged.
    activeCleanup = renderGames(pageRoot, route);
  } else if (first === 'player') {
    // Player stats; reached from landing Load, More, and My games.
    activeCleanup = renderPlayer(pageRoot, route);
  } else if (first === 'report') {
    activeCleanup = renderReport(pageRoot, route);
  } else if (first === 'blunder-puzzles') {
    activeCleanup = renderBlunderPuzzles(pageRoot, route);
  } else if (first === 'opening' && second) {
    activeCleanup = renderTrainer(pageRoot, route);
  } else if (first === 'review') {
    activeCleanup = renderTrainer(pageRoot, { ...route, globalReview: true });
  } else if (first === 'tree') {
    activeCleanup = renderRepertoireTree(pageRoot, route);
  } else if (first === 'analysis') {
    activeCleanup = renderAnalysis(pageRoot, route);
  } else if (first === 'endgames') {
    activeCleanup = renderEndgames(pageRoot, route);
  } else if (first === 'opening-review') {
    activeCleanup = renderOpeningReview(pageRoot, route);
  } else if (first === 'course-creator') {
    activeCleanup = renderCourseCreator(pageRoot, route);
  } else if (first === 'openings') {
    activeCleanup = renderGuides(pageRoot, route);
  } else if (first === 'leaderboards' || first === 'insights') {
    activeCleanup = renderLeaderboards(pageRoot, route);
  } else {
    navigate('/', { replace: true });
  }
}

subscribe(() => {
  applyGlobalSettings();
  renderChrome();
});

onRouteChange((route) => dispatchRoute(route));

// Initialize
if (!window.location.hash) {
  window.history.replaceState(null, '', '#/');
}
dispatchRoute(parseRoute());
