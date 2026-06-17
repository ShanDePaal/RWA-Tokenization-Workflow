#!/usr/bin/env bash
# macOS / Linux launcher for the RWA Control Panel (no terminal needed if you
# make it executable and double-click, or run: bash control/launch-control.sh).
set -e
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
# start the control server in the background if not already running
if ! curl -s http://localhost:4000/api/status >/dev/null 2>&1; then
  nohup node control/control.mjs >/dev/null 2>&1 &
  sleep 1.5
fi
# open the control page
if command -v open >/dev/null; then open http://localhost:4000
elif command -v xdg-open >/dev/null; then xdg-open http://localhost:4000
else echo "Control panel running at http://localhost:4000"; fi
