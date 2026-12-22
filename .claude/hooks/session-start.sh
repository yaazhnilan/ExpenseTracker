#!/bin/bash
# Makes `openspec` and the npm scripts work from the first message of a session.
cd "$(dirname "$0")/../.." || exit 0
# Cloud sessions start from a fresh clone. On your own computer, run `npm ci` once yourself.
if [ "$CLAUDE_CODE_REMOTE" = "true" ] && [ ! -x node_modules/.bin/openspec ]; then
  npm ci --no-audit --no-fund >/dev/null 2>&1 || echo "npm ci failed. Run it by hand before using openspec or the tests."
fi
if [ -n "$CLAUDE_ENV_FILE" ]; then
  echo "export PATH=\"$PWD/node_modules/.bin:\$PATH\"" >> "$CLAUDE_ENV_FILE"
  echo 'export OPENSPEC_TELEMETRY=0' >> "$CLAUDE_ENV_FILE"
fi
[ -x node_modules/.bin/openspec ] || echo "Developer tools are not installed. Run: npm ci"
exit 0
