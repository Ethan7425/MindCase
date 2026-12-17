#!/bin/bash
# Double-click on macOS to run Mindcase: serves this folder and opens the browser.
# Close this Terminal window (or press Ctrl+C) to stop it.
cd "$(dirname "$0")" || exit 1
PORT=8000
(sleep 1 && open "http://localhost:$PORT") &
echo "Mindcase is running at http://localhost:$PORT  (Ctrl+C to stop)"
# A plain static server, but it tells the browser to re-check every file
# ("no-cache"), so an updated game never runs with stale scripts or images.
exec python3 - "$PORT" <<'PY'
import http.server, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
PY
