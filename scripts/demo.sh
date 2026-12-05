#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
api_pid=""
web_pid=""

cleanup() {
  if [[ -n "$web_pid" ]]; then kill "$web_pid" 2>/dev/null || true; fi
  if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; fi
  if [[ -n "$web_pid" ]]; then wait "$web_pid" 2>/dev/null || true; fi
  if [[ -n "$api_pid" ]]; then wait "$api_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT INT TERM

cd "$repo_root"
command -v uv >/dev/null || { echo "uv is required (https://docs.astral.sh/uv/)" >&2; exit 1; }
command -v pnpm >/dev/null || { echo "pnpm is required (https://pnpm.io/installation)" >&2; exit 1; }

echo "Preparing locked Python and web dependencies..."
uv sync --locked --all-extras
pnpm install --frozen-lockfile

export LUMEN_WORKER_MODE="${LUMEN_WORKER_MODE:-mock}"
export LUMEN_ENFORCE_SCOPED_CREDENTIALS="${LUMEN_ENFORCE_SCOPED_CREDENTIALS:-false}"

echo "Starting the zero-GPU mock API at http://127.0.0.1:8000"
.venv/bin/uvicorn apps.api.main:app --host 127.0.0.1 --port 8000 &
api_pid=$!

echo "Starting Lumen Studio at http://127.0.0.1:5173"
(cd apps/web && exec ./node_modules/.bin/vite --host 127.0.0.1 --port 5173) &
web_pid=$!

echo "Demo is local-only. Press Ctrl-C to stop both services."
wait -n "$api_pid" "$web_pid"
status=$?
exit "$status"
