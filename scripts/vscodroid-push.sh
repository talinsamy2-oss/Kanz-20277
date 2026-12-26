#!/usr/bin/env bash
set -euo pipefail

if [[ -f .env ]]; then
  set -a
  source .env
  set +a
fi

MSG="${1:-sync: update from VsCodroid}"
export KANZ_GIT_REMOTE="${KANZ_GIT_REMOTE:-https://github.com/talinsamy2-oss/Kanz-20277.git}"
export KANZ_GIT_BRANCH="${KANZ_GIT_BRANCH:-main}"
exec node scripts/vscode-sync.mjs push --remote "$KANZ_GIT_REMOTE" --branch "$KANZ_GIT_BRANCH" --message "$MSG"
