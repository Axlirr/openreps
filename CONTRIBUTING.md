# Contributing to OpenReps

Thank you for helping make world-class chess opening & repertoire training **100% free and open source**!

## Ways to Contribute

1. **Add or Expand Curated Opening Courses** (`src/data/courses-white.js`, `src/data/courses-black.js`)
   - Every line must include strict SAN moves (`moves: ['e4', 'e5', ...]`), clear instructional `notes` explaining the *why* behind key moves, a `tier` (`'essentials' | 'advanced' | 'full'`), and a concise `plan` summarizing the resulting middlegame strategy.
2. **Add Opening-Specific Tactical Puzzles** (`src/data/puzzles.js`)
   - Include `setupMoves`, `solution`, `motif`, `prompt`, and `explanation`.
3. **Add Classic Master Model Games** (`src/data/model-games.js`)
   - Public-domain master games with `quizPlies` and explanatory `notes` for the interactive "Guess-the-Master's-Move" trainer.
4. **Add Endgame Arena Positions** (`src/data/endgames.js`)
   - Verified FENs with `goal` (`'win' | 'draw'`), target `elo`, and `hintNote`.
5. **Add Piece Sets or Board Themes** (`src/data/pieces.js`, `src/styles/tokens.css`).

## Running Automated Verification

Start the zero-dependency local server and open `http://127.0.0.1:4173/tests/verify.html`:

```powershell
# Windows (PowerShell)
.\scripts\serve.ps1
```

```bash
# macOS / Linux
./scripts/serve.sh
```

`tests/verify.html` verifies:
- Chess rules engine (`Perft`, castling, en passant, promotions, checkmate/stalemate, PGN variations)
- FSRS-5 spaced repetition intervals & retrievability math
- **100% move-by-move legality of every single course line, puzzle, model game, and endgame FEN**
- In-browser PeSTO alpha-beta chess engine sanity

Please ensure all checks pass before opening a Pull Request!
