#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
[[ $(node --version) == v24.21.0 ]] || { printf '请先加载 nvm 并切换项目 Node 24.21.0。\n' >&2; exit 1; }
exec node "$repo_root/environments/backend/native-control.mjs" "$@"
