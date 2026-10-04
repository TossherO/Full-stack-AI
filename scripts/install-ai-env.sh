#!/usr/bin/env bash
set -euo pipefail
task_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
task_ai_prefix="$task_root/.local/ai/conda"
task_ai_cache="$task_root/.local/ai/conda-pkgs"
command -v conda >/dev/null || { echo '需要已有Conda；不自动安装到base。' >&2; exit 1; }
command -v uv >/dev/null || { echo '需要uv；不执行未知远程安装脚本。' >&2; exit 1; }
node "$task_root/environments/ai/native-ai-control.mjs" prepare-environment
if [[ ! -x "$task_ai_prefix/bin/python" ]]; then
  # 优先精确native快照，避免每次全量repodata解算；不修改快照的原环境。
  task_native_lock="$task_root/environments/ai/conda-linux-64.explicit.txt"
  if [[ ! -f "$task_native_lock" ]]; then
    task_native_lock="$task_root/environments/frontend-tools/explicit-linux-64.txt"
  fi
  if [[ -f "$task_native_lock" ]]; then
    conda create --prefix "$task_ai_prefix" --file "$task_native_lock" --no-default-packages -y
  else
    CONDA_PKGS_DIRS="$task_ai_cache" conda create --prefix "$task_ai_prefix" --override-channels -c conda-forge --no-default-packages python=3.12.14 pip -y
  fi
fi
"$task_ai_prefix/bin/python" -c 'import sys; assert sys.version_info[:2] == (3,12)'
if [[ ! -f "$task_root/environments/ai/requirements.lock" ]]; then
  uv pip compile --quiet --python "$task_ai_prefix/bin/python" --no-python-downloads --no-managed-python --generate-hashes \
    "$task_root/environments/ai/requirements.in" --output-file "$task_root/environments/ai/requirements.lock"
fi
# 不用sync删除Conda拥有的原生底座/seed工具。新prefix按hash安装，check脚本验证实际版本。
uv pip install --python "$task_ai_prefix/bin/python" --no-python-downloads --no-managed-python --require-hashes \
  --requirements "$task_root/environments/ai/requirements.lock"
conda list --prefix "$task_ai_prefix" --explicit > "$task_root/environments/ai/conda-linux-64.explicit.txt"
node "$task_root/environments/ai/native-ai-control.mjs" mark-environment
echo '独立AI Conda环境已安装；真实模型仍关闭。'
