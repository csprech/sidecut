#!/bin/sh
# Puts the game on this server without Docker, or brings it up to date. Safe to run again and again: what is there stays, a version that does not start is taken back.
#   sudo sh server/deploy/install.sh ride.example.com
set -eu; umask 022
DOMAIN="${1:-${DOMAIN:-}}"; NODE_MAJOR=22; BASE=/opt/sidecut
say() { printf '%s\n' "$*"; }; die() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "run it with sudo"
printf '%s' "$DOMAIN" | grep -Eq '^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$' || die "give the address of the game, for example: sudo sh install.sh ride.example.com"; DOMAIN=$(printf '%s' "$DOMAIN" | tr 'A-Z' 'a-z')
HERE=$(cd "$(dirname "$0")/../.." && pwd); [ -f "$HERE/index.html" ] && [ -f "$HERE/server/server.mjs" ] || die "the game's files are not beside this script"
command -v apt-get >/dev/null && command -v systemctl >/dev/null || die "this script is for Ubuntu or Debian"

# ---- somebody else on the web ports: change nothing
THERE=""; if command -v ss >/dev/null; then ON=$(ss -ltnpH '( sport = :80 or sport = :443 )' 2>/dev/null || true); [ -z "$ON" ] || THERE=1; OTHER=$(printf '%s\n' "$ON" | grep -v '"caddy"' | grep -o 'users:((\"[^\"]*' | head -n1 | cut -d'"' -f2 || true); [ -z "$OTHER" ] || die "$OTHER already uses the web ports here. See 'Another web server is already there' in server/README.md"; fi
if [ -n "$THERE" ] && ! { command -v caddy && systemctl is-active --quiet caddy; } >/dev/null; then die "Caddy runs here, but not as a service of this server (perhaps in Docker). See 'Another web server is already there' in server/README.md"; fi
if [ -n "$THERE" ] && ! ps -eo args= 2>/dev/null | grep '[c]addy' | grep -qF /etc/caddy/Caddyfile; then die "Caddy runs here, but not from /etc/caddy/Caddyfile, so this script cannot add the game to it. See 'Another web server is already there' in server/README.md"; fi

# ---- programs
export DEBIAN_FRONTEND=noninteractive; NEED=""; for p in curl xz-utils ca-certificates caddy; do [ "$p" = caddy ] && command -v caddy >/dev/null && continue; dpkg -s "$p" >/dev/null 2>&1 || NEED="$NEED $p"; done
if [ -n "$NEED" ]; then say "Installing$NEED"; apt-get update -qq; apt-get install -y -qq $NEED >/dev/null || die "could not install$NEED. Ubuntu 24.04 or newer has all of them"; fi
mkdir -p "$BASE/releases"; [ -z "$NEED" ] || printf '%s\n' "$NEED" >> "$BASE/added"; cp "$HERE/server/deploy/uninstall.sh" "$BASE/uninstall.sh"
if ! "$BASE/node/bin/node" -e "process.exit(+process.versions.node.split('.')[0] >= $NODE_MAJOR ? 0 : 1)" 2>/dev/null; then
  case "$(uname -m)" in x86_64) A=x64 ;; aarch64) A=arm64 ;; *) die "no Node.js for $(uname -m)" ;; esac
  T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; U="https://nodejs.org/dist/latest-v$NODE_MAJOR.x"; curl -fsSL --retry 3 "$U/SHASUMS256.txt" -o "$T/sums"; F=$(grep -o "node-v[0-9.]*-linux-$A.tar.xz" "$T/sums" | head -n1); [ -n "$F" ] || die "Node.js not found"
  say "Fetching $F"; curl -fsSL --retry 3 "$U/$F" -o "$T/$F"; (cd "$T" && grep " $F\$" sums | sha256sum -c - >/dev/null) || die "Node.js arrived damaged"; mkdir "$T/n"; tar -xJf "$T/$F" -C "$T/n" --strip-components=1; rm -rf "$BASE/node.old"; [ ! -d "$BASE/node" ] || mv "$BASE/node" "$BASE/node.old"; mv "$T/n" "$BASE/node"; chmod 755 "$BASE/node"; rm -rf "$BASE/node.old"
fi
id sidecut >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --no-create-home --shell /usr/sbin/nologin sidecut

# ---- the new version, beside the old one
NEW=$(mktemp -d "$BASE/releases/$(date -u +%Y%m%d-%H%M%S)-XXXXXX")
for d in index.html src assets vendor; do cp -R "$HERE/$d" "$NEW/"; done
mkdir "$NEW/server"; cp "$HERE"/server/*.mjs "$HERE/server/package.json" "$HERE/server/package-lock.json" "$NEW/server/"
(cd "$NEW/server" && PATH="$BASE/node/bin:$PATH" npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent) || { rm -rf "$NEW"; die "npm could not fetch the one library the server needs"; }
chown -R root:root "$NEW"; chmod -R u=rwX,go=rX "$NEW"
OLD=$(readlink -f "$BASE/current" 2>/dev/null || true); ln -sfn "$NEW" "$BASE/next"; mv -Tf "$BASE/next" "$BASE/current"

# ---- service and web address
if [ ! -f /etc/sidecut.env ]; then P=8080; while ss -ltnH "( sport = :$P )" 2>/dev/null | grep -q . && [ $P -lt 8180 ]; do P=$((P + 1)); done # the first number nobody else on this server uses
  printf '# Settings of the game server, one NAME=value a line. The list is in server/README.md. Afterwards: sudo systemctl restart sidecut\nPORT=%s\n#MAX_RIDERS_PER_ROOM=8\n' $P > /etc/sidecut.env; fi
cp "$HERE/server/deploy/sidecut.service" /etc/systemd/system/sidecut.service; systemctl daemon-reload; systemctl enable --quiet sidecut; systemctl restart sidecut
PORT=$(sed -n 's/^PORT=\([0-9]*\).*/\1/p' /etc/sidecut.env | tail -n1); PORT=${PORT:-8080}
up() { i=0; while [ $i -lt 30 ]; do curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && return 0; i=$((i + 1)); sleep 1; done; return 1; }
if ! up; then journalctl -u sidecut -n 20 --no-pager >&2 || true; if [ -n "$OLD" ] && [ -d "$OLD" ] && [ "$OLD" != "$NEW" ]; then ln -sfn "$OLD" "$BASE/next"; mv -Tf "$BASE/next" "$BASE/current"; systemctl restart sidecut; rm -rf "$NEW"; die "the new version did not start, the old one runs again"; fi; die "the server did not start, see above"; fi
sed -e "s/{\$DOMAIN}/$DOMAIN/" -e "s/{\$UPSTREAM:127.0.0.1:8080}/127.0.0.1:$PORT/" "$HERE/server/Caddyfile" > /etc/caddy/sidecut.caddy; C=/etc/caddy/Caddyfile; KEPT=""
# other sites Caddy serves here stay as they are: one line is added at the end, and taken away again if Caddy does not like the result
has() { J=$(caddy adapt --config "$C" --adapter caddyfile 2>/dev/null) || return 1; printf '%s' "$J" | grep -qF "\"$DOMAIN\"" && printf '%s' "$J" | grep -qF "\"127.0.0.1:$PORT\""; }
if [ ! -f "$C" ] || grep -q 'The Caddyfile is an easy way to configure' "$C"; then [ ! -f "$C" ] || cp -p "$C" "$C.before-sidecut"; printf 'import /etc/caddy/sidecut.caddy\n' > "$C"; elif ! grep -q 'sidecut.caddy' "$C" && ! has; then cp -p "$C" "$C.before-sidecut"; KEPT=1; printf '\nimport /etc/caddy/sidecut.caddy\n' >> "$C"; fi
systemctl enable --quiet caddy
if ! has || ! systemctl reload-or-restart caddy; then [ -z "$KEPT" ] || { cat "$C.before-sidecut" > "$C"; systemctl reload-or-restart caddy || true; }; die "Caddy does not accept the game's address beside what is in $C. The game itself runs on port $PORT, and your other sites are as they were. What Caddy says: caddy adapt --config $C"; fi
if [ -z "$THERE" ] && command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null; fi

# ---- the last three versions are kept
ls -1d "$BASE"/releases/* | sort -r | tail -n +4 | while read -r d; do [ "$d" = "$NEW" ] || rm -rf "$d"; done
if curl -fsS --max-time 40 --retry 5 --retry-delay 3 --retry-all-errors "https://$DOMAIN/health" >/dev/null 2>&1; then say "Done. The game is at https://$DOMAIN"; else say "The game runs, but https://$DOMAIN does not answer yet. Does the address point to this server, and are ports 80 and 443 open at your provider? Then wait a minute and try it. What Caddy says: journalctl -u caddy -n 30"; fi
