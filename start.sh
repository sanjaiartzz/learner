#!/usr/bin/env bash
# Start RHCSA Cloud Lab & Bootcamp Studio on port 3000 (set PORT to change it).
set -euo pipefail

cd "$(dirname "$0")"

PORT="${PORT:-3000}"
export PORT

# Use bun from PATH. If it is not there, use the Bun path from Freebuff Desktop.
if command -v bun >/dev/null 2>&1; then
  BUN="$(command -v bun)"
elif [ -n "${FREEBUFF_BUN:-}" ] && [ -x "${FREEBUFF_BUN}" ]; then
  BUN="${FREEBUFF_BUN}"
else
  printf 'Bun was not found. Install Bun from https://bun.sh, or set FREEBUFF_BUN to the Bun program.\n' >&2
  exit 1
fi

printf 'Starting RHCSA Cloud Lab & Bootcamp Studio at http://127.0.0.1:%s\n' "$PORT"
exec "$BUN" run server.ts
