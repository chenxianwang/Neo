#!/bin/bash
# Neo — English Adventure.
# Serves this folder on 127.0.0.1:5175 and opens it in the browser.
# Nothing is installed and nothing leaves the machine; it is just static files.

cd "$(dirname "$0")" || exit 1

PORT=5175
PY="$(command -v python3 || true)"

if [ -z "$PY" ]; then
  echo "python3 not found. Install Python 3 (python.org or Xcode command line tools)."
  echo "Press return to close..."; read -r _; exit 1
fi

# If something is already serving the port, just open it rather than failing.
if command -v lsof >/dev/null && lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Neo is already running on port $PORT — opening it."
  open "http://127.0.0.1:$PORT/"
  exit 0
fi

echo "Neo is starting on http://127.0.0.1:$PORT/"
echo "Close this window to stop it."

( sleep 1; open "http://127.0.0.1:$PORT/" ) &

# serve.py = the static files plus /tts, which speaks words with the macOS
# voice instead of relying on the browser's own speech engine.
exec "$PY" "$(dirname "$0")/serve.py" --port "$PORT"
