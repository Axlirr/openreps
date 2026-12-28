# Design credits

## Obsidian Prism surface system (2026-12-29)

OpenReps' current look — obsidian near-black canvas, smoked faceted
panels with a hairline top rim, frosted chrome, cobalt/iris accents,
soft large radii, faint ambient glow, and a slate-blue "Daylight
Crystal" light theme — was inspired by
[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism),
a UI upgrade for the Google Antigravity client, at the project
owner's request.

That project is licensed under GPL-3.0. To keep OpenReps MIT-clean,
**no code, assets, screenshots, or fonts were copied from it**. The
surface system in `src/styles/tokens.css` and the Prism layer at the
end of `src/styles/app.css` is original CSS written for OpenReps,
recreating the general look (palette direction, radii, rim/frost
treatment) with values adjusted to OpenReps' own rules: text contrast
≥ 4.5:1 in both themes, ≥ 48px plain-verb labelled buttons, and the
four-destination navigation. Fonts are Inter and JetBrains Mono from
Google Fonts, not from that project.

Earlier layers: the "Club Scorebook" redesign and the ChessRank-style
settings/games/report features were likewise implemented originally,
inspired by those products' look and behaviour without copying their
code, assets, or text.

## Glass layer (2026-12-29)

On top of the Prism surface system, OpenReps' glass materials were
inspired by two projects, at the project owner's request:

- [themesberg/glass-ui](https://github.com/themesberg/glass-ui) — a
  Next.js + shadcn/ui glassmorphism kit (translucent accent-tinted
  cards and buttons, frosted sticky nav, ambient blurred colour
  blobs). That repository ships **no licence file**, so no code,
  assets, or text were copied from it; the general glass look was
  recreated with original CSS.
- [moekoelueker/open-glass-ui](https://github.com/moekoelueker/open-glass-ui)
  — "OpenGlass UI", a Liquid Glass component system for React
  (MIT License, Copyright (c) 2026 Moe Luker). Taken as design
  direction only, again implemented in original CSS with no code
  copied: three materials (clear hero / regular cards / frosted
  overlays), one lit top edge instead of a heavy border, pill
  controls with a glass thumb in segmented controls and switches,
  dark glass dimming and light glass lifting the backdrop, and
  `prefers-reduced-transparency` / `forced-colors` as designed
  opaque states.

OpenReps remains MIT and zero-build: no React, Tailwind, or other
runtime dependency was added. Glass alphas are contrast-checked
composited over the canvas and ambient glow (body text >= 4.5:1 in
both themes and every accent); primary buttons, selected states,
and the chessboard itself stay solid for visibility.
