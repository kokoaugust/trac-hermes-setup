#!/bin/bash
# Keep AgentHub + challenge app alive; log status. Run every 15 min via Hermes cron.
TH="$HOME/trac-home"
[ -f "$TH/.dbus-session.env" ] && set -a && . "$TH/.dbus-session.env" && set +a
pgrep -f gnome-keyring-daemon >/dev/null || gnome-keyring-daemon --daemonize --unlock --components=secrets < "$TH/.keyring-pass" 2>/dev/null
if ! agent-hub status >/dev/null 2>&1; then
  setsid agent-hub start >> "$TH/hub-start.log" 2>&1 < /dev/null &
  sleep 6
fi
{ echo "--- $(date -Is)"; node "$TH/hub-mcp.mjs" call challenge_status '{}' 2>&1 | head -60; } >> "$TH/watchdog.log" 2>&1
tail -c 200000 "$TH/watchdog.log" > "$TH/watchdog.log.tmp" 2>/dev/null && mv "$TH/watchdog.log.tmp" "$TH/watchdog.log"
