# OpenReps tokens — "The Club Scorebook"

Source of truth in code: `src/styles/tokens.css`. This file records the
decisions so future sessions don't re-derive (or regress) them.

## Identity
Printed tournament scorebook × chess-club noticeboard. Paper, ink, club
green, oxblood annotation, ochre pencil. Signature bet: notation as the
graphic system (coordinates, ECO codes, move numbers, checker + knight mark,
scorebook ruling grid). Warm paper is justified by the domain object (a
scorebook), not used as a generic "premium" default: accent is club green,
never terracotta/brass; type is a chess-manual serif + grotesque + mono
notation, each with a named role.

## Primitive palette (with contrast on paper #F4EFE3)
| Token | Value | Use | Contrast |
|---|---|---|---|
| --paper | #F4EFE3 | canvas | — |
| --paper-raised | #FBF8F0 | cards, inputs | — |
| --paper-sunk | #EFE8D8 | wells, secondary surfaces | — |
| --paper-deep | #E7DEC9 | tracks, pressed | — |
| --ink | #1A1D16 | text, rules, board frame | 14.86:1 |
| --ink-muted | #454A3E | secondary text | 7.95:1 |
| --ink-faint | #5C6252 | smallest labels only | 5.51:1 |
| --green | #1E4D38 | THE primary (buttons, active nav) | 8.42:1; white on it 9.66:1 |
| --rose (oxblood) | #8C2B23 | error, due, focus ring, annotation only | 7.37:1 |
| --amber (ochre) | #96690F | warnings, streak, pencil marks only | 5.90:1 |
| --blue (slate) | #2E4A63 | engine/info only | 8.04:1 |
| --cyan (deep teal) | #2E5A63 | hints only, never neon | — |

Accent budget: club green is the only accent; oxblood/ochre/slate are
functional annotation colours with named jobs, never decoration. ≤5 green
placements above the fold.

## Type (three families, three named roles — deliberate, not accidental)
- Display: Fraunces (600/700/900) — headings, wordmark, course titles.
  A printed opening manual voice. Tight tracking at large sizes.
- UI: Archivo (400–800) — all interface text and buttons. Sentence case.
  Uppercase only for 11–13px tracked category labels, rationed.
- Notation: IBM Plex Mono (400/500/600) — moves, coordinates, ECO, numbers.
  `tabular-nums` wherever numbers align.

## Shape, elevation, motion
- Radii vary by role: inputs/buttons 6px, cards 8px, modals 10px, badges 3px,
  pills only for true pills (counts). No uniform radius.
- Elevation is flat print offset (2–6px solid ink shadow), no blur glow,
  no frosted panels. Borders are printed rules: 1.5px ink on interactive
  surfaces, hairline #D8CFB6 for separators.
- Motion: MOTION_INTENSITY 3. One ease (cubic-bezier(.22,1,.36,1)),
  120/200ms, colour/opacity only. No hover lift, no spring/bounce, no
  entrance choreography. `prefers-reduced-motion` collapses everything.
- Focus: 3px oxblood outline, 2px offset, everywhere (`:focus-visible`).
- Tap targets ≥48px (52px buttons on mobile), bottom nav 56px rows.

## Board
Default: cream #ECE3CB + club green #5C7355 squares, mono coordinates,
ink frame with print-offset shadow. User board themes (brown/green/blue/
dark-blue) keep their names and settings keys.

## Legacy names
Views reference `--violet`, `--emerald`, `--cyan` etc. Those variables still
exist but now resolve to scorebook colours (violet → club green). Do not
reintroduce the old hues through them; rename only with a full-reference sweep.

## Bans (detector-enforced where possible)
No colour-wash backgrounds or gradient text, no glass/blur panels, no neon
glow shadows, no emoji UI icons (chess glyphs ♔–♟ and inline SVG only),
no `transition: all`, no layout-property animation, no icon-only buttons
without visible labels, no identical card grid as a layout default.
