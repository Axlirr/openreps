/**
 * OpenReps Bespoke Time-Control & Match Outcome Vector Logos
 * Original, richly shaded Apple-glass SVG emblems for:
 * - Rapid (emerald stopwatch)
 * - Blitz (golden lightning bolt)
 * - Bullet (fiery amber speed bullet)
 * - Daily (radiant golden sun)
 * - Classical (cobalt classical timepiece)
 */

let uidCounter = 0;

function nextId(prefix) {
  uidCounter += 1;
  return `${prefix}-${uidCounter}`;
}

/**
 * Normalize a game or timeClass string into one of:
 * 'rapid' | 'blitz' | 'bullet' | 'daily' | 'classical'
 */
export function normalizeTimeClass(input) {
  const raw = typeof input === 'string'
    ? input
    : (input?.timeClass || input?.timeControl || '');
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('bullet') || s.includes('ultra')) return 'bullet';
  if (s.includes('blitz')) return 'blitz';
  if (s.includes('rapid')) return 'rapid';
  if (s.includes('daily') || s.includes('correspondence') || /^\d+\//.test(s)) return 'daily';
  if (s.includes('classical')) return 'classical';
  // Parse raw seconds+inc like "600+0" or "180+2"
  const m = s.match(/^(\d+)(?:\+(\d+))?$/);
  if (m) {
    const est = Number(m[1]) + 40 * Number(m[2] || 0);
    if (est < 180) return 'bullet';
    if (est < 480) return 'blitz';
    if (est < 1500) return 'rapid';
    return 'classical';
  }
  return 'rapid';
}

/**
 * Return a crisp, self-contained SVG logo for the given time control.
 * Supports any pixel `size` (e.g. 22 for game history rows, 44 for Rating cards).
 */
export function getTimeControlLogoSvg(timeClass, size = 40) {
  const tc = normalizeTimeClass(timeClass);
  const id = nextId(`tc-${tc}`);

  if (tc === 'daily') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-ray" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFE45E"/>
          <stop offset="55%" stop-color="#FFB800"/>
          <stop offset="100%" stop-color="#E67E00"/>
        </linearGradient>
        <radialGradient id="${id}-core" cx="42%" cy="35%" r="60%">
          <stop offset="0%" stop-color="#FFFBE0"/>
          <stop offset="55%" stop-color="#FFD43B"/>
          <stop offset="100%" stop-color="#F59F00"/>
        </radialGradient>
      </defs>
      <path d="M24 3L27.9 10.6L36.3 7.6L34.7 16L43 18.6L37.4 24L43 29.4L34.7 32L36.3 40.4L27.9 37.4L24 45L20.1 37.4L11.7 40.4L13.3 32L5 29.4L10.6 24L5 18.6L13.3 16L11.7 7.6L20.1 10.6L24 3Z" fill="url(#${id}-ray)"/>
      <circle cx="24" cy="24" r="11.5" fill="url(#${id}-core)" stroke="#FFF3B0" stroke-opacity="0.7" stroke-width="1.2"/>
      <ellipse cx="21" cy="19.5" rx="4.5" ry="2.6" transform="rotate(-24 21 19.5)" fill="#FFFFFF" fill-opacity="0.45"/>
    </svg>`;
  }

  if (tc === 'rapid') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-ring" x1="10" y1="8" x2="38" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#8CE964"/>
          <stop offset="50%" stop-color="#58B947"/>
          <stop offset="100%" stop-color="#2F8536"/>
        </linearGradient>
        <radialGradient id="${id}-face" cx="42%" cy="34%" r="68%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="75%" stop-color="#EAF4E7"/>
          <stop offset="100%" stop-color="#CFE4C9"/>
        </radialGradient>
      </defs>
      <rect x="19" y="4.5" width="10" height="4.2" rx="2.1" fill="url(#${id}-ring)"/>
      <rect x="22" y="8" width="4" height="4" fill="#3D9A3F"/>
      <rect x="34.2" y="10.2" width="4.6" height="6.2" rx="1.6" transform="rotate(38 34.2 10.2)" fill="#4CAF45"/>
      <circle cx="24" cy="26.5" r="16.5" fill="url(#${id}-ring)"/>
      <circle cx="24" cy="26.5" r="12.2" fill="url(#${id}-face)"/>
      <path d="M24 16.5V18.3M24 34.7V36.5M14 26.5H15.8M32.2 26.5H34" stroke="#7AA574" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M24 17.6L26.2 27.6C26.4 28.9 25.4 30 24 30C22.6 30 21.6 28.9 21.8 27.6L24 17.6Z" fill="#2E3A2F"/>
      <circle cx="24" cy="27.2" r="2.1" fill="#58B947"/>
      <path d="M15.5 20.5A11 11 0 0 1 28.5 15.8" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
  }

  if (tc === 'blitz') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-bolt" x1="14" y1="4" x2="34" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFF07C"/>
          <stop offset="45%" stop-color="#FFD026"/>
          <stop offset="100%" stop-color="#EA8F00"/>
        </linearGradient>
        <linearGradient id="${id}-hi" x1="18" y1="6" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="M27.4 4.2C27.9 3.6 29 4.1 28.8 4.9L25.4 18.8H35.2C36.1 18.8 36.6 19.8 36 20.6L19.8 43.7C19.3 44.4 18.2 43.9 18.4 43.1L22.3 27.6H12.8C11.9 27.6 11.4 26.6 12 25.8L27.4 4.2Z" fill="url(#${id}-bolt)"/>
      <path d="M26.9 7.8L15.8 24.4H23.2L26.9 7.8Z" fill="url(#${id}-hi)"/>
    </svg>`;
  }

  if (tc === 'bullet') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-shell" x1="14" y1="12" x2="40" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFCA7A"/>
          <stop offset="45%" stop-color="#F28C28"/>
          <stop offset="100%" stop-color="#B84A14"/>
        </linearGradient>
        <linearGradient id="${id}-tip" x1="26" y1="10" x2="42" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFE6B3"/>
          <stop offset="100%" stop-color="#E87A1E"/>
        </linearGradient>
      </defs>
      <path d="M6 34.5L13.5 27M11 39.5L18.5 32M7.5 25.5L12.5 20.5" stroke="#FFAE52" stroke-opacity="0.72" stroke-width="2.6" stroke-linecap="round"/>
      <g transform="rotate(-45 26 24)">
        <rect x="13" y="16.5" width="17" height="15" rx="2.5" fill="url(#${id}-shell)"/>
        <path d="M30 16.5H33C38.5 16.5 43 20 43 24C43 28 38.5 31.5 33 31.5H30V16.5Z" fill="url(#${id}-tip)"/>
        <rect x="27.5" y="16.5" width="3" height="15" fill="#9E3B0C" fill-opacity="0.45"/>
        <path d="M16 20H34.5" stroke="#FFF4D6" stroke-opacity="0.6" stroke-width="2.2" stroke-linecap="round"/>
      </g>
    </svg>`;
  }

  // Classical (cobalt-indigo sculpted hourglass / chronometer)
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-cl" x1="10" y1="6" x2="38" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#7CC4FF"/>
        <stop offset="50%" stop-color="#3B82F6"/>
        <stop offset="100%" stop-color="#1D4ED8"/>
      </linearGradient>
      <linearGradient id="${id}-sand" x1="18" y1="14" x2="30" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#E0F2FE"/>
        <stop offset="100%" stop-color="#93C5FD"/>
      </linearGradient>
    </defs>
    <rect x="12" y="6" width="24" height="4.5" rx="2.25" fill="url(#${id}-cl)"/>
    <rect x="12" y="37.5" width="24" height="4.5" rx="2.25" fill="url(#${id}-cl)"/>
    <path d="M16 10.5H32V15.5C32 19.8 27.6 22.8 25.5 24C27.6 25.2 32 28.2 32 32.5V37.5H16V32.5C16 28.2 20.4 25.2 22.5 24C20.4 22.8 16 19.8 16 15.5V10.5Z" fill="url(#${id}-sand)" stroke="url(#${id}-cl)" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M19.5 34.5H28.5L24 29L19.5 34.5Z" fill="#2563EB"/>
    <path d="M20 14.5H28L24 19.5L20 14.5Z" fill="#60A5FA"/>
  </svg>`;
}

/**
 * Crisp Game Review action icon (for unreviewed game rows in Game History).
 */
export function getReviewActionSvg(size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7"/>
    <path d="m20 20-3.5-3.5"/>
    <path d="m8.5 11.2 1.8 1.8 3.6-3.8"/>
  </svg>`;
}

/**
 * Clean pawn avatar silhouette for opponents without initials/photos.
 */
export function getPawnAvatarSvg(size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="7" r="3.2"/>
    <path d="M8.8 11.5h6.4c.5 0 .8.4.8.9 0 .4-.3.8-.7.9l-.8.2c.2 1.9 1.1 3.6 2.3 4.8.2.2.3.5.3.8v1.1c0 .5-.4.8-.9.8H7.8c-.5 0-.9-.3-.9-.8v-1.1c0-.3.1-.6.3-.8 1.2-1.2 2.1-2.9 2.3-4.8l-.8-.2c-.4-.1-.7-.5-.7-.9 0-.5.3-.9.8-.9Z"/>
  </svg>`;
}
