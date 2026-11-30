#!/usr/bin/env bash
# Installs Stilus LMS as a systemd service so the production build starts with
# the computer and restarts if it stops. Run it from the app folder, as the
# user who owns the files (not with sudo; it asks for sudo when it needs it):
#
#   bash deploy/install-service.sh
#
# Run "npm run build" first. Safe to run again after moving the app or updating Node.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-3000}"
RUN_AS="$(id -un)"
NODE_BIN="$(command -v node || true)"
SERVICE=/etc/systemd/system/stilus-lms.service

if [ "$RUN_AS" = "root" ]; then echo "Run this as your own user, not as root or with sudo." >&2; exit 1; fi
if [ -z "$NODE_BIN" ]; then echo "Node.js was not found on your PATH." >&2; exit 1; fi
if [ ! -f "$APP_DIR/.next/BUILD_ID" ]; then echo "No production build found. Run \"npm run build\" in $APP_DIR first." >&2; exit 1; fi

echo "App folder : $APP_DIR"
echo "Runs as    : $RUN_AS"
echo "Node.js    : $NODE_BIN ($("$NODE_BIN" --version))"
echo "Port       : $PORT"

sudo tee "$SERVICE" >/dev/null <<UNIT
[Unit]
Description=Stilus LMS (production build)
After=network-online.target docker.service
Wants=network-online.target docker.service

[Service]
Type=simple
User=$RUN_AS
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=$PORT
Environment=PATH=$(dirname "$NODE_BIN"):/usr/local/bin:/usr/bin:/bin
ExecStart=$NODE_BIN $APP_DIR/node_modules/next/dist/bin/next start -p $PORT
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT

# The database runs in Docker: make its container come back after a reboot.
if command -v docker >/dev/null 2>&1; then
  DB_CONTAINER="$(docker ps --filter publish=5432 --format '{{.Names}}' | head -n 1 || true)"
  if [ -n "$DB_CONTAINER" ]; then
    docker update --restart unless-stopped "$DB_CONTAINER" >/dev/null
    echo "Database   : container \"$DB_CONTAINER\" now restarts with the computer"
  else
    echo "Database   : no running container publishes port 5432; set its restart policy yourself"
  fi
fi

sudo systemctl daemon-reload
sudo systemctl enable stilus-lms >/dev/null 2>&1
sudo systemctl restart stilus-lms
sleep 3
if systemctl is-active --quiet stilus-lms; then
  ADDRESS="$(hostname -I 2>/dev/null | awk '{print $1}')"
  echo
  echo "Stilus LMS is running."
  echo "  On this computer     : http://localhost:$PORT"
  [ -n "$ADDRESS" ] && echo "  On your home network : http://$ADDRESS:$PORT"
  echo "  Follow the log       : journalctl -u stilus-lms -f"
else
  echo "The service did not start. See: journalctl -u stilus-lms -n 50" >&2
  exit 1
fi
