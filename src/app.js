/**
 * OpenReps — Open-Source Chess Analysis, Game Review & Opening Mastery Platform
 * Application Bootstrap, Liquid-Glass App Shell & SPA Router Dispatcher
 */

import { parseRoute, onRouteChange, navigate } from './core/router.js';
import { subscribe, getState, getSettings } from './core/storage.js';
import { autoSyncSavedAccounts } from './core/auto-sync.js';
import { warmStockfish, warmCloudEngine } from './engine/engine-client.js';
import { Sound } from './core/sound.js';
import { renderNavbar } from './components/navbar.js';
import { renderSidebar, renderMobileTabBar } from './components/sidebar.js';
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
import { renderSettings } from './views/settings.js';
import { renderGames } from './views/games.js';
import { renderPlayer } from './views/player.js';
import { renderReport } from './views/report.js';
import { renderBlunderPuzzles } from './views/blunder-puzzles.js';
import { renderPlayBots } from './views/play-bots.js';

const navbarRoot = document.getElementById('navbar-root');
const sidebarRoot = document.getElementById('sidebar-root');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const mobileTabbarRoot = document.getElementById('mobile-tabbar-root');
const progressBarRoot = document.getElementById('trainer-progress-bar-root');
const pageRoot = document.getElementById('page-root');

let activeCleanup = null;
let currentRoute = parseRoute();

const DESKTOP_BP = 1120;
let sidebarOpen = false;

function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth < DESKTOP_BP;
}

function isLandingRoute(route) {
  const first = route?.segments?.[0] || '';
  if (first === 'landing') return true;
  if (!first && !(getState().profile?.lastPlayerUser)) return true;
  return false;
}

function syncSidebarDom() {
  const landing = isLandingRoute(currentRoute);
  document.body.classList.toggle('is-landing', landing);
  document.body.classList.toggle('sidebar-open', sidebarOpen);
  if (sidebarBackdrop) {
    sidebarBackdrop.hidden = !(sidebarOpen && (isMobileViewport() || landing));
  }
}

function setSidebarOpen(next) {
  sidebarOpen = !!next;
  syncSidebarDom();
}

function toggleSidebar() {
  setSidebarOpen(!sidebarOpen);
}

function closeSidebarIfMobile() {
  if ((isMobileViewport() || isLandingRoute(currentRoute)) && sidebarOpen) {
    setSidebarOpen(false);
  }
}

sidebarBackdrop?.addEventListener('click', () => setSidebarOpen(false));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sidebarOpen && (isMobileViewport() || isLandingRoute(currentRoute))) {
    setSidebarOpen(false);
  }
});
let lastWasMobile = isMobileViewport();
window.addEventListener('resize', () => {
  const nowMobile = isMobileViewport();
  if (lastWasMobile && !nowMobile && !isLandingRoute(currentRoute)) {
    sidebarOpen = true;
  } else if (!lastWasMobile && nowMobile) {
    sidebarOpen = false;
  }
  lastWasMobile = nowMobile;
  syncSidebarDom();
});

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
  root.dataset.mobileTabBar = ['full', 'slim', 'hidden'].includes(s.mobileTabBar) ? s.mobileTabBar : 'full';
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
    meta.setAttribute('content', theme === 'dark' ? '#000000' : '#f5f5f7');
  }
}

systemThemeQuery?.addEventListener?.('change', () => {
  if (getSettings().theme === 'system') applyGlobalSettings();
});

function renderChrome() {
  renderNavbar(navbarRoot, currentRoute, { onToggleSidebar: toggleSidebar });
  renderSidebar(sidebarRoot, currentRoute, { closeIfMobile: closeSidebarIfMobile });
  renderMobileTabBar(mobileTabbarRoot, currentRoute);
  syncSidebarDom();
}

function dispatchRoute(route) {
  currentRoute = route;
  if (typeof activeCleanup === 'function') {
    try { activeCleanup(); } catch { /* ignore */ }
    activeCleanup = null;
  }
  closeModal();
  sidebarOpen = !isMobileViewport() && !isLandingRoute(route);
  progressBarRoot.innerHTML = '';
  pageRoot.innerHTML = '';
  window.scrollTo({ top: 0, behavior: 'instant' });

  applyGlobalSettings();
  renderChrome();

  const [first, second] = route.segments;

  if (!first || first === 'landing' || first === 'learn') {
    activeCleanup = renderHome(pageRoot, route);
  } else if (first === 'more') {
    activeCleanup = renderMore(pageRoot, route);
  } else if (first === 'settings') {
    activeCleanup = renderSettings(pageRoot, route);
  } else if (first === 'games') {
    activeCleanup = renderGames(pageRoot, route);
  } else if (first === 'player') {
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
  } else if (first === 'play') {
    activeCleanup = renderPlayBots(pageRoot, route);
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

if (!window.location.hash) {
  window.history.replaceState(null, '', '#/');
}
dispatchRoute(parseRoute());

// Automatically resync latest games on every page refresh and pre-warm Cloud Run + Stockfish 19 WASM
setTimeout(() => {
  autoSyncSavedAccounts({ limit: 40 });
  warmCloudEngine();
  warmStockfish();
}, 180);
