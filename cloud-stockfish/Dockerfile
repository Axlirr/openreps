FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates tar \
 && rm -rf /var/lib/apt/lists/*

# Official Stockfish 19 universal Linux x86-64 binary (GPL-3.0).
RUN curl -fsSL -o /tmp/stockfish.tar.gz \
      https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-linux-x86-64-universal.tar.gz \
 && tar -xzf /tmp/stockfish.tar.gz -C /tmp \
 && install -m 0755 /tmp/stockfish/stockfish-linux-x86-64-universal /usr/local/bin/stockfish \
 && rm -rf /tmp/stockfish.tar.gz /tmp/stockfish \
 && printf 'uci\nquit\n' | stockfish | grep -q uciok

# Build context is the REPO ROOT (Render rootDir ".", dockerfilePath
# cloud-stockfish/Dockerfile). One service serves the Cavalier frontend
# (static mirror; GitHub Pages stays primary) and the Stockfish API
# same-origin. Only the assets index.html/src actually reference ship.
WORKDIR /app
COPY cloud-stockfish/server.mjs ./server.mjs
COPY index.html favicon.svg ./
COPY src ./src
COPY vendor ./vendor
COPY assets ./assets

# PORT comes from the host (Render injects it); server defaults to 7860 locally.
EXPOSE 7860
CMD ["node", "server.mjs"]
