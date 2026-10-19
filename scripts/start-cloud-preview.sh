#!/usr/bin/env bash
# Starts the existing app; does not upload source or provision/deploy any service.
set -euo pipefail
cd "$(dirname "$0")/.."
# Render terminates HTTPS before forwarding to Next.js. Use its assigned public
# origin for the existing CSRF check; do not disable origin validation.
if [[ -n "${RENDER_EXTERNAL_URL:-}" ]]; then
  export APP_ORIGIN="$RENDER_EXTERNAL_URL"
fi
exec npm start -- --port "${PORT:-10000}"
