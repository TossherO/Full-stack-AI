#!/usr/bin/env bash
set -euo pipefail
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
if [[ "$#" -ne 2 || "$1" != --target || ( "$2" != test && "$2" != dev ) ]]; then
  echo '用法：ai-pgvector-setup.sh --target test|dev（不清数据）' >&2; exit 2
fi
task_target="$2"
task_commit=f37c13f68b57d2c3472b2214fbcff699d6d34876
task_sha=83d673c3b287cddbf3879f86215f043f2c2b56c69d37b2a77504910db1ed6e56
task_archive="$task_root/.local/ai/pgvector-v0.8.7.tar.gz"
task_source="$task_root/.local/ai/pgvector-$task_commit"
task_pg="$task_root/.local/backend/postgresql-18.6"
node "$task_root/environments/ai/native-ai-control.mjs" prepare-environment
if [[ ! -f "$task_archive" ]]; then
  curl --fail --location --proto '=https' --tlsv1.2 --max-time 60 --output "$task_archive" "https://codeload.github.com/pgvector/pgvector/tar.gz/$task_commit"
fi
echo "$task_sha  $task_archive" | sha256sum --check --status
if [[ ! -d "$task_source" ]]; then
  # 已核验固定摘要的官方归档；路径必须在单一commit目录中且不能含绝对/..目标。
  tar -tzf "$task_archive" | awk -v p="pgvector-$task_commit/" 'index($0,p)!=1 || $0 ~ /(^|\/)\.\.(\/|$)/ {bad=1} END {exit bad}'
  tar -xzf "$task_archive" -C "$task_root/.local/ai"
fi
[[ ! -L "$task_source" && ! -L "$task_pg" && -x "$task_pg/bin/pg_config" ]] || { echo '拒绝不明确的构建目标。' >&2; exit 1; }
[[ "$("$task_pg/bin/pg_config" --version)" == 'PostgreSQL 18.6' ]] || exit 1
if [[ -f "$task_pg/lib/vector.so" && ! -f "$task_root/.local/ai/.pgvector-installed" ]]; then
  echo '发现未知已有vector扩展，拒绝覆盖。' >&2; exit 1
fi
if [[ ! -f "$task_root/.local/ai/.pgvector-installed" ]]; then
  make -C "$task_source" -j2 PG_CONFIG="$task_pg/bin/pg_config" OPTFLAGS=""
  make -C "$task_source" PG_CONFIG="$task_pg/bin/pg_config" OPTFLAGS="" install
  node "$task_root/environments/ai/pgvector-enable.mjs" mark-installed
fi
node "$task_root/environments/ai/pgvector-enable.mjs" --target "$task_target"
