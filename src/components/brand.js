/**
 * OpenReps Brand Identity — Custom Geometric Liquid-Glass Knight Logo Mark
 * Used consistently across the top navbar, sidebar, landing page, and modals.
 */

export function getBrandLogoSvg(size = 28) {
  const id = `orlg${size}`;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" class="or-logo-svg" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1f293d"/>
          <stop offset="55%" stop-color="#0e1320"/>
          <stop offset="100%" stop-color="#05070c"/>
        </linearGradient>
        <linearGradient id="${id}-rim" x1="10" y1="4" x2="54" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#7cc4ff" stop-opacity="0.9"/>
          <stop offset="50%" stop-color="#0a84ff" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0.16"/>
        </linearGradient>
        <linearGradient id="${id}-k" x1="18" y1="12" x2="46" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="68%" stop-color="#d8ebff"/>
          <stop offset="100%" stop-color="#60a5fa"/>
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#${id}-bg)" stroke="url(#${id}-rim)" stroke-width="2.2"/>
      <path d="M21 48h23v4H18v-2.2c0-1 .8-1.8 1.8-1.8H21Zm2-3.5c1.8-8.2 7.5-11.2 9.4-16.6-2.4.7-5.5 2.4-8 4.4-1.5 1.2-3.6.7-4.3-1-.9-2.2.2-5 2.2-6.8l7.3-6.6 1.5-4.4 4.8 3.2c5.4 2.1 9.1 7.6 9.1 14.3 0 5-1.5 9.6-3.7 13.5H23Z" fill="url(#${id}-k)"/>
      <circle cx="30.5" cy="21.5" r="1.7" fill="#0d111a"/>
    </svg>
  `;
}
