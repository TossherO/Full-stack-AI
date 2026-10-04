#!/usr/bin/env bash
set -euo pipefail
repo_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
backend_local="$repo_root/.local/backend"
source_root="$backend_local/sources"
build_root="$backend_local/build"
download_root="$backend_local/downloads"
tools_prefix="$backend_local/tools"
pg_prefix="$backend_local/postgresql-18.6"
jobs=${BACKEND_BUILD_JOBS:-4}
[[ "$jobs" =~ ^[1-8]$ ]] || { printf 'BACKEND_BUILD_JOBS 必须是 1–8。\n' >&2; exit 2; }
[[ $(id -u) -ne 0 ]] || { printf '拒绝以 root 编译或运行本项目数据库。\n' >&2; exit 2; }
for tool in gcc make perl curl tar sha256sum realpath xz bzip2; do
  command -v "$tool" >/dev/null || { printf '缺少构建工具：%s；不会自动安装系统软件。\n' "$tool" >&2; exit 1; }
done
for path in "$repo_root/.local" "$backend_local" "$source_root" "$build_root" "$download_root" "$tools_prefix" "$pg_prefix" "$backend_local/logs"; do
  if [[ -e "$path" && $(realpath -- "$path") != "$path" ]]; then
    printf '安装路径含符号链接，拒绝写入：%s\n' "$path" >&2
    exit 1
  fi
done
umask 077
mkdir -p "$download_root" "$source_root" "$build_root" "$tools_prefix" "$backend_local/logs"
export PATH="$tools_prefix/bin:$PATH"
fetch_checked() {
  local archive=$1 expected=$2 url=$3
  if [[ ! -f "$download_root/$archive" ]]; then
    printf '下载固定官方归档：%s\n' "$archive"
    curl --silent --show-error --fail --location --retry 2 --connect-timeout 15 --max-time 180 \
      --output "$download_root/$archive" "$url"
  fi
  printf '%s  %s\n' "$expected" "$download_root/$archive" | sha256sum --check --status ||
    { printf 'SHA-256 不匹配：%s；停止，不会执行该归档。\n' "$archive" >&2; exit 1; }
  printf 'SHA-256 通过：%s\n' "$archive"
}
fetch_checked m4-1.4.20.tar.xz e236ea3a1ccf5f6c270b1c4bb60726f371fa49459a8eaaebc90b216b328daf2b \
  https://ftp.gnu.org/gnu/m4/m4-1.4.20.tar.xz
fetch_checked bison-3.8.2.tar.xz 9bba0214ccf7f1079c5d59210045227bcf619519840ebfa80cd3849cff5a5bf2 \
  https://ftp.gnu.org/gnu/bison/bison-3.8.2.tar.xz
fetch_checked flex-2.6.4.tar.gz e87aae032bf07c26f85ac0ed3250998c37621d95f8bd748b31f15b33c45ee995 \
  https://github.com/westes/flex/releases/download/v2.6.4/flex-2.6.4.tar.gz
fetch_checked postgresql-18.6.tar.bz2 555610c24d53e4316da5b7d3fc25c279d96856d5e0e23ee308c328c5fa881d9f \
  https://ftp.postgresql.org/pub/source/v18.6/postgresql-18.6.tar.bz2
unpack() {
  local name=$1 archive=$2
  if [[ ! -d "$source_root/$name" ]]; then
    tar --no-same-owner -xf "$download_root/$archive" -C "$source_root"
  fi
  [[ -f "$source_root/$name/configure" ]] || { printf '归档缺少 configure：%s\n' "$name" >&2; exit 1; }
}
build_tool() {
  local name=$1 binary=$2 expected_version=$3 actual_version
  shift 3
  if [[ ! -x "$tools_prefix/bin/$binary" ]]; then
    mkdir -p "$build_root/$name"
    printf '本地编译 %s；日志：.local/backend/logs/%s.log\n' "$name" "$name"
    (
      cd "$build_root/$name"
      "$source_root/$name/configure" --prefix="$tools_prefix" --disable-nls "$@"
      make -j"$jobs"
      make install
    ) >"$backend_local/logs/$name.log" 2>&1 || {
      tail -n 35 "$backend_local/logs/$name.log" >&2
      exit 1
    }
  fi
  actual_version=$("$tools_prefix/bin/$binary" --version | head -n 1)
  [[ "$actual_version" == "$expected_version" ]] || {
    printf '本地 %s 版本不匹配，拒绝复用未知工具。\n' "$binary" >&2
    exit 1
  }
  printf '%s\n' "$actual_version"
}
unpack m4-1.4.20 m4-1.4.20.tar.xz
build_tool m4-1.4.20 m4 'm4 (GNU M4) 1.4.20'
unpack bison-3.8.2 bison-3.8.2.tar.xz
build_tool bison-3.8.2 bison 'bison (GNU Bison) 3.8.2'
unpack flex-2.6.4 flex-2.6.4.tar.gz
build_tool flex-2.6.4 flex 'flex 2.6.4' --disable-shared --disable-bootstrap
unpack postgresql-18.6 postgresql-18.6.tar.bz2
if [[ ! -x "$pg_prefix/bin/postgres" ]]; then
  mkdir -p "$build_root/postgresql-18.6"
  printf '本地编译 PostgreSQL 18.6；日志：.local/backend/logs/postgresql-18.6.log\n'
  (
    cd "$build_root/postgresql-18.6"
    "$source_root/postgresql-18.6/configure" --prefix="$pg_prefix" --without-readline --without-zlib --without-icu
    make -j"$jobs"
    make install
  ) >"$backend_local/logs/postgresql-18.6.log" 2>&1 || {
    tail -n 40 "$backend_local/logs/postgresql-18.6.log" >&2
    exit 1
  }
fi
[[ $("$pg_prefix/bin/postgres" --version) == 'postgres (PostgreSQL) 18.6' ]] || {
  printf '本地 PostgreSQL 版本不匹配，拒绝复用未知二进制。\n' >&2
  exit 1
}
"$pg_prefix/bin/postgres" --version
printf '安装仅位于 %s；没有更改系统服务或全局 PATH。\n' "$pg_prefix"
