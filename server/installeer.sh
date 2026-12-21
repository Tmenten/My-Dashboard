#!/usr/bin/env bash
# Installeert of vernieuwt Mijn Dashboard op een Debian- of Ubuntu-server, bereikbaar via Tailscale.
# Uitvoeren als root. Opnieuw uitvoeren werkt de app bij; je gegevens blijven staan.
set -euo pipefail

VERSIE="${VERSIE:-main}"             # tak of versie op GitHub
BRON="${BRON:-}"                     # map met broncode, in plaats van GitHub
ZONDER_TAILSCALE="${ZONDER_TAILSCALE:-}" # alleen voor tests
TIJDZONE="${TIJDZONE:-Europe/Brussels}"
POORT="${POORT:-3000}"

APP=/opt/mijn-dashboard
DATA=/var/lib/mijn-dashboard
INSTELLINGEN=/etc/mijn-dashboard.env

stap() { printf '\n== %s\n' "$1"; }
stop() { printf 'Gestopt: %s\n' "$1" >&2; exit 1; }

[ "$(id -u)" = 0 ] || stop "voer dit uit als root."
command -v apt-get >/dev/null || stop "dit werkt alleen op Debian of Ubuntu."
case "$(uname -m)" in
  x86_64) ARCH=x64 ;;
  aarch64) ARCH=arm64 ;;
  *) stop "deze processor wordt niet ondersteund." ;;
esac

WERK="$(mktemp -d)"
trap 'rm -rf "$WERK"' EXIT

stap "Benodigde programma's"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl ca-certificates tzdata >/dev/null

stap "Node.js"
NODE_BASIS=https://nodejs.org/dist/latest-v24.x
REGEL="$(curl -fsSL "$NODE_BASIS/SHASUMS256.txt" | grep "linux-$ARCH.tar.gz$")"
BESTAND="${REGEL##* }"
curl -fsSL "$NODE_BASIS/$BESTAND" -o "$WERK/$BESTAND"
(cd "$WERK" && echo "$REGEL" | sha256sum --check --quiet)
mkdir -p "$APP" "$WERK/node"
tar xzf "$WERK/$BESTAND" --strip-components=1 -C "$WERK/node"
export PATH="$WERK/node/bin:$PATH"
node --version

stap "Dashboard bouwen"
mkdir "$WERK/bron"
if [ -n "$BRON" ]; then
  tar cf - -C "$BRON" --exclude=node_modules --exclude=.git . | tar xf - -C "$WERK/bron"
else
  curl -fsSL "https://github.com/Tmenten/My-Dashboard/archive/$VERSIE.tar.gz" | tar xz --strip-components=1 -C "$WERK/bron"
fi
(cd "$WERK/bron" && npm ci --silent && npm run --silent build:server)

if [ -z "$ZONDER_TAILSCALE" ]; then
  stap "Tailscale"
  if ! command -v tailscale >/dev/null; then
    curl -fsSL https://tailscale.com/install.sh | sh
  fi
  [ -c /dev/net/tun ] || stop "/dev/net/tun ontbreekt. Voeg die in Proxmox toe bij Resources, Add, Device Passthrough."
  if ! tailscale status >/dev/null 2>&1; then
    echo "Open de link hieronder en log in met je eigen Tailscale-account:"
    tailscale up
  fi
  EIGENAAR="$(tailscale status --json | node -e '
    const s = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
    if (!s.Self.Tags?.length) process.stdout.write(s.User[s.Self.UserID]?.LoginName || "")')"
  EIGENAAR="${DASHBOARD_OWNER:-$EIGENAAR}"
  [ -n "$EIGENAAR" ] || stop "geen Tailscale-gebruiker gevonden. Voer opnieuw uit met DASHBOARD_OWNER=jouw-login ervoor."
else
  EIGENAAR="${DASHBOARD_OWNER:?stel DASHBOARD_OWNER in}"
fi

stap "Dashboard installeren"
id dashboard >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin dashboard
install -d -o dashboard -g dashboard -m 700 "$DATA"
if [ -f "$DATA/dashboard.json" ]; then cp -p "$DATA/dashboard.json" "$DATA/dashboard.voor-update.json"; fi

rm -rf "$APP/nieuw"
mkdir "$APP/nieuw"
cp "$WERK/node/bin/node" "$APP/nieuw/node"
cp -r "$WERK/bron/build-server" "$APP/nieuw/app"
chmod -R a+rX "$APP"
rm -rf "$APP/oud"
if [ -d "$APP/huidig" ]; then mv "$APP/huidig" "$APP/oud"; fi
mv "$APP/nieuw" "$APP/huidig"

cat > "$INSTELLINGEN" <<EOF
DASHBOARD_OWNER=$EIGENAAR
DASHBOARD_DATA_DIR=$DATA
PORT=$POORT
TZ=$TIJDZONE
NODE_ENV=production
EOF
chmod 600 "$INSTELLINGEN"

cat > /etc/systemd/system/mijn-dashboard.service <<EOF
[Unit]
Description=Mijn Dashboard
After=network-online.target
Wants=network-online.target

[Service]
User=dashboard
EnvironmentFile=$INSTELLINGEN
ExecStart=$APP/huidig/node $APP/huidig/app/server.js
Restart=always
RestartSec=3
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=$DATA

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --quiet mijn-dashboard
systemctl restart mijn-dashboard

for _ in $(seq 20); do
  if curl -fs "http://127.0.0.1:$POORT/health" >/dev/null; then GESTART=1; break; fi
  sleep 0.5
done
if [ -z "${GESTART:-}" ]; then
  journalctl -u mijn-dashboard -n 20 --no-pager >&2 || true
  stop "het dashboard start niet. De regels hierboven zeggen waarom."
fi

if [ -z "$ZONDER_TAILSCALE" ]; then
  stap "Bereikbaar maken via Tailscale"
  echo "Verschijnt er een link, open die dan en zet HTTPS aan."
  tailscale serve --bg "$POORT"
  ADRES="$(tailscale status --json | node -e '
    process.stdout.write(JSON.parse(require("node:fs").readFileSync(0, "utf8")).Self.DNSName.replace(/\.$/, ""))')"
  printf '\nKlaar. Je dashboard staat op: https://%s\nAlleen %s heeft toegang, op apparaten met Tailscale aan.\n' "$ADRES" "$EIGENAAR"
else
  printf '\nKlaar.\n'
fi
