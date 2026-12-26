#!/usr/bin/env bash
set -euo pipefail

MSG="${1:-sync: update from VsCodroid}"
exec node scripts/vscode-sync.mjs push --message "$MSG"
