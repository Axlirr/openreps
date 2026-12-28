/**
 * OpenReps — Open-Source Chess Learning & Opening Mastery Platform
 * Application Bootstrap & SPA Router Dispatcher
 */

import { parseRoute, onRouteChange, navigate } from './core/router.js';
import { subscribe, getSettings } from './core/storage.js';
import { Sound } from './core/sound.js';
import { renderNavbar } from './components/navbar.js';
import { closeModal } from './components/modals.js';
import { renderHome } from './views/home.js';
import { renderTrainer } from './views/trainer.js';
import { renderRepertoireTree } from './views/tree.js';
import { renderAnalysis } from './views/analysis.js';
import { renderEndgames } from './views/endgames.js';
import { renderOpeningReview } from './views/opening-review.js';
import { renderCourseCreator } from './views/course-creator.js';
import { renderGuides } from './views/guides.js';
import { renderLeaderboards } from './views/leaderboards.js';
import { renderMore } from './views/more.js';

const navbarRoot = document.getElementById('navbar-root');
const progressBarRoot = document.getElementById('trainer-progress-bar-root');
const pageRoot = document.getElementById('page-root');

let activeCleanup = null;
let currentRoute = parseRoute();

function applyGlobalSettings() {
  const s = getSettings();
  Sound.enabled = s.sound !== false;
  document.documentElement.dataset.boardTheme = s.boardTheme || 'default';
  document.documentElement.dataset.boardSize = s.boardSize || 'large';
  document.documentElement.dataset.coachTextSize = s.coachTextSize || 'default';
  document.body.classList.toggle('zen-mode', !!s.zenMode);
}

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
