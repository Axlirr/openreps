---
title: Cavalier Stockfish 19
emoji: ♞
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
license: gpl-3.0
---

# Cavalier Stockfish 19

Native 2-vCPU Stockfish 19 UCI HTTP analysis backend for Cavalier (https://axlirr.github.io/openreps/).

Endpoints:

- `GET /health` returns engine status.
- `POST /analyze` with `{fen, multiPv, depth, movetimeMs}` returns one analysis. Evaluations are from White's perspective (positive means White is better).
- `POST /review-batch` with `{fens, depth, movetimeMs, multiPv, stream}` streams one NDJSON result per FEN.

Stockfish is licensed under GPL-3.0. Source: https://github.com/official-stockfish/Stockfish/releases/tag/sf_19
