/**
 * OpenReps Core Chess Rules Engine
 * Full spec-compliant chess rules, FEN, SAN, UCI, and PGN (with variations, comments & NAGs).
 * Board indexing: 0 = a8 ... 7 = h8, 56 = a1 ... 63 = h1.
 */

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const KNIGHT_OFFSETS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const KING_OFFSETS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export function sqToIdx(sq) {
  if (!sq || sq.length !== 2) return -1;
  const f = sq.charCodeAt(0) - 97;
  const r = 8 - parseInt(sq[1], 10);
  if (f < 0 || f > 7 || r < 0 || r > 7 || Number.isNaN(r)) return -1;
  return r * 8 + f;
}

export function idxToSq(idx) {
  if (idx < 0 || idx > 63) return null;
  const r = Math.floor(idx / 8);
  const f = idx % 8;
  return String.fromCharCode(97 + f) + (8 - r);
}

export function oppositeColor(c) {
  return c === 'w' ? 'b' : 'w';
}

export class Chess {
  constructor(fen = START_FEN) {
    this.board = new Array(64).fill(null);
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.ep = -1;
    this.halfmove = 0;
    this.fullmove = 1;
    this.history = [];
    this.positionCounts = new Map();
    this.load(fen);
  }

  clone() {
    const c = new Chess(this.fen());
    c.history = this.history.map((h) => ({ ...h }));
    c.positionCounts = new Map(this.positionCounts);
    return c;
  }

  reset() {
    return this.load(START_FEN);
  }

  load(fen) {
    if (!fen || typeof fen !== 'string') return false;
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 2) return false;
    const rows = parts[0].split('/');
    if (rows.length !== 8) return false;

    const newBoard = new Array(64).fill(null);
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          f += parseInt(ch, 10);
        } else {
          const lower = ch.toLowerCase();
          if (!'pnbrqk'.includes(lower) || f > 7) return false;
          newBoard[r * 8 + f] = {
            type: lower,
            color: ch === lower ? 'b' : 'w',
          };
          f++;
        }
      }
      if (f !== 8) return false;
    }

    this.board = newBoard;
    this.turn = parts[1] === 'b' ? 'b' : 'w';
    const cast = parts[2] || '-';
    this.castling = {
      wK: cast.includes('K'),
      wQ: cast.includes('Q'),
      bK: cast.includes('k'),
      bQ: cast.includes('q'),
    };
    this.ep = parts[3] && parts[3] !== '-' ? sqToIdx(parts[3]) : -1;
    this.halfmove = parseInt(parts[4] || '0', 10) || 0;
    this.fullmove = parseInt(parts[5] || '1', 10) || 1;
    this.history = [];
    this.positionCounts = new Map();
    this._recordPosition();
    return true;
  }

  positionKey() {
    let key = '';
    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      key += p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.';
    }
    const c =
      (this.castling.wK ? 'K' : '') +
      (this.castling.wQ ? 'Q' : '') +
      (this.castling.bK ? 'k' : '') +
      (this.castling.bQ ? 'q' : '');
    return `${key}|${this.turn}|${c || '-'}|${this.ep}`;
  }

  _recordPosition() {
    const k = this.positionKey();
    this.positionCounts.set(k, (this.positionCounts.get(k) || 0) + 1);
  }

  _unrecordPosition() {
    const k = this.positionKey();
    const cur = this.positionCounts.get(k) || 0;
    if (cur <= 1) this.positionCounts.delete(k);
    else this.positionCounts.set(k, cur - 1);
  }

  fen() {
    let rows = [];
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      let s = '';
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 8 + f];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            s += empty;
            empty = 0;
          }
          s += p.color === 'w' ? p.type.toUpperCase() : p.type;
        }
      }
      if (empty > 0) s += empty;
      rows.push(s);
    }
    const c =
      (this.castling.wK ? 'K' : '') +
      (this.castling.wQ ? 'Q' : '') +
      (this.castling.bK ? 'k' : '') +
      (this.castling.bQ ? 'q' : '') || '-';
    const epSq = this.ep >= 0 ? idxToSq(this.ep) : '-';
    return `${rows.join('/')} ${this.turn} ${c} ${epSq} ${this.halfmove} ${this.fullmove}`;
  }

  get(sq) {
    const idx = typeof sq === 'number' ? sq : sqToIdx(sq);
    if (idx < 0 || idx > 63) return null;
    return this.board[idx];
  }

  findKing(color) {
    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      if (p && p.type === 'k' && p.color === color) return i;
    }
    return -1;
  }

  isSquareAttacked(idx, byColor) {
    const r = Math.floor(idx / 8);
    const f = idx % 8;

    // Pawn attacks
    const pawnRow = byColor === 'w' ? r + 1 : r - 1;
    if (pawnRow >= 0 && pawnRow < 8) {
      if (f > 0) {
        const p = this.board[pawnRow * 8 + (f - 1)];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
      if (f < 7) {
        const p = this.board[pawnRow * 8 + (f + 1)];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }

    // Knights
    for (const [dr, df] of KNIGHT_OFFSETS) {
      const nr = r + dr;
      const nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = this.board[nr * 8 + nf];
        if (p && p.color === byColor && p.type === 'n') return true;
      }
    }

    // King
    for (const [dr, df] of KING_OFFSETS) {
      const nr = r + dr;
      const nf = f + df;
      if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = this.board[nr * 8 + nf];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }

    // Diagonal sliders (B, Q)
    for (const [dr, df] of BISHOP_DIRS) {
      let nr = r + dr;
      let nf = f + df;
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = this.board[nr * 8 + nf];
        if (p) {
          if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
          break;
        }
        nr += dr;
        nf += df;
      }
    }

    // Orthogonal sliders (R, Q)
    for (const [dr, df] of ROOK_DIRS) {
      let nr = r + dr;
      let nf = f + df;
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        const p = this.board[nr * 8 + nf];
        if (p) {
          if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
          break;
        }
        nr += dr;
        nf += df;
      }
    }

    return false;
  }

  inCheck(color = this.turn) {
    const k = this.findKing(color);
    if (k < 0) return false;
    return this.isSquareAttacked(k, oppositeColor(color));
  }

  _generatePseudoMoves(onlyFromIdx = -1) {
    const moves = [];
    const us = this.turn;
    const them = oppositeColor(us);
    const start = onlyFromIdx >= 0 ? onlyFromIdx : 0;
    const end = onlyFromIdx >= 0 ? onlyFromIdx + 1 : 64;

    for (let idx = start; idx < end; idx++) {
      const p = this.board[idx];
      if (!p || p.color !== us) continue;
      const r = Math.floor(idx / 8);
      const f = idx % 8;

      if (p.type === 'p') {
        const dir = us === 'w' ? -1 : 1;
        const startRank = us === 'w' ? 6 : 1;
        const promoRank = us === 'w' ? 0 : 7;

        const r1 = r + dir;
        if (r1 >= 0 && r1 < 8) {
          const to1 = r1 * 8 + f;
          if (!this.board[to1]) {
            if (r1 === promoRank) {
              for (const promo of ['q', 'r', 'b', 'n']) {
                moves.push({ from: idx, to: to1, piece: 'p', color: us, promotion: promo, flags: 'p' });
              }
            } else {
              moves.push({ from: idx, to: to1, piece: 'p', color: us, flags: 'n' });
              if (r === startRank) {
                const to2 = (r + dir * 2) * 8 + f;
                if (!this.board[to2]) {
                  moves.push({ from: idx, to: to2, piece: 'p', color: us, flags: 'b' });
                }
              }
            }
          }

          // Diagonal captures & en passant
          for (const df of [-1, 1]) {
            const nf = f + df;
            if (nf < 0 || nf > 7) continue;
            const to = r1 * 8 + nf;
            const target = this.board[to];
            if (target && target.color === them) {
              if (r1 === promoRank) {
                for (const promo of ['q', 'r', 'b', 'n']) {
                  moves.push({ from: idx, to, piece: 'p', color: us, captured: target.type, promotion: promo, flags: 'cp' });
                }
              } else {
                moves.push({ from: idx, to, piece: 'p', color: us, captured: target.type, flags: 'c' });
              }
            } else if (to === this.ep) {
              moves.push({ from: idx, to, piece: 'p', color: us, captured: 'p', flags: 'e' });
            }
          }
        }
      } else if (p.type === 'n') {
        for (const [dr, df] of KNIGHT_OFFSETS) {
          const nr = r + dr;
          const nf = f + df;
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf;
          const target = this.board[to];
          if (!target) {
            moves.push({ from: idx, to, piece: 'n', color: us, flags: 'n' });
          } else if (target.color === them) {
            moves.push({ from: idx, to, piece: 'n', color: us, captured: target.type, flags: 'c' });
          }
        }
      } else if (p.type === 'k') {
        for (const [dr, df] of KING_OFFSETS) {
          const nr = r + dr;
          const nf = f + df;
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          const to = nr * 8 + nf;
          const target = this.board[to];
          if (!target) {
            moves.push({ from: idx, to, piece: 'k', color: us, flags: 'n' });
          } else if (target.color === them) {
            moves.push({ from: idx, to, piece: 'k', color: us, captured: target.type, flags: 'c' });
          }
        }

        // Castling
        if (us === 'w' && idx === 60 && !this.isSquareAttacked(60, 'b')) {
          if (
            this.castling.wK &&
            !this.board[61] &&
            !this.board[62] &&
            this.board[63]?.type === 'r' &&
            this.board[63]?.color === 'w' &&
            !this.isSquareAttacked(61, 'b') &&
            !this.isSquareAttacked(62, 'b')
          ) {
            moves.push({ from: 60, to: 62, piece: 'k', color: 'w', flags: 'k' });
          }
          if (
            this.castling.wQ &&
            !this.board[59] &&
            !this.board[58] &&
            !this.board[57] &&
            this.board[56]?.type === 'r' &&
            this.board[56]?.color === 'w' &&
            !this.isSquareAttacked(59, 'b') &&
            !this.isSquareAttacked(58, 'b')
          ) {
            moves.push({ from: 60, to: 58, piece: 'k', color: 'w', flags: 'q' });
          }
        } else if (us === 'b' && idx === 4 && !this.isSquareAttacked(4, 'w')) {
          if (
            this.castling.bK &&
            !this.board[5] &&
            !this.board[6] &&
            this.board[7]?.type === 'r' &&
            this.board[7]?.color === 'b' &&
            !this.isSquareAttacked(5, 'w') &&
            !this.isSquareAttacked(6, 'w')
          ) {
            moves.push({ from: 4, to: 6, piece: 'k', color: 'b', flags: 'k' });
          }
          if (
            this.castling.bQ &&
            !this.board[3] &&
            !this.board[2] &&
            !this.board[1] &&
            this.board[0]?.type === 'r' &&
            this.board[0]?.color === 'b' &&
            !this.isSquareAttacked(3, 'w') &&
            !this.isSquareAttacked(2, 'w')
          ) {
            moves.push({ from: 4, to: 2, piece: 'k', color: 'b', flags: 'q' });
          }
        }
      } else {
        const dirs = p.type === 'b' ? BISHOP_DIRS : p.type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
        for (const [dr, df] of dirs) {
          let nr = r + dr;
          let nf = f + df;
          while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
            const to = nr * 8 + nf;
            const target = this.board[to];
            if (!target) {
              moves.push({ from: idx, to, piece: p.type, color: us, flags: 'n' });
            } else {
              if (target.color === them) {
                moves.push({ from: idx, to, piece: p.type, color: us, captured: target.type, flags: 'c' });
              }
              break;
            }
            nr += dr;
            nf += df;
          }
        }
      }
    }
    return moves;
  }

  _makeRaw(m) {
    const prev = {
      castling: { ...this.castling },
      ep: this.ep,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      capturedPiece: this.board[m.to],
      epCapturedIdx: -1,
    };

    const movingPiece = this.board[m.from];
    this.board[m.from] = null;

    if (m.flags === 'e') {
      const capIdx = m.color === 'w' ? m.to + 8 : m.to - 8;
      prev.epCapturedIdx = capIdx;
      prev.capturedPiece = this.board[capIdx];
      this.board[capIdx] = null;
    }

    this.board[m.to] = m.promotion
      ? { type: m.promotion, color: m.color }
      : movingPiece;

    if (m.flags === 'k') {
      if (m.color === 'w') {
        this.board[61] = this.board[63];
        this.board[63] = null;
      } else {
        this.board[5] = this.board[7];
        this.board[7] = null;
      }
    } else if (m.flags === 'q') {
      if (m.color === 'w') {
        this.board[59] = this.board[56];
        this.board[56] = null;
      } else {
        this.board[3] = this.board[0];
        this.board[0] = null;
      }
    }

    // Update castling rights
    if (m.from === 60 || m.to === 60) { this.castling.wK = false; this.castling.wQ = false; }
    if (m.from === 4 || m.to === 4) { this.castling.bK = false; this.castling.bQ = false; }
    if (m.from === 63 || m.to === 63) this.castling.wK = false;
    if (m.from === 56 || m.to === 56) this.castling.wQ = false;
    if (m.from === 7 || m.to === 7) this.castling.bK = false;
    if (m.from === 0 || m.to === 0) this.castling.bQ = false;

    // En passant square
    if (m.flags === 'b') {
      this.ep = m.color === 'w' ? m.to + 8 : m.to - 8;
    } else {
      this.ep = -1;
    }

    if (m.piece === 'p' || m.captured) this.halfmove = 0;
    else this.halfmove++;

    if (m.color === 'b') this.fullmove++;
    this.turn = oppositeColor(this.turn);
    return prev;
  }

  _unmakeRaw(m, prev) {
    this.turn = oppositeColor(this.turn);
    this.castling = prev.castling;
    this.ep = prev.ep;
    this.halfmove = prev.halfmove;
    this.fullmove = prev.fullmove;

    this.board[m.from] = { type: m.piece, color: m.color };

    if (m.flags === 'e') {
      this.board[m.to] = null;
      this.board[prev.epCapturedIdx] = prev.capturedPiece;
    } else {
      this.board[m.to] = prev.capturedPiece;
    }

    if (m.flags === 'k') {
      if (m.color === 'w') {
        this.board[63] = this.board[61];
        this.board[61] = null;
      } else {
        this.board[7] = this.board[5];
        this.board[5] = null;
      }
    } else if (m.flags === 'q') {
      if (m.color === 'w') {
        this.board[56] = this.board[59];
        this.board[59] = null;
      } else {
        this.board[0] = this.board[3];
        this.board[3] = null;
      }
    }
  }

  legalMovesRaw(onlyFromIdx = -1) {
    const pseudo = this._generatePseudoMoves(onlyFromIdx);
    const legal = [];
    const us = this.turn;
    for (const m of pseudo) {
      const prev = this._makeRaw(m);
      if (!this.inCheck(us)) legal.push(m);
      this._unmakeRaw(m, prev);
    }
    return legal;
  }

  _formatSan(m, allLegal) {
    let san = '';
    if (m.flags === 'k') {
      san = 'O-O';
    } else if (m.flags === 'q') {
      san = 'O-O-O';
    } else {
      const fromSq = idxToSq(m.from);
      const toSq = idxToSq(m.to);
      if (m.piece !== 'p') {
        san += m.piece.toUpperCase();
        const ambiguous = allLegal.filter(
          (o) => o !== m && o.piece === m.piece && o.to === m.to
        );
        if (ambiguous.length > 0) {
          const sameFile = ambiguous.some((o) => o.from % 8 === m.from % 8);
          const sameRank = ambiguous.some((o) => Math.floor(o.from / 8) === Math.floor(m.from / 8));
          if (!sameFile) san += fromSq[0];
          else if (!sameRank) san += fromSq[1];
          else san += fromSq;
        }
      } else if (m.captured) {
        san += fromSq[0];
      }
      if (m.captured) san += 'x';
      san += toSq;
      if (m.promotion) san += '=' + m.promotion.toUpperCase();
    }

    const prev = this._makeRaw(m);
    const givesCheck = this.inCheck(this.turn);
    if (givesCheck) {
      const oppLegal = this.legalMovesRaw();
      san += oppLegal.length === 0 ? '#' : '+';
    }
    this._unmakeRaw(m, prev);
    return san;
  }

  moves(options = {}) {
    const { square = null, verbose = false } = options;
    const allLegal = this.legalMovesRaw();
    const filterIdx = square ? sqToIdx(square) : -1;
    const filtered = filterIdx >= 0 ? allLegal.filter((m) => m.from === filterIdx) : allLegal;

    return filtered.map((m) => {
      const fromSq = idxToSq(m.from);
      const toSq = idxToSq(m.to);
      const san = this._formatSan(m, allLegal);
      if (!verbose) return san;
      return {
        from: fromSq,
        to: toSq,
        fromIdx: m.from,
        toIdx: m.to,
        piece: m.piece,
        color: m.color,
        captured: m.captured || null,
        promotion: m.promotion || null,
        flags: m.flags,
        san,
        uci: fromSq + toSq + (m.promotion || ''),
      };
    });
  }

  move(input) {
    const allLegal = this.legalMovesRaw();
    let matched = null;
    let matchedSan = null;

    if (typeof input === 'string') {
      const raw = input.trim();
      // Normalize SAN: strip check/mate/annotations, normalize 0-0
      const clean = raw
        .replace(/0-0-0/g, 'O-O-O')
        .replace(/0-0/g, 'O-O')
        .replace(/[+#!?]+$/g, '');

      // Try UCI first (e.g. e2e4, e7e8q)
      if (/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(clean)) {
        const fIdx = sqToIdx(clean.slice(0, 2));
        const tIdx = sqToIdx(clean.slice(2, 4));
        const promo = clean[4] ? clean[4].toLowerCase() : null;
        matched = allLegal.find(
          (m) => m.from === fIdx && m.to === tIdx && (m.promotion || null) === (promo || (m.promotion ? 'q' : null))
        );
        if (matched) matchedSan = this._formatSan(matched, allLegal);
      }

      if (!matched) {
        for (const m of allLegal) {
          const san = this._formatSan(m, allLegal);
          const sanClean = san.replace(/[+#]+$/g, '');
          if (san === raw || sanClean === clean) {
            matched = m;
            matchedSan = san;
            break;
          }
        }
      }

      // Fallback: accept over-disambiguated SAN (e.g. Nge7 when c6 knight is pinned)
      if (!matched) {
        const rx = clean.match(/^([NBRQK])([a-h])?([1-8])?x?([a-h][1-8])(?:=([QRBN]))?$/);
        if (rx) {
          const pType = rx[1].toLowerCase();
          const fromFile = rx[2] || null;
          const fromRank = rx[3] || null;
          const toIdx = sqToIdx(rx[4]);
          const promo = rx[5] ? rx[5].toLowerCase() : null;
          const candidates = allLegal.filter((m) => {
            if (m.piece !== pType || m.to !== toIdx) return false;
            if ((m.promotion || null) !== promo) return false;
            const fSq = idxToSq(m.from);
            if (fromFile && fSq[0] !== fromFile) return false;
            if (fromRank && fSq[1] !== fromRank) return false;
            return true;
          });
          if (candidates.length === 1) {
            matched = candidates[0];
            matchedSan = this._formatSan(matched, allLegal);
          }
        }
      }
    } else if (input && typeof input === 'object') {
      const fIdx = typeof input.from === 'number' ? input.from : sqToIdx(input.from);
      const tIdx = typeof input.to === 'number' ? input.to : sqToIdx(input.to);
      const promo = input.promotion ? input.promotion.toLowerCase() : null;
      matched = allLegal.find(
        (m) => m.from === fIdx && m.to === tIdx && (!m.promotion || m.promotion === (promo || 'q'))
      );
      if (matched) matchedSan = this._formatSan(matched, allLegal);
    }

    if (!matched) return null;

    const fenBefore = this.fen();
    const prev = this._makeRaw(matched);
    this._recordPosition();
    const fenAfter = this.fen();
    const fromSq = idxToSq(matched.from);
    const toSq = idxToSq(matched.to);

    const record = {
      ...matched,
      fromSq,
      toSq,
      san: matchedSan,
      uci: fromSq + toSq + (matched.promotion || ''),
      fenBefore,
      fenAfter,
      _prev: prev,
    };
    this.history.push(record);

    return {
      from: fromSq,
      to: toSq,
      piece: matched.piece,
      color: matched.color,
      captured: matched.captured || null,
      promotion: matched.promotion || null,
      flags: matched.flags,
      san: matchedSan,
      uci: record.uci,
      fenBefore,
      fenAfter,
    };
  }

  undo() {
    if (this.history.length === 0) return null;
    this._unrecordPosition();
    const rec = this.history.pop();
    this._unmakeRaw(rec, rec._prev);
    return {
      from: rec.fromSq,
      to: rec.toSq,
      piece: rec.piece,
      color: rec.color,
      captured: rec.captured || null,
      promotion: rec.promotion || null,
      san: rec.san,
      uci: rec.uci,
    };
  }

  isCheckmate() {
    return this.inCheck() && this.legalMovesRaw().length === 0;
  }

  isStalemate() {
    return !this.inCheck() && this.legalMovesRaw().length === 0;
  }

  isThreefoldRepetition() {
    return (this.positionCounts.get(this.positionKey()) || 0) >= 3;
  }

  isInsufficientMaterial() {
    const pieces = [];
    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      if (p && p.type !== 'k') pieces.push({ ...p, idx: i });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true;
    if (pieces.length === 2 && pieces[0].type === 'b' && pieces[1].type === 'b') {
      const sqColor = (idx) => (Math.floor(idx / 8) + (idx % 8)) % 2;
      if (pieces[0].color !== pieces[1].color && sqColor(pieces[0].idx) === sqColor(pieces[1].idx)) {
        return true;
      }
    }
    return false;
  }

  isFiftyMoveDraw() {
    return this.halfmove >= 100;
  }

  getDrawReason() {
    if (this.isStalemate()) return 'Stalemate';
    if (this.isThreefoldRepetition()) return 'Threefold repetition';
    if (this.isFiftyMoveDraw()) return '50-move rule';
    if (this.isInsufficientMaterial()) return 'Insufficient material';
    return null;
  }

  isDraw() {
    return (
      this.isStalemate() ||
      this.halfmove >= 100 ||
      this.isThreefoldRepetition() ||
      this.isInsufficientMaterial()
    );
  }

  isGameOver() {
    return this.isCheckmate() || this.isDraw();
  }

  getHistorySan() {
    return this.history.map((h) => h.san);
  }

  pgn(headers = {}) {
    const lines = [];
    for (const [k, v] of Object.entries(headers)) {
      lines.push(`[${k} "${String(v).replace(/"/g, '\\"')}"]`);
    }
    if (lines.length) lines.push('');
    const parts = [];
    this.history.forEach((h, i) => {
      if (i % 2 === 0) parts.push(`${Math.floor(i / 2) + 1}. ${h.san}`);
      else parts.push(h.san);
    });
    lines.push(parts.join(' '));
    return lines.join('\n').trim();
  }

  getMaterialInfo() {
    const startCounts = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const onBoard = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    };
    let wScore = 0;
    let bScore = 0;
    for (let i = 0; i < 64; i++) {
      const p = this.board[i];
      if (!p || p.type === 'k') continue;
      onBoard[p.color][p.type]++;
      if (p.color === 'w') wScore += PIECE_VALUES[p.type];
      else bScore += PIECE_VALUES[p.type];
    }
    // Pieces captured BY White are Black pieces missing from the board
    const capturedByWhite = [];
    const capturedByBlack = [];
    for (const type of ['q', 'r', 'b', 'n', 'p']) {
      const missingBlack = Math.max(0, startCounts[type] - onBoard.b[type]);
      const missingWhite = Math.max(0, startCounts[type] - onBoard.w[type]);
      for (let i = 0; i < missingBlack; i++) capturedByWhite.push(type);
      for (let i = 0; i < missingWhite; i++) capturedByBlack.push(type);
    }
    return {
      capturedByWhite, // Black pieces captured by White
      capturedByBlack, // White pieces captured by Black
      balance: wScore - bScore, // >0 means White is ahead
    };
  }
}

/**
 * Parse a PGN string (supporting multiple games/chapters, nested variations, comments, NAGs).
 * Returns an array of parsed game objects: { headers, lines: [{ name, moves, notes }] }
 */
export function parsePgnGames(rawText) {
  if (!rawText || !rawText.trim()) return [];
  const text = rawText.replace(/\r\n/g, '\n').trim();

  // Split into individual games on [Event ...] or double newlines before headers
  const gameChunks = [];
  const linesArr = text.split('\n');
  let cur = [];
  let sawMoveText = false;
  for (const line of linesArr) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']') && sawMoveText) {
      gameChunks.push(cur.join('\n'));
      cur = [line];
      sawMoveText = false;
    } else {
      if (trimmed && !trimmed.startsWith('[')) sawMoveText = true;
      cur.push(line);
    }
  }
  if (cur.length) gameChunks.push(cur.join('\n'));

  const results = [];
  for (const chunk of gameChunks) {
    const headers = {};
    const bodyLines = [];
    for (const line of chunk.split('\n')) {
      const m = line.trim().match(/^\[(\w+)\s+"(.*)"\]$/);
      if (m) headers[m[1]] = m[2].replace(/\\"/g, '"');
      else bodyLines.push(line);
    }
    const moveBody = bodyLines.join(' ').trim();
    if (!moveBody) continue;

    const tokens = tokenizePgn(moveBody);
    const rootNode = { san: null, comment: '', children: [] };
    parseVariationTokens(tokens, 0, rootNode);

    const startFen = headers.FEN || START_FEN;
    const extractedLines = [];
    const baseName = headers.Event || headers.Opening || headers.ChapterName || headers.White || 'Imported Line';

    function walk(node, pathMoves, pathNotes, branchIdx) {
      const nextMoves = node.san ? [...pathMoves, node.san] : pathMoves;
      const nextNotes = { ...pathNotes };
      if (node.san && node.comment) {
        nextNotes[nextMoves.length - 1] = node.comment.trim();
      } else if (!node.san && node.comment) {
        nextNotes[-1] = node.comment.trim();
      }

      if (node.children.length === 0) {
        if (nextMoves.length > 0) {
          // Validate moves against Chess rules
          const testGame = new Chess(startFen);
          const validMoves = [];
          const validNotes = {};
          if (nextNotes[-1]) validNotes[-1] = nextNotes[-1];
          for (let i = 0; i < nextMoves.length; i++) {
            const mv = testGame.move(nextMoves[i]);
            if (!mv) break;
            validMoves.push(mv.san);
            if (nextNotes[i]) validNotes[i] = nextNotes[i];
          }
          if (validMoves.length > 0) {
            extractedLines.push({
              name: extractedLines.length === 0 ? baseName : `${baseName} (Var ${extractedLines.length + 1})`,
              fen: startFen !== START_FEN ? startFen : undefined,
              moves: validMoves,
              notes: validNotes,
            });
          }
        }
        return;
      }

      node.children.forEach((child, idx) => {
        walk(child, nextMoves, nextNotes, idx);
      });
    }

    walk(rootNode, [], {}, 0);
    results.push({ headers, lines: extractedLines });
  }
  return results;
}

function tokenizePgn(text) {
  const tokens = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '{') {
      let j = i + 1;
      while (j < n && text[j] !== '}') j++;
      tokens.push({ type: 'comment', value: text.slice(i + 1, j).trim() });
      i = j + 1;
      continue;
    }
    if (ch === ';') {
      let j = i + 1;
      while (j < n && text[j] !== '\n') j++;
      tokens.push({ type: 'comment', value: text.slice(i + 1, j).trim() });
      i = j + 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: ch });
      i++;
      continue;
    }
    let j = i;
    while (j < n && !/[\s{}();]/.test(text[j])) j++;
    const word = text.slice(i, j);
    i = j;

    // Skip move numbers (e.g. 1., 1..., 12.), NAGs ($1), results
    if (/^\d+\.+$/.test(word)) continue;
    if (/^\$\d+$/.test(word)) continue;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(word)) continue;
    // Handle move number glued to SAN (e.g. 1.e4 or 1...c5)
    const stripped = word.replace(/^\d+\.+/, '');
    if (!stripped) continue;
    tokens.push({ type: 'san', value: stripped });
  }
  return tokens;
}

function parseVariationTokens(tokens, startIdx, parentNode) {
  let i = startIdx;
  let current = parentNode;
  let prevBeforeCurrent = parentNode;

  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok.type === ')') return i + 1;
    if (tok.type === '(') {
      // Variation branches off from prevBeforeCurrent (alternative to current)
      i = parseVariationTokens(tokens, i + 1, prevBeforeCurrent);
      continue;
    }
    if (tok.type === 'comment') {
      // Strip Lichess [%eval ...], [%clk ...], [%cal ...] tags gracefully
      const cleaned = tok.value.replace(/\[%[a-zA-Z]+\s+[^\]]*\]/g, '').trim();
      if (cleaned) {
        current.comment = current.comment ? `${current.comment} ${cleaned}` : cleaned;
      }
      i++;
      continue;
    }
    if (tok.type === 'san') {
      const existing = current.children.find((c) => c.san === tok.value);
      const node = existing || { san: tok.value, comment: '', children: [] };
      if (!existing) current.children.push(node);
      prevBeforeCurrent = current;
      current = node;
      i++;
      continue;
    }
    i++;
  }
  return i;
}
