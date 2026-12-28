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

export const PIECE_SETS = [
  { id: 'lichess', label: 'Classic' },
  { id: 'staunty', label: 'Walnut' },
  { id: 'ivory', label: 'Ivory' },
  { id: 'slate', label: 'Slate' },
  { id: 'forest', label: 'Forest' },
  { id: 'crimson', label: 'Crimson' },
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

// Palette variants reuse the Classic geometry with distinct fills/strokes.
// White: pale fill + dark stroke (reads on light squares via the stroke,
// on dark squares via the fill). Black: saturated mid-dark fill + near-black
// stroke + pale accents (reads on dark squares via fill/accent contrast).
// `wWidth`/`bWidth` optionally retune the outline weight; `bEye` recolours
// the black knight's eye (left as-is for the original Walnut/Ivory sets).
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

export function getPieceSvgMarkup(color, type, setName = 'lichess') {
  const key = `${color}${type}`;
  const inner = setName === 'lichess' ? SETS.lichess[key] : styleVariant(key, setName);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" class="chess-piece-svg" draggable="false">${inner || ''}</svg>`;
}

export function getMiniPieceIcon(color, type) {
  const key = `${color}${type}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" class="mini-piece-icon">${SETS.lichess[key] || ''}</svg>`;
}
