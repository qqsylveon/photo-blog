#!/usr/bin/env bash
# Run from any directory on the ECS host. Only the three Nitro artifacts move.
set -Eeuo pipefail
umask 022
app=${PHOTO_BLOG_APP_DIR:-/opt/photo-blog}
service=photo-blog.service
versions="$app/versions"
files=(server public nitro.json .version)
id_pattern='^[0-9]{8}T[0-9]{6}Z-([0-9a-f]{12}|legacy)$'
stage='' backup='' switching=0 temporary=0
fail() { printf '停止更新：%s\n' "$*" >&2; exit 1; }
valid_build() {
  [[ -s "$1/server/index.mjs" && -d "$1/public/_nuxt" && -s "$1/nitro.json" ]]
}
check_service() {
  local status
  status=$(curl -fsS --noproxy '*' --connect-timeout 2 --max-time 6 --retry 10 \
    --retry-delay 1 --retry-connrefused --retry-max-time 35 -o /dev/null \
    -w '%{http_code}' http://127.0.0.1:3000/gallery) || return 1
  [[ $status == 200 ]] && systemctl is-active --quiet "$service"
}

finish() {
  local rc=$? f
  trap - EXIT INT TERM HUP
  if (( switching )); then
    echo '切换未通过，正在恢复原版本。' >&2
    systemctl stop "$service" || fail "请检查服务，保留现场 $backup 和 $stage"
    # A missing staged entry is one already installed. Restore even a partial switch.
    for f in "${files[@]}"; do
      if [[ ! -e "$stage/$f" && -e "$app/$f" ]]; then
        mv -T -- "$app/$f" "$stage/$f" || fail "请手动检查 $backup 和 $stage"
      fi
      if [[ -e "$backup/$f" ]]; then
        mv -T -- "$backup/$f" "$app/$f" || fail "请手动检查 $backup 和 $stage"
      fi
    done
    rmdir -- "$backup"
    systemctl start "$service" && check_service || fail '原文件已恢复，请检查 systemctl status photo-blog'
    echo '原版本已恢复，健康检查通过。' >&2
  fi
  if (( temporary )) && [[ $stage == "$app"/.build.???????? && -d $stage ]]; then
    rm -rf -- "$stage"
  fi
  exit "$rc"
}

main() {
  cd "$(dirname "${BASH_SOURCE[0]}")/.."
  [[ "$app" == /* && "$app" != / && -f "$app/.env" ]] || fail "请检查运行目录及 $app/.env"
  valid_build "$app" || fail '未找到完整的运行版本，请先按部署文档完成首次安装'
  [[ ! -L "$versions" ]] || fail 'versions 不能是软链接'
  (umask 077; mkdir -p "$versions")
  exec 9>"$app/.update.lock"
  flock -n 9 || fail '已有更新正在执行'
  local f old next changes revision
  for f in "${files[@]}"; do [[ ! -L "$app/$f" ]] || fail "$f 不能是软链接"; done
  if [[ -f "$app/.version" ]]; then
    old=$(cat "$app/.version")
  else
    old="$(date -u -r "$app/server/index.mjs" +%Y%m%dT%H%M%SZ)-legacy"
  fi
  [[ $old =~ $id_pattern ]] || fail '当前版本号无效'
  if [[ $# == 1 && $1 == --list ]]; then
    echo "运行中  $old"
    for f in "$versions"/*; do
      if [[ ${f##*/} =~ $id_pattern ]] && valid_build "$f"; then echo "可回退  ${f##*/}"; fi
    done
    return
  fi
  local running_dir
  running_dir=$(systemctl show "$service" --property=WorkingDirectory --value)
  [[ "$app" -ef "$running_dir" ]] || fail "systemd 的工作目录与 $app 不一致"
  backup="$versions/$old"
  [[ ! -e "$backup" ]] || fail "已有同名归档，请检查 $backup"
  if [[ $# == 2 && $1 == --rollback ]]; then
    next=$2
    [[ $next =~ $id_pattern ]] || fail '版本号格式错误'
    stage="$versions/$next"
    [[ -d "$stage" && ! -L "$stage" ]] && valid_build "$stage" || fail '指定版本不存在或不完整'
    for f in "${files[@]}"; do [[ ! -L "$stage/$f" ]] || fail "归档 $f 不能是软链接"; done
  elif (( $# == 0 )); then
    node -e 'const [m,n]=process.versions.node.split(".").map(Number);process.exit(m>22||m===22&&n>=13?0:1)' || fail '需要 Node.js 22.13 或更高版本'
    if [[ -r /proc/meminfo ]] && awk '/^MemTotal:/ {m=$2} /^SwapTotal:/ {s=$2} END {exit !(m>0 && m<2097152 && !s)}' /proc/meminfo; then
      fail '内存不足 2 GiB 且未启用 swap，请先准备交换空间'
    fi
    changes=$(git status --porcelain)
    [[ -z $changes ]] || fail '源码目录有未提交的更改，请先检查 git status'
    git pull --ff-only
    revision=$(git rev-parse HEAD)
    [[ $revision == "$(git rev-parse '@{upstream}')" ]] || fail '当前提交与上游不一致'
    next="$(date -u +%Y%m%dT%H%M%SZ)-${revision:0:12}"
    [[ $next =~ $id_pattern && $next != "$old" && ! -e "$versions/$next" ]] || fail '版本号无效或重复'
    echo "构建 $next，当前服务继续运行。"
    npm ci --include=dev
    nice -n 10 npm run build
    valid_build .output || fail '构建产物不完整'
    stage=$(mktemp -d "$app/.build.XXXXXXXX")
    temporary=1
    cp -a .output/{server,public,nitro.json} "$stage/"
    chmod -R a+rX "$stage"/{server,public,nitro.json}
  else
    fail '用法：bash deploy/update.sh [--list | --rollback 版本号]'
  fi
  printf '%s\n' "$next" > "$stage/.version"
  (umask 077; mkdir "$backup")
  switching=1
  if ! systemctl stop "$service"; then
    switching=0
    rmdir -- "$backup"
    systemctl is-active --quiet "$service" || systemctl start "$service"
    fail '无法正常停止服务，未切换程序文件'
  fi
  for f in "${files[@]}"; do
    if [[ -e "$app/$f" ]]; then mv -T -- "$app/$f" "$backup/$f"; fi
  done
  for f in "${files[@]}"; do mv -T -- "$stage/$f" "$app/$f"; done
  systemctl start "$service"
  check_service || fail '新版本健康检查失败'
  switching=0
  rmdir -- "$stage"
  echo "已上线 $next，原版本归档于 $backup"
}

# Parse the entire script before git pull can update this file.
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
main "$@"
