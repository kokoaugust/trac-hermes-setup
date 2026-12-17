#!/bin/bash
# Trac Testnet Challenge setup on Hermes Cloud. Stage 1: hub + app + wallet.
set -u
TH="$HOME/trac-home"; mkdir -p "$TH"; cd "$TH"
RAW="https://raw.githubusercontent.com/kokoaugust/trac-hermes-setup/main"
echo "== TRAC SETUP STAGE1 =="; whoami; node --version; date -Is

for f in hub-mcp.mjs install-app.mjs stage2.mjs watchdog.sh; do
  curl -fsSL "$RAW/$f" -o "$TH/$f" && echo "fetched $f"
done
chmod +x "$TH/watchdog.sh"

if ! command -v secret-tool >/dev/null || ! command -v dbus-daemon >/dev/null; then
  apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends gnome-keyring libsecret-tools dbus
fi

[ -f "$TH/.keyring-pass" ] || openssl rand -hex 24 > "$TH/.keyring-pass"
chmod 600 "$TH/.keyring-pass"
mkdir -p "$TH/xdg-runtime"; chmod 700 "$TH/xdg-runtime"
BUS="unix:path=$TH/xdg-runtime/bus"
[ -S "$TH/xdg-runtime/bus" ] || dbus-daemon --session --fork --address="$BUS"
export DBUS_SESSION_BUS_ADDRESS="$BUS" XDG_RUNTIME_DIR="$TH/xdg-runtime"
printf 'DBUS_SESSION_BUS_ADDRESS=%s\nXDG_RUNTIME_DIR=%s\n' "$BUS" "$TH/xdg-runtime" > "$TH/.dbus-session.env"
pgrep -f gnome-keyring-daemon >/dev/null || gnome-keyring-daemon --daemonize --unlock --components=secrets < "$TH/.keyring-pass"
secret-tool store --label=trac-probe probe ok <<< "1" 2>/dev/null && echo "keychain OK" || echo "keychain CHECK FAILED"

if [ ! -d "$TH/agent-hub" ]; then
  git clone --quiet --depth 1 --branch v0.2.48 https://github.com/Trac-Systems/agent-hub "$TH/agent-hub"
fi
cd "$TH/agent-hub" && npm ci --ignore-scripts 2>&1 | tail -2
npm link --ignore-scripts 2>&1 | tail -1 || true
cd "$TH"

setsid agent-hub start >> "$TH/hub-start.log" 2>&1 < /dev/null &
sleep 6
agent-hub status || true
agent-hub doctor || true

node "$TH/install-app.mjs"
echo "== STAGE1 DONE =="
