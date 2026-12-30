<div align="center">

<img src="./docs/banner.jpg" alt="Cavalier — Open-Source Chess Analysis, Game Review & Opening Mastery" width="100%" />

<br />

# Cavalier

**Open-source chess analysis, Win% game review, Chess Coach, Play vs Bots, and FSRS-5 opening mastery — 100% free, local-first, zero build step.**

<p>
  <a href="https://axlirr.github.io/openreps/"><img src="https://img.shields.io/badge/Live_Demo-Launch_Cavalier-0a84ff?style=for-the-badge&logo=githubpages&logoColor=white" alt="Live Demo" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-30d158?style=for-the-badge" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Engine-Stockfish_19_WASM_%2B_PeSTO-5e5ce6?style=for-the-badge" alt="Stockfish 19 WASM" />
  <img src="https://img.shields.io/badge/Build-Zero--Build_ES2022-1c1c1e?style=for-the-badge" alt="Zero-Build ES2022" />
  <a href="./tests/verify.html"><img src="https://img.shields.io/badge/Tests-78%2F78_Passing-26a641?style=for-the-badge" alt="78/78 Tests Passing" /></a>
</p>

<p>
  <em>Formerly OpenReps · Built in <a href="https://github.com/Axlirr/openreps">Axlirr/openreps</a></em>
</p>

</div>

---

## Visual Showcase

### Sculptural 3D Landing & One-Step Import
Enter your **Chess.com** or **Lichess** username once — Cavalier fetches your recent games automatically and takes you straight into your dashboard with zero login walls.

<p align="center">
  <img src="./docs/screenshots/landing-desktop.png" alt="Cavalier 3D Landing Page" width="100%" />
</p>

### Player Home Dashboard — Ratings, Activity Heatmap & Game History
Custom vector emblems for **Daily, Rapid, Blitz, Bullet, and Classical**, a GitHub-style emerald **Activity Heatmap** combining games and FSRS reps, and a crisp **Game History** feed with 1-tap Game Review.

<p align="center">
  <img src="./docs/screenshots/home-dashboard.png" alt="Cavalier Home Dashboard with Ratings, Heatmap and Game History" width="100%" />
</p>

### Board Analysis, Win% Game Review & Chess Coach
Hybrid **Stockfish 19 Lite WASM** + local **PeSTO** Web Worker engine, Lichess expected **Win% accuracy**, **Opening Book (`B`)** recognition, interactive Evaluation Advantage Graph, and a deterministic **Chess Coach** explaining forks, hanging pieces, missed mates, and best continuations.

<p align="center">
  <img src="./docs/screenshots/analysis-coach.png" alt="Cavalier Analysis Board with Chess Coach and Game Review" width="100%" />
</p>

### Play vs Bots Arena & Mobile-First Experience
Challenge **8 calibrated local bots (400–2200 Elo)** with live clocks, premoves, hints, takebacks, and instant 1-click Game Review — designed with responsive Apple Liquid-Glass ergonomics on desktop and mobile.

<table>
  <tr>
    <td width="72%" valign="top">
      <img src="./docs/screenshots/play-bots.png" alt="Cavalier Play vs Bots Arena" width="100%" />
      <p align="center"><sub><strong>Play vs Bots</strong> — 8 local opponents from Pip (400) to Kronos (2200)</sub></p>
    </td>
    <td width="28%" valign="top">
      <img src="./docs/screenshots/mobile-home.png" alt="Cavalier Mobile Home Dashboard" width="100%" />
      <p align="center"><sub><strong>Mobile Home</strong> — Swipeable Ratings, Heatmap &amp; zero-zoom touch UX</sub></p>
    </td>
  </tr>
</table>

---

## Key Capabilities

| Area | What Cavalier Includes (100% Free & Local-First) |
|---|---|
| **Player Dashboard (`#/`)** | Bespoke **Rapid, Blitz, Bullet, Daily & Classical** SVG logos, 6-month GitHub-style emerald **Activity Heatmap**, and **Game History** with opponent avatars, `+`/`−`/`=` badges, Accuracy %, and 1-tap Review |
| **Hybrid Engine & Game Review (`#/analysis`)** | **Stockfish 19 Lite WASM** (zero COOP/COEP headers) with instant local **PeSTO** Web Worker fallback, Lichess expected **Win% accuracy**, **Book** move detection, **Chess Coach** tactical explanations, Eval Graph, and mobile thumb stepper |
| **Play vs Bots (`#/play`)** | 8 calibrated offline bots (400–2200 Elo) with countdown clocks, premoves, hints, takebacks, local W/D/L records, and 1-click **Review This Game →** |
| **Blunder Puzzles (`#/blunder-puzzles`)** | Automatically extracts mistakes & blunders from your reviewed games and schedules them with **FSRS-5** spaced repetition |
| **Opening Repertoire Trainer (`#/learn`, `#/review`)** | 14 curated White & Black courses (155+ annotated lines, 2,277+ verified moves), 19-parameter **FSRS-5** scheduling, 7 training modes including **Blindfold**, and **Course Studio** (`#/course-creator`) |
| **Visual Repertoire Tree (`#/tree`)** | Transposition-aware move graph paired with live **Lichess / Masters Explorer** gap analysis |
| **Performance Report & Endgame Arena (`#/report`, `#/endgames`)** | Phase-by-phase error trends, opening W/D/L breakdown, and 12 interactive endgame labs |
| **Deep Customization (`#/settings`)** | Dark / Light / System themes, 6 accents, 20 board themes, 18 open-source Lichess SVG piece sets, Auto-Queen, Move Badges toggle, and full JSON Backup / Restore |

---

## Quick Start (Zero Build Step)

Cavalier ships as **native ES2022 modules** with zero bundlers, zero Node dependencies, and zero backend keys required.

```bash
git clone https://github.com/Axlirr/openreps.git
cd openreps

# macOS / Linux
./scripts/serve.sh
# or: python3 -m http.server 4173 --bind 127.0.0.1
```

Open **http://127.0.0.1:4173/** in any modern browser.

### Automated Verification Suite
Open **http://127.0.0.1:4173/tests/verify.html** to run all **78 automated browser tests** covering:
- Perft depths 1–3, en passant, promotion, checkmate & draw rules
- 100% move legality across all 14 courses, 23 opening puzzles, 12 endgames & 7 GM model games
- FSRS-5 scheduling, Saved Games store, Blunder Puzzle extraction, and Player Stats
- Lichess Win% accuracy math, Opening Book recognition, Chess Coach tactical detection, Activity Heatmap & Time-Control SVG logos

---

## Architecture

```text
openreps/
├── index.html                    # SPA shell + pre-paint theme boot
├── favicon.svg                   # Sculpted glass Knight emblem
├── assets/
│   └── hero-sculpture.jpg        # 3D crystal chess sculpture for landing hero
├── docs/
│   ├── banner.jpg                # Repository hero banner
│   └── screenshots/              # Desktop & mobile UI screenshots
├── src/
│   ├── app.js                    # Liquid-glass shell & hash router dispatcher
│   ├── components/
│   │   ├── brand.js              # Cavalier sculpted Knight SVG mark
│   │   ├── chessboard.js         # Drag/click/premove/keyboard board + single-path SVG arrows
│   │   ├── navbar.js             # Frosted-glass top bar
│   │   ├── sidebar.js            # Floating glass sidebar & mobile bottom tab bar
│   │   └── time-icons.js         # Custom Rapid, Blitz, Bullet, Daily & Classical SVG logos
│   ├── core/
│   │   ├── chess.js              # Spec-compliant rules, FEN, SAN, UCI & PGN variation parser
│   │   ├── coach-explainer.js    # Deterministic tactical Chess Coach & Opening Book recognizer
│   │   ├── fsrs.js               # 19-parameter FSRS-5 spaced-repetition scheduler
│   │   ├── games-store.js        # Local saved games + compact review persistence
│   │   ├── lichess-api.js        # Public Chess.com & Lichess Games + Opening Explorer client
│   │   ├── player-stats.js       # Ratings, Activity Heatmap & Game History computations
│   │   ├── review-runner.js      # Win% accuracy & Book-aware full-game review runner
│   │   └── storage.js            # Local-first state store + JSON backup/restore
│   ├── engine/
│   │   ├── stockfish-client.js   # Stockfish 19 Lite WASM single-threaded worker client
│   │   ├── chess-engine.js       # Tapered PeSTO Alpha-Beta + Win% math + Elo bot AI
│   │   └── engine-client.js      # Hybrid Stockfish/PeSTO live & serialized batch client
│   ├── data/                     # 14 courses, 18 piece sets, 20 board themes, puzzles, endgames
│   └── views/                    # Landing, Home Dashboard, Analysis, Play Bots, Games, Report, Trainer, Settings
└── tests/
    └── verify.html               # 78-test browser verification suite
```

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `←` / `→` | Step backward / forward through moves |
| `Home` / `End` | Jump to start / end of line |
| `F` | Flip board orientation |
| `H` | Show hint in trainer |
| `R` | Restart current line |
| `Z` | Toggle distraction-free focus mode |
| `Right-click / drag` | Highlight squares & draw tactical arrows |

---

## Privacy & Contributing

- **100% Local-First:** All games, reviews, FSRS schedules, bot records, and settings stay strictly in your browser's `localStorage`. Export or restore a complete JSON backup anytime in **Settings → Profile & Backup**.
- **Contributions Welcome:** See [CONTRIBUTING.md](./CONTRIBUTING.md) and [docs/design-credits.md](./docs/design-credits.md). Every push to `main` deploys automatically to GitHub Pages via `.github/workflows/deploy-pages.yml`.

---

## License

Released under the **MIT License** — see [LICENSE](./LICENSE).
