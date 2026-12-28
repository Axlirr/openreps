# OpenReps redesign storyboard — "The Club Scorebook"

> **Craft Read:** *chess opening trainer (product app) for club-level improvers studying on phone and PC, product language, paper-and-ink scorebook with club-green accent, variance 5, signature bet: notation as the graphic system (coordinates, ECO codes, move numbers, checker + knight mark).*

Knobs: CRAFT_LEVEL 8 · MOTION_INTENSITY 3 · VISUAL_DENSITY 5 · DESIGN_VARIANCE 5.
Method: UI Craft skill (installed with Ono's approval) — guardrails, acceptance
bar, build → critique → fix → re-check loop, detector gate. Rung reached:
**2 · Persist** (`.ui-craft/brief.md`, `.ui-craft/tokens.md`) + detector gate
from **3 · Enforce**. References loaded: SKILL.md, craft-intent,
recipe-dashboard, components, responsive, accessibility, brief, tokens,
state-design, copy, finish-bar, loops, personas, review (headings/checklists
for the last group, full text for Tier 1 + components/responsive/brief).

## Why this direction (and why it isn't the cream-serif default)
The old UI was interchangeable SaaS: near-black canvas, violet→emerald/cyan
colour washes, frosted panels, neon glow, Nunito rounded type, identical
dark cards, emoji icons, spring hovers. Nothing said "chess" except the board.
The redesign takes its objects from chess itself: a tournament **scorebook**
(paper, ruled grid, ink), a **club noticeboard** (plain labelled buttons,
nothing buried), and **notation** as the graphic system. Warm paper + serif
can be an AI default cluster; here it is justified by the domain object, the
accent is club green (not terracotta/brass), and the signature is checker/
coordinates/ECO — a different brand in this category would not produce this.

## Audit of the old UI (evidence)
Routes: `#/` hub, `#/opening/:id` + `#/review` trainer, `#/tree`,
`#/analysis`, `#/endgames`, `#/opening-review`, `#/course-creator`,
`#/openings` guides, `#/leaderboards`. Components: navbar, modals, chessboard
(+ mini board, promotion picker), toasts, confetti.
Slop tells found in this codebase:
- 60+ gradient declarations (app.css + every view's inline styles), incl.
  violet→emerald progress bars and gradient wordmark text.
- Frosted glass navbar/cards (`backdrop-filter: blur(18px) saturate(150%)`),
  neon glow shadows, `--ease-spring` bounce, hover lift on everything.
- ~340 emoji used as UI icons across views/modals (trainer alone: 88).
- Identical dark zinc cards for every job; 4 equal hero stat cards; KPI
  numbers each a different candy colour.
- Mobile nav truncated mid-item (Review/Studio/Guides off-screen), icon-only
  pills with no labels, 36px targets.
- Focus styles only on `.btn`/inputs; inputs with placeholder-as-label;
  no `prefers-reduced-motion`; dark text pairs below 4.5:1 in places.
- Detector baseline (pristine `edec419`): **61 errors, 97 warnings**
  (31 transition-all, 18 emoji-icon, 15 layout-animation, 10 no-focus-visible,
  7 placeholder-label, purple-cyan gradient, gradient-text, …).

## Design system (summary; full record in `.ui-craft/tokens.md`)
- Palette: paper #F4EFE3, raised #FBF8F0, ink #1A1D16 (14.86:1), muted
  #454A3E (7.95:1), faint #5C6252 (5.51:1), club green #1E4D38 (8.42:1;
  white on it 9.66:1) as the single accent, oxblood #8C2B23 (7.37:1) for
  error/due/focus only, ochre #96690F (5.90:1) for warnings/streak only,
  slate #2E4A63 (8.04:1) for engine/info only.
- Type: Fraunces display (printed manual), Archivo UI (sentence case),
  IBM Plex Mono notation/numbers (tabular). Three families, three named roles.
- Shape: radii by role (buttons/inputs 6px, cards 8px, modals 10px, badges
  3px); flat print-offset shadows; 1.5px ink borders on interactive surfaces.
- Board: cream + club-green squares, mono coordinates, ink frame. Piece sets
  and user board themes unchanged.
- Icons: existing inline SVG set + chess glyphs ♔–♟. Zero emoji UI icons.
- Motion: 120/200ms colour/opacity only, one ease, no lift/spring/entrance;
  reduced-motion collapses all of it.

## Navigation contract (Ono's requirement, top criterion)
- **PC:** one-row masthead. Brand (home) left; Hub, Tree, Analysis, Endgames,
  Review, Studio, Guides as labelled links; then Rating select, Reviews
  (count), Ranks, Streak, Profile — every control labelled in words.
  Active destination = solid club-green fill + `aria-current="page"`.
- **Mobile (≤900px):** top bar keeps brand + Review/Ranks/Streak/Profile;
  the 7 main destinations move to a fixed **bottom nav** — icon + word label,
  56px tall, thumb zone, safe-area padding, active = green fill. No hamburger.
- **Buttons:** plain verbs ("Start training", "Review due cards", "Train",
  "Guide", "Tree", "Back"-style labels), ≥48px targets (52px mobile),
  one solid-green primary per screen, secondaries paper/outline, destructive
  quiet until its confirm dialog. Trainer coach/FSRS actions stick above the
  bottom nav on mobile so they are reachable without scrolling past the board.
- **No dead ends:** brand always goes home; bottom/top nav always present
  (except zen mode, which has a labelled "Exit Zen" button); modals have
  close button + cancel + backdrop click + Escape, focus moves in and returns.

## Per-screen storyboard
- **Hub (`#/`):** eye hits the serif headline, then the green-tinted Due
  reviews card (wider than siblings — hierarchy, not 4 equal cards) with
  "Review due cards". Then streak/progress/resume, filter+search strip with
  labelled "Search by Position", then "Choose an opening to learn" course
  cards (mini board, title, one-line plan, mono meta, Start training primary,
  Tree & Gaps / Guide & Games quiet). Empty states: no custom courses / no
  filter matches, each with a next step (existing copy kept, restyled).
- **Trainer (`#/opening/:id`, `#/review`):** board is the hero in an ink
  frame; coach note as a scorebook annotation card; mode tiles, move tape in
  mono; FSRS rating buttons big and labelled; depth picker modal (Essentials/
  Advanced/Full Mastery) with verb primary "Start Training" + Cancel.
  Mobile: coach/FSRS actions sticky above bottom nav.
- **Tree (`#/tree`):** board left, notation tree right as ruled scorebook
  rows (mono move chips, line counts), status legend with dots + words,
  "Train This Course" primary top-right, filter input labelled.
- **Analysis (`#/analysis`):** board + eval bar hero, player strips,
  transport buttons labelled (Best Arrow, Flip, Reset, Load Sample Game),
  engine/explorer panels as paper cards, PGN/FEN inputs with aria-labels.
- **Course creator (`#/course-creator`):** board + form columns, plain
  Save/Train verbs, custom-course list with Train/Edit/Export/Delete;
  Delete asks first in a confirm modal naming the course.
- **Guides (`#/openings`):** encyclopedia list grouped White/Black, ECO mono
  badges, Guide (primary) / Train / Tree buttons ≥48px; article view set like
  a manual chapter (serif headings, readable measure).
- **Opening review (`#/opening-review`):** username/PGN inputs labelled,
  sync primary, mistakes grid, progress bar solid green.
- **Endgames (`#/endgames`):** library cards + board lab, same button contract.
- **Leaderboards (`#/leaderboards`):** KPI numbers ink (one green), 28-day
  heatmap in green ramp, mastery table with Train/Tree row actions.
- **Modals/toasts:** paper panel, ink rule header, serif title, verb buttons,
  three ways out + Escape; toasts ink/green/oxblood with words, not colour alone.
- **States:** loading text names what's loading ("Loading opening explorer…",
  "Analyzing position…"); empty states keep their existing next-step actions;
  errors keep existing messages, now in oxblood annotation style. Offline/
  conflict states: not applicable to this local-first app (no server state to
  conflict); Lichess fetch failures surface through existing error copy.

## Acceptance bar (10 items) — grades
| # | Criterion | Before | Pass 1 | Pass 2 (final) |
|---|---|---|---|---|
| 1 | Main routes one tap/click, labelled, active unmistakable (mobile + PC) | Fail (mobile nav truncated, icon pills) | Pass | Pass |
| 2 | Simple easy buttons: verb labels, no icon-only, one primary/screen, ≥48px | Fail (36px, icon-only, many primaries) | Pass | Pass |
| 3 | No slop tells: gradients/glass/glow/identical grids/emoji icons/bounce | Fail | Pass | Pass |
| 4 | Custom chess identity (scorebook/notation), not interchangeable SaaS | Fail | Pass | Pass |
| 5 | Contrast ≥4.5:1 body text; visible focus everywhere | Fail | Partial (dark hero cards) | Pass |
| 6 | Board is hero in trainer/analysis; controls reachable on mobile | Partial | Pass | Pass (sticky actions) |
| 7 | Empty/loading/error states designed with next step | Partial | Pass | Pass |
| 8 | Responsive 390px + desktop, no horizontal scroll/clipped nav | Fail | Partial (masthead wrapped) | Pass |
| 9 | Reduced motion honoured; motion ≤200ms purposeful | Fail | Pass | Pass |
| 10 | Functionality preserved (routes/IDs/hooks/storage/APIs), tests pass | — | Pass | Pass (18/18) |

## Critique loop record
- **Pass 1** (screenshots after1/): bottom nav worked, but hero stat cards were
  dark-on-dark (unmapped rgba), desktop masthead wrapped to two rows, coach
  panel black, "Search by Position" washed out. Fixed: rgba sweep, masthead
  compaction, button surface fix.
- **Pass 2** (screenshots after2/, all 9 routes × desktop/mobile): Guides
  clipped in masthead, KPI numbers multi-coloured, heatmap cells cavernous,
  permanent red outlines on inputs (outline replacement landed in base rules),
  home eyebrow/button copy hadn't taken, 4 equal hero cards. Fixed all;
  re-shot home/leaderboards/guides/endgames/review/studio.
- Detector: **61 errors / 97 warnings → 4 errors / 83 warnings**. Remaining
  errors are documented deferrals, not oversights: 2× modal-without-native-
  dialog (custom modal already has role=dialog, aria-modal, Escape, backdrop
  click, focus in/out; converting to `<dialog>` is a follow-up), 2×
  destructive-no-confirm (false positive — Delete opens a confirm modal naming
  the course; detector can't see the handler). Warnings are mostly
  unit-mixing (px in legacy view styles vs rem in new layer) and pre-existing
  inline styles; fixing those is churn with regression risk, deferred.
- Finish-bar (CRAFT_LEVEL 8): hierarchy ✓ (one hero per screen), type ✓,
  surface stack ✓ (paper/raised/sunk/overlay distinct, single mode by design),
  spacing ~ (legacy px values remain in views — Minor, deferred), iconography
  ✓ (one SVG family + chess glyphs), state coverage ✓ (offline/conflict N/A,
  local-first), motion ✓, microcopy ✓ (verb labels), pixel honesty ~ (radii
  vary by role; legacy inline radii remain in places — Minor), data formatting
  ✓ (mono tabular numbers, plain comparisons).
- Personas: one-thumb Margo — bottom nav + sticky trainer actions, all targets
  ≥48px ✓. First-timer Priya — every nav/button labelled in words, one primary
  per screen ✓. Screen-reader Kwame — skip link, aria-current, labelled inputs,
  dialog focus management, aria-live toasts; board itself remains pointer-first
  (pre-existing limitation, not regressed) ~.

## Verification
- `node --check` on every JS file: pass.
- `tests/verify.html` headless: **ALL 18 TESTS PASSED** (14 courses, 155 lines).
- Grep: zero gradients/backdrop-filter/glass/spring; zero pictographic emoji in src.
- Smoke: `/`, index, tokens, app.css, app.js, favicon all 200 from local server.
- Screenshots: `openreps-redesign-shots/{before,after1,after2}/` (outside repo).
- Not verified: real-device touch, screen-reader run, Lichess live API paths,
  engine worker under load, zen mode visual, settings/profile modal visuals
  (code-reviewed only). Local branch `redesign/custom-ui`, not pushed.

---

# V2 — Simplification pass: usable by a 6-year-old (2026-12-28)

Ono's direction: think like a user — is there too much going on? The page
can be used by age 6+, so click-through must be obvious, with few action
buttons. Club Scorebook look kept; this pass is information architecture.

## User-perspective audit (measured, headless Chrome DOM count)

Method: visible `a/button/input/select/summary/[tabindex]` intersecting the
first viewport (1440×1000 desktop), minus the `<main tabindex="-1">` skip
target. Before = Club Scorebook pass (after2), after = this pass (after3).

| Screen | Actions before | Actions after | What went away |
|---|---:|---:|---|
| Home | 38 | **11** (7 excl. 4 card Starts below fold line) | 7 nav + 5 utilities, 4 stat cards, filter/search wall, 5 Quick Tools, 3 buttons/card |
| Home (mobile 390×844) | 14 | **7** | same; bottom nav 7→4 |
| Trainer | 35 | 21 | depth modal gate, 6 mode tiles → 1 disclosure, icon-only toolbar |
| Review | 22 | 13 | nav/utilities |
| Opening tree | 70 | 44 | nav/utilities (tree nodes are the content) |
| Analysis | 35 | 27 | nav/utilities, tab labels plain |
| Endgames | 29 | 13 | nav/utilities |
| Guides | 38 | 16 | 3 buttons/card → 1 |
| Check my games | 20 | 12 | nav/utilities |
| Make a course | 32 | 24 | nav/utilities |
| Ranks/progress | 28 | 18 | nav/utilities |
| More (new) | — | 12 | 8 big rows + profile + grown-ups disclosure |

Jargon removed from first view / primary labels: FSRS(-5), Arena Elo,
repertoire progress, GM-Style, Hub, Studio, Tree & Gaps, Quick Tools,
spaced repetition, transposition, depth tiers. Remaining above the fold on
Home: opening names only (Italian Game, Ruy Lopez — proper names, kept).

## New navigation map (4 destinations, identical mobile + PC)

- **Home** `#/` — one question, one big Start/Continue button.
- **Learn** `#/learn` — same page scrolled to "White or Black?" + catalogue;
  active also inside a trainer (`#/opening/…`).
- **Review** `#/review` — due moves; red count badge only when > 0.
- **More** `#/more` — big labelled rows, one plain sentence each: Opening
  tree, Analysis board, Endgames, Guides, Check my games, Make a course,
  Ranks and progress, My profile and settings; player-level (rating bracket)
  under a "For grown-ups" disclosure. More stays lit on all advanced routes.
- Brand is no longer a link (Home button is the way home — one less target).
- All old routes/deep links unchanged (`#/tree`, `#/analysis`,
  `#/opening-review`, `#/course-creator/new`, `#/openings`,
  `#/leaderboards`, `#/insights`, `#/opening/:slug`, `#/review`).

## Home layout

"Pick an opening. Learn it move by move." → one 64px green
Start/Continue button → review banner only if due > 0 (nothing shown at 0)
→ quiet progress line only if progress exists → two 72px colour buttons
(♔ Play as White / ♚ Play as Black, one colour shown at a time) → opening
cards: board picture, name, one plain line (reading age ~6–8), progress in
words + dots, exactly **one** Start button → "Find an opening" disclosure
(search, style, show-all/my-courses, find-by-position + explorer) →
"About OpenReps (for grown-ups)" disclosure (feature list + FAQ) → footer
with one More link.

## Other pages

Every advanced page: Back to More button, plain title, one "what to do
here" sentence. Trainer: no depth modal on entry — starts on "Start small"
(essentials, persisted via existing `setCourseDepth`); "How much to learn"
chip/settings keep the choice (Start small / Learn more / Learn
everything). Six mode tiles collapsed under "More ways to practice"; modes
renamed Review / Quick test / Beat the clock / Puzzles / Play a game /
No pieces (ids unchanged). Toolbar buttons all carry words
(Settings, Ways to play, Hint, Flip board, Focus, ‹ Back, Next ›).

## Click paths (verified by scripted headless clicks, 390px)

- Home → playing a move: tap Start (1) → board + coach, no modal → tap e2,
  tap e4 → "1. e4 e5", coach advances to Move 2. ✓
- Home → Review: 1 tap. ✓ Home → Opening tree: More (1) → Opening tree (2),
  Back to More works. ✓ Colour toggle swaps 7 White ↔ 7 Black cards. ✓

## Acceptance grades

- Nav destinations 7+5 utilities → **4** ✓ · Buttons per opening card 3 → **1** ✓
- Home first viewport ≤7 excl. cards: desktop **7**, mobile **7** ✓
- Tap targets: nav 52px PC / 60px mobile, colour 72px, Start 64px,
  card Start 56px, More rows ≥76px ✓ · All primary buttons word-labelled ✓
- Detector: **4 errors** (same documented deferrals as pass 1; warnings
  104 over 37 files incl. new more.js/docs — unit-mixing/inline-style) ✓
- `node --check` all JS ✓ · `tests/verify.html` **ALL 18 TESTS PASSED** ✓
- Screenshots: `openreps-redesign-shots/after3/` — 12 routes × desktop+mobile.
  Critique loop: pass 1 shots showed 4 filled-green card Starts competing
  with the hero → outlined card Starts, colour buttons 48→72px, re-shot. ✓
- Not verified: real 6-year-old, real-device touch, screen reader, live
  Lichess paths. Storage keys, route names, mode/depth ids unchanged.
