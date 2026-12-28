/**
 * Board themes offered in Settings and the settings modal.
 * The real square colours/textures live in tokens.css under
 * [data-board-theme="..."]; light/dark here only approximate the theme
 * for picker swatches. Textured themes (2026-12-29) carry original
 * CSS/SVG patterns — wood grain, marble, slate, parchment, bamboo,
 * frost, galaxy, circuit — with no external images.
 */
export const BOARD_THEMES = [
  { id: 'default', label: 'Club', light: '#ece3cb', dark: '#5c7355' },
  { id: 'walnut-grain', label: 'Walnut grain', light: '#e8d5b8', dark: '#7a5230' },
  { id: 'marble', label: 'Marble', light: '#f2f4f6', dark: '#6b7c8f' },
  { id: 'slate-stone', label: 'Slate stone', light: '#d7dde3', dark: '#4b5563' },
  { id: 'parchment', label: 'Parchment', light: '#f3e9d2', dark: '#96733f' },
  { id: 'bamboo', label: 'Bamboo', light: '#e9e4b8', dark: '#71823a' },
  { id: 'frost', label: 'Frost', light: '#eaf6fb', dark: '#4f86a6' },
  { id: 'galaxy', label: 'Galaxy', light: '#b9bce0', dark: '#2b2350' },
  { id: 'circuit-board', label: 'Circuit', light: '#cfe3c8', dark: '#1f5c3d' },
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
