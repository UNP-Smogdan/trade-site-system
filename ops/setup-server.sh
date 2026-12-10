#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu 22.04/24.04 server (AWS Lightsail or EC2).
#   curl -fsSL https://raw.githubusercontent.com/UNP-Smogdan/trade-site-system/main/ops/setup-server.sh -o setup.sh
#   sudo ACME_EMAIL=you@youragency.com bash setup.sh
# Optional env: PREVIEW_DOMAIN=sites.youragency.com  REPO=https://github.com/you/your-fork  BRANCH=main
set -euo pipefail

REPO="${REPO:-https://github.com/UNP-Smogdan/trade-site-system}"
BRANCH="${BRANCH:-main}"
APP=/opt/trade-site-system

if [ "$(id -u)" -ne 0 ]; then echo "Run with sudo."; exit 1; fi
if [ -z "${ACME_EMAIL:-}" ]; then echo "Set ACME_EMAIL=you@yourdomain.com (for HTTPS certificate notices)."; exit 1; fi

echo "==> Installing base packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades

echo "==> Installing Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "==> Installing Caddy (automatic HTTPS)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> Creating service user and folders"
id tradesite >/dev/null 2>&1 || useradd --system --home-dir /srv/clients --shell /usr/sbin/nologin tradesite
mkdir -p /srv/clients /etc/trade-sites /var/backups/trade-sites
chown tradesite:tradesite /srv/clients && chmod 750 /srv/clients
chmod 750 /etc/trade-sites /var/backups/trade-sites

echo "==> Getting the code"
if [ -d "$APP/.git" ]; then git -C "$APP" pull --ff-only; else git clone --branch "$BRANCH" "$REPO" "$APP"; fi

echo "==> Installing service + sitectl"
install -m 644 "$APP/ops/trade-site@.service" /etc/systemd/system/trade-site@.service
ln -sf "$APP/ops/sitectl" /usr/local/bin/sitectl
systemctl daemon-reload

echo "==> Swap file (helps small instances)"
if ! swapon --show | grep -q .; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Configuring sitectl"
sitectl init --acme-email "$ACME_EMAIL" ${PREVIEW_DOMAIN:+--preview-domain "$PREVIEW_DOMAIN"}
systemctl enable --now caddy
systemctl reload caddy || systemctl restart caddy

echo "==> Nightly backup at 03:17"
echo '17 3 * * * root /usr/local/bin/sitectl backup >> /var/log/trade-sites-backup.log 2>&1' > /etc/cron.d/trade-sites-backup

echo
echo "Done. Next:"
echo "  sudo sitectl add <slug> --domain clientdomain.com --domain www.clientdomain.com --name \"Client Name\""
echo "  sudo sitectl list"
