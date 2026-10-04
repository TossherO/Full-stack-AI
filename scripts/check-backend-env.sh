#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
printf '当前 Node/npm：\n'
node --version
npm --version
[[ $(node --version) == v24.21.0 ]] || { printf '本项目要求 Node 24.21.0。\n' >&2; exit 1; }
[[ $(npm --version) == 11.19.0 ]] || { printf '本项目要求 npm 11.19.0。\n' >&2; exit 1; }
pg_prefix="$repo_root/.local/backend/postgresql-18.6"
[[ -x "$pg_prefix/bin/postgres" ]] || { printf '尚无本项目原生 PostgreSQL；运行 install-backend-postgres.sh。\n' >&2; exit 1; }
"$pg_prefix/bin/postgres" --version
[[ $("$pg_prefix/bin/postgres" --version) == 'postgres (PostgreSQL) 18.6' ]] || { printf '本项目要求原生 PostgreSQL 18.6。\n' >&2; exit 1; }
for target in dev test; do
  printf '检查独立 %s cluster（不安装、不启动、不清理）：\n' "$target"
  node "$repo_root/environments/backend/native-control.mjs" status "$target"
done
