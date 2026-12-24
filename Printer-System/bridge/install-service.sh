#!/bin/sh
# Keeps the bridge running in the background, also after the notebook restarts.
# Run as the normal user, not with sudo. Safe to run again.
#
#   sh bridge/install-service.sh
#
# See what it is doing:  journalctl --user -u restaurante-bridge -f
# Stop it for good:      systemctl --user disable --now restaurante-bridge
set -eu
[ "$(id -u)" -ne 0 ] || { echo "Run without sudo." >&2; exit 1; }
here=$(cd "$(dirname "$0")" && pwd)
settings=$HOME/.config/restaurante/bridge.env
[ -f "$settings" ] || { echo "Missing $settings. Its contents are explained in bridge.py." >&2; exit 1; }

units=$HOME/.config/systemd/user
mkdir -p "$units"
cat > "$units/restaurante-bridge.service" <<UNIT
[Unit]
Description=Prints the pedidos sent from the website

[Service]
ExecStart=/usr/bin/python3 -B "$here/bridge.py"
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable restaurante-bridge
systemctl --user restart restaurante-bridge
# Without this it only runs while the user is signed in to the notebook.
loginctl enable-linger || echo "Note: it will only print while you are signed in to this notebook."
sleep 3
systemctl --user --no-pager --lines=5 status restaurante-bridge
