/**
 * OpenReps Interactive Chessboard & Mini-Board Thumbnail Renderer
 * Supports drag-and-drop (floating ghost), click-to-move, inline promotion picker,
 * SVG vector arrows (straight & knight L-bends), square highlights, move badges,
 * right-click analysis drawings, and blindfold mode with timed peek.
 *
 * Board aids (legal dots, last-move + check highlights, coordinates) and
 * move animation follow the user's settings (core/storage.js) unless the
 * caller passes an explicit option (showCoords / legalDots /
 * lastMoveHighlight / checkHighlight / animations / animationSpeed /
 * reduceMotion), which always wins. Programmatic/opponent moves slide
 * (FLIP transform); a piece the user just drag-dropped does not re-animate.
 */

import { Chess, START_FEN, idxToSq } from '../core/chess.js';
import { getSettings } from '../core/storage.js';
import { getPieceSvgMarkup } from '../data/pieces.js';

const ANIMATION_MS = { slow: 280, normal: 155, fast: 90 };

function readSettings() {
  try {
    return getSettings() || {};
  } catch {
    return {};
  }
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const SEMANTIC_HIGHLIGHTS = new Set(['hint', 'correct', 'wrong', 'selected', 'gap']);

function normalizeLastMove(lm) {
  if (!lm) return null;
  if (Array.isArray(lm) && lm.length >= 2) return [lm[0], lm[1]];
  if (typeof lm === 'object' && lm.from && lm.to) return [lm.from, lm.to];
  return null;
}

// Named annotation colours resolve to theme tokens so arrows, badges and
// custom highlights stay coherent in light and dark themes. (SVG fill /
// stroke and inline background both accept var() references.)
const COLOR_MAP = {
  emerald: '#34d399',
  green: '#34d399',
  violet: '#a78bfa',
  purple: '#a78bfa',
  amber: '#fbbf24',
  orange: '#fb923c',
  gold: '#fbbf24',
  yellow: '#facc15',
  rose: '#fb7185',
  red: '#f87171',
  cyan: '#38bdf8',
  blue: '#38bdf8',
};

function resolveColor(color, fallback = 'var(--good)') {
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
function buildArrowSvg(fromSq, toSq, color, orientation, opacity = 0.8) {
  const p1 = sqToDisplayRC(fromSq, orientation);
  const p2 = sqToDisplayRC(toSq, orientation);
  if (!p1 || !p2 || (p1.row === p2.row && p1.col === p2.col)) return '';

  const fill = resolveColor(color);
  const x1 = p1.col * 100 + 50;
  const y1 = p1.row * 100 + 50;
  const x2 = p2.col * 100 + 50;
  const y2 = p2.row * 100 + 50;

  const dc = Math.abs(p2.col - p1.col);
  const dr = Math.abs(p2.row - p1.row);
  const isKnight = (dc === 1 && dr === 2) || (dc === 2 && dr === 1);

  // Balanced Chessground / RuruChess symmetrical proportions on 800x800 board viewBox
  const shaftHalfW = 7.2;
  const headHalfW = 19.5;
  const headLen = 28;

  if (isKnight) {
    const elbowX = dc === 2 ? x2 : x1;
    const elbowY = dc === 2 ? y1 : y2;

    const d1x = elbowX - x1;
    const d1y = elbowY - y1;
    const l1 = Math.hypot(d1x, d1y) || 1;
    const sx = x1 + (d1x / l1) * 24;
    const sy = y1 + (d1y / l1) * 24;

    const d2x = x2 - elbowX;
    const d2y = y2 - elbowY;
    const l2 = Math.hypot(d2x, d2y) || 1;
    const ux = d2x / l2;
    const uy = d2y / l2;
    const px = -uy;
    const py = ux;

    const tipX = x2 - ux * 10;
    const tipY = y2 - uy * 10;
    const baseX = tipX - ux * headLen;
    const baseY = tipY - uy * headLen;

    const leftX = baseX + px * headHalfW;
    const leftY = baseY + py * headHalfW;
    const rightX = baseX - px * headHalfW;
    const rightY = baseY - py * headHalfW;

    return `
      <g opacity="${opacity}">
        <path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${elbowX.toFixed(1)} ${elbowY.toFixed(1)} L ${baseX.toFixed(1)} ${baseY.toFixed(1)}"
              fill="none" stroke="${fill}" stroke-width="${(shaftHalfW * 2).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" />
        <polygon points="${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}" fill="${fill}" />
      </g>
    `;
  }

  // Straight / diagonal arrow: single unified closed <path> so there is ZERO overlap seam
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const startOffset = Math.min(26, len * 0.25);
  const tipOffset = Math.min(11, len * 0.12);
  const sx = x1 + ux * startOffset;
  const sy = y1 + uy * startOffset;
  const tipX = x2 - ux * tipOffset;
  const tipY = y2 - uy * tipOffset;
  const effLen = Math.hypot(tipX - sx, tipY - sy) || 1;
  const effHeadLen = Math.min(headLen, effLen * 0.5);
  const baseX = tipX - ux * effHeadLen;
  const baseY = tipY - uy * effHeadLen;

  const sL_x = sx + px * shaftHalfW;
  const sL_y = sy + py * shaftHalfW;
  const sR_x = sx - px * shaftHalfW;
  const sR_y = sy - py * shaftHalfW;

  const bSL_x = baseX + px * shaftHalfW;
  const bSL_y = baseY + py * shaftHalfW;
  const bSR_x = baseX - px * shaftHalfW;
  const bSR_y = baseY - py * shaftHalfW;

  const hL_x = baseX + px * headHalfW;
  const hL_y = baseY + py * headHalfW;
  const hR_x = baseX - px * headHalfW;
  const hR_y = baseY - py * headHalfW;

  const d = [
    `M ${sL_x.toFixed(1)} ${sL_y.toFixed(1)}`,
    `L ${bSL_x.toFixed(1)} ${bSL_y.toFixed(1)}`,
    `L ${hL_x.toFixed(1)} ${hL_y.toFixed(1)}`,
    `L ${tipX.toFixed(1)} ${tipY.toFixed(1)}`,
    `L ${hR_x.toFixed(1)} ${hR_y.toFixed(1)}`,
    `L ${bSR_x.toFixed(1)} ${bSR_y.toFixed(1)}`,
    `L ${sR_x.toFixed(1)} ${sR_y.toFixed(1)}`,
    `A ${shaftHalfW} ${shaftHalfW} 0 0 1 ${sL_x.toFixed(1)} ${sL_y.toFixed(1)}`,
    'Z',
  ].join(' ');

  return `
    <path d="${d}" fill="${fill}" opacity="${opacity}" />
  `;
}

const PIECE_NAMES = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export class Chessboard {
  constructor(containerEl, options = {}) {
    if (!containerEl) {
      throw new Error('Chessboard requires a valid container element.');
    }
    this._container = containerEl;
    // Aid/animation options the caller passed explicitly override settings;
    // anything not passed here is read live from settings on each render.
    this._explicit = {};
    for (const key of [
      'showCoords',
      'legalDots',
      'lastMoveHighlight',
      'checkHighlight',
      'animations',
      'animationSpeed',
      'reduceMotion',
    ]) {
      if (key in options) this._explicit[key] = options[key];
    }
    this._options = {
      orientation: 'w',
      interactive: true,
      allowPremove: false,
      premoveColor: null,
      showCoords: readSettings().coordinates !== false,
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

    // Selection, premove, focus & pointer drag state
    this._selectedSq = null;
    this._legalMoves = []; // normalized moves from selected square
    this._premove = null; // { from, to } | null
    this._premoveSelectedSq = null;
    this._focusedSq = 'e2';
    this._drag = null; // { sq, pointerId, startX, startY, active, ghostEl, hoverSq, wasAlreadySelected, isPremove }
    this._pendingPromo = null; // { from, to, color }
    this._peekTimer = null;
    this._destroyed = false;

    // Move-animation bookkeeping
    this._hasRenderedPosition = false; // first render never animates
    this._orientationJustChanged = false; // flip + setPosition must not slide
    this._lastDragMove = null; // { from, to, at } user drag-drop: no re-animation
    this._pieceAnim = null; // { timer, cleanup } in-flight FLIP slide
    // Cached 64 square DOM cells (indexed by display row*8 + col)
    this._cells = [];
    this._sqToCell = new Map();

    this._buildDom();
    this._bindEvents();
    this.setPosition(START_FEN);
  }

  _buildDom() {
    const safeTheme = escapeHtml(this._options.theme || 'default');
    this._container.innerHTML = `
      <div class="chessboard-wrap">
        <div class="chessboard-frame board-theme-${safeTheme}" data-board-theme="${safeTheme}">
          <div class="chessboard ${this._options.interactive ? 'interactive' : ''} ${this._options.showCoords ? '' : 'hide-coords'} ${this._options.blindfold ? 'blindfold' : ''}" role="grid" aria-label="Chessboard" aria-roledescription="chessboard"></div>
          <svg class="cb-arrow-layer" viewBox="0 0 800 800" preserveAspectRatio="none" aria-hidden="true"></svg>
          <div class="cb-promo-slot"></div>
        </div>
        <div class="sr-only" aria-live="polite" aria-atomic="true"></div>
      </div>
    `;

    this._frameEl = this._container.querySelector('.chessboard-frame');
    this._boardEl = this._container.querySelector('.chessboard');
    this._arrowSvgEl = this._container.querySelector('.cb-arrow-layer');
    this._promoSlotEl = this._container.querySelector('.cb-promo-slot');
    this._liveEl = this._container.querySelector('.sr-only');

    // Pre-create 64 square elements once to avoid innerHTML thrashing on every move/click
    const frag = document.createDocumentFragment();
    this._cells = [];
    for (let i = 0; i < 64; i++) {
      const sqEl = document.createElement('div');
      sqEl.className = 'cb-square';
      sqEl.setAttribute('role', 'gridcell');
      sqEl.tabIndex = -1;

      const rankEl = document.createElement('span');
      rankEl.className = 'cb-coord cb-coord-rank';
      rankEl.setAttribute('aria-hidden', 'true');

      const fileEl = document.createElement('span');
      fileEl.className = 'cb-coord cb-coord-file';
      fileEl.setAttribute('aria-hidden', 'true');

      const pieceEl = document.createElement('div');
      pieceEl.className = 'cb-piece';
      pieceEl.style.display = 'none';

      const legalEl = document.createElement('span');
      legalEl.style.display = 'none';

      const badgeEl = document.createElement('span');
      badgeEl.className = 'cb-badge';
      badgeEl.style.display = 'none';

      sqEl.append(rankEl, fileEl, pieceEl, legalEl, badgeEl);
      frag.appendChild(sqEl);
      this._cells.push({
        sqEl,
        rankEl,
        fileEl,
        pieceEl,
        legalEl,
        badgeEl,
        pieceKey: '',
        legalMode: '',
        badgeKey: '',
        sq: '',
      });
    }
    this._boardEl.appendChild(frag);
  }

  _bindEvents() {
    this._onContextMenu = (e) => {
      e.preventDefault();
    };
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerUp = (e) => this._handlePointerUp(e);
    this._onBoardKeyDown = (e) => this._handleBoardKeyDown(e);
    this._onKeyDown = (e) => {
      if (!this._pendingPromo) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this._closePromotion(true);
        this._clearSelection();
        return;
      }
      const lower = e.key.toLowerCase();
      if (['q', 'r', 'b', 'n'].includes(lower)) {
        e.preventDefault();
        const pending = this._pendingPromo;
        this._closePromotion();
        this._clearSelection();
        if (pending && typeof this._options.onMove === 'function') {
          this._options.onMove(pending.from, pending.to, lower);
        }
      }
    };

    this._boardEl.addEventListener('contextmenu', this._onContextMenu);
    this._boardEl.addEventListener('pointerdown', this._onPointerDown);
    this._boardEl.addEventListener('keydown', this._onBoardKeyDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  _handleBoardKeyDown(e) {
    if (this._destroyed) return;
    const sqEl = e.target?.closest?.('.cb-square');
    if (!sqEl || !this._boardEl.contains(sqEl)) return;
    const curSq = sqEl.dataset.sq || this._focusedSq || 'e2';
    const rc = sqToDisplayRC(curSq, this._options.orientation);
    if (!rc) return;

    let nextRow = rc.row;
    let nextCol = rc.col;
    if (e.key === 'ArrowUp') nextRow = Math.max(0, rc.row - 1);
    else if (e.key === 'ArrowDown') nextRow = Math.min(7, rc.row + 1);
    else if (e.key === 'ArrowLeft') nextCol = Math.max(0, rc.col - 1);
    else if (e.key === 'ArrowRight') nextCol = Math.min(7, rc.col + 1);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      this._activateSquareByKeyboard(curSq);
      return;
    } else if (e.key === 'Escape') {
      if (this._selectedSq || this._premoveSelectedSq || this._premove) {
        e.preventDefault();
        e.stopPropagation();
        this._premove = null;
        this._premoveSelectedSq = null;
        this._clearSelection();
      }
      return;
    } else {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    const nextSq = displayRCToSq(nextRow, nextCol, this._options.orientation);
    if (nextSq) {
      this._focusSquare(nextSq);
    }
  }

  _focusSquare(sq) {
    if (!sq) return;
    const prevCell = this._sqToCell.get(this._focusedSq);
    if (prevCell) prevCell.sqEl.tabIndex = -1;
    this._focusedSq = sq;
    const nextCell = this._sqToCell.get(sq);
    if (nextCell) {
      nextCell.sqEl.tabIndex = 0;
      nextCell.sqEl.focus();
    }
  }

  _activateSquareByKeyboard(sq) {
    if (typeof this._options.onSquareClick === 'function') {
      this._options.onSquareClick(sq);
    }
    if (!this._options.interactive) {
      if (this._canPremove()) this._handlePremoveSelect(sq);
      return;
    }
    if (this._selectedSq && this._legalMoves.some((m) => m.to === sq)) {
      this._attemptMove(this._selectedSq, sq);
      return;
    }
    if (this._selectedSq === sq) {
      this._clearSelection();
      return;
    }
    const piece = this._boardMap.get(sq);
    const legal = piece ? this._computeLegalMoves(sq) : [];
    if (piece && legal.length > 0) {
      this._selectedSq = sq;
      this._legalMoves = legal;
      this._renderBoard();
      this.announce(`Selected ${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]} on ${sq}, ${legal.length} legal moves`);
    } else if (this._selectedSq) {
      this._clearSelection();
    }
  }

  announce(message) {
    if (!this._liveEl || !message) return;
    this._liveEl.textContent = '';
    requestAnimationFrame(() => {
      if (!this._destroyed && this._liveEl) {
        this._liveEl.textContent = message;
      }
    });
  }

  _canPremove() {
    return Boolean(!this._options.interactive && this._options.allowPremove && this._options.premoveColor);
  }

  _handlePremoveSelect(sq) {
    const piece = this._boardMap.get(sq);
    if (this._premoveSelectedSq) {
      if (sq === this._premoveSelectedSq) {
        this._premoveSelectedSq = null;
        this._premove = null;
      } else {
        this._premove = { from: this._premoveSelectedSq, to: sq };
        this._premoveSelectedSq = null;
      }
      this._renderBoard();
      return;
    }
    if (piece && piece.color === this._options.premoveColor) {
      this._premoveSelectedSq = sq;
      this._renderBoard();
    } else if (this._premove) {
      this._premove = null;
      this._renderBoard();
    }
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

  _pointToSqWithRect(clientX, clientY, rect) {
    if (
      !rect ||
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

  _pointToSq(clientX, clientY) {
    return this._pointToSqWithRect(clientX, clientY, this._boardEl.getBoundingClientRect());
  }

  _getRightClickColor(e) {
    if (e.shiftKey) return 'emerald';
    if (e.altKey) return 'rose';
    if (e.ctrlKey || e.metaKey) return 'cyan';
    return 'amber';
  }

  _handlePointerDown(e) {
    if (this._destroyed) return;
    const rect = this._boardEl.getBoundingClientRect();
    const sq = this._pointToSqWithRect(e.clientX, e.clientY, rect);
    if (!sq) return;

    // Right-click drawing (Lichess / Chess.com style); also cancels any queued premove
    if (e.button === 2) {
      e.preventDefault();
      if (this._premove || this._premoveSelectedSq) {
        this._premove = null;
        this._premoveSelectedSq = null;
        this._renderBoard();
      }
      this._rightDrag = {
        startSq: sq,
        hoverSq: sq,
        rect,
        color: this._getRightClickColor(e),
      };
      return;
    }

    // Left button only beyond this point
    if (e.button !== 0) return;

    this._focusedSq = sq;

    // Dismiss user right-click annotations on left click
    if (this._userArrows.length || this._userHighlights.size) {
      this._userArrows = [];
      this._userHighlights.clear();
      this._renderBoard();
      this._renderArrows();
    }

    if (this._pendingPromo) {
      this._closePromotion(true);
      this._clearSelection();
      return;
    }

    if (typeof this._options.onSquareClick === 'function') {
      this._options.onSquareClick(sq);
    }

    const isTouch = e.pointerType === 'touch';

    if (!this._options.interactive) {
      if (this._canPremove()) {
        const piece = this._boardMap.get(sq);
        if (this._premoveSelectedSq && sq !== this._premoveSelectedSq) {
          this._premove = { from: this._premoveSelectedSq, to: sq };
          this._premoveSelectedSq = null;
          this._renderBoard();
          return;
        }
        if (piece && piece.color === this._options.premoveColor) {
          e.preventDefault();
          try { this._boardEl.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
          const wasAlreadySelected = this._premoveSelectedSq === sq;
          this._premoveSelectedSq = sq;
          this._renderBoard();
          this._drag = {
            sq,
            piece,
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            isTouch,
            rect,
            size: rect.width / 8,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY,
            rafId: 0,
            active: false,
            ghostEl: null,
            hoverSq: sq,
            wasAlreadySelected,
            isPremove: true,
          };
        } else if (this._premove || this._premoveSelectedSq) {
          this._premove = null;
          this._premoveSelectedSq = null;
          this._renderBoard();
        }
      }
      return;
    }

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
      try { this._boardEl.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      const wasAlreadySelected = this._selectedSq === sq;
      this._selectedSq = sq;
      this._legalMoves = legal;
      this._renderBoard();

      this._drag = {
        sq,
        piece,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        isTouch,
        rect,
        size: rect.width / 8,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        rafId: 0,
        active: false,
        ghostEl: null,
        hoverSq: sq,
        wasAlreadySelected,
        isPremove: false,
      };
    } else if (this._selectedSq) {
      this._clearSelection();
    }
  }

  _positionDragGhost(drag) {
    if (!drag?.ghostEl) return;
    const half = drag.size / 2;
    const touchLift = drag.isTouch ? drag.size * 0.42 : 0;
    const x = drag.lastX - half;
    const y = drag.lastY - half - touchLift;
    drag.ghostEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  _handlePointerMove(e) {
    if (this._destroyed) return;

    // Right-drag preview arrow (using cached rect — zero layout thrash)
    if (this._rightDrag) {
      const hoverSq = this._pointToSqWithRect(e.clientX, e.clientY, this._rightDrag.rect);
      if (hoverSq && hoverSq !== this._rightDrag.hoverSq) {
        this._rightDrag.hoverSq = hoverSq;
        this._renderArrows();
      }
      return;
    }

    const drag = this._drag;
    if (!drag || e.pointerId !== drag.pointerId) return;

    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    if (!drag.active) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (dx * dx + dy * dy >= 6) { // ~2.5px instant pickup threshold
        this._startDragGhost(e);
      } else {
        return;
      }
    }

    // Coalesce DOM transform + square-hover updates into a single VSync frame
    if (!drag.rafId) {
      drag.rafId = requestAnimationFrame(() => {
        drag.rafId = 0;
        if (this._destroyed || this._drag !== drag || !drag.active) return;
        this._positionDragGhost(drag);

        const hoverSq = this._pointToSqWithRect(drag.lastX, drag.lastY, drag.rect);
        if (hoverSq !== drag.hoverSq) {
          if (drag.hoverSq) {
            this._sqToCell.get(drag.hoverSq)?.sqEl.classList.remove('drag-over');
          }
          drag.hoverSq = hoverSq;
          if (hoverSq) {
            this._sqToCell.get(hoverSq)?.sqEl.classList.add('drag-over');
          }
        }
      });
    }
  }

  _handlePointerUp(e) {
    if (this._destroyed) return;

    // Complete right-click square highlight or arrow
    if (this._rightDrag && (e.button === 2 || e.type === 'pointercancel')) {
      const { startSq, color, rect } = this._rightDrag;
      const endSq = this._pointToSqWithRect(e.clientX, e.clientY, rect) || this._rightDrag.hoverSq;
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
    try { this._boardEl.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    this._cleanupDragVisuals();
    this._drag = null;

    if (drag.isPremove) {
      const dropSq = this._pointToSqWithRect(e.clientX, e.clientY, drag.rect);
      if (drag.active && dropSq && dropSq !== drag.sq) {
        this._premove = { from: drag.sq, to: dropSq };
        this._premoveSelectedSq = null;
        this._renderBoard();
      } else if (!drag.active && drag.wasAlreadySelected) {
        this._premoveSelectedSq = null;
        this._premove = null;
        this._renderBoard();
      }
      return;
    }

    if (drag.active) {
      const dropSq = this._pointToSqWithRect(e.clientX, e.clientY, drag.rect);
      if (dropSq && dropSq !== drag.sq && this._legalMoves.some((m) => m.to === dropSq)) {
        // The dragged piece already followed the pointer: the resulting
        // setPosition must snap, not slide the same move a second time.
        this._lastDragMove = { from: drag.sq, to: dropSq, at: Date.now() };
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
    const drag = this._drag;
    if (!drag) return;
    drag.active = true;
    const sqSize = drag.size || (this._boardEl.getBoundingClientRect().width / 8);
    drag.size = sqSize;

    const srcCell = this._sqToCell.get(drag.sq);
    srcCell?.pieceEl.classList.add('dragging');

    const ghost = document.createElement('div');
    ghost.className = 'cb-drag-ghost';
    ghost.style.width = `${sqSize}px`;
    ghost.style.height = `${sqSize}px`;
    if (!this._options.blindfold || this._boardEl.classList.contains('peeking')) {
      // Clone the already-decoded piece node to avoid image/SVG flash on pickup
      const existingNode = srcCell?.pieceEl?.firstElementChild;
      if (existingNode) {
        ghost.appendChild(existingNode.cloneNode(true));
      } else {
        ghost.innerHTML = getPieceSvgMarkup(
          drag.piece.color,
          drag.piece.type,
          this._options.pieceSet
        );
      }
    }
    drag.ghostEl = ghost;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    this._positionDragGhost(drag);
    document.body.appendChild(ghost);
  }

  _cleanupDragVisuals() {
    if (!this._drag) return;
    if (this._drag.rafId) {
      cancelAnimationFrame(this._drag.rafId);
      this._drag.rafId = 0;
    }
    if (this._drag.ghostEl) {
      this._drag.ghostEl.remove();
      this._drag.ghostEl = null;
    }
    const srcCell = this._sqToCell.get(this._drag.sq);
    srcCell?.pieceEl.classList.remove('dragging');
    if (this._drag.hoverSq) {
      this._sqToCell.get(this._drag.hoverSq)?.sqEl.classList.remove('drag-over');
    }
  }

  _attemptMove(fromSq, toSq) {
    const matches = this._legalMoves.filter((m) => m.to === toSq);
    if (!matches.length) {
      this._clearSelection();
      return;
    }

    const isPromotion = matches.some((m) => m.promotion);
    if (isPromotion) {
      const autoQ = readSettings().autoQueen;
      if (autoQ === 'always' || autoQ === true) {
        this._clearSelection();
        if (typeof this._options.onMove === 'function') {
          this._options.onMove(fromSq, toSq, 'q');
        }
        return;
      }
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
    const leftPct = Math.min(rc.col * 12.5, 84);
    const posStyle = atTop
      ? `left:${leftPct}%;top:0;`
      : `left:${leftPct}%;bottom:0;`;

    this._promoSlotEl.innerHTML = `
      <div class="cb-promo-overlay" data-promo-cancel="1">
        <div class="cb-promo-picker" style="${posStyle}" role="dialog" aria-modal="true" aria-label="Choose promotion piece">
          ${pieces
            .map(
              (p) => `
              <button type="button" class="cb-promo-option" data-promo="${p}" title="Promote to ${PIECE_NAMES[p]}" aria-label="Promote to ${PIECE_NAMES[p]}">
                ${getPieceSvgMarkup(color, p, this._options.pieceSet)}
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    const opts = this._promoSlotEl.querySelectorAll('[data-promo]');
    opts.forEach((btn) => {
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

    const firstFocus = atTop ? opts[0] : opts[opts.length - 1];
    firstFocus?.focus();

    const overlay = this._promoSlotEl.querySelector('[data-promo-cancel]');
    overlay?.addEventListener('click', (ev) => {
      if (ev.target === overlay) {
        this._closePromotion(true);
        this._clearSelection();
      }
    });
  }

  _closePromotion(cancelled = false) {
    if (cancelled) this._lastDragMove = null;
    this._pendingPromo = null;
    if (this._promoSlotEl) {
      this._promoSlotEl.innerHTML = '';
    }
  }

  _clearSelection() {
    if (!this._selectedSq && !this._legalMoves.length) return;
    this._selectedSq = null;
    this._legalMoves = [];
    this._renderBoard();
  }

  /* ===== Settings-driven board aids & move animation ===== */

  // Explicit constructor option wins; otherwise the live setting decides.
  // Aid settings default ON, so only an explicit `false` hides an aid.
  _aidEnabled(name, settingKey = name) {
    if (name in this._explicit) return this._explicit[name] !== false;
    return readSettings()[settingKey] !== false;
  }

  // Slide duration in ms, or 0 when animation is disabled for any reason:
  // caller opts.animate === false, animations setting off, reduceMotion
  // setting on, or the OS prefers-reduced-motion. opts.animate === true
  // forces a slide past the settings (but not past reduced-motion).
  _animationDurationMs(opts = {}) {
    if (opts.animate === false) return 0;
    const settings = readSettings();
    const reduceMotion =
      ('reduceMotion' in this._explicit ? this._explicit.reduceMotion : settings.reduceMotion) ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduceMotion) return 0;
    const animationsOn =
      'animations' in this._explicit ? this._explicit.animations !== false : settings.animations !== false;
    if (!animationsOn && opts.animate !== true) return 0;
    const speed =
      opts.animationSpeed ||
      ('animationSpeed' in this._explicit ? this._explicit.animationSpeed : settings.animationSpeed);
    return ANIMATION_MS[speed] || ANIMATION_MS.normal;
  }

  /**
   * Diff the previous board map against the new one and decide which piece
   * slides. Returns [{ from, to }] (king + rook for castling) or null to
   * snap. Only single-move-sized diffs animate: loading a FEN, resetting,
   * or jumping several plies changes too much and snaps. Captures slide
   * the mover over the (already removed) captured piece; promotions slide
   * the pawn and land as the promoted piece; en passant's captured pawn
   * simply disappears.
   */
  _planMoveAnimation(prevMap, newMap, lastMove) {
    if (!prevMap || prevMap.size === 0) return null;

    const samePiece = (a, b) => a && b && a.type === b.type && a.color === b.color;
    const isPromotionPair = (a, b) => a && b && a.type === 'p' && a.color === b.color && b.type !== 'p';

    // Preferred: the caller's lastMove, when it explains the diff. (When
    // stepping backwards it does not — the origin is empty — and the
    // generic diff below animates the reverse slide instead.)
    const lm = normalizeLastMove(lastMove);
    if (lm && lm[0] !== lm[1]) {
      const mover = prevMap.get(lm[0]);
      const landed = newMap.get(lm[1]);
      if (
        mover &&
        landed &&
        mover.color === landed.color &&
        (mover.type === landed.type || isPromotionPair(mover, landed)) &&
        !samePiece(newMap.get(lm[0]), mover)
      ) {
        const plan = [{ from: lm[0], to: lm[1] }];
        // Castling: slide the rook too when it moved alongside the king.
        if (mover.type === 'k' && Math.abs(lm[1].charCodeAt(0) - lm[0].charCodeAt(0)) === 2) {
          const rank = lm[0][1];
          const rookFrom = (lm[1][0] === 'g' ? 'h' : 'a') + rank;
          const rookTo = (lm[1][0] === 'g' ? 'f' : 'd') + rank;
          const rook = prevMap.get(rookFrom);
          if (rook && rook.type === 'r' && rook.color === mover.color && samePiece(newMap.get(rookTo), rook)) {
            plan.push({ from: rookFrom, to: rookTo });
          }
        }
        return plan;
      }
    }

    // Generic diff: squares that lost a piece vs squares that gained one.
    const removed = [];
    const added = [];
    for (const [sq, piece] of prevMap) {
      if (!samePiece(newMap.get(sq), piece)) removed.push({ sq, piece });
    }
    for (const [sq, piece] of newMap) {
      if (!samePiece(prevMap.get(sq), piece)) added.push({ sq, piece });
    }
    // One move touches at most: mover origin+destination, a captured
    // piece, and a castling rook (removed/added <= 3 each). Anything
    // larger is a position load/jump and snaps.
    if (!removed.length || !added.length || removed.length > 3 || added.length > 3) return null;

    const plan = [];
    const usedAdded = new Set();
    for (const { sq: fromSq, piece } of removed) {
      const match = added.find(
        (a) =>
          !usedAdded.has(a.sq) &&
          a.sq !== fromSq &&
          a.piece.color === piece.color &&
          (a.piece.type === piece.type || isPromotionPair(piece, a.piece))
      );
      if (match) {
        usedAdded.add(match.sq);
        plan.push({ from: fromSq, to: match.sq });
      }
    }
    // Require the main mover to be unambiguous: every added square must be
    // explained by a slide (captured pieces only ever appear in `removed`),
    // and at most a king+rook pair may slide together.
    if (!plan.length || plan.length > 2 || usedAdded.size !== added.length) return null;
    return plan;
  }

  _cancelPieceAnimation() {
    if (!this._pieceAnim) return;
    const { timer, cleanup } = this._pieceAnim;
    this._pieceAnim = null;
    if (timer) clearTimeout(timer);
    cleanup();
  }

  /**
   * FLIP slide: the board has already re-rendered with the piece on its
   * destination square, so offset it back to the origin square with a
   * transform, force a reflow, then transition to identity. The
   * destination square temporarily allows overflow (squares clip by
   * default) and stacks above its neighbours but below the arrow layer.
   */
  _runPieceAnimation(plan, durationMs, offsetScale = 1) {
    if (!plan?.length || !durationMs || !this._boardEl) return;
    const rect = this._boardEl.getBoundingClientRect();
    if (!rect.width) return;
    const sqSize = rect.width / 8;
    const orientation = this._options.orientation;
    const restores = [];
    const animations = [];
    const useWaapi = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

    for (const { from, to } of plan) {
      const fromRC = sqToDisplayRC(from, orientation);
      const toRC = sqToDisplayRC(to, orientation);
      const cell = this._sqToCell.get(to);
      const sqEl = cell?.sqEl || this._boardEl.querySelector(`[data-sq="${to}"]`);
      const pieceEl = cell?.pieceEl || sqEl?.querySelector('.cb-piece');
      if (!fromRC || !toRC || !sqEl || !pieceEl) continue;
      const dx = (fromRC.col - toRC.col) * sqSize * offsetScale;
      const dy = (fromRC.row - toRC.row) * sqSize * offsetScale;
      if (!dx && !dy) continue;

      restores.push({
        sqEl,
        pieceEl,
        sqOverflow: sqEl.style.overflow,
        sqZIndex: sqEl.style.zIndex,
        pieceTransition: pieceEl.style.transition,
        pieceTransform: pieceEl.style.transform,
        pieceZIndex: pieceEl.style.zIndex,
        pieceWillChange: pieceEl.style.willChange,
      });
      sqEl.style.overflow = 'visible';
      sqEl.style.zIndex = '6';
      pieceEl.style.zIndex = '6';
      pieceEl.style.willChange = 'transform';

      if (useWaapi) {
        const anim = pieceEl.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: durationMs,
            easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
            fill: 'none',
          }
        );
        animations.push(anim);
      } else {
        pieceEl.style.transition = 'none';
        pieceEl.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
    }
    if (!restores.length) return;

    if (!useWaapi) {
      void this._boardEl.offsetWidth;
      for (const r of restores) {
        r.pieceEl.style.transition = `transform ${durationMs}ms cubic-bezier(0.2, 0.9, 0.25, 1)`;
        r.pieceEl.style.transform = '';
      }
    }

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      for (const anim of animations) {
        try { anim.cancel(); } catch { /* ignore */ }
      }
      for (const r of restores) {
        r.sqEl.style.overflow = r.sqOverflow;
        r.sqEl.style.zIndex = r.sqZIndex;
        r.pieceEl.style.transition = r.pieceTransition;
        r.pieceEl.style.transform = r.pieceTransform;
        r.pieceEl.style.zIndex = r.pieceZIndex;
        r.pieceEl.style.willChange = r.pieceWillChange;
      }
    };
    const timer = setTimeout(() => {
      if (this._pieceAnim?.timer === timer) this._pieceAnim = null;
      cleanup();
    }, durationMs + 40);
    if (animations.length) {
      animations[0].onfinish = () => {
        if (this._pieceAnim?.timer === timer) {
          clearTimeout(timer);
          this._pieceAnim = null;
          cleanup();
        }
      };
    }
    this._pieceAnim = { timer, cleanup, plan, durationMs, startedAt: Date.now() - (1 - offsetScale) * durationMs };
  }

  _renderBoard() {
    if (this._destroyed || !this._boardEl || this._cells.length !== 64) return;

    const orientation = this._options.orientation;
    const pieceSet = this._options.pieceSet || 'lichess';
    const legalDestMap = new Map();
    for (const m of this._legalMoves) {
      if (!legalDestMap.has(m.to)) {
        legalDestMap.set(m.to, Boolean(m.captured || this._boardMap.has(m.to)));
      }
    }

    const lastSet = new Set(Array.isArray(this._lastMove) ? this._lastMove : []);
    const showLegalDots = this._aidEnabled('legalDots');
    const showLastMove = this._aidEnabled('lastMoveHighlight');
    const showCheck = this._aidEnabled('checkHighlight');
    this._sqToCell.clear();

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const cell = this._cells[row * 8 + col];
        const boardRow = orientation === 'b' ? 7 - row : row;
        const boardCol = orientation === 'b' ? 7 - col : col;
        const isLight = (boardRow + boardCol) % 2 === 0;
        const sq = FILES[boardCol] + String(8 - boardRow);
        const piece = this._boardMap.get(sq) || null;
        this._sqToCell.set(sq, cell);

        const classes = ['cb-square', isLight ? 'light' : 'dark'];
        if (piece) classes.push('has-piece');
        if (showLastMove && lastSet.has(sq)) classes.push('last-move');
        if (this._selectedSq === sq || this._premoveSelectedSq === sq) classes.push('selected');
        if (showCheck && this._checkSq === sq) classes.push('in-check');
        if (this._premove?.from === sq) classes.push('premove-from');
        if (this._premove?.to === sq) classes.push('premove-to');

        const progHl = this._highlights[sq];
        let customHlColor = '';
        if (progHl) {
          if (SEMANTIC_HIGHLIGHTS.has(progHl)) {
            classes.push(`hl-${progHl}`);
          } else {
            classes.push('hl-custom');
            customHlColor = resolveColor(progHl, progHl);
          }
        }

        const userHl = this._userHighlights.get(sq);
        if (userHl) classes.push(`user-hl-${userHl}`);

        const nextClassName = classes.join(' ');
        if (cell.sqEl.className !== nextClassName) {
          cell.sqEl.className = nextClassName;
        }
        if (cell.sq !== sq) {
          cell.sq = sq;
          cell.sqEl.dataset.sq = sq;
        }
        if (customHlColor) {
          cell.sqEl.style.setProperty('--sq-custom-hl', customHlColor);
        } else if (cell.sqEl.style.length) {
          cell.sqEl.style.removeProperty('--sq-custom-hl');
        }

        // Roving tabindex & descriptive ARIA label
        const wantTabIndex = this._focusedSq === sq ? 0 : -1;
        if (cell.sqEl.tabIndex !== wantTabIndex) {
          cell.sqEl.tabIndex = wantTabIndex;
        }
        const labelParts = [sq];
        if (piece) {
          labelParts.push(`${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]}`);
        } else {
          labelParts.push('empty');
        }
        if (this._checkSq === sq) labelParts.push('in check');
        if (legalDestMap.has(sq)) labelParts.push(legalDestMap.get(sq) ? 'capture target' : 'legal move');
        const nextAria = labelParts.join(', ');
        if (cell.sqEl.getAttribute('aria-label') !== nextAria) {
          cell.sqEl.setAttribute('aria-label', nextAria);
        }

        // Coordinates (rank on left column, file on bottom row)
        if (col === 0) {
          const rTxt = String(8 - boardRow);
          if (cell.rankEl.textContent !== rTxt) cell.rankEl.textContent = rTxt;
          cell.rankEl.style.display = '';
        } else if (cell.rankEl.style.display !== 'none') {
          cell.rankEl.style.display = 'none';
        }
        if (row === 7) {
          const fTxt = FILES[boardCol];
          if (cell.fileEl.textContent !== fTxt) cell.fileEl.textContent = fTxt;
          cell.fileEl.style.display = '';
        } else if (cell.fileEl.style.display !== 'none') {
          cell.fileEl.style.display = 'none';
        }

        // Piece SVG (diffed by key to avoid SVG recreation on unrelated updates)
        const nextPieceKey = piece ? `${pieceSet}:${piece.color}${piece.type}` : '';
        if (cell.pieceKey !== nextPieceKey) {
          cell.pieceKey = nextPieceKey;
          if (piece) {
            cell.pieceEl.innerHTML = getPieceSvgMarkup(piece.color, piece.type, pieceSet);
            cell.pieceEl.style.display = '';
          } else {
            cell.pieceEl.innerHTML = '';
            cell.pieceEl.style.display = 'none';
          }
        }

        // Legal move dot / capture ring
        const nextLegalMode = showLegalDots && legalDestMap.has(sq)
          ? legalDestMap.get(sq)
            ? 'cb-legal-capture'
            : 'cb-legal-dot'
          : '';
        if (cell.legalMode !== nextLegalMode) {
          cell.legalMode = nextLegalMode;
          if (nextLegalMode) {
            cell.legalEl.className = nextLegalMode;
            cell.legalEl.style.display = '';
          } else {
            cell.legalEl.style.display = 'none';
          }
        }

        // Move quality badge
        const showBadges = readSettings().boardBadges !== false;
        const badge = showBadges ? this._badges.get(sq) : null;
        const nextBadgeKey = badge ? `${badge.key || ''}|${badge.symbol}|${badge.color}|${badge.label || ''}|${badge.svg ? 1 : 0}` : '';
        if (cell.badgeKey !== nextBadgeKey) {
          cell.badgeKey = nextBadgeKey;
          if (badge) {
            cell.badgeEl.title = badge.label || badge.symbol || '';
            if (badge.svg) {
              cell.badgeEl.innerHTML = badge.svg;
              cell.badgeEl.style.background = 'transparent';
              cell.badgeEl.style.padding = '0';
              cell.badgeEl.style.border = 'none';
              cell.badgeEl.style.boxShadow = 'none';
              cell.badgeEl.classList.add('is-medallion');
            } else {
              cell.badgeEl.textContent = badge.symbol || '';
              cell.badgeEl.style.background = resolveColor(badge.color, 'var(--good)');
              cell.badgeEl.style.padding = '';
              cell.badgeEl.style.border = '';
              cell.badgeEl.style.boxShadow = '';
              cell.badgeEl.classList.remove('is-medallion');
            }
            cell.badgeEl.style.display = '';
          } else {
            cell.badgeEl.style.display = 'none';
          }
        }
      }
    }
    // No innerHTML rebuild: the cached cells keep their piece elements, so
    // an in-flight FLIP slide (transform/transition on .cb-piece) survives
    // annotation/aid re-renders untouched.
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

  /**
   * Batched state update: sets position, orientation, interactivity, and annotations in a single DOM pass.
   */
  setState({
    fen,
    orientation,
    lastMove,
    checkSq,
    interactive,
    arrows,
    highlights,
    badges,
    announceText,
    animate,
    animationSpeed,
  } = {}) {
    if (this._destroyed) return;
    let boardDirty = false;
    let arrowsDirty = false;
    let prevMap = null; // board snapshot before a fen swap, for the FLIP slide

    if (orientation !== undefined) {
      const nextOrient = orientation === 'b' ? 'b' : 'w';
      if (this._options.orientation !== nextOrient) {
        this._options.orientation = nextOrient;
        // A flip in the same sync as a fen swap must not slide (Phase 1),
        // and any slide already running is in the old orientation.
        this._orientationJustChanged = true;
        this._cancelPieceAnimation();
        this._closePromotion();
        boardDirty = true;
        arrowsDirty = true;
      }
    }

    if (fen !== undefined) {
      this._cleanupDragVisuals();
      this._drag = null;
      this._closePromotion();
      this._cancelPieceAnimation();
      prevMap = new Map(this._boardMap);
      this._fen = fen || START_FEN;
      const arr = parseFenBoard(this._fen);
      this._boardMap.clear();
      for (let i = 0; i < 64; i++) {
        if (arr[i]) this._boardMap.set(idxToSq(i), arr[i]);
      }
      this._lastMove = normalizeLastMove(lastMove);
      this._checkSq = checkSq !== undefined ? checkSq : this._detectCheckSq(this._fen);
      this._selectedSq = null;
      this._legalMoves = [];
      this._userArrows = [];
      this._userHighlights.clear();
      boardDirty = true;
      arrowsDirty = true;
    }

    if (interactive !== undefined) {
      const nextInt = Boolean(interactive);
      if (this._options.interactive !== nextInt) {
        this._options.interactive = nextInt;
        this._boardEl?.classList.toggle('interactive', nextInt);
        if (!nextInt) {
          this._cleanupDragVisuals();
          this._drag = null;
          this._closePromotion();
          this._selectedSq = null;
          this._legalMoves = [];
          boardDirty = true;
        }
      }
    }

    if (highlights !== undefined) {
      this._highlights = highlights && typeof highlights === 'object' ? { ...highlights } : {};
      boardDirty = true;
    }

    if (badges !== undefined) {
      this._badges.clear();
      if (badges && typeof badges === 'object') {
        for (const [sq, badge] of Object.entries(badges)) {
          if (badge) this._badges.set(sq, badge);
        }
      }
      boardDirty = true;
    }

    if (arrows !== undefined) {
      this._arrows = Array.isArray(arrows) ? [...arrows] : [];
      arrowsDirty = true;
    }

    // Decide the slide before rendering; run it against the fresh DOM.
    // Only a fen swap can slide. Skip: first render, an orientation flip
    // in the same sync, blindfold (a sliding transform would reveal the
    // hidden piece), and the move the user just drag-dropped (it already
    // followed the pointer). Annotation-only updates leave the drag
    // suppression and first-render flags untouched.
    let plan = null;
    let durationMs = 0;
    if (fen !== undefined) {
      const orientationChanged = this._orientationJustChanged;
      this._orientationJustChanged = false;
      if (this._hasRenderedPosition && !orientationChanged && !this._options.blindfold) {
        durationMs = this._animationDurationMs({ animate, animationSpeed });
        if (durationMs > 0) {
          plan = this._planMoveAnimation(prevMap, this._boardMap, lastMove);
          if (plan && this._lastDragMove) {
            const drag = this._lastDragMove;
            const fresh = Date.now() - drag.at < 15000;
            if (fresh && plan.some((p) => p.from === drag.from && p.to === drag.to)) {
              plan = null;
            }
          }
        }
      }
      this._lastDragMove = null;
      this._hasRenderedPosition = true;
    }

    if (boardDirty) this._renderBoard();
    if (arrowsDirty) this._renderArrows();
    if (announceText) this.announce(announceText);
    if (plan) this._runPieceAnimation(plan, durationMs);
  }

  setPosition(fen, opts = {}) {
    if (this._destroyed) return;
    this.setState({
      fen,
      lastMove: opts.lastMove,
      checkSq: 'checkSq' in opts ? opts.checkSq : undefined,
      announceText: opts.announceText,
      animate: opts.animate,
      animationSpeed: opts.animationSpeed,
    });
  }

  setOrientation(color) {
    if (this._destroyed) return;
    const next = color === 'b' ? 'b' : 'w';
    if (this._options.orientation === next) return;
    this._options.orientation = next;
    this._orientationJustChanged = true;
    this._cancelPieceAnimation();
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
    this._explicit.showCoords = Boolean(bool);
    this._options.showCoords = Boolean(bool);
    this._boardEl.classList.toggle('hide-coords', !this._options.showCoords);
  }

  /**
   * Re-read settings-driven aids (legal dots, last-move/check highlights,
   * and coordinates when the caller never pinned showCoords) and repaint.
   * Call after a settings change so toggles apply without a move.
   */
  refreshAids() {
    if (this._destroyed || !this._boardEl) return;
    if (!('showCoords' in this._explicit)) {
      this._options.showCoords = readSettings().coordinates !== false;
      this._boardEl.classList.toggle('hide-coords', !this._options.showCoords);
    }
    this._renderBoard();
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

  setAllowPremove(allow, color = null) {
    if (this._destroyed) return;
    this._options.allowPremove = Boolean(allow);
    this._options.premoveColor = color;
    if (!this._options.allowPremove && (this._premove || this._premoveSelectedSq)) {
      this._premove = null;
      this._premoveSelectedSq = null;
      this._renderBoard();
    }
  }

  getPremove() {
    return this._premove ? { ...this._premove } : null;
  }

  consumePremove() {
    const pm = this._premove;
    if (!pm) return null;
    this._premove = null;
    this._premoveSelectedSq = null;
    this._renderBoard();
    return pm;
  }

  clearPremove() {
    if (!this._premove && !this._premoveSelectedSq) return;
    this._premove = null;
    this._premoveSelectedSq = null;
    this._renderBoard();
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
    this._cancelPieceAnimation();
    this._cleanupDragVisuals();
    if (this._peekTimer) {
      clearTimeout(this._peekTimer);
      this._peekTimer = null;
    }
    if (this._boardEl) {
      this._boardEl.removeEventListener('contextmenu', this._onContextMenu);
      this._boardEl.removeEventListener('pointerdown', this._onPointerDown);
      this._boardEl.removeEventListener('keydown', this._onBoardKeyDown);
    }
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
    this._container.innerHTML = '';
  }
}
