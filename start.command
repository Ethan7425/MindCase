#!/bin/bash
# Double-click on macOS to run Mindcase: serves this folder and opens the browser.
# Close this Terminal window (or press Ctrl+C) to stop it.
cd "$(dirname "$0")" || exit 1
PORT=8000
(sleep 1 && open "http://localhost:$PORT") &
echo "Mindcase is running at http://localhost:$PORT  (Ctrl+C to stop)"
python3 -m http.server "$PORT" --bind 127.0.0.1
