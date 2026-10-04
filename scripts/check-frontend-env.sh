#!/usr/bin/env bash
# Read-only diagnostics: never install, change defaults, or kill a process.
set -euo pipefail
task_repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
task_errors=0
task_port="${1:-8000}"

if [[ $# -gt 1 || ! "$task_port" =~ ^[0-9]{1,5}$ ]]; then
  printf '用法：bash scripts/check-frontend-env.sh [端口，默认8000]\n' >&2
  exit 2
fi
task_port="$((10#$task_port))"
if (( task_port < 1024 || task_port > 65535 )); then
  printf '请使用1024–65535之间的非特权端口。\n' >&2
  exit 2
fi

task_expected_node="$(tr -d '\r\n' < "$task_repo_root/.nvmrc")"
if command -v node >/dev/null 2>&1; then
  task_actual_node="$(node --version)"
  printf 'Node：%s（期望 %s）\n' "$task_actual_node" "$task_expected_node"
  if [[ "$task_actual_node" != "$task_expected_node" ]]; then
    printf '  请先加载nvm，并在仓库根目录执行 nvm use。\n' >&2
    task_errors=$((task_errors + 1))
  fi
else
  printf '缺少 Node，请按环境说明安装。\n' >&2
  task_errors=$((task_errors + 1))
fi
if command -v npm >/dev/null 2>&1; then
  printf 'npm：%s\n' "$(npm --version)"
else
  printf '缺少 npm。\n' >&2
  task_errors=$((task_errors + 1))
fi

if command -v conda >/dev/null 2>&1; then
  printf 'Conda：%s\n' "$(conda --version)"
  if ! conda run -n fullstack-ai-tools python -c \
    'import sys; print("工具 Python：" + sys.version.split()[0]); sys.exit(0 if sys.version_info[:2] == (3, 12) else 1)'; then
    printf '  未找到正确的 fullstack-ai-tools 环境；本脚本不会自动创建它。\n' >&2
    task_errors=$((task_errors + 1))
  fi
else
  printf '缺少 Conda；请按 docs/00-setup-and-method.md 准备。\n' >&2
  task_errors=$((task_errors + 1))
fi

if command -v node >/dev/null 2>&1; then
  if ! node --input-type=module - "$task_port" <<'NODE'
import net from 'node:net';
const port = Number(process.argv[2]);
const server = net.createServer();
server.once('error', (error) => {
  console.error(`端口 ${port} 无法绑定：${error.code}（占用或当前权限限制）`);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`端口 ${port}：当前可绑定（启动时仍可能发生竞争）`);
  server.close();
});
NODE
  then
    task_errors=$((task_errors + 1))
  fi
fi
printf '真实浏览器：需在Windows中手动确认Edge/Chrome；不由本脚本推断。\n'
if (( task_errors > 0 )); then
  printf '环境检查未通过：%s项问题。\n' "$task_errors" >&2
  exit 1
fi
printf '环境检查通过；这不代表练习功能或浏览器验收已完成。\n'
