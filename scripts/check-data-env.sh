#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
[[ $# -eq 2 && "$1" == --target && "$2" =~ ^(dev|test)$ ]] || {
  printf '用法：check-data-env.sh --target dev|test（只检查，不启动/清理）。\n' >&2; exit 2
}
[[ $(node --version) == v24.21.0 && $(npm --version) == 11.19.0 ]] || {
  printf '要求仓库固定Node24.21.0/npm11.19.0。\n' >&2; exit 1
}
node "$repo_root/environments/backend/native-control.mjs" status "$2"
node "$repo_root/environments/data/native-redis-control.mjs" check "$2" cache
node "$repo_root/environments/data/native-redis-control.mjs" check "$2" queue
