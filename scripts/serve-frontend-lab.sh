#!/usr/bin/env bash
# Explicit allowlist: never publish the repository root or arbitrary paths.
set -euo pipefail
task_repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
task_lab="${1:-smoke}"
task_port="${2:-8000}"
if [[ $# -gt 2 || ! "$task_port" =~ ^[0-9]{1,5}$ ]]; then
  printf '用法：bash scripts/serve-frontend-lab.sh [smoke|html-starter|html-reference|js-starter|js-reference|examples|mdn-events] [端口]\n' >&2
  exit 2
fi
task_port="$((10#$task_port))"
if (( task_port < 1024 || task_port > 65535 )); then
  printf '端口必须在1024–65535之间。\n' >&2
  exit 2
fi
case "$task_lab" in
  smoke) task_relative='labs/frontend/00-environment-smoke' ;;
  html-starter) task_relative='labs/frontend/01-html-css/starter' ;;
  html-reference) task_relative='labs/frontend/01-html-css/solution' ;;
  js-starter) task_relative='labs/frontend/02-js-log-replayer/starter' ;;
  js-reference) task_relative='labs/frontend/02-js-log-replayer/solution' ;;
  examples) task_relative='labs/frontend/examples' ;;
  mdn-events) task_relative='resources/frontend/upstream-examples/mdn-events' ;;
  *) printf '未知入口：%s。不能传入目录路径。\n' "$task_lab" >&2; exit 2 ;;
esac
if ! command -v conda >/dev/null 2>&1; then
  printf '缺少Conda，请先阅读 docs/00-setup-and-method.md。\n' >&2
  exit 1
fi
if [[ ! -d "$task_repo_root/$task_relative" ]]; then
  printf '入口尚不存在：%s\n' "$task_relative" >&2
  exit 1
fi
task_serve_root="$(realpath -- "$task_repo_root/$task_relative")"
if [[ "$task_serve_root" != "$task_repo_root/$task_relative" || -L "$task_repo_root/$task_relative" ]]; then
  printf '拒绝发布符号链接入口或带符号链接祖先的目录。\n' >&2
  exit 1
fi
if [[ -n "$(find "$task_serve_root" -type l -print -quit)" ]]; then
  printf '入口内有符号链接；为避免越界泄露，请先检查并移除该链接。\n' >&2
  exit 1
fi
if [[ ! -f "$task_serve_root/index.html" ]]; then
  printf '缺少 index.html，拒绝启动目录列表服务。\n' >&2
  exit 1
fi
printf '启动入口：%s\n地址：http://localhost:%s\n仅绑定127.0.0.1；按Ctrl+C停止。\n' "$task_lab" "$task_port"
exec conda run --no-capture-output -n fullstack-ai-tools \
  python -m http.server "$task_port" --bind 127.0.0.1 --directory "$task_serve_root"
