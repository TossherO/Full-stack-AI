#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
data_local="$repo_root/.local/data"
source_root="$data_local/sources"
download_root="$data_local/downloads"
redis_prefix="$data_local/redis-7.2.14"
archive="$download_root/redis-7.2.14.tar.gz"
digest=21326da3f66c0aead4c8204c0ac52ff905337a77cadd169f75ac22835ea30025
jobs=${DATA_BUILD_JOBS:-4}
[[ "$jobs" =~ ^[1-8]$ ]] || { printf 'DATA_BUILD_JOBS 必须是1–8。\n' >&2; exit 2; }
[[ $(id -u) -ne 0 ]] || { printf '拒绝以root安装或运行本项目Redis。\n' >&2; exit 2; }
for tool in gcc make curl tar sha256sum realpath; do
  command -v "$tool" >/dev/null || { printf '缺少%s；不会自动安装系统软件。\n' "$tool" >&2; exit 1; }
done
for path in "$repo_root/.local" "$data_local" "$source_root" "$download_root" "$redis_prefix" "$redis_prefix/bin" "$redis_prefix/bin/redis-server" "$redis_prefix/bin/redis-cli" "$data_local/logs"; do
  [[ ! -L "$path" ]] || { printf '安装路径不能为符号链接。\n' >&2; exit 1; }
  if [[ -e "$path" && $(realpath -- "$path") != "$path" ]]; then
    printf '安装路径含符号链接，拒绝写入。\n' >&2; exit 1
  fi
done
umask 077
mkdir -p "$download_root" "$source_root" "$data_local/logs"
[[ ! -L "$archive" ]] || { printf '归档不能为符号链接。\n' >&2; exit 1; }
if [[ ! -f "$archive" ]]; then
  curl --silent --show-error --fail --location --retry 2 --connect-timeout 15 --max-time 180 \
    --output "$archive" https://download.redis.io/releases/redis-7.2.14.tar.gz
fi
[[ ! -L "$archive" ]] || { printf '归档不能为符号链接。\n' >&2; exit 1; }
printf '%s  %s\n' "$digest" "$archive" | sha256sum --check --status || {
  printf 'Redis归档SHA-256不符；不会解压或执行。\n' >&2; exit 1
}
printf '固定官方Redis 7.2.14归档SHA-256通过。\n'
[[ ! -L "$source_root/redis-7.2.14" ]] || { printf '源码目录不能为符号链接。\n' >&2; exit 1; }
if [[ ! -d "$source_root/redis-7.2.14" ]]; then
  tar --no-same-owner -xf "$archive" -C "$source_root"
fi
[[ -f "$source_root/redis-7.2.14/COPYING" ]] || { printf '缺少上游许可证。\n' >&2; exit 1; }
if [[ ! -x "$redis_prefix/bin/redis-server" ]]; then
  # 不依赖系统jemalloc开发库；关闭LTO降低教学机编译负担。
  make -C "$source_root/redis-7.2.14" -j"$jobs" MALLOC=libc REDIS_CFLAGS='' REDIS_LDFLAGS='' \
    >"$data_local/logs/redis-7.2.14.log" 2>&1 || {
      tail -n 35 "$data_local/logs/redis-7.2.14.log" >&2; exit 1
    }
  make -C "$source_root/redis-7.2.14" PREFIX="$redis_prefix" install \
    >>"$data_local/logs/redis-7.2.14.log" 2>&1
fi
redis_version=$("$redis_prefix/bin/redis-server" --version)
[[ "$redis_version" == *'v=7.2.14 '* ]] || {
  printf '拒绝复用未知Redis版本。\n' >&2; exit 1
}
printf 'Redis 7.2.14已安装于项目.local/data；未更改系统服务/Conda/PATH。\n'
printf '这里只验证编译和版本，不代表上游完整测试通过。\n'
