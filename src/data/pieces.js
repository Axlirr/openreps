/**
 * Crisp Vector SVG Chess Piece Sets:
 * 1. 'lichess' (Classic CBurnett tournament style)
 * 2. 'staunty' (Bold geometric club Staunton)
 * 3. 'ivory'   (High-contrast modern neo-ivory & obsidian)
 * 4. 'slate'   (Cool blue-grey stone)
 * 5. 'forest'  (Deep club green)
 * 6. 'crimson' (Oxblood red)
 *
 * Every set after 'lichess' is a palette variant of the same CBurnett
 * geometry (see styleVariant): a pale fill + dark stroke for White and a
 * saturated mid-dark fill + near-black stroke + pale detail accents for
 * Black, so both armies stay readable on light and dark squares of any
 * board theme.
 */

const LICHESS_CDN_SETS = new Set([
  'merida',
  'maestro',
  'alpha',
  'kosal',
  'chessnut',
  'tatiana',
  'cardinal',
  'spatial',
  'california',
  'fresca',
]);

const LICHESS_PIECE_CDN = 'https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece';

export const PIECE_SETS = [
  { id: 'lichess', label: 'Classic' },
  { id: 'merida', label: 'Merida' },
  { id: 'maestro', label: 'Maestro' },
  { id: 'alpha', label: 'Alpha' },
  { id: 'kosal', label: 'Kosal' },
  { id: 'chessnut', label: 'Chessnut' },
  { id: 'tatiana', label: 'Tatiana' },
  { id: 'cardinal', label: 'Cardinal' },
  { id: 'spatial', label: 'Spatial' },
  { id: 'california', label: 'California' },
  { id: 'fresca', label: 'Fresca' },
  { id: 'crystal', label: 'Crystal' },
  { id: 'bauhaus', label: 'Bauhaus' },
  { id: 'origami', label: 'Origami' },
  { id: 'pixel', label: 'Pixel' },
  { id: 'staunty', label: 'Walnut' },
  { id: 'ivory', label: 'Ivory' },
  { id: 'slate', label: 'Slate' },
];

const SETS = {
  lichess: {
    wp: `<g fill="#ffffff" stroke="#18181b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/></g>`,
    bp: `<g fill="#27272a" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/><path d="M15.5 36.5h14" stroke="#a1a1aa" stroke-width="1.1" fill="none"/></g>`,
    wn: `<g fill="none" stroke="#18181b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#ffffff"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill="#ffffff"/><circle cx="15" cy="15.5" r="1.2" fill="#18181b" stroke="none"/><path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill="#18181b"/></g>`,
    bn: `<g fill="none" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="#27272a"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill="#27272a"/><circle cx="15" cy="15.5" r="1.2" fill="#e4e4e7" stroke="none"/><path d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z" fill="#a1a1aa" stroke="none"/></g>`,
    wb: `<g fill="none" stroke="#18181b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g fill="#ffffff" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/></g>`,
    bb: `<g fill="none" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><g fill="#27272a" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="#d4d4d8"/></g>`,
    wr: `<g fill="#ffffff" stroke="#18181b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" stroke-linecap="butt"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/><path d="M11 14h23" fill="none" stroke-linejoin="miter"/></g>`,
    br: `<g fill="#27272a" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12.5 32l1.5-2.5h17l1.5 2.5h-20zM12 36v-4h21v4H12z" stroke-linecap="butt"/><path d="M14 29.5v-13h17v13H14z" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z" stroke-linecap="butt"/><path d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" fill="none" stroke="#a1a1aa" stroke-width="1.1"/></g>`,
    wq: `<g fill="#ffffff" stroke="#18181b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.2"/><circle cx="14" cy="9" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/><circle cx="31" cy="9" r="2.2"/><circle cx="39" cy="12" r="2.2"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" stroke-linecap="butt"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" stroke-linecap="butt"/><path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none"/></g>`,
    bq: `<g fill="#27272a" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="2.2"/><circle cx="14" cy="9" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/><circle cx="31" cy="9" r="2.2"/><circle cx="39" cy="12" r="2.2"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" stroke-linecap="butt"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" stroke-linecap="butt"/><path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0M11 36.5c6.5-1 16.5-1 23 0" fill="none" stroke="#a1a1aa" stroke-width="1.1"/></g>`,
    wk: `<g fill="none" stroke="#18181b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" stroke-linejoin="miter"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#ffffff" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="#ffffff"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g>`,
    bk: `<g fill="none" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" stroke-linejoin="miter"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="#27272a" stroke-linecap="butt" stroke-linejoin="miter"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="#27272a"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" stroke="#a1a1aa" stroke-width="1.2"/></g>`,
  },
};

const PALETTES = {
  staunty: {
    wFill: '#fef9ef', wStroke: '#2c1f16', wWidth: '1.9',
    bFill: '#3b2b20', bStroke: '#140e0a', bAccent: '#d6bfa9', bAccent2: '#e7d5c3',
  },
  ivory: {
    wFill: '#f5f0e1', wStroke: '#3f3b36', wWidth: '1.35',
    bFill: '#1e293b', bStroke: '#020617', bAccent: '#94a3b8', bAccent2: '#cbd5e1',
  },
  slate: {
    wFill: '#e9eef4', wStroke: '#334155', wWidth: '1.7',
    bFill: '#475569', bStroke: '#0f172a', bAccent: '#c3cedb', bAccent2: '#dde5ee', bEye: '#dde5ee',
  },
  forest: {
    wFill: '#eef3e2', wStroke: '#2f4a2a', wWidth: '1.7',
    bFill: '#27603f', bStroke: '#0d2417', bAccent: '#a9cfa0', bAccent2: '#cfe6c4', bEye: '#cfe6c4',
  },
  crimson: {
    wFill: '#f8e9e6', wStroke: '#6d1f24', wWidth: '1.7',
    bFill: '#8c2b23', bStroke: '#2a0a10', bAccent: '#eeb3a8', bAccent2: '#f7d3cc', bEye: '#f7d3cc',
  },
};

function styleVariant(baseKey, setName) {
  const raw = SETS.lichess[baseKey];
  const palette = PALETTES[setName];
  if (!raw || !palette) return raw;
  if (baseKey.startsWith('w')) {
    let out = raw
      .replaceAll('#ffffff', palette.wFill)
      .replaceAll('#18181b', palette.wStroke);
    if (palette.wWidth) {
      out = out.replace('stroke-width="1.6"', `stroke-width="${palette.wWidth}"`);
    }
    return out;
  }
  let out = raw
    .replaceAll('#27272a', palette.bFill)
    .replaceAll('#09090b', palette.bStroke)
    .replaceAll('#a1a1aa', palette.bAccent)
    .replaceAll('#d4d4d8', palette.bAccent2);
  if (palette.bEye) out = out.replaceAll('#e4e4e7', palette.bEye);
  return out;
}

function lichessCdnImgMarkup(color, type, setName, cls) {
  const code = `${color}${String(type || '').toUpperCase()}`;
  const url = `${LICHESS_PIECE_CDN}/${setName}/${code}.svg`;
  const fallbackInner = SETS.lichess[`${color}${type}`] || '';
  const fallbackUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45">${fallbackInner}</svg>`)}`;
  return `<img src="${url}" alt="" class="${cls}" draggable="false" decoding="async" style="object-fit:contain;pointer-events:none;user-select:none;" onerror="this.onerror=null;this.src='${fallbackUri}'" />`;
}

export function getPieceSvgMarkup(color, type, setName = 'lichess') {
  if (LICHESS_CDN_SETS.has(setName)) {
    return lichessCdnImgMarkup(color, type, setName, 'chess-piece-svg');
  }
  const key = `${color}${type}`;
  let inner;
  if (STYLE_BUILDERS[setName]) inner = STYLE_BUILDERS[setName](color, type);
  else if (setName === 'lichess') inner = SETS.lichess[key];
  else inner = styleVariant(key, setName);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" class="chess-piece-svg" draggable="false">${inner || ''}</svg>`;
}

export function getMiniPieceIcon(color, type, setName = 'lichess') {
  if (LICHESS_CDN_SETS.has(setName)) {
    return lichessCdnImgMarkup(color, type, setName, 'mini-piece-icon');
  }
  const key = `${color}${type}`;
  const inner = STYLE_BUILDERS[setName]
    ? STYLE_BUILDERS[setName](color, type)
    : SETS.lichess[key];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" class="mini-piece-icon">${inner || ''}</svg>`;
}

/* ==========================================================================
   Custom piece styles (2026-12-29, Ono's request: "different pieces style
   not colors... custom make the assets"). Six original design languages,
   hand-drawn as SVG in the same 45x45 box. Each builder takes the army
   colour and piece type; white/black use the same geometry with palettes
   chosen so both armies read on light AND dark squares (pale fill + dark
   stroke for White, dark fill + pale detail for Black; Circuit inverts
   to dark bodies with white vs amber traces).
   ========================================================================== */

function pieceGroup(palette, strokeWidth, inner, join = 'round') {
  return `<g fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="${join}">${inner}</g>`;
}

/* --- Bauhaus: flat primary geometry, one accent detail per piece --- */
const BAUHAUS_PALETTES = {
  w: { fill: '#f7f2e4', fill2: '#e6dcc2', stroke: '#1b1b21', detail: '#c8402a' },
  b: { fill: '#26262f', fill2: '#3a3a46', stroke: '#0b0b0f', detail: '#e8b93c' },
};

function bauhausPiece(color, type) {
  const p = BAUHAUS_PALETTES[color];
  const base = `<rect x="11" y="36" width="23" height="4.5" fill="${p.fill2}"/>`;
  const shapes = {
    p: `<circle cx="22.5" cy="13.5" r="6.5"/>
        <path d="M22.5 20 L32 36 H13 Z"/>
        <circle cx="22.5" cy="29" r="2.4" fill="${p.detail}" stroke="none"/>${base}`,
    n: `<path d="M14 40.5 V27 L8.5 21.5 L13 10.5 L19.5 5.5 L22.5 11 L29.5 15.5 C33 19 34 24 34 40.5 Z"/>
        <path d="M14 27 L22 22 L22 40.5" fill="none" stroke="${p.detail}" stroke-width="2"/>
        <circle cx="16.5" cy="15" r="1.9" fill="${p.detail}" stroke="none"/>`,
    b: `<circle cx="22.5" cy="7.5" r="2.8" fill="${p.detail}"/>
        <path d="M22.5 10.5 L31.5 25 L27.5 36 H17.5 L13.5 25 Z"/>
        <path d="M18 21 L27 16.5" fill="none" stroke="${p.detail}" stroke-width="2.4"/>${base}`,
    r: `<path d="M12.5 19 V9.5 h6.5 v4.5 h7 V9.5 h6.5 V19 Z"/>
        <rect x="14.5" y="19" width="16" height="17"/>
        <path d="M19.5 36 v-7 a3 3 0 0 1 6 0 v7 Z" fill="${p.detail}"/>${base}`,
    q: `<circle cx="8.5" cy="11" r="2.6" fill="${p.detail}"/>
        <circle cx="22.5" cy="7.5" r="2.8" fill="${p.detail}"/>
        <circle cx="36.5" cy="11" r="2.6" fill="${p.detail}"/>
        <path d="M10.5 31 L8.5 14 L16.5 22.5 L22.5 10.5 L28.5 22.5 L36.5 14 L34.5 31 Z"/>
        <rect x="12" y="31" width="21" height="4.5" fill="${p.fill2}"/>${base}`,
    k: `<path d="M22.5 4 v8 M18.5 8 h8" fill="none" stroke="${p.detail}" stroke-width="3"/>
        <path d="M12.5 36 V24 a10 10 0 0 1 20 0 V36 Z"/>
        <path d="M12.5 29.5 h20" fill="none" stroke="${p.detail}" stroke-width="2.2"/>${base}`,
  };
  return pieceGroup(p, 2, shapes[type] || shapes.p);
}

/* --- Crystal: faceted gem cuts in three flat tones --- */
const CRYSTAL_PALETTES = {
  w: { fill: '#ffffff', mid: '#dbe7f5', deep: '#9fb8d8', stroke: '#33506e', detail: '#2563eb' },
  b: { fill: '#4b4b57', mid: '#2e2e38', deep: '#17171f', stroke: '#08080c', detail: '#7dd3fc' },
};

function crystalPiece(color, type) {
  const p = CRYSTAL_PALETTES[color];
  const poly = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`;
  const sparkle = `<path d="M33 6 l1.2 3 3 1.2 -3 1.2 L33 14.4 l-1.2 -3 -3 -1.2 3 -1.2 Z" fill="${p.detail}" stroke="none"/>`;
  const base = `${poly('12,36 33,36 36,40.5 9,40.5', p.deep)}`;
  const shapes = {
    p: `${poly('22.5,6 29,11 27.5,19 17.5,19 16,11', p.fill)}
        ${poly('22.5,6 29,11 22.5,19 17.5,19 16,11', p.mid)}
        ${poly('18,21 27,21 31,36 14,36', p.mid)}
        ${poly('22.5,21 27,21 31,36 22.5,36', p.deep)}${base}${sparkle}`,
    n: `${poly('14,40.5 14,27 8,21 13,10 20,5 23,11 30,15.5 34,24 34,40.5', p.mid)}
        ${poly('20,5 23,11 30,15.5 34,24 34,40.5 25,40.5 24,20', p.deep)}
        ${poly('13,10 20,5 19,16 12,20', p.fill)}
        <circle cx="16.5" cy="14.5" r="1.8" fill="${p.detail}" stroke="none"/>${sparkle}`,
    b: `${poly('22.5,5 28,13 31,24 27,36 18,36 14,24 17,13', p.mid)}
        ${poly('22.5,5 28,13 31,24 22.5,36 18,36 14,24 17,13', p.fill)}
        <path d="M18.5 20.5 L26.5 15.5" fill="none" stroke="${p.detail}" stroke-width="2.4"/>
        <circle cx="22.5" cy="9" r="1.7" fill="${p.detail}" stroke="none"/>${base}${sparkle}`,
    r: `${poly('12,18 12,9 18,9 18,13 27,13 27,9 33,9 33,18', p.fill)}
        ${poly('14.5,18 30.5,18 32,36 13,36', p.mid)}
        ${poly('22.5,18 30.5,18 32,36 22.5,36', p.deep)}
        <path d="M22.5 18 V36" fill="none" stroke="${p.detail}" stroke-width="1.6"/>${base}`,
    q: `${poly('9,30 7,12 15,21 22.5,8 30,21 38,12 36,30', p.mid)}
        ${poly('22.5,8 30,21 36,30 22.5,30', p.deep)}
        ${poly('7,12 15,21 13,30 9,30', p.fill)}
        <circle cx="7" cy="10" r="2.2" fill="${p.detail}"/>
        <circle cx="22.5" cy="6" r="2.4" fill="${p.detail}"/>
        <circle cx="38" cy="10" r="2.2" fill="${p.detail}"/>
        ${poly('11,30 34,30 35,36 10,36', p.fill)}${base}`,
    k: `<path d="M22.5 3.5 v9 M18 8 h9" fill="none" stroke="${p.detail}" stroke-width="3"/>
        ${poly('12,36 12,23 17,15 28,15 33,23 33,36', p.mid)}
        ${poly('22.5,15 28,15 33,23 33,36 22.5,36', p.deep)}
        ${poly('12,23 17,15 22.5,15 22.5,36 12,36', p.fill)}${base}`,
  };
  return pieceGroup(p, 1.3, shapes[type] || shapes.p, 'miter');
}

/* --- Origami: folded paper, asymmetric creases, matte two-tone --- */
const ORIGAMI_PALETTES = {
  w: { fill: '#fdfaf1', fold: '#e3dac4', stroke: '#4a4238', crease: '#a89a7d' },
  b: { fill: '#4c463f', fold: '#2c2823', stroke: '#12100d', crease: '#cbbfa5' },
};

function origamiPiece(color, type) {
  const p = ORIGAMI_PALETTES[color];
  const poly = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`;
  const crease = (d) => `<path d="${d}" fill="none" stroke="${p.crease}" stroke-width="1.3"/>`;
  const base = `${poly('11,36.5 34,36.5 37,40.5 8,40.5', p.fold)}`;
  const shapes = {
    p: `${poly('22.5,6 30,15 26,21 19,21 15,15', p.fill)}
        ${poly('22.5,6 30,15 26,21 22.5,21', p.fold)}
        ${poly('19,21 26,21 32,36.5 13,36.5', p.fill)}
        ${poly('22.5,21 26,21 32,36.5 22.5,36.5', p.fold)}
        ${crease('M15 15 L30 15')}${base}`,
    n: `${poly('15,40.5 15,28 7,22 12,9 21,4.5 24,11 31,16 34.5,26 34.5,40.5', p.fill)}
        ${poly('21,4.5 24,11 31,16 34.5,26 34.5,40.5 26,40.5 25,18', p.fold)}
        ${poly('12,9 21,4.5 18,15 10,19', p.fold)}
        ${crease('M15 28 L25 18 M10 19 L18 15')}
        <circle cx="16" cy="13.5" r="1.7" fill="${p.stroke}" stroke="none"/>`,
    b: `${poly('22.5,4.5 30,16 28,28 26,36.5 19,36.5 17,28 15,16', p.fill)}
        ${poly('22.5,4.5 30,16 28,28 26,36.5 22.5,36.5', p.fold)}
        <path d="M18 19 L27 13.5" fill="none" stroke="${p.crease}" stroke-width="2.2"/>
        ${crease('M15 16 L30 16')}${base}`,
    r: `${poly('12,17 12,8.5 18.5,8.5 18.5,12.5 26.5,12.5 26.5,8.5 33,8.5 33,17', p.fill)}
        ${poly('14,17 31,17 33,36.5 12,36.5', p.fill)}
        ${poly('22.5,17 31,17 33,36.5 22.5,36.5', p.fold)}
        ${crease('M14 24 L31 24')}${base}`,
    q: `${poly('10,31 6.5,11 15,20 22.5,7 30,20 38.5,11 35,31', p.fill)}
        ${poly('22.5,7 30,20 35,31 22.5,31', p.fold)}
        ${poly('6.5,11 15,20 13,31 10,31', p.fold)}
        ${crease('M10 31 L35 31')}
        ${poly('11,31 34,31 35.5,36.5 9.5,36.5', p.fold)}${base}`,
    k: `<path d="M22.5 3 v9.5 M17.5 7.5 h10" fill="none" stroke="${p.stroke}" stroke-width="2.6"/>
        ${poly('12,36.5 12,22 17.5,14.5 27.5,14.5 33,22 33,36.5', p.fill)}
        ${poly('22.5,14.5 27.5,14.5 33,22 33,36.5 22.5,36.5', p.fold)}
        ${crease('M12 27 L33 27')}${base}`,
  };
  return pieceGroup(p, 1.5, shapes[type] || shapes.p, 'miter');
}

/* --- Pixel: retro blocky sprites from hand-drawn maps --- */
const PIXEL_MAPS = {
  p: [
    '...XXXXX...',
    '..XXXXXXX..',
    '..XXoXXXX..',
    '..XXXXXXX..',
    '...XXXXX...',
    '....XXX....',
    '...XXXXX...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    '.XXxxxxxXX.',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
  ],
  n: [
    '....XX.....',
    '...XXXX....',
    '..XXXXXX...',
    '..XXoXXX...',
    '.XXXXXXXX..',
    '.XXXXXXX...',
    'XX.XXXXX...',
    '....XXXX...',
    '...XXXXX...',
    '...XXXX....',
    '..XXXXXX...',
    '.XXXXXXXX..',
    'XXXXXXXXXXX',
  ],
  b: [
    '.....X.....',
    '....XXX....',
    '...XXXXX...',
    '..XXoXXX...',
    '..XXXXXX...',
    '..XX.XXX...',
    '..XXXXXX...',
    '...XXXX....',
    '....XX.....',
    '...XXXX....',
    '..XXXXXX...',
    '.XXXXXXXX..',
    'XXXXXXXXXXX',
  ],
  r: [
    'XX.XX.XX.XX',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '..XXoXoXX..',
    '..XXXXXXX..',
    '..XXXXXXX..',
    '..XXXXXXX..',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    '.XXxxxxxXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
  ],
  q: [
    'X..X.X.X..X',
    'XX.XXXXX.XX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '..XXoXoXX..',
    '...XXXXX...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    '.XXxxxxxXX.',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '...........',
  ],
  k: [
    '.....X.....',
    '....XXX....',
    '.....X.....',
    '...XXXXX...',
    '..XXXXXXX..',
    '..XXoXoXX..',
    '..XXXXXXX..',
    '...XXXXX...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    '.XXxxxxxXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
  ],
};

const PIXEL_PALETTES = {
  w: { body: '#f8fafc', shade: '#b6c2d4', detail: '#1e293b', outline: '#1e293b' },
  b: { body: '#33333d', shade: '#121218', detail: '#facc15', outline: '#060609' },
};

function pixelPiece(color, type) {
  const p = PIXEL_PALETTES[color];
  const map = PIXEL_MAPS[type] || PIXEL_MAPS.p;
  const cell = 2.7;
  const ox = (45 - 11 * cell) / 2;
  const oy = 4.6;
  const cells = { outline: [], body: [], shade: [], detail: [] };
  map.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      if (ch === '.') return;
      const x = ox + c * cell;
      const y = oy + r * cell;
      cells.outline.push(`<rect x="${(x - 0.75).toFixed(2)}" y="${(y - 0.75).toFixed(2)}" width="${cell + 1.5}" height="${cell + 1.5}"/>`);
      const bucket = ch === 'o' ? 'detail' : ch === 'x' ? 'shade' : 'body';
      cells[bucket].push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${cell}" height="${cell}"/>`);
    });
  });
  return `<g shape-rendering="crispEdges" stroke="none">
    <g fill="${p.outline}">${cells.outline.join('')}</g>
    <g fill="${p.body}">${cells.body.join('')}</g>
    <g fill="${p.shade}">${cells.shade.join('')}</g>
    <g fill="${p.detail}">${cells.detail.join('')}</g>
  </g>`;
}

/* --- Chunky: rounded cartoon silhouettes, thick stroke, soft highlight --- */
const CHUNKY_PALETTES = {
  w: { fill: '#fffaf0', fill2: '#f3e3c2', stroke: '#33302a', detail: '#e08a1e' },
  b: { fill: '#4a443c', fill2: '#2e2a24', stroke: '#14110d', detail: '#f5b93f' },
};

function chunkyPiece(color, type) {
  const p = CHUNKY_PALETTES[color];
  const shine = `<ellipse cx="17" cy="13" rx="3.4" ry="5" fill="#ffffff" opacity="0.5" stroke="none" transform="rotate(-18 17 13)"/>`;
  const base = `<rect x="10" y="35.5" width="25" height="5.5" rx="2.75" fill="${p.fill2}"/>`;
  const shapes = {
    p: `<circle cx="22.5" cy="14" r="8"/>
        <path d="M16 22 Q22.5 19.5 29 22 L32 35.5 H13 Z"/>${shine}${base}`,
    n: `<path d="M14.5 40.5 V29 Q8 25 9.5 19 Q10.5 14.5 15 11 L19 5.5 Q21 4 22.5 6.5 L24.5 11 Q33 15 34 24 V40.5 Z"/>
        <path d="M24.5 11 Q33 15 34 24 V40.5 H28.5 V25 Q28.5 16 24.5 11 Z" fill="${p.fill2}"/>
        <circle cx="17" cy="15.5" r="2.1" fill="${p.stroke}" stroke="none"/>
        <circle cx="13" cy="22.5" r="1.4" fill="${p.detail}" stroke="none"/>`,
    b: `<circle cx="22.5" cy="6.5" r="3" fill="${p.detail}"/>
        <path d="M22.5 9 Q31 15 30.5 24 Q30 31 27 35.5 H18 Q15 31 14.5 24 Q14 15 22.5 9 Z"/>
        <path d="M18 20.5 L27 15.5" fill="none" stroke="${p.detail}" stroke-width="3"/>${shine}${base}`,
    r: `<path d="M12 19 V11 Q12 8.5 14.5 8.5 H18 V13 H27 V8.5 H30.5 Q33 8.5 33 11 V19 Z"/>
        <path d="M14.5 19 H30.5 L32 35.5 H13 Z"/>
        <path d="M19.5 35.5 v-6.5 a3 3 0 0 1 6 0 v6.5 Z" fill="${p.detail}"/>${base}`,
    q: `<circle cx="8" cy="11.5" r="3.2" fill="${p.detail}"/>
        <circle cx="22.5" cy="7.5" r="3.4" fill="${p.detail}"/>
        <circle cx="37" cy="11.5" r="3.2" fill="${p.detail}"/>
        <path d="M11 32 L8.5 15 Q14 19 17.5 23 L22.5 11 L27.5 23 Q31 19 36.5 15 L34 32 Z"/>
        <rect x="11.5" y="30" width="22" height="5" rx="2.5" fill="${p.fill2}"/>${base}`,
    k: `<path d="M22.5 3.5 v9 M18 8 h9" fill="none" stroke="${p.detail}" stroke-width="3.4"/>
        <path d="M11.5 35.5 V24 Q11.5 14.5 22.5 14.5 Q33.5 14.5 33.5 24 V35.5 Z"/>
        <path d="M11.5 28.5 Q22.5 25.5 33.5 28.5" fill="none" stroke="${p.detail}" stroke-width="2.4"/>${shine}${base}`,
  };
  return pieceGroup(p, 2.4, shapes[type] || shapes.p);
}

/* --- Circuit: dark bodies, glowing traces (white vs amber armies) --- */
const CIRCUIT_PALETTES = {
  w: { fill: '#1d2a3d', stroke: '#e8f1fb', trace: '#38bdf8' },
  b: { fill: '#100d08', stroke: '#f5b93f', trace: '#f59e0b' },
};

function circuitPiece(color, type) {
  const p = CIRCUIT_PALETTES[color];
  const node = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="1.9" fill="${p.trace}" stroke="none"/>`;
  const trace = (d) => `<path d="${d}" fill="none" stroke="${p.trace}" stroke-width="1.7"/>`;
  const base = `<rect x="11" y="36" width="23" height="4.5" rx="1.5"/>`;
  const shapes = {
    p: `<circle cx="22.5" cy="13.5" r="6.5"/>
        <path d="M22.5 20 L32 36 H13 Z"/>
        ${trace('M22.5 13.5 V29 M17 29 h11')}${node(22.5, 13.5)}${node(17, 29)}${node(28, 29)}${base}`,
    n: `<path d="M14 40.5 V27 L8.5 21.5 L13 10.5 L19.5 5.5 L22.5 11 L29.5 15.5 C33 19 34 24 34 40.5 Z"/>
        ${trace('M16.5 15 L22 20 V33 M22 26 h6')}${node(16.5, 15)}${node(28, 26)}${node(22, 33)}`,
    b: `<circle cx="22.5" cy="7.5" r="2.8"/>
        <path d="M22.5 10.5 L31.5 25 L27.5 36 H17.5 L13.5 25 Z"/>
        ${trace('M18 21 L27 16.5 M22.5 19 V31')}${node(22.5, 7.5)}${node(22.5, 31)}${base}`,
    r: `<path d="M12.5 19 V9.5 h6.5 v4.5 h7 V9.5 h6.5 V19 Z"/>
        <rect x="14.5" y="19" width="16" height="17"/>
        ${trace('M22.5 23 V32 M17.5 27.5 h10')}${node(22.5, 23)}${node(17.5, 27.5)}${node(27.5, 27.5)}${base}`,
    q: `<path d="M10.5 31 L8.5 14 L16.5 22.5 L22.5 10.5 L28.5 22.5 L36.5 14 L34.5 31 Z"/>
        <rect x="12" y="31" width="21" height="4.5"/>
        ${trace('M22.5 16 V27 M15 23.5 h15')}${node(22.5, 16)}${node(15, 23.5)}${node(30, 23.5)}
        ${node(8.5, 11)}${node(22.5, 7.5)}${node(36.5, 11)}${base}`,
    k: `<path d="M22.5 4 v8 M18.5 8 h8" fill="none" stroke="${p.trace}" stroke-width="3"/>
        <path d="M12.5 36 V24 a10 10 0 0 1 20 0 V36 Z"/>
        ${trace('M22.5 20 V31 M16.5 25.5 h12')}${node(22.5, 20)}${node(16.5, 25.5)}${node(28.5, 25.5)}${base}`,
  };
  return pieceGroup(p, 2, shapes[type] || shapes.p);
}

const STYLE_BUILDERS = {
  bauhaus: bauhausPiece,
  crystal: crystalPiece,
  origami: origamiPiece,
  pixel: pixelPiece,
  chunky: chunkyPiece,
  circuit: circuitPiece,
};
