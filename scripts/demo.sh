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
command -v node >/dev/null || { echo "Node.js is required to read the pinned package manager version." >&2; exit 1; }

package_manager="$(node -e 'process.stdout.write(require("./package.json").packageManager || "")')"
if [[ "$package_manager" != pnpm@* ]]; then
  echo "package.json must pin pnpm in its packageManager field; found '$package_manager'." >&2
  exit 1
fi
expected_pnpm_version="${package_manager#pnpm@}"
expected_pnpm_version="${expected_pnpm_version%%+*}"

if command -v corepack >/dev/null 2>&1; then
  export COREPACK_ENABLE_DOWNLOAD_PROMPT=0
  pnpm_command=(corepack pnpm)
elif command -v pnpm >/dev/null 2>&1; then
  pnpm_command=(pnpm)
else
  echo "Corepack or pnpm is required (https://pnpm.io/installation)." >&2
  exit 1
fi

if ! resolved_pnpm_version="$("${pnpm_command[@]}" --version)"; then
  echo "Could not activate the pinned pnpm $expected_pnpm_version. Preinstall it with Corepack or restore package-registry access." >&2
  exit 1
fi
if [[ "$resolved_pnpm_version" != "$expected_pnpm_version" ]]; then
  echo "This demo requires pnpm $expected_pnpm_version; resolved pnpm $resolved_pnpm_version." >&2
  exit 1
fi

echo "Preparing locked Python and web dependencies..."
uv sync --locked --all-extras
"${pnpm_command[@]}" install --frozen-lockfile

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
