#!/usr/bin/env bash
set -euo pipefail
exec bash "$(dirname "$0")/package.sh" "${1:?usage: bash .github/package-linux.sh OUT_DIR}" linux-x86_64
