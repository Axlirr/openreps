/**
 * OpenReps Modals & Toast Notification System
 * Exports: showToast, openModal, closeModal, openSettingsModal, openDepthModal, openProfileModal
 */

import {
  getState,
  getSettings,
  updateSettings,
  updateProfile,
  getCourseProgress,
  setCourseDepth,
  resetCourseProgress,
  exportAllData,
  importAllData,
} from '../core/storage.js?v=20261229-prismglass1';
import { getDepthCounts } from '../data/courses.js?v=20261229-prismglass1';
import { getPieceSvgMarkup } from '../data/pieces.js?v=20261229-prismglass1';

// Swatch squares approximate each board theme (real square colours live in
// tokens.css); these literals are swatch data, not UI colours.
const BOARD_THEMES = [
  { id: 'default', label: 'Club', light: '#ece3cb', dark: '#5c7355' },
  { id: 'brown', label: 'Brown', light: '#efd9b5', dark: '#a97c50' },
  { id: 'green', label: 'Green', light: '#e9ecd8', dark: '#4f7a52' },
  { id: 'blue', label: 'Blue', light: '#e2e8e4', dark: '#5b7a94' },
  { id: 'dark-blue', label: 'Dark blue', light: '#e6e4d2', dark: '#3f5c78' },
  { id: 'grey', label: 'Grey', light: '#e8e8e8', dark: '#8a8f98' },
  { id: 'purple', label: 'Purple', light: '#e9e2f2', dark: '#7a5fa8' },
  { id: 'coral', label: 'Coral', light: '#f7e3d3', dark: '#d97b5f' },
  { id: 'teal', label: 'Teal', light: '#dceeed', dark: '#3f7d7a' },
  { id: 'walnut', label: 'Walnut', light: '#e8d3ae', dark: '#7a5230' },
  { id: 'ice', label: 'Ice', light: '#eef4f8', dark: '#9fc3d9' },
  { id: 'rose', label: 'Rose', light: '#f6e3e0', dark: '#b76e79' },
];

const PIECE_SETS = [
  { id: 'lichess', label: 'Classic' },
  { id: 'staunty', label: 'Walnut' },
  { id: 'ivory', label: 'Ivory' },
  { id: 'slate', label: 'Slate' },
  { id: 'forest', label: 'Forest' },
  { id: 'crimson', label: 'Crimson' },
];

const ACCENTS = [
  { id: 'blue', label: 'Cobalt' },
  { id: 'violet', label: 'Iris' },
  { id: 'green', label: 'Emerald' },
  { id: 'teal', label: 'Teal' },
  { id: 'amber', label: 'Amber' },
  { id: 'rose', label: 'Rose' },
];

const AVATARS = ['♞', '♜', '♝', '♟', '♛', '♚'];

const RATING_BANDS = [
  { id: 'under-800', range: '< 800', label: 'Beginner' },
  { id: '800-1200', range: '800–1200', label: 'Club Starter' },
  { id: '1200-1600', range: '1200–1600', label: 'Intermediate' },
  { id: '1600-2000', range: '1600–2000', label: 'Competitor' },
  { id: '2000-2200', range: '2000–2200', label: 'Candidate' },
  { id: '2200+', range: '2200+', label: 'Master Track' },
];

const CLOSE_ICON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ==========================================================================
   Toast Notifications
   ========================================================================== */

const TOAST_ICONS = {
  info: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="color:var(--accent-strong, var(--accent))" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`,
  success: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="color:var(--good)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>`,
  warning: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="color:var(--warn)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/></svg>`,
  error: `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" style="color:var(--bad)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/></svg>`,
};

export function showToast(message, type = 'info') {
  let root = document.getElementById('toast-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'toast-root';
    root.setAttribute('aria-live', 'polite');
    document.body.appendChild(root);
  }

  const safeType = ['info', 'success', 'warning', 'error'].includes(type) ? type : 'info';
  const toastEl = document.createElement('div');
  toastEl.className = `toast toast-${safeType}`;
  toastEl.setAttribute('role', 'status');
  toastEl.innerHTML = `${TOAST_ICONS[safeType]}<span>${escapeHtml(message)}</span>`;

  // Cap stack to 4 visible toasts
  while (root.children.length >= 4) {
    root.firstElementChild?.remove();
  }
  root.appendChild(toastEl);

  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    toastEl.classList.add('toast-leaving');
    setTimeout(() => toastEl.remove(), 190);
  };

  toastEl.addEventListener('click', dismiss);
  setTimeout(dismiss, 3400);
}

/* ==========================================================================
   Generic Modal Host (openModal / closeModal)
   ========================================================================== */

let activeEscHandler = null;
let lastFocusedEl = null;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (activeEscHandler) {
    window.removeEventListener('keydown', activeEscHandler);
    activeEscHandler = null;
  }
  if (root) {
    root.innerHTML = '';
  }
  document.body.style.overflow = '';
  if (lastFocusedEl && document.contains(lastFocusedEl)) lastFocusedEl.focus();
  lastFocusedEl = null;
}

export function openModal(html, onBind) {
  const opener = document.activeElement;
  closeModal();
  lastFocusedEl = opener;

  let root = document.getElementById('modal-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'modal-root';
    document.body.appendChild(root);
  }

  const hasPanelWrapper = /class=["'][^"']*\bmodal-panel\b/.test(html || '');
  const inner = hasPanelWrapper
    ? html
    : `<div class="modal-panel modal-sm" role="dialog" aria-modal="true"><div class="modal-body">${html}</div></div>`;

  root.innerHTML = `<div class="modal-backdrop" id="active-modal-backdrop">${inner}</div>`;
  document.body.style.overflow = 'hidden';

  const backdrop = root.querySelector('#active-modal-backdrop');
  const panel = root.querySelector('.modal-panel') || backdrop;

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeModal();
    }
  });

  panel?.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal());
  });

  activeEscHandler = (e) => {
    if (e.key === 'Escape') {
      closeModal();
      return;
    }
    if (e.key === 'Tab' && panel) {
      const focusables = Array.from(
        panel.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !panel.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !panel.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  window.addEventListener('keydown', activeEscHandler);

  if (typeof onBind === 'function') {
    onBind(panel, { close: closeModal });
  }

  // Move focus into the dialog so keyboard/screen-reader users land inside it
  const focusTarget =
    panel?.querySelector('[data-modal-close], button, input, select, textarea, [tabindex]') || panel;
  if (focusTarget) {
    if (!focusTarget.hasAttribute('tabindex') && focusTarget === panel) {
      focusTarget.setAttribute('tabindex', '-1');
    }
    focusTarget.focus();
  }
}

/* ==========================================================================
   2-Column Trainer & Platform Settings Modal
   ========================================================================== */

export function openSettingsModal({
  course = null,
  onChanged = null,
  onSelectLine = null,
  onResetCourse = null,
  onExportPgn = null,
  onCopyFen = null,
  onOpenLichess = null,
} = {}) {
  const s = getSettings();
  const cp = course ? getCourseProgress(course.id) : null;
  const counts = course ? getDepthCounts(course) : null;

  const html = `
    <div class="modal-panel modal-lg" role="dialog" aria-modal="true" aria-label="Settings">
      <div class="modal-header">
        <div>
          <h2 class="modal-title">
            <span></span>
            <span>Training &amp; Board Settings</span>
          </h2>
          <p class="modal-subtitle">Customize coaching feedback, board appearance, and study focus</p>
        </div>
        <button type="button" class="modal-close" data-modal-close aria-label="Close settings">${CLOSE_ICON}</button>
      </div>

      <div class="modal-body">
        <div class="settings-top-bar">
          <label class="setting-row" style="gap: 12px; cursor: pointer;">
            <span class="setting-label"> Sound effects</span>
            <span class="toggle-switch">
              <input type="checkbox" data-setting-toggle="sound" ${s.sound !== false ? 'checked' : ''} />
              <span class="toggle-track"></span>
            </span>
          </label>

          ${
            onSelectLine
              ? `<button type="button" class="btn btn-soft btn-sm" id="settings-select-line"> Select Line</button>`
              : `<span class="badge badge-violet">Local-First · Instant Save</span>`
          }
        </div>

        <div class="settings-grid">
          <!-- Column 1: Help & This Course -->
          <div style="display:flex;flex-direction:column;gap:14px;">
            <section class="settings-section">
              <div class="settings-section-title"> Help &amp; Coaching</div>

              <div class="setting-row-stack">
                <span class="setting-label">Coach notes</span>
                <div class="segmented" data-setting-seg="coachNotes">
                  <button type="button" class="seg-btn ${s.coachNotes === 'auto' ? 'active' : ''}" data-val="auto">Auto</button>
                  <button type="button" class="seg-btn ${s.coachNotes === 'every' ? 'active' : ''}" data-val="every">Every move</button>
                  <button type="button" class="seg-btn ${s.coachNotes === 'tap' ? 'active' : ''}" data-val="tap">On tap</button>
                </div>
              </div>

              <div class="setting-row-stack">
                <span class="setting-label">Arrows</span>
                <div class="segmented" data-setting-seg="arrows">
                  <button type="button" class="seg-btn ${s.arrows === 'off' ? 'active' : ''}" data-val="off">Off</button>
                  <button type="button" class="seg-btn ${s.arrows === 'with-notes' ? 'active' : ''}" data-val="with-notes">With notes</button>
                  <button type="button" class="seg-btn ${s.arrows === 'always' ? 'active' : ''}" data-val="always">Always</button>
                </div>
              </div>

              <div class="setting-row">
                <span class="setting-label">Evaluation bar</span>
                <label class="toggle-switch">
                  <input type="checkbox" data-setting-toggle="evalBar" ${s.evalBar !== false ? 'checked' : ''} />
                  <span class="toggle-track"></span>
                </label>
              </div>

              <div class="setting-row">
                <span class="setting-label">Coordinates</span>
                <label class="toggle-switch">
                  <input type="checkbox" data-setting-toggle="coordinates" ${s.coordinates !== false ? 'checked' : ''} />
                  <span class="toggle-track"></span>
                </label>
              </div>
            </section>

            ${
              course && counts
                ? `
                <section class="settings-section">
                  <div class="settings-section-title"> This Course</div>

                  <div class="setting-row-stack">
                    <span class="setting-label">How much to learn</span>
                    <div class="segmented" id="settings-course-depth">
                      <button type="button" class="seg-btn ${cp.depth === 'essentials' ? 'active' : ''}" data-depth="essentials">Start small (${counts.essentials})</button>
                      <button type="button" class="seg-btn ${cp.depth === 'advanced' ? 'active' : ''}" data-depth="advanced">Learn more (${counts.advanced})</button>
                      <button type="button" class="seg-btn ${cp.depth === 'full' ? 'active' : ''}" data-depth="full">Learn everything (${counts.full})</button>
                    </div>
                  </div>

                  <div class="setting-row">
                    <div>
                      <div class="setting-label">Skip shared start</div>
                      <div class="setting-hint">Auto-play common opening prefix</div>
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" data-setting-toggle="skipSharedStart" ${s.skipSharedStart ? 'checked' : ''} />
                      <span class="toggle-track"></span>
                    </label>
                  </div>
                </section>
              `
                : ''
            }

            <section class="settings-section">
              <div class="settings-section-title"> Focus &amp; Feel</div>

              <div class="setting-row">
                <span class="setting-label">Celebration confetti</span>
                <label class="toggle-switch">
                  <input type="checkbox" data-setting-toggle="confetti" ${s.confetti !== false ? 'checked' : ''} />
                  <span class="toggle-track"></span>
                </label>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-label">Zen Focus Mode</div>
                  <div class="setting-hint">Hide top navigation bar while training</div>
                </div>
                <label class="toggle-switch">
                  <input type="checkbox" data-setting-toggle="zenMode" ${s.zenMode ? 'checked' : ''} />
                  <span class="toggle-track"></span>
                </label>
              </div>
            </section>
          </div>

          <!-- Column 2: Looks -->
          <div style="display:flex;flex-direction:column;gap:14px;">
            <section class="settings-section">
              <div class="settings-section-title"> Appearance</div>

              <div class="setting-row-stack">
                <span class="setting-label">Theme</span>
                <div class="segmented" data-setting-seg="theme">
                  <button type="button" class="seg-btn ${s.theme === 'light' ? 'active' : ''}" data-val="light">Light</button>
                  <button type="button" class="seg-btn ${(s.theme || 'dark') === 'dark' ? 'active' : ''}" data-val="dark">Dark</button>
                  <button type="button" class="seg-btn ${s.theme === 'system' ? 'active' : ''}" data-val="system">System</button>
                </div>
              </div>

              <div class="setting-row-stack">
                <span class="setting-label">Accent colour</span>
                <div class="segmented" data-setting-seg="accent">
                  ${ACCENTS.map(
                    (a) => `
                    <button type="button" class="seg-btn ${(s.accent || 'blue') === a.id ? 'active' : ''}" data-val="${a.id}">${a.label}</button>
                  `
                  ).join('')}
                </div>
              </div>
            </section>

            <section class="settings-section">
              <div class="settings-section-title"> Looks &amp; Geometry</div>

              <div class="setting-row-stack">
                <span class="setting-label">Board theme</span>
                <div class="theme-swatches" id="settings-board-themes">
                  ${BOARD_THEMES.map(
                    (t) => `
                    <button type="button" class="theme-swatch ${(s.boardTheme || 'default') === t.id ? 'active' : ''}" data-theme="${t.id}">
                      <span class="theme-swatch-grid">
                        <span style="background:${t.light}"></span>
                        <span style="background:${t.dark}"></span>
                        <span style="background:${t.dark}"></span>
                        <span style="background:${t.light}"></span>
                      </span>
                      <span>${t.label}</span>
                    </button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="setting-row-stack">
                <span class="setting-label">Piece set</span>
                <div class="segmented" data-setting-seg="pieceSet">
                  ${PIECE_SETS.map(
                    (ps) => `
                    <button type="button" class="seg-btn ${(s.pieceSet || 'lichess') === ps.id ? 'active' : ''}" data-val="${ps.id}">
                      <span style="width:18px;height:18px;display:inline-block;">${getPieceSvgMarkup('w', 'n', ps.id)}</span>
                      <span>${ps.label}</span>
                    </button>
                  `
                  ).join('')}
                </div>
              </div>

              <div class="setting-row-stack">
                <span class="setting-label">Board size</span>
                <div class="segmented" data-setting-seg="boardSize">
                  <button type="button" class="seg-btn ${s.boardSize === 'small' ? 'active' : ''}" data-val="small">Small</button>
                  <button type="button" class="seg-btn ${s.boardSize === 'medium' ? 'active' : ''}" data-val="medium">Medium</button>
                  <button type="button" class="seg-btn ${(s.boardSize || 'large') === 'large' ? 'active' : ''}" data-val="large">Large</button>
                  <button type="button" class="seg-btn ${s.boardSize === 'full' ? 'active' : ''}" data-val="full">Full</button>
                </div>
              </div>

              <div class="setting-row-stack">
                <span class="setting-label">Coach text size</span>
                <div class="segmented" data-setting-seg="coachTextSize">
                  <button type="button" class="seg-btn ${(s.coachTextSize || 'default') === 'default' ? 'active' : ''}" data-val="default">Default</button>
                  <button type="button" class="seg-btn ${s.coachTextSize === 'large' ? 'active' : ''}" data-val="large">Large</button>
                  <button type="button" class="seg-btn ${s.coachTextSize === 'xl' ? 'active' : ''}" data-val="xl">XL</button>
                </div>
              </div>
            </section>

            <section class="settings-section">
              <div class="settings-section-title"> Share &amp; Data</div>
              <div class="settings-share-row">
                ${
                  onOpenLichess
                    ? `<button type="button" class="btn btn-soft btn-sm" id="settings-open-lichess">♞ Open in Lichess</button>`
                    : ''
                }
                ${
                  onCopyFen
                    ? `<button type="button" class="btn btn-soft btn-sm" id="settings-copy-fen"> Copy FEN</button>`
                    : ''
                }
                ${
                  onExportPgn
                    ? `<button type="button" class="btn btn-soft btn-sm" id="settings-export-pgn"> Export PGN</button>`
                    : ''
                }
                ${
                  course || onResetCourse
                    ? `<button type="button" class="btn btn-rose btn-sm" id="settings-reset-course"> Reset course progress</button>`
                    : ''
                }
              </div>
            </section>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <a class="btn btn-soft btn-sm" href="#/settings" id="settings-open-all">Open all settings</a>
        <button type="button" class="btn btn-primary btn-sm" data-modal-close>Done</button>
      </div>
    </div>
  `;

  openModal(html, (panel) => {
    const notify = () => {
      if (typeof onChanged === 'function') onChanged(getSettings());
    };

    // Toggle switches
    panel.querySelectorAll('[data-setting-toggle]').forEach((input) => {
      input.addEventListener('change', () => {
        const key = input.dataset.settingToggle;
        updateSettings({ [key]: input.checked });
        notify();
      });
    });

    // Segmented settings controls
    panel.querySelectorAll('[data-setting-seg]').forEach((group) => {
      const key = group.dataset.settingSeg;
      group.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          group.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          updateSettings({ [key]: btn.dataset.val });
          notify();
        });
      });
    });

    // Board theme swatches
    const swatchGroup = panel.querySelector('#settings-board-themes');
    swatchGroup?.querySelectorAll('.theme-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        swatchGroup.querySelectorAll('.theme-swatch').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        updateSettings({ boardTheme: btn.dataset.theme });
        notify();
      });
    });

    // Course training depth
    const depthGroup = panel.querySelector('#settings-course-depth');
    depthGroup?.querySelectorAll('[data-depth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        depthGroup.querySelectorAll('[data-depth]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (course) {
          setCourseDepth(course.id, btn.dataset.depth);
          notify();
        }
      });
    });

    // Full settings page (close first so the modal does not cover it)
    panel.querySelector('#settings-open-all')?.addEventListener('click', () => {
      closeModal();
    });

    // Action buttons
    panel.querySelector('#settings-select-line')?.addEventListener('click', () => {
      if (course && Array.isArray(course.lines) && course.lines.length && typeof onSelectLine === 'function') {
        openLineSelectorModal(course, (lineId) => {
          onSelectLine(lineId);
        });
      } else {
        closeModal();
        if (typeof onSelectLine === 'function') onSelectLine();
      }
    });

    panel.querySelector('#settings-open-lichess')?.addEventListener('click', () => {
      if (typeof onOpenLichess === 'function') onOpenLichess();
    });

    panel.querySelector('#settings-copy-fen')?.addEventListener('click', () => {
      if (typeof onCopyFen === 'function') onCopyFen();
    });

    panel.querySelector('#settings-export-pgn')?.addEventListener('click', () => {
      if (typeof onExportPgn === 'function') onExportPgn();
    });

    // Two-tap safe course reset
    const resetBtn = panel.querySelector('#settings-reset-course');
    if (resetBtn) {
      let armed = false;
      resetBtn.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          resetBtn.textContent = ' Click again to confirm reset';
          return;
        }
        if (typeof onResetCourse === 'function') {
          onResetCourse();
        } else if (course) {
          resetCourseProgress(course.id);
          showToast('Course progress reset.', 'warning');
        }
        closeModal();
        notify();
      });
    }
  });
}

function openLineSelectorModal(course, onPickLine) {
  const cp = getCourseProgress(course.id);
  const lines = course.lines || [];

  const renderRows = (query = '') => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? lines.filter(
          (l) =>
            (l.name || '').toLowerCase().includes(q) ||
            (l.moves || []).join(' ').toLowerCase().includes(q)
        )
      : lines;

    if (!filtered.length) {
      return `<div style="text-align:center;padding:24px;color:var(--fg-muted);font-size:0.88rem;">No lines match "${escapeHtml(query)}".</div>`;
    }

    return filtered
      .map((l, idx) => {
        const discovered = Boolean(cp.discovered?.[l.id]);
        const tierLabel = l.tier || 'essentials';
        const preview = (l.moves || []).slice(0, 8).join(' ');
        return `
          <button type="button" class="line-row" data-pick-line="${escapeHtml(l.id)}" style="text-align:left;width:100%;">
            <div style="display:flex;flex-direction:column;gap:3px;min-width:0;">
              <div style="font-size:0.9rem;font-weight:800;color:var(--fg);display:flex;align-items:center;gap:7px;">
                <span class="mono" style="font-size:0.74rem;color:var(--fg-subtle);">#${idx + 1}</span>
                <span>${escapeHtml(l.name || `Line ${idx + 1}`)}</span>
              </div>
              <div class="mono" style="font-size:0.75rem;color:var(--fg-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(preview)}${(l.moves || []).length > 8 ? ' …' : ''}</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <span class="badge ${tierLabel === 'essentials' ? 'badge-emerald' : tierLabel === 'advanced' ? 'badge-violet' : 'badge-amber'}">${escapeHtml(tierLabel)}</span>
              ${discovered ? `<span class="badge badge-cyan">✓</span>` : ''}
            </div>
          </button>
        `;
      })
      .join('');
  };

  const html = `
    <div class="modal-panel modal-lg" role="dialog" aria-modal="true" aria-label="Select Line">
      <div class="modal-header">
        <div>
          <h2 class="modal-title"> Select Line — ${escapeHtml(course.title)}</h2>
          <p class="modal-subtitle">Jump directly to any variation (${lines.length} total lines)</p>
        </div>
        <button type="button" class="modal-close" data-modal-close aria-label="Close">${CLOSE_ICON}</button>
      </div>

      <div class="modal-body">
        <input type="search" class="input" id="line-picker-search" aria-label="Filter lines by variation name or moves" placeholder="Filter by variation name or moves (e.g. Fried Liver, Nf6)..." />
        <div class="line-selector-list" id="line-picker-list">${renderRows('')}</div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost btn-sm" data-modal-close>Cancel</button>
      </div>
    </div>
  `;

  openModal(html, (panel) => {
    const searchEl = panel.querySelector('#line-picker-search');
    const listEl = panel.querySelector('#line-picker-list');

    const bindRows = () => {
      listEl?.querySelectorAll('[data-pick-line]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lineId = btn.dataset.pickLine;
          closeModal();
          if (typeof onPickLine === 'function') onPickLine(lineId);
        });
      });
    };

    bindRows();
    searchEl?.addEventListener('input', () => {
      if (listEl) {
        listEl.innerHTML = renderRows(searchEl.value);
        bindRows();
      }
    });
  });
}

/* ==========================================================================
   Choose Your Training Depth Modal
   ========================================================================== */

export function openDepthModal(course, currentDepth = 'essentials', onSelect = null) {
  if (!course) return;
  const counts = getDepthCounts(course);
  let selected = currentDepth || 'essentials';

  const tiers = [
    {
      id: 'essentials',
      icon: '',
      title: 'Start small',
      count: counts.essentials,
      desc: 'The moves you will see most often. Best place to begin.',
    },
    {
      id: 'advanced',
      icon: '',
      title: 'Learn more',
      count: counts.advanced,
      desc: 'More moves, for when the first set feels easy.',
    },
    {
      id: 'full',
      icon: '',
      title: 'Learn everything',
      count: counts.full,
      desc: 'Every move we have, even the rare ones.',
    },
  ];

  const html = `
    <div class="modal-panel modal-lg" role="dialog" aria-modal="true" aria-label="How much do you want to learn">
      <div class="modal-header">
        <div>
          <h2 class="modal-title">How much do you want to learn?</h2>
          <p class="modal-subtitle">${escapeHtml(course.title)} — you can change this any time</p>
        </div>
        <button type="button" class="modal-close" data-modal-close aria-label="Close">${CLOSE_ICON}</button>
      </div>

      <div class="modal-body">
        <div class="depth-grid" id="depth-cards">
          ${tiers
            .map(
              (t) => `
              <button type="button" class="depth-card ${selected === t.id ? 'active' : ''}" data-depth-choice="${t.id}">
                <span class="depth-card-icon">${t.icon}</span>
                <span class="depth-card-title">${t.title}</span>
                <span class="depth-card-count">${t.count} line${t.count === 1 ? '' : 's'}</span>
                <span class="depth-card-desc">${t.desc}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost btn-sm" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="depth-confirm-btn">Save and start →</button>
      </div>
    </div>
  `;

  openModal(html, (panel) => {
    const cards = panel.querySelectorAll('[data-depth-choice]');
    cards.forEach((card) => {
      card.addEventListener('click', () => {
        selected = card.dataset.depthChoice;
        cards.forEach((c) => c.classList.toggle('active', c === card));
      });
    });

    panel.querySelector('#depth-confirm-btn')?.addEventListener('click', () => {
      setCourseDepth(course.id, selected);
      closeModal();
      if (typeof onSelect === 'function') {
        onSelect(selected);
      }
    });
  });
}

/* ==========================================================================
   Local Player Profile & Data Portability Modal
   ========================================================================== */

export function openProfileModal() {
  const { profile } = getState();
  let selectedAvatar = profile.avatar || '♞';
  let selectedBand = profile.ratingBand || '800-1200';

  const html = `
    <div class="modal-panel" role="dialog" aria-modal="true" aria-label="Player Profile and Backup">
      <div class="modal-header">
        <div>
          <h2 class="modal-title">
            <span>${escapeHtml(selectedAvatar)}</span>
            <span>Player Profile &amp; Data Portability</span>
          </h2>
          <p class="modal-subtitle">100% local-first storage — your repertoire belongs entirely to you</p>
        </div>
        <button type="button" class="modal-close" data-modal-close aria-label="Close">${CLOSE_ICON}</button>
      </div>

      <div class="modal-body">
        <div class="form-group">
          <label class="form-label" for="profile-name-input">Display Name</label>
          <input type="text"
                 id="profile-name-input"
                 class="input"
                 maxlength="32"
                 placeholder="Enter your name or handle"
                 value="${escapeHtml(profile.name || 'Guest Player')}" />
        </div>

        <div class="form-group">
          <span class="form-label">Avatar Badge</span>
          <div class="profile-avatar-grid" id="profile-avatar-grid">
            ${AVATARS.map(
              (emoji) => `
              <button type="button" class="avatar-option ${selectedAvatar === emoji ? 'active' : ''}" data-avatar="${emoji}" aria-label="Choose avatar ${emoji}">${emoji}</button>
            `
            ).join('')}
          </div>
        </div>

        <div class="form-group">
          <span class="form-label">Rating Goal Band</span>
          <div class="rating-band-grid" id="profile-band-grid">
            ${RATING_BANDS.map(
              (band) => `
              <button type="button" class="rating-band-card ${selectedBand === band.id ? 'active' : ''}" data-band="${band.id}">
                <span class="rating-band-range">${band.range}</span>
                <span class="rating-band-label">${band.label}</span>
              </button>
            `
            ).join('')}
          </div>
        </div>

        <div class="profile-links-grid">
          <div class="form-group">
            <label class="form-label" for="profile-chesscom-input">Chess.com Username</label>
            <input type="text"
                   id="profile-chesscom-input"
                   class="input"
                   placeholder="e.g. hikaru"
                   value="${escapeHtml(profile.chessComUser || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="profile-lichess-input">Lichess Username</label>
            <input type="text"
                   id="profile-lichess-input"
                   class="input"
                   placeholder="e.g. DrNykterstein"
                   value="${escapeHtml(profile.lichessUser || '')}" />
          </div>
        </div>

        <div class="portability-box">
          <div>
            <div class="setting-label" style="color: var(--accent);"> Data Portability &amp; Backup</div>
            <div class="setting-hint">Export all FSRS schedules, streaks, Elo history, and custom courses as JSON, or restore on any device.</div>
          </div>
          <div class="portability-actions">
            <button type="button" class="btn btn-soft btn-sm" id="profile-download-backup"> Download JSON Backup</button>
            <label class="btn btn-soft btn-sm" style="cursor:pointer;">
               Restore from JSON
              <input type="file" id="profile-restore-input" accept=".json,application/json" style="display:none;" />
            </label>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost btn-sm" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-emerald" id="profile-save-btn">Save Profile</button>
      </div>
    </div>
  `;

  openModal(html, (panel) => {
    const avatarBtns = panel.querySelectorAll('[data-avatar]');
    avatarBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedAvatar = btn.dataset.avatar;
        avatarBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const bandBtns = panel.querySelectorAll('[data-band]');
    bandBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedBand = btn.dataset.band;
        bandBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    panel.querySelector('#profile-save-btn')?.addEventListener('click', () => {
      const nameVal = panel.querySelector('#profile-name-input')?.value.trim() || 'Guest Player';
      const chessComUser = panel.querySelector('#profile-chesscom-input')?.value.trim() || '';
      const lichessUser = panel.querySelector('#profile-lichess-input')?.value.trim() || '';

      updateProfile({
        name: nameVal,
        avatar: selectedAvatar,
        ratingBand: selectedBand,
        chessComUser,
        lichessUser,
        onboarded: true,
      });

      showToast('Profile saved!', 'success');
      closeModal();
    });

    panel.querySelector('#profile-download-backup')?.addEventListener('click', () => {
      try {
        const json = exportAllData();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const dateTag = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `openreps-backup-${dateTag}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Backup JSON downloaded!', 'success');
      } catch (err) {
        showToast(err?.message || 'Failed to export backup.', 'error');
      }
    });

    const restoreInput = panel.querySelector('#profile-restore-input');
    restoreInput?.addEventListener('change', async () => {
      const file = restoreInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        importAllData(text);
        showToast('Backup restored successfully!', 'success');
        closeModal();
      } catch (err) {
        showToast(err?.message || 'Invalid OpenReps backup JSON file.', 'error');
      } finally {
        restoreInput.value = '';
      }
    });
  });
}
