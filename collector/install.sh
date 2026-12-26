#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
base=$(pwd -P)
[[ "$base" =~ ^/mnt/([a-zA-Z0-9_-]+)/appdata/nixx-unraid$ ]] || { echo "Use /mnt/POOL/appdata/nixx-unraid";exit 1; }
pool=${BASH_REMATCH[1]}
[[ "$pool" != user* && "$pool" != disk* && "$pool" != remotes && "$pool" != addons ]] || exit 1
mountpoint -q "/mnt/$pool"
chmod 700 "$base"
umask 077
test ! -L key && test ! -L monitor || exit 1
if [ ! -s key ]; then openssl rand -hex 32 > key; fi
chown root:65534 key; chmod 440 key
if [ ! -x monitor ] || [ main.go -nt monitor ] || ! docker image inspect local/nixx-unraid:v2 >/dev/null 2>&1; then
mkdir -p build; test ! -L build || exit 1
docker run --rm --network none --log-driver none --cpus 3 -v "$PWD/main.go:/src/main.go:ro" -v "$PWD/build:/out" -w /src golang:1.26-alpine sh -ec 'CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/monitor main.go'
mv build/monitor monitor; chmod 755 monitor; tar cf - monitor | docker import - local/nixx-unraid:v2
fi
name=nixx-unraid
if docker inspect "$name" >/dev/null 2>&1; then
test "$(docker inspect -f '{{.Config.Image}}' "$name")" = local/nixx-unraid:v2
docker rm -f "$name"
fi
docker run -d --name "$name" --restart unless-stopped --network host --cgroupns host --user 65534:65534 --read-only --cap-drop ALL --security-opt no-new-privileges --log-driver none --memory 64m --pids-limit 48 -e "IFACE=${IFACE:-br0}" -e "FULL=${FULL:-0}" -e "LISTEN=172.17.0.1:39176" -v /var/local/emhttp:/cache:ro -v /etc/unraid-version:/version:ro -v "$PWD/key:/key:ro" local/nixx-unraid:v2 /monitor


