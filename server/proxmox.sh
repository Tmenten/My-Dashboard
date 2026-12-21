#!/usr/bin/env bash
# Maakt op een Proxmox-server een nieuwe container met Mijn Dashboard erin.
# Uitvoeren in de Shell van je Proxmox-server. Bestaande containers en VM's blijven ongemoeid.
set -euo pipefail

VERSIE="${VERSIE:-main}"
OPSLAG="${OPSLAG:-local-lvm}"            # waar de schijf van de container komt
SJABLOON_OPSLAG="${SJABLOON_OPSLAG:-local}"
NETWERK="${NETWERK:-vmbr0}"
NAAM="${NAAM:-dashboard}"

stop() { printf 'Gestopt: %s\n' "$1" >&2; exit 1; }
command -v pct >/dev/null || stop "voer dit uit in de Shell van je Proxmox-server."
pvesm status --storage "$OPSLAG" >/dev/null 2>&1 ||
  stop "opslag '$OPSLAG' bestaat niet. Kies er een uit 'pvesm status' en zet OPSLAG=naam voor de opdracht."

echo "== Debian ophalen"
pveam update >/dev/null
SJABLOON="$(pveam available --section system | awk '{print $2}' | grep '^debian-13-standard.*_amd64' | sort -V | tail -1 || true)"
[ -n "$SJABLOON" ] || stop "geen Debian 13-sjabloon gevonden."
pveam list "$SJABLOON_OPSLAG" | grep -q "$SJABLOON" || pveam download "$SJABLOON_OPSLAG" "$SJABLOON"

ID="$(pvesh get /cluster/nextid)"
echo "== Container $ID maken"
pct create "$ID" "$SJABLOON_OPSLAG:vztmpl/$SJABLOON" \
  --hostname "$NAAM" \
  --ostype debian \
  --unprivileged 1 \
  --features nesting=1,keyctl=1 \
  --cores 2 --memory 1024 --swap 512 \
  --rootfs "$OPSLAG:6" \
  --net0 "name=eth0,bridge=$NETWERK,ip=dhcp" \
  --dev0 /dev/net/tun \
  --onboot 1
pct start "$ID"

echo "== Wachten op netwerk"
for _ in $(seq 30); do
  if pct exec "$ID" -- getent hosts github.com >/dev/null 2>&1; then NET=1; break; fi
  sleep 2
done
[ -n "${NET:-}" ] || stop "container $ID heeft geen internet. Controleer het netwerk ($NETWERK) en verwijder de container daarna in Proxmox."

SCRIPT="$(mktemp)"
trap 'rm -f "$SCRIPT"' EXIT
curl -fsSL "https://raw.githubusercontent.com/Tmenten/My-Dashboard/$VERSIE/server/installeer.sh" -o "$SCRIPT"
pct push "$ID" "$SCRIPT" /root/installeer.sh
pct exec "$ID" -- env VERSIE="$VERSIE" bash /root/installeer.sh
echo "Later bijwerken: pct exec $ID -- bash /root/installeer.sh"
