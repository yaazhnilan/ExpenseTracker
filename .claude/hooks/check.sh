#!/bin/bash
# After an edit: fast checks. Before finishing (argument "stop"): the same, plus "was the app version raised?".
# Exit code 2 hands the message back to Claude to fix.
cd "$(dirname "$0")/../.." || exit 0
input=$(cat)
if [ "$1" = "stop" ]; then
  case "$input" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0;; esac # already asked once
  out=$(node scripts/check.mjs 2>&1) || { echo "$out" >&2; exit 2; }
else
  out=$(node scripts/check.mjs --no-version 2>&1) || { echo "$out" >&2; exit 2; }
fi
exit 0
