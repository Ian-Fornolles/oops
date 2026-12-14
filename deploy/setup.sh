#!/usr/bin/env bash
# Installs or updates OOPs! on an Ubuntu server:
#   bash deploy/setup.sh oops-yourname.duckdns.org
# Safe to run again; rooms and the access code are kept.
set -euo pipefail

domain="${1:-}"
cd "$(dirname "$0")"

step() { printf '\n==> %s\n' "$*"; }
fail() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }

[[ "$domain" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || fail "Give the address without https://, for example: bash deploy/setup.sh oops-yourname.duckdns.org"
grep -qi ubuntu /etc/os-release || fail "This script is written for Ubuntu."

step "Checking that $domain points at this server"
public_ip="$(curl -fsS4 --max-time 15 https://api.ipify.org)" || fail "Could not find this server's public IP address."
domain_ip="$(getent ahostsv4 "$domain" | awk 'NR==1 {print $1}')" || true
[[ "$domain_ip" == "$public_ip" ]] || fail "$domain points at '${domain_ip:-nothing}', but this server is $public_ip. Set that IP at duckdns.org, wait a minute and run this again."

step "Installing Docker"
sudo apt-get update -q
sudo apt-get install -y -q docker.io docker-buildx docker-compose-v2 ca-certificates curl gnupg openssl

step "Installing the gVisor sandbox"
curl -fsSL https://gvisor.dev/archive.key | sudo gpg --dearmor --yes -o /usr/share/keyrings/gvisor-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" |
  sudo tee /etc/apt/sources.list.d/gvisor.list >/dev/null
sudo apt-get update -q
sudo apt-get install -y -q runsc
sudo runsc install
sudo systemctl enable docker
sudo systemctl restart docker

if [[ ! -f .env ]]; then
  (umask 077; echo "ROOM_CODE=$(openssl rand -hex 6)" > .env)
fi
sed -i '/^DOMAIN=/d' .env
echo "DOMAIN=$domain" >> .env

step "Building OOPs! (a few minutes the first time)"
image="$(sed -n 's/^ *JAVA_IMAGE: *//p' compose.yml)"
sudo docker pull -q "$image"
sudo docker build --target test -t oops-test ..

step "Testing the sandbox before anything goes online"
sudo docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
  -e JAVA_IMAGE="$image" -e SANDBOX_RUNTIME=runsc -e REQUIRE_DOCKER_TESTS=1 oops-test npm test ||
  fail "The sandbox tests failed, so OOPs! was not started or updated. Keep the output above to find out why."

step "Starting OOPs!"
sudo docker compose up -d --build --remove-orphans

step "Waiting for the HTTPS certificate"
for _ in $(seq 40); do
  # Passes only with a valid certificate, which is issued only if the internet can reach this server.
  if curl -fsS --max-time 5 --resolve "$domain:443:127.0.0.1" "https://$domain/api/config" >/dev/null 2>&1; then
    printf '\nOOPs! is running at https://%s\nAccess code for creating rooms: %s\n' "$domain" "$(sed -n 's/^ROOM_CODE=//p' .env)"
    exit 0
  fi
  sleep 3
done
fail "OOPs! started, but no HTTPS certificate arrived. Usually ports 80 and 443 are still closed in Oracle's security list. Open them, then run this again. Details: sudo docker compose -f deploy/compose.yml logs caddy"
