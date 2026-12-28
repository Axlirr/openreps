/**
 * OpenReps Interactive Chessboard & Mini-Board Thumbnail Renderer
 * Supports drag-and-drop (floating ghost), click-to-move, inline promotion picker,
 * SVG vector arrows (straight & knight L-bends), square highlights, move badges,
 * right-click analysis drawings, and blindfold mode with timed peek.
 */

import { Chess, START_FEN, idxToSq } from '../core/chess.js';
import { getPieceSvgMarkup } from '../data/pieces.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const SEMANTIC_HIGHLIGHTS = new Set(['hint', 'correct', 'wrong', 'selected', 'gap']);

function normalizeLastMove(lm) {
  if (!lm) return null;
  if (Array.isArray(lm) && lm.length >= 2) return [lm[0], lm[1]];
  if (typeof lm === 'object' && lm.from && lm.to) return [lm.from, lm.to];
  return null;
}

const COLOR_MAP = {
  emerald: '#10b981',
  green: '#10b981',
  violet: '#7c5cff',
  purple: '#7c5cff',
  amber: '#f59e0b',
  orange: '#f59e0b',
  gold: '#fbbf24',
  yellow: '#facc15',
  rose: '#f43f5e',
  red: '#f43f5e',
  cyan: '#06b6d4',
  blue: '#3b82f6',
};

function resolveColor(color, fallback = '#10b981') {
  if (!color) return fallback;
  return COLOR_MAP[String(color).toLowerCase()] || color;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseFenBoard(fen) {
  const board = new Array(64).fill(null);
  const placement = (fen || START_FEN).trim().split(/\s+/)[0] || '';
  const rows = placement.split('/');
  if (rows.length !== 8) return parseFenBoard(START_FEN);

  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        f += parseInt(ch, 10);
      } else {
        const lower = ch.toLowerCase();
        if ('pnbrqk'.includes(lower) && f < 8) {
          board[r * 8 + f] = {
            type: lower,
            color: ch === lower ? 'b' : 'w',
          };
          f++;
        }
      }
    }
  }
  return board;
}

function sqToDisplayRC(sq, orientation) {
  if (!sq || sq.length !== 2) return null;
  const f = sq.charCodeAt(0) - 97;
  const rankNum = parseInt(sq[1], 10);
  if (f < 0 || f > 7 || rankNum < 1 || rankNum > 8 || Number.isNaN(rankNum)) return null;
  const boardRow = 8 - rankNum; // 0 = rank 8, 7 = rank 1
  const boardCol = f;
  if (orientation === 'b') {
    return { row: 7 - boardRow, col: 7 - boardCol };
  }
  return { row: boardRow, col: boardCol };
}

function displayRCToSq(row, col, orientation) {
  if (row < 0 || row > 7 || col < 0 || col > 7) return null;
  const boardRow = orientation === 'b' ? 7 - row : row;
  const boardCol = orientation === 'b' ? 7 - col : col;
  return FILES[boardCol] + String(8 - boardRow);
}

/**
 * Render a crisp, non-interactive 8x8 mini chessboard thumbnail (course cards & guides).
 */
export function renderMiniBoardHtml(fen, orientation = 'w', theme = 'default', pieceSet = 'lichess') {
  const board = parseFenBoard(fen || START_FEN);
  const safeTheme = escapeHtml(theme || 'default');
  let html = `<div class="mini-board board-theme-${safeTheme}" data-board-theme="${safeTheme}" aria-hidden="true">`;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const boardRow = orientation === 'b' ? 7 - row : row;
      const boardCol = orientation === 'b' ? 7 - col : col;
      const isLight = (boardRow + boardCol) % 2 === 0;
      const piece = board[boardRow * 8 + boardCol];
      html += `<div class="mini-sq ${isLight ? 'light' : 'dark'}">`;
      if (piece) {
        html += `<span class="mini-piece">${getPieceSvgMarkup(piece.color, piece.type, pieceSet)}</span>`;
      }
      html += `</div>`;
    }
  }

  html += `</div>`;
  return html;
}

/**
 * Build SVG markup for a sharp vector chess arrow (supports straight & knight L-shape).
 */
function buildArrowSvg(fromSq, toSq, color, orientation, opacity = 0.86) {
  const p1 = sqToDisplayRC(fromSq, orientation);
  const p2 = sqToDisplayRC(toSq, orientation);
  if (!p1 || !p2 || (p1.row === p2.row && p1.col === p2.col)) return '';

  const fill = resolveColor(color, '#10b981');
  const x1 = p1.col * 100 + 50;
  const y1 = p1.row * 100 + 50;
  const x2 = p2.col * 100 + 50;
  const y2 = p2.row * 100 + 50;

  const dc = Math.abs(p2.col - p1.col);
  const dr = Math.abs(p2.row - p1.row);
  const isKnight = (dc === 1 && dr === 2) || (dc === 2 && dr === 1);

  const headLen = 36;
  const headHalfW = 23;
  const shaftW = 16;

  if (isKnight) {
    // Go along the 2-square axis first, then turn 90 degrees to destination
    const elbowX = dc === 2 ? x2 : x1;
    const elbowY = dc === 2 ? y1 : y2;

    const d1x = elbowX - x1;
    const d1y = elbowY - y1;
    const l1 = Math.hypot(d1x, d1y) || 1;
    const sx = x1 + (d1x / l1) * 18;
    const sy = y1 + (d1y / l1) * 18;

    const d2x = x2 - elbowX;
    const d2y = y2 - elbowY;
    const l2 = Math.hypot(d2x, d2y) || 1;
    const ux = d2x / l2;
    const uy = d2y / l2;
    const px = -uy;
    const py = ux;

    const tipX = x2 - ux * 12;
    const tipY = y2 - uy * 12;
    const baseX = tipX - ux * headLen;
    const baseY = tipY - uy * headLen;
    const shaftEndX = baseX + ux * 4;
    const shaftEndY = baseY + uy * 4;

    const leftX = baseX + px * headHalfW;
    const leftY = baseY + py * headHalfW;
    const rightX = baseX - px * headHalfW;
    const rightY = baseY - py * headHalfW;

    return `
      <g opacity="${opacity}" style="filter: drop-shadow(0 3px 5px rgba(0,0,0,0.42))">
        <path d="M ${sx} ${sy} L ${elbowX} ${elbowY} L ${shaftEndX} ${shaftEndY}"
              fill="none" stroke="${fill}" stroke-width="${shaftW}" stroke-linecap="round" stroke-linejoin="round" />
        <polygon points="${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}" fill="${fill}" />
      </g>
    `;
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const startOffset = Math.min(20, len * 0.22);
  const tipOffset = Math.min(13, len * 0.14);
  const sx = x1 + ux * startOffset;
  const sy = y1 + uy * startOffset;
  const tipX = x2 - ux * tipOffset;
  const tipY = y2 - uy * tipOffset;
  const effHeadLen = Math.min(headLen, len * 0.42);
  const baseX = tipX - ux * effHeadLen;
  const baseY = tipY - uy * effHeadLen;
  const shaftEndX = baseX + ux * 4;
  const shaftEndY = baseY + uy * 4;

  const leftX = baseX + px * headHalfW;
  const leftY = baseY + py * headHalfW;
  const rightX = baseX - px * headHalfW;
  const rightY = baseY - py * headHalfW;

  return `
    <g opacity="${opacity}" style="filter: drop-shadow(0 3px 5px rgba(0,0,0,0.42))">
      <line x1="${sx}" y1="${sy}" x2="${shaftEndX}" y2="${shaftEndY}"
            stroke="${fill}" stroke-width="${shaftW}" stroke-linecap="round" />
      <polygon points="${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}" fill="${fill}" />
    </g>
  `;
}

export class Chessboard {
  constructor(containerEl, options = {}) {
    if (!containerEl) {
      throw new Error('Chessboard requires a valid container element.');
    }
    this._container = containerEl;
    this._options = {
      orientation: 'w',
      interactive: true,
      showCoords: true,
      theme: 'default',
      pieceSet: 'lichess',
      blindfold: false,
      getLegalMoves: null,
      onMove: null,
      onSquareClick: null,
      ...options,
    };

    this._fen = START_FEN;
    this._boardMap = new Map(); // sq -> { type, color }
    this._lastMove = null; // [from, to] | null
    this._checkSq = null;

    // Programmatic annotations
    this._arrows = []; // [{ from, to, color }]
    this._highlights = {}; // { [sq]: 'hint' | 'correct' | 'wrong' | 'selected' | 'gap' }
    this._badges = new Map(); // sq -> { symbol, color }

    // User right-click drawings
    this._userArrows = []; // [{ from, to, color }]
    this._userHighlights = new Map(); // sq -> 'amber' | 'emerald' | 'rose'
    this._rightDrag = null; // { startSq, hoverSq, color }

    // Selection & pointer drag state
    this._selectedSq = null;
    this._legalMoves = []; // normalized moves from selected square
    this._drag = null; // { sq, pointerId, startX, startY, active, ghostEl, hoverSq, wasAlreadySelected }
    this._pendingPromo = null; // { from, to, color }
    this._peekTimer = null;
    this._destroyed = false;

    this._buildDom();
    this._bindEvents();
    this.setPosition(START_FEN);
  }

  _buildDom() {
    const safeTheme = escapeHtml(this._options.theme || 'default');
    this._container.innerHTML = `
      <div class="chessboard-wrap">
        <div class="chessboard-frame board-theme-${safeTheme}" data-board-theme="${safeTheme}">
          <div class="chessboard ${this._options.interactive ? 'interactive' : ''} ${this._options.showCoords ? '' : 'hide-coords'} ${this._options.blindfold ? 'blindfold' : ''}"></div>
          <svg class="cb-arrow-layer" viewBox="0 0 800 800" preserveAspectRatio="none" aria-hidden="true"></svg>
          <div class="cb-promo-slot"></div>
        </div>
      </div>
    `;

    this._frameEl = this._container.querySelector('.chessboard-frame');
    this._boardEl = this._container.querySelector('.chessboard');
    this._arrowSvgEl = this._container.querySelector('.cb-arrow-layer');
    this._promoSlotEl = this._container.querySelector('.cb-promo-slot');
  }

  _bindEvents() {
    this._onContextMenu = (e) => {
      e.preventDefault();
    };
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerUp = (e) => this._handlePointerUp(e);
    this._onKeyDown = (e) => {
      if (e.key === 'Escape' && this._pendingPromo) {
        this._closePromotion();
      }
    };

    this._boardEl.addEventListener('contextmenu', this._onContextMenu);
    this._boardEl.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  _detectCheckSq(fen) {
    try {
      const g = new Chess(fen);
      if (g.inCheck(g.turn)) {
        const kIdx = g.findKing(g.turn);
        return kIdx >= 0 ? idxToSq(kIdx) : null;
      }
    } catch {
      // Ignore malformed FENs gracefully
    }
    return null;
  }

  _computeLegalMoves(sq) {
    if (!sq) return [];
    if (typeof this._options.getLegalMoves === 'function') {
      const raw = this._options.getLegalMoves(sq) || [];
      return raw
        .filter((m) => m && m.to)
        .map((m) => ({
          from: m.from || sq,
          to: m.to,
          promotion: m.promotion || null,
          captured: m.captured || null,
        }));
    }
    try {
      const g = new Chess(this._fen);
      return g.moves({ square: sq, verbose: true }).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion || null,
        captured: m.captured || null,
      }));
    } catch {
      return [];
    }
  }

  _pointToSq(clientX, clientY) {
    const rect = this._boardEl.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX >= rect.right ||
      clientY < rect.top ||
      clientY >= rect.bottom
    ) {
      return null;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    return displayRCToSq(row, col, this._options.orientation);
  }

  _getRightClickColor(e) {
    if (e.shiftKey) return 'emerald';
    if (e.altKey) return 'rose';
    if (e.ctrlKey || e.metaKey) return 'cyan';
    return 'amber';
  }

  _handlePointerDown(e) {
    if (this._destroyed) return;
    const sq = this._pointToSq(e.clientX, e.clientY);
    if (!sq) return;

    // Right-click drawing (Lichess / Chess.com style)
    if (e.button === 2) {
      e.preventDefault();
      this._rightDrag = {
        startSq: sq,
        hoverSq: sq,
        color: this._getRightClickColor(e),
      };
      return;
    }

    // Left button only beyond this point
    if (e.button !== 0) return;

    // Dismiss user right-click annotations on left click
    if (this._userArrows.length || this._userHighlights.size) {
      this._userArrows = [];
      this._userHighlights.clear();
      this._renderBoard();
      this._renderArrows();
    }

    if (this._pendingPromo) {
      this._closePromotion();
      return;
    }

    if (typeof this._options.onSquareClick === 'function') {
      this._options.onSquareClick(sq);
    }

    if (!this._options.interactive) return;

    // If a piece is selected and the clicked square is a legal destination -> move!
    if (this._selectedSq && this._legalMoves.some((m) => m.to === sq)) {
      this._attemptMove(this._selectedSq, sq);
      return;
    }

    // Check if this square has a movable piece
    const piece = this._boardMap.get(sq);
    const legal = piece ? this._computeLegalMoves(sq) : [];

    if (piece && legal.length > 0) {
      e.preventDefault();
      const wasAlreadySelected = this._selectedSq === sq;
      this._selectedSq = sq;
      this._legalMoves = legal;
      this._renderBoard();

      this._drag = {
        sq,
        piece,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        ghostEl: null,
        hoverSq: sq,
        wasAlreadySelected,
      };
    } else {
      if (this._selectedSq) {
        this._clearSelection();
      }
    }
  }

  _handlePointerMove(e) {
    if (this._destroyed) return;

    // Right-drag preview arrow
    if (this._rightDrag) {
      const hoverSq = this._pointToSq(e.clientX, e.clientY);
      if (hoverSq && hoverSq !== this._rightDrag.hoverSq) {
        this._rightDrag.hoverSq = hoverSq;
        this._renderArrows();
      }
      return;
    }

    if (!this._drag || e.pointerId !== this._drag.pointerId) return;

    const dist = Math.hypot(e.clientX - this._drag.startX, e.clientY - this._drag.startY);
    if (!this._drag.active && dist >= 5) {
      this._startDragGhost(e);
    }

    if (this._drag.active && this._drag.ghostEl) {
      const half = this._drag.size / 2;
      this._drag.ghostEl.style.transform = `translate3d(${e.clientX - half}px, ${e.clientY - half}px, 0)`;

      const hoverSq = this._pointToSq(e.clientX, e.clientY);
      if (hoverSq !== this._drag.hoverSq) {
        if (this._drag.hoverSq) {
          const prevEl = this._boardEl.querySelector(`[data-sq="${this._drag.hoverSq}"]`);
          prevEl?.classList.remove('drag-over');
        }
        this._drag.hoverSq = hoverSq;
        if (hoverSq) {
          const nextEl = this._boardEl.querySelector(`[data-sq="${hoverSq}"]`);
          nextEl?.classList.add('drag-over');
        }
      }
    }
  }

  _handlePointerUp(e) {
    if (this._destroyed) return;

    // Complete right-click square highlight or arrow
    if (this._rightDrag && (e.button === 2 || e.type === 'pointercancel')) {
      const { startSq, color } = this._rightDrag;
      const endSq = this._pointToSq(e.clientX, e.clientY) || this._rightDrag.hoverSq;
      this._rightDrag = null;

      if (endSq && startSq === endSq) {
        const hlColor = color === 'cyan' ? 'emerald' : color;
        if (this._userHighlights.get(startSq) === hlColor) {
          this._userHighlights.delete(startSq);
        } else {
          this._userHighlights.set(startSq, hlColor);
        }
        this._renderBoard();
      } else if (endSq && startSq !== endSq) {
        const idx = this._userArrows.findIndex(
          (a) => a.from === startSq && a.to === endSq && a.color === color
        );
        if (idx >= 0) {
          this._userArrows.splice(idx, 1);
        } else {
          this._userArrows.push({ from: startSq, to: endSq, color });
        }
      }
      this._renderArrows();
      return;
    }

    if (!this._drag || e.pointerId !== this._drag.pointerId) return;

    const drag = this._drag;
    this._cleanupDragVisuals();
    this._drag = null;

    if (drag.active) {
      const dropSq = this._pointToSq(e.clientX, e.clientY);
      if (dropSq && dropSq !== drag.sq && this._legalMoves.some((m) => m.to === dropSq)) {
        this._attemptMove(drag.sq, dropSq);
      } else if (dropSq !== drag.sq) {
        this._clearSelection();
      }
    } else if (drag.wasAlreadySelected) {
      // Second click on same square deselects cleanly
      this._clearSelection();
    }
  }

  _startDragGhost(e) {
    if (!this._drag) return;
    this._drag.active = true;
    const rect = this._boardEl.getBoundingClientRect();
    const sqSize = rect.width / 8;
    this._drag.size = sqSize;

    const srcPieceEl = this._boardEl.querySelector(`[data-sq="${this._drag.sq}"] .cb-piece`);
    srcPieceEl?.classList.add('dragging');

    const ghost = document.createElement('div');
    ghost.className = 'cb-drag-ghost';
    ghost.style.width = `${sqSize}px`;
    ghost.style.height = `${sqSize}px`;
    if (!this._options.blindfold || this._boardEl.classList.contains('peeking')) {
      ghost.innerHTML = getPieceSvgMarkup(
        this._drag.piece.color,
        this._drag.piece.type,
        this._options.pieceSet
      );
    }
    const half = sqSize / 2;
    ghost.style.transform = `translate3d(${e.clientX - half}px, ${e.clientY - half}px, 0)`;
    document.body.appendChild(ghost);
    this._drag.ghostEl = ghost;
  }

  _cleanupDragVisuals() {
    if (!this._drag) return;
    if (this._drag.ghostEl) {
      this._drag.ghostEl.remove();
      this._drag.ghostEl = null;
    }
    const draggingPiece = this._boardEl?.querySelector('.cb-piece.dragging');
    draggingPiece?.classList.remove('dragging');
    const dragOverSq = this._boardEl?.querySelector('.cb-square.drag-over');
    dragOverSq?.classList.remove('drag-over');
  }

  _attemptMove(fromSq, toSq) {
    const matches = this._legalMoves.filter((m) => m.to === toSq);
    if (!matches.length) {
      this._clearSelection();
      return;
    }

    const isPromotion = matches.some((m) => m.promotion);
    if (isPromotion) {
      const piece = this._boardMap.get(fromSq);
      this._openPromotionPicker(fromSq, toSq, piece?.color || 'w');
      return;
    }

    this._clearSelection();
    if (typeof this._options.onMove === 'function') {
      this._options.onMove(fromSq, toSq, null);
    }
  }

  _openPromotionPicker(fromSq, toSq, color) {
    this._pendingPromo = { from: fromSq, to: toSq, color };
    const rc = sqToDisplayRC(toSq, this._options.orientation);
    if (!rc) return;

    const atTop = rc.row <= 3;
    const pieces = atTop ? ['q', 'r', 'b', 'n'] : ['n', 'b', 'r', 'q'];
    const posStyle = atTop
      ? `left:${rc.col * 12.5}%;top:0;`
      : `left:${rc.col * 12.5}%;bottom:0;`;

    this._promoSlotEl.innerHTML = `
      <div class="cb-promo-overlay" data-promo-cancel="1">
        <div class="cb-promo-picker" style="${posStyle}" role="dialog" aria-label="Choose promotion piece">
          ${pieces
            .map(
              (p) => `
              <button type="button" class="cb-promo-option" data-promo="${p}" title="Promote to ${p.toUpperCase()}">
                ${getPieceSvgMarkup(color, p, this._options.pieceSet)}
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    this._promoSlotEl.querySelectorAll('[data-promo]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const promo = btn.dataset.promo;
        const pending = this._pendingPromo;
        this._closePromotion();
        this._clearSelection();
        if (pending && typeof this._options.onMove === 'function') {
          this._options.onMove(pending.from, pending.to, promo);
        }
      });
    });

    const overlay = this._promoSlotEl.querySelector('[data-promo-cancel]');
    overlay?.addEventListener('click', (ev) => {
      if (ev.target === overlay) {
        this._closePromotion();
        this._clearSelection();
      }
    });
  }

  _closePromotion() {
    this._pendingPromo = null;
    if (this._promoSlotEl) {
      this._promoSlotEl.innerHTML = '';
    }
  }

  _clearSelection() {
    this._selectedSq = null;
    this._legalMoves = [];
    this._renderBoard();
  }

  _renderBoard() {
    if (this._destroyed || !this._boardEl) return;

    const orientation = this._options.orientation;
    const legalDestMap = new Map();
    for (const m of this._legalMoves) {
      if (!legalDestMap.has(m.to)) {
        legalDestMap.set(m.to, Boolean(m.captured || this._boardMap.has(m.to)));
      }
    }

    const lastSet = new Set(Array.isArray(this._lastMove) ? this._lastMove : []);
    let html = '';

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const boardRow = orientation === 'b' ? 7 - row : row;
        const boardCol = orientation === 'b' ? 7 - col : col;
        const isLight = (boardRow + boardCol) % 2 === 0;
        const sq = FILES[boardCol] + String(8 - boardRow);
        const piece = this._boardMap.get(sq) || null;

        const classes = ['cb-square', isLight ? 'light' : 'dark'];
        if (piece) classes.push('has-piece');
        if (lastSet.has(sq)) classes.push('last-move');
        if (this._selectedSq === sq) classes.push('selected');
        if (this._checkSq === sq) classes.push('in-check');

        const progHl = this._highlights[sq];
        let customHlStyle = '';
        if (progHl) {
          if (SEMANTIC_HIGHLIGHTS.has(progHl)) {
            classes.push(`hl-${progHl}`);
          } else {
            classes.push('hl-custom');
            customHlStyle = ` style="--sq-custom-hl:${escapeHtml(resolveColor(progHl, progHl))}"`;
          }
        }

        const userHl = this._userHighlights.get(sq);
        if (userHl) classes.push(`user-hl-${userHl}`);

        const rankCoord = col === 0 ? `<span class="cb-coord cb-coord-rank">${8 - boardRow}</span>` : '';
        const fileCoord = row === 7 ? `<span class="cb-coord cb-coord-file">${FILES[boardCol]}</span>` : '';

        let legalHtml = '';
        if (legalDestMap.has(sq)) {
          legalHtml = legalDestMap.get(sq)
            ? '<span class="cb-legal-capture"></span>'
            : '<span class="cb-legal-dot"></span>';
        }

        const badge = this._badges.get(sq);
        const badgeHtml = badge
          ? `<span class="cb-badge" title="${escapeHtml(badge.label || badge.symbol || '')}" style="background:${escapeHtml(resolveColor(badge.color, '#10b981'))}">${escapeHtml(badge.symbol)}</span>`
          : '';

        const pieceHtml = piece
          ? `<div class="cb-piece">${getPieceSvgMarkup(piece.color, piece.type, this._options.pieceSet)}</div>`
          : '';

        html += `<div class="${classes.join(' ')}" data-sq="${sq}"${customHlStyle}>${rankCoord}${fileCoord}${pieceHtml}${legalHtml}${badgeHtml}</div>`;
      }
    }

    this._boardEl.innerHTML = html;
  }

  _renderArrows() {
    if (this._destroyed || !this._arrowSvgEl) return;

    const orientation = this._options.orientation;
    const parts = [];

    for (const a of this._arrows) {
      if (a && a.from && a.to) {
        parts.push(buildArrowSvg(a.from, a.to, a.color || 'emerald', orientation, 0.88));
      }
    }

    for (const ua of this._userArrows) {
      parts.push(buildArrowSvg(ua.from, ua.to, ua.color || 'amber', orientation, 0.82));
    }

    if (this._rightDrag && this._rightDrag.hoverSq && this._rightDrag.hoverSq !== this._rightDrag.startSq) {
      parts.push(
        buildArrowSvg(
          this._rightDrag.startSq,
          this._rightDrag.hoverSq,
          this._rightDrag.color,
          orientation,
          0.56
        )
      );
    }

    this._arrowSvgEl.innerHTML = parts.join('');
  }

  /* ======================== Public API ======================== */

  setPosition(fen, opts = {}) {
    if (this._destroyed) return;
    this._cleanupDragVisuals();
    this._drag = null;
    this._closePromotion();

    this._fen = fen || START_FEN;
    const arr = parseFenBoard(this._fen);
    this._boardMap.clear();
    for (let i = 0; i < 64; i++) {
      if (arr[i]) {
        this._boardMap.set(idxToSq(i), arr[i]);
      }
    }

    this._lastMove = normalizeLastMove(opts.lastMove);
    this._checkSq = 'checkSq' in opts ? opts.checkSq : this._detectCheckSq(this._fen);

    this._selectedSq = null;
    this._legalMoves = [];
    this._userArrows = [];
    this._userHighlights.clear();

    this._renderBoard();
    this._renderArrows();
  }

  setOrientation(color) {
    if (this._destroyed) return;
    const next = color === 'b' ? 'b' : 'w';
    if (this._options.orientation === next) return;
    this._options.orientation = next;
    this._closePromotion();
    this._renderBoard();
    this._renderArrows();
  }

  setTheme(theme) {
    if (this._destroyed || !this._frameEl) return;
    const next = theme || 'default';
    this._options.theme = next;
    this._frameEl.className = `chessboard-frame board-theme-${next}`;
    this._frameEl.dataset.boardTheme = next;
  }

  setPieceSet(setName) {
    if (this._destroyed) return;
    this._options.pieceSet = setName || 'lichess';
    this._renderBoard();
  }

  setBlindfold(bool) {
    if (this._destroyed || !this._boardEl) return;
    this._options.blindfold = Boolean(bool);
    this._boardEl.classList.toggle('blindfold', this._options.blindfold);
    if (!this._options.blindfold) {
      this._boardEl.classList.remove('peeking');
      if (this._peekTimer) {
        clearTimeout(this._peekTimer);
        this._peekTimer = null;
      }
    }
  }

  peek(ms = 2000) {
    if (this._destroyed || !this._boardEl || !this._options.blindfold) return;
    if (this._peekTimer) clearTimeout(this._peekTimer);
    this._boardEl.classList.add('peeking');
    this._peekTimer = setTimeout(() => {
      this._peekTimer = null;
      if (!this._destroyed && this._boardEl) {
        this._boardEl.classList.remove('peeking');
      }
    }, Math.max(250, ms));
  }

  setShowCoords(bool) {
    if (this._destroyed || !this._boardEl) return;
    this._options.showCoords = Boolean(bool);
    this._boardEl.classList.toggle('hide-coords', !this._options.showCoords);
  }

  setInteractive(bool) {
    if (this._destroyed || !this._boardEl) return;
    this._options.interactive = Boolean(bool);
    this._boardEl.classList.toggle('interactive', this._options.interactive);
    if (!this._options.interactive) {
      this._cleanupDragVisuals();
      this._drag = null;
      this._closePromotion();
      this._clearSelection();
    }
  }

  setArrows(arrows) {
    if (this._destroyed) return;
    this._arrows = Array.isArray(arrows) ? [...arrows] : [];
    this._renderArrows();
  }

  setHighlights(map) {
    if (this._destroyed) return;
    this._highlights = map && typeof map === 'object' ? { ...map } : {};
    this._renderBoard();
  }

  setBadge(sq, badge) {
    if (this._destroyed) return;
    if (sq === null) {
      this._badges.clear();
    } else if (!badge) {
      this._badges.delete(sq);
    } else {
      this._badges.set(sq, badge);
    }
    this._renderBoard();
  }

  clearAnnotations() {
    if (this._destroyed) return;
    this._arrows = [];
    this._highlights = {};
    this._badges.clear();
    this._userArrows = [];
    this._userHighlights.clear();
    this._renderBoard();
    this._renderArrows();
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._cleanupDragVisuals();
    if (this._peekTimer) {
      clearTimeout(this._peekTimer);
      this._peekTimer = null;
    }
    if (this._boardEl) {
      this._boardEl.removeEventListener('contextmenu', this._onContextMenu);
      this._boardEl.removeEventListener('pointerdown', this._onPointerDown);
    }
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
    this._container.innerHTML = '';
  }
}
