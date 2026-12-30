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

Native Stockfish 19 UCI HTTP analysis backend (thread/hash sized by env, see below) for Cavalier (https://axlirr.github.io/openreps/).

Endpoints:

- `GET /health` returns engine status.
- `POST /analyze` with `{fen, multiPv, depth, movetimeMs}` returns one analysis. Evaluations are from White's perspective (positive means White is better).
- `POST /review-batch` with `{fens, depth, movetimeMs, multiPv, stream}` streams one NDJSON result per FEN.

Stockfish is licensed under GPL-3.0. Source: https://github.com/official-stockfish/Stockfish/releases/tag/sf_19

## Render deployment

Deployed as a free Docker web service with root directory `cloud-stockfish`,
Dockerfile `./Dockerfile`, Docker context `./`, health check path `/health`,
and auto-deploy off (deploy manually after pushing server changes).

Environment variables:

- `STOCKFISH_THREADS=1` and `STOCKFISH_HASH_MB=128` on Render's free tier
  (0.1 CPU, 512 MB RAM). Defaults elsewhere are 2 threads and 256 MB.
- Do not set `PORT` on Render: Render injects it and the server reads it
  (default 7860 for local use). `HOST` defaults to `0.0.0.0`.

Free services spin down after about 15 minutes without traffic, so the first
request after idle can take roughly a minute (cold start) while the instance
and engine wake. `GET /health` reports the actual threads/hash in use.
