#!/usr/bin/env bash
PORT="${1:-4173}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
echo "OpenReps dev server running at http://127.0.0.1:$PORT/"
if command -v python3 >/dev/null 2>&1; then
  cd "$ROOT" && python3 -m http.server "$PORT" --bind 127.0.0.1
elif command -v npx >/dev/null 2>&1; then
  npx serve "$ROOT" -l "$PORT"
else
  echo "Install Python 3 or Node.js to serve locally."
  exit 1
fi
