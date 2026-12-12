#!/usr/bin/env bash
# Exercise the real switch on a disposable filesystem. No network or system services.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
export PHOTO_BLOG_APP_DIR="$tmp/app" PATH="$tmp/bin:$PATH"
app=$PHOTO_BLOG_APP_DIR
mkdir -p "$tmp/bin" "$tmp/repo/deploy" "$app"/{server,public/_nuxt,data,.previous.old,.release-old}
cp "$root/deploy/update.sh" "$tmp/repo/deploy/"
cd "$tmp/repo"
printf 'old' > "$app/server/index.mjs"
printf '{}' > "$app/nitro.json"
printf 'secret' > "$app/.env"
printf 'keep' > "$app/data/journal.sqlite"
cat > "$tmp/bin/git" <<'EOF'
#!/usr/bin/env bash
case $1 in
  status) printf '%s' "${DIRTY:-}" ;;
  rev-parse) echo "${REV:-abc123456789}" ;;
  pull) exit "${PULL:-0}" ;;
esac
EOF
cat > "$tmp/bin/npm" <<'EOF'
#!/usr/bin/env bash
set -eu
if [[ $1 == run ]]; then
  [[ ${FAIL_BUILD:-0} == 0 ]] || exit 2
  mkdir -p .output/server .output/public/_nuxt
  printf '%s' "${REV:-abc123456789}" > .output/server/index.mjs
  printf '{}' > .output/nitro.json
fi
EOF
cat > "$tmp/bin/systemctl" <<'EOF'
#!/usr/bin/env bash
if [[ $1 == show ]]; then
  echo "${WORKING_DIR:-$PHOTO_BLOG_APP_DIR}"
  exit 0
fi
echo "$1" >> "$PHOTO_BLOG_APP_DIR/events"
if [[ $1 == stop && ${FAIL_STOP:-0} == 1 ]]; then exit 5; fi
if [[ $1 == start ]]; then
  test -s "$PHOTO_BLOG_APP_DIR/server/index.mjs" && test -d "$PHOTO_BLOG_APP_DIR/public/_nuxt" || exit 3
fi
EOF
cat > "$tmp/bin/curl" <<'EOF'
#!/usr/bin/env bash
[[ $(cat "$PHOTO_BLOG_APP_DIR/server/index.mjs") != "${REJECT:-}" ]] || exit 22
echo 200
EOF
for tool in flock node nice; do
  printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp/bin/$tool"
done
printf '#!/usr/bin/env bash\nshift 2\nexec "$@"\n' > "$tmp/bin/nice"
chmod +x "$tmp/bin/"*
update() { bash deploy/update.sh "$@"; }
reject() { if update "$@"; then echo "Expected failure" >&2; exit 1; fi; }
WORKING_DIR=/wrong reject
DIRTY=M reject
PULL=1 reject
FAIL_BUILD=1 reject
reject --rollback '../../data'
[[ ! -e "$app/events" ]]
FAIL_STOP=1 reject
[[ $(cat "$app/server/index.mjs") == old ]]
REJECT=abc123456789 reject
[[ $(cat "$app/server/index.mjs") == old && $(tail -2 "$app/events" | head -1) == start ]]
REV=bcd234567890 update
[[ $(cat "$app/server/index.mjs") == bcd234567890 ]]
first=$(cat "$app/.version")
[[ $first =~ ^[0-9]{8}T[0-9]{6}Z-bcd234567890$ ]]
REV=cde345678901 REJECT=cde345678901 reject
[[ $(cat "$app/server/index.mjs") == bcd234567890 ]]
REV=def456789012 update
[[ $(cat "$app/server/index.mjs") == def456789012 ]]
listing=$(update --list)
[[ $listing == *"$first"* && $listing == *-def456789012* ]]
update --rollback "$first"
[[ $(cat "$app/server/index.mjs") == bcd234567890 && $(cat "$app/.version") == "$first" ]]
[[ $(cat "$app/.env") == secret && $(cat "$app/data/journal.sqlite") == keep ]]
[[ -d "$app/.previous.old" && -d "$app/.release-old" && -s "$app/nitro.json" ]]
[[ -z $(find "$app" -name '.build.*' -o -type d -empty -name '*-legacy') ]]
echo 'Deployment checks passed.'
