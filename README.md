# ♔ OpenReps — The Free, Open-Source Chess Learning Platform

> **Master chess openings, middlegame plans, tactics, and endgames — 100% free, local-first, zero paywalls, zero build tools required.**

- **Live Web App (GitHub Pages):** https://axlirr.github.io/openreps/
- **Repository:** https://github.com/Axlirr/openreps
- **License:** MIT

OpenReps synthesizes the best ideas from across the modern chess learning ecosystem into one cohesive, open-source web platform:

| Feature | Inspired By | How OpenReps Delivers It (Free & Open Source) |
|---|---|---|
| **7 Gamified Training Modes** | ChessReps + ChessTempo | Learn, FSRS-5 Practice, Endless Drill, 60s Time Trial, Opening Puzzles, Live Database Arena, and **Blindfold Visualization** |
| **Interactive Visual Repertoire Tree & Live Gap Finder** | Chessbook + OpeningTree | Transposition-aware branching tree (`⇄`) + live **Lichess Explorer** rating-bracket coverage analysis that flags unprepared opponent lines and plugs gaps in 1 click |
| **FSRS-5 Spaced Repetition** | Anki + Chessable + Chessbook | Official 19-parameter FSRS-5 algorithm with live Retrievability %, Stability, manual `Again / Hard / Good / Easy` overrides, Pause/Priority line controls, and Global Due Queue |
| **Model Games ("Guess-the-Master's-Move")** | Chessable + Chessbook | Interactive classic GM games (Morphy, Capablanca, Karpov, Fischer, Kasparov) + Middlegame Plan callouts so you learn *ideas*, not rote memorization |
| **Analysis Board + Live Explorer + Game Review** | Lichess + Chess.com | Web Worker PeSTO engine (3 Multi-PV lines + Eval Bar), side-by-side Live Lichess/Masters Explorer W/D/L bars, and full **Game Accuracy Review** with SVG Evaluation Graph |
| **Chess.com & Lichess Opening Review** | Chessbook + OpeningTree | Connects directly to public Chess.com & Lichess APIs to scan recent games, chart opening W/D/L performance, detect early deviations, and **auto-generate custom drill courses** |
| **Course Studio & Lichess Study Importer** | Lichess Studies + Listudy | Visual tree builder, course forking, multi-variation PGN upload, and live Public Lichess Study URL import |
| **Rated Endgame Lab** | ChessReps Endgames | 12 fundamental & practical endgames played live against our in-browser PeSTO engine with engine hints and Elo tracking |

---

## Quick Start (Zero Build Step!)

OpenReps is built with **native ES2022 modules**, custom vector SVG piece sets, Web Audio sound synthesis, and a Web Worker chess engine — **no Node.js, bundlers, or API keys required!**

### Run Locally

**Windows (PowerShell):**
```powershell
.\scripts\serve.ps1
# Opens at http://127.0.0.1:4173/
```

**macOS / Linux:**
```bash
./scripts/serve.sh
# Opens at http://127.0.0.1:4173/
```

### Deploy to GitHub Pages
A GitHub Actions workflow is pre-configured at `.github/workflows/deploy-pages.yml`. Simply enable **Settings → Pages → Source: GitHub Actions** on your fork or repository and every push to `main` deploys automatically!

---

## Curated Library Included (14 Courses · 155+ Annotated Lines)

- **White Repertoires:** The Italian Game, Ruy Lopez, London System, Queen's Gambit, Vienna Gambit, Fried Liver Attack, Scotch Game
- **Black Repertoires:** Caro-Kann Defense, Sicilian Defense (Najdorf, Dragon & Anti-Sicilians), French Defense, King's Indian Defense, Petroff Defense, Scandinavian Defense, Traps & Refutations
- **Plus:** 20+ Opening-Specific Tactical Puzzles, 12 Rated Endgame Scenarios, and 7 Interactive Master Model Games.

---

## Architecture

```text
openreps/
├── index.html                   # SPA shell
├── src/
│   ├── core/
│   │   ├── chess.js             # Full spec-compliant chess rules, FEN, SAN, UCI & PGN variation parser
│   │   ├── fsrs.js              # Official 19-parameter FSRS-5 spaced repetition scheduler
│   │   ├── lichess-api.js       # Public Lichess Explorer, Lichess Study, & Chess.com Games client
│   │   ├── storage.js           # Local-first persistence + full JSON backup/restore
│   │   ├── sound.js             # Procedural Web Audio move/capture/check/victory SFX
│   │   ├── confetti.js          # Golden star confetti engine
│   │   └── router.js            # GitHub Pages-compatible hash SPA router
│   ├── engine/
│   │   ├── chess-engine.js      # Tapered PeSTO Alpha-Beta + Quiescence + Multi-PV + Elo-scaled AI
│   │   ├── engine-worker.js     # Non-blocking Web Worker wrapper
│   │   └── engine-client.js     # Async worker client with main-thread fallback
│   ├── data/                    # 14 courses, SVG piece sets, puzzles, endgames, model games, guides
│   ├── components/              # Interactive drag/click/arrow Chessboard, Navbar, Settings/Profile Modals
│   └── views/                   # Hub, Visual Tree & Gap Finder, 7-Mode Trainer, Analysis, Endgames, Review, Studio, Guides, Analytics
└── tests/
    └── verify.html              # Automated browser test suite (Perft, FSRS, Engine, & 100% course line legality)
```

---

## Keyboard Shortcuts

- `←` / `→` — Step backward / forward through moves
- `F` — Flip board orientation
- `H` — Show hint (press again to solve)
- `R` — Restart current line
- `Z` — Toggle distraction-free Zen Focus mode
- `Space` — Brief 2-second board peek in Blindfold mode
- **Right-click / Right-drag on board** — Draw tactical arrows & highlight squares

---

## Privacy & Data Portability

All progress, FSRS-5 memory schedules, custom repertoires, and streaks stay **100% private in your browser's `localStorage`**. Export or restore your entire learning history as JSON anytime from the Profile menu.

---

## License

Released under the **MIT License** — see [LICENSE](./LICENSE).
