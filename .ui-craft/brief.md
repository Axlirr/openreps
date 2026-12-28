# OpenReps design brief

## 1. Product purpose
Teaches chess openings by making the player play their repertoire lines against
spaced repetition (FSRS), with coverage-gap finding, engine analysis, endgames,
guides, and game review — free and open source, no paywalls.

## 2. Primary user
A club-level improver (roughly 800–2200) studying their own opening repertoire
in short sessions, on phone and PC, often one-handed on mobile between other
things. They return daily for due reviews; the first 10 seconds decide whether
they train or bounce.

## 3. Principles (conflict order)
1. **The board is the product.** Chrome, cards, and stats exist to get the
   player to the next move; nothing out-shouts the board in trainer/analysis.
2. **One obvious next step.** Every screen has one primary action with a plain
   verb label; everything else is visibly quieter.
3. **Navigation is never a puzzle.** Main destinations are always visible and
   labelled in words — top bar on PC, bottom bar on mobile, one tap/click.
4. **Notation is the graphic system.** Coordinates, ECO codes, move numbers,
   and chess glyphs carry the identity; decoration that could belong to any
   SaaS app is cut.
5. **Honest states.** Empty, loading, error, and success are designed with a
   next step, never a bare message or a fake number.

## 4. Success metric
A returning player can start today's due reviews (or continue their opening)
within 10 seconds of landing, on phone or PC, without hunting for a button;
a first-timer can name what every main nav item does without tapping it.

## 5. Out of scope
- No accounts, paywalls, or social feed mechanics in the UI shell.
- No marketing landing page; the hub is the product, not an advert.
- No new runtime dependencies or build step; GitHub Pages static only.

## 6. Learned constraints
- **2026-12-28** — No AI slop: no purple/cyan gradients, no glassmorphism or
  neon glow, no identical icon-card grids as a default, no emoji as UI icons,
  no bounce/spring hover motion. *Why:* Ono called the previous UI "AI slop"
  and pointed at smoothui.dev/blog/ai-design-slop; generic template grammar
  destroys trust in a tool that asks for daily study.
- **2026-12-28** — Simple easy buttons: plain-language verb labels ("Start
  training", "Review due cards", "Back"), no icon-only buttons without a
  visible text label, one primary action per screen, ≥48px tap targets.
  *Why:* Ono asked for buttons anyone can use without guessing.
- **2026-12-28** — User-friendly navigation on mobile AND PC: main routes one
  tap/click away, active destination unmistakable, no unlabelled hamburger,
  no dead ends. *Why:* Ono's explicit requirement; players study on both.
- **2026-12-28** — Use the UI Craft skill (educlopez/ui-craft, installed with
  Ono's approval) for UI work: guardrails, acceptance bar, build → critique →
  fix → re-check loop, detector gate. *Why:* Ono directed it after the
  execution-risk warning.

## Knobs (2026-12-28 redesign)
CRAFT_LEVEL 8 · MOTION_INTENSITY 3 · VISUAL_DENSITY 5 · DESIGN_VARIANCE 5.
- **2026-12-28** — Age-6+ click-through: navigation is exactly four plain
  destinations (Home · Learn · Review · More) on mobile AND PC; advanced
  tools live behind More; home has one question and one main action;
  ≤7 actions in the home first viewport (excl. opening cards); one button
  per opening card; no jargon (FSRS, Arena, Hub, Studio…) in primary
  labels; ≥52px word-labelled buttons. *Why:* Ono — the page can be used
  by a 6-year-old or more; too many action buttons stops click-through.
  Club-level depth stays available, one disclosure/tap deeper.
- **2026-12-28** — Board move hints must be unmistakable: legal-move dots
  are dark ink-green with a cream halo, capture rings thick oxblood with
  cream edges, readable on light AND dark squares with no hover (touch).
  *Why:* Ono reported the direction dots were not visible on the live
  board — pale cream dots on cream squares, a leftover from the old
  dark theme. Any board overlay must be checked on both square colours.
- **2026-12-28** — Board geometry is Lichess/chessground-style (their
  code is GPL-3.0, so architecture only, no copied code — repo stays
  MIT): square aspect-ratio frame with NO padding, grid absolutely
  filling it, pieces/markers absolutely positioned in squares, legal
  dots ABOVE the arrow layer. *Why:* Ono's iPhone screenshot showed
  the bottom rank clipped (padding + aspect-ratio + height:100% grid
  overflows on iOS Safari) and the destination dot hidden under the
  hint arrow. Bump the ?v= cache-bust in index.html AND the JS import chain
  (app.js imports + changed sub-imports) on UI changes: phones cache
  ES modules separately from CSS, and a CSS-only bust left Ono's
  phone running old trainer.js with pale text after the contrast fix.

- **2026-12-28** — Dark mode + customisation are IN scope at Ono's
  request (supersedes the earlier "no dark-mode toggle" out-of-scope
  line): theme light/dark/system (dark default), six accent colours,
  twelve board themes, board size, and grouped settings with visual
  pickers. The look is ChessRank-inspired — grouped settings sections,
  visual pickers, dark charcoal cards, pill primary buttons/chips —
  rebuilt originally: no copied ChessRank code, assets, or text. The
  honest-states rule stands (no fake benchmarks or invented numbers),
  and every prior constraint in this brief still binds in both themes:
  ≥48px plain-verb labelled buttons, four-destination navigation,
  visibility floor in every state, legal-dot/capture visibility on
  both square colours, no gradients/glass/neon/emoji icons. Token
  contract: `--accent` is accent text on surfaces (≥4.5:1),
  `--accent-strong` + `--on-accent` is the solid selected/primary
  fill, `--good/--bad/--warn/--info` (+ `-bg`/`-border`) are semantic
  text/tints with `*-strong` solid fills; legacy `--green`/`--violet`
  alias the accent fill, so accent-coloured text uses `--accent`.
- **2026-12-28** — Visibility floor, every state: body text ≥4.5:1,
  large/bold ≥3:1, in normal, selected, disabled, hover, focus and
  placeholder states. Disabled = muted ink on sunk paper (never
  opacity-dimmed, never pale-on-pale); selected = solid dark fill with
  light text (never pale text on pale tint). Audit every route/state
  at phone + desktop sizes and LOOK at the screenshots before calling
  UI done — Ono found pale chips/buttons, a blank empty pill, clipped
  popovers and hidden headings one screenshot at a time because
  states weren't checked. Empty containers must not render as blank
  bars/pills; desktop-only hints (keyboard shortcuts) hide on mobile.
- **2026-12-29** — Obsidian Prism look at Ono's request ("Copy ui from
  github.com/RMvdesi/obsidian-prism"): that project is GPL-3.0 (an
  Antigravity UI upgrade, not an Obsidian theme), so the look was
  recreated with original CSS only — no copied code/assets/fonts,
  OpenReps stays MIT (see docs/design-credits.md). Signature adopted:
  obsidian near-black canvas (#0b0b0f) / Daylight-Crystal light,
  smoked faceted panels (hairline border + inset top rim), frosted
  masthead/bottom-nav/modals, cobalt default accent (iris/emerald/
  teal/amber/rose variants keep ids), Inter + JetBrains Mono, soft
  radii (12/16/20), diffuse shadows replacing flat print offsets.
  Adapted against the no-glass/no-glow rule above: ambient glow is a
  faint accent wash behind chrome only and frost is limited to nav/
  modal chrome; the visibility floor, four-destination nav, ≥48px
  plain-verb buttons, board geometry/markers and honest-states rules
  all still bind. Cache-bust `20261229-prism1`.
- **2026-12-29** — Glass layer at Ono's request ("Add these":
  themesberg/glass-ui + moekoelueker/open-glass-ui), blended into
  the Prism system, superseding the no-glassmorphism line above for
  surfaces only: three glass materials (clear hero / regular cards /
  frosted nav-modal-toast), lit top edge, accent-tinted hero/chips,
  ambient colour blobs, glass thumb in segmented controls/switches.
  glass-ui has no licence and open-glass-ui is MIT (Moe Luker); both
  recreated in original CSS, no code/assets copied, no framework
  dependency (see docs/design-credits.md). Guardrails that still
  bind: primary/selected/board stay solid, glass alphas contrast-
  checked composited over canvas+glow (>=4.5:1 both themes, all
  accents), blur capped (14px cards / 20px chrome, 10px mobile
  cards, none on nested tiles), mobile masthead near-solid with no
  backdrop-filter (containing-block trap for fixed bottom nav),
  opaque fallbacks for no-backdrop-filter, reduced-transparency
  and forced-colors. Cache-bust `20261229-prismglass1`.

- **2026-12-29** — Landing hero + player stats at Ono's request
  (ChessRank screenshot anatomy, rebuilt originally — no copied text,
  assets, photos or logos; platform marks are generic chess glyphs).
  This supersedes the "No marketing landing page" out-of-scope line
  above and the ≤7 first-viewport action count for the hero only:
  Home now opens with a serif headline, a monochrome ring of frosted
  board tiles, and a glass load card (chess.com | lichess.org toggle,
  username + Load importing the latest 50 games via the Phase 2
  importer, PGN expand row, two sample-player chips that only fill
  the form). Load routes to `#/player`: huge username, platform +
  time-class rating with change computed across the loaded games
  (period labelled, omitted when data is thin), last-7-days card with
  real daily bars + puzzles due, recent games with platform filters
  and paste-PGN. Existing Home content (continue strip, playable
  board, opening cards) sits below the hero; Learn is unchanged.
  Top pill is "Start learning" (no fake sign-up/accounts). Serif
  display is Instrument Serif; Inter stays the UI font. Glass tune:
  bottom nav more opaque (frosted 0.86 dark / 0.84 light), cards a
  touch clearer (regular 0.44 / 0.48), contrast re-checked
  composited. Every other rule still binds: four-destination nav,
  ≥48px plain-verb labelled targets, visibility floor in every
  state, honest numbers only, board geometry/markers untouched.
  Cache-bust `20261229-landing2` (single bump covering landing, player stats, piece styles and board themes).
- **2026-12-29** — Custom piece styles + textured board themes at
  Ono's request ("different pieces style not colors... custom make
  the assets"): six original SVG piece design languages (Bauhaus,
  Crystal, Origami, Pixel, Chunky, Circuit) alongside Classic and
  the five colour variants (legacy ids unchanged), and eight
  textured board themes (Walnut grain, Marble, Slate stone,
  Parchment, Bamboo, Frost, Galaxy, Circuit) as original CSS/SVG
  patterns with no external images, alongside the twelve flat
  themes. Light squares stay light and dark squares mid/dark so
  pieces, coordinates, legal dots and capture rings keep contrast
  on every theme; pickers show real mini-board previews with pieces
  and both armies for piece styles; captured-piece icons follow the
  selected style. Same cache-bust `20261229-landing2`.
