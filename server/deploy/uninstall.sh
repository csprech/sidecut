#!/bin/sh
# Takes the game off this server again: only what install.sh put there. Other sites, Caddy itself and everything else stay as they are.
#   sudo sh /opt/sidecut/uninstall.sh
set -eu
BASE=/opt/sidecut; C=/etc/caddy/Caddyfile; LINE='import /etc/caddy/sidecut.caddy'
say() { printf '%s\n' "$*"; }; die() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "run it with sudo"
[ -d "$BASE" ] || [ -f /etc/systemd/system/sidecut.service ] || [ -f /etc/caddy/sidecut.caddy ] || { say "The game is not on this server. Nothing was changed."; exit 0; }
PORT=$(sed -n 's/^PORT=\([0-9]*\).*/\1/p' /etc/sidecut.env 2>/dev/null | tail -n1 || true); PORT=${PORT:-8080}; ADDED=$(cat "$BASE/added" 2>/dev/null || true)

# ---- the web address first: if Caddy does not like the file without the line, everything is as it was
if [ -f "$C" ] && grep -qxF "$LINE" "$C"; then
  T=$(mktemp); trap 'rm -f "$T"' EXIT; cat "$C" > "$T"; REST=$(grep -vxF "$LINE" "$T" || true)
  if [ -n "$(printf '%s' "$REST" | tr -d ' \t\r\n')" ]; then printf '%s\n' "$REST" > "$C"; elif [ -f "$C.before-sidecut" ]; then cat "$C.before-sidecut" > "$C"; else : > "$C"; fi # only the game was in it: the page Caddy came with is put back
  if ! caddy adapt --config "$C" --adapter caddyfile >/dev/null 2>&1 || { systemctl is-active --quiet caddy && ! systemctl reload caddy; }; then cat "$T" > "$C"; die "Caddy does not accept $C without the game's line. Nothing was changed. What Caddy says: caddy adapt --config $C"; fi
fi
rm -f /etc/caddy/sidecut.caddy "$C.before-sidecut"

# ---- the service, its files and its user
systemctl disable --now --quiet sidecut 2>/dev/null || true
rm -f /etc/systemd/system/sidecut.service /etc/sidecut.env; systemctl daemon-reload; rm -rf "$BASE"
if id sidecut >/dev/null 2>&1; then userdel sidecut 2>/dev/null || say "The user 'sidecut' could not be removed: sudo userdel sidecut"; fi
say "Done. The game is gone from this server."
if [ -f "$C" ] && grep -qF ":$PORT" "$C"; then say "There is still a line with port $PORT in $C. If it was for the game, take it out by hand, then: sudo systemctl reload caddy"; fi
case " $ADDED " in *" caddy "*) say "Caddy was installed together with the game and is still there, in case you use it for something else. If not: sudo apt-get remove caddy" ;; esac
