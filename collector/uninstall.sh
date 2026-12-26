#!/bin/bash
set -eu
cd "$(dirname "$0")"
base=$(pwd -P)
[[ "$base" =~ ^/mnt/([a-zA-Z0-9_-]+)/appdata/nixx-unraid$ ]] || { echo "Use /mnt/POOL/appdata/nixx-unraid";exit 1; }
pool=${BASH_REMATCH[1]}
[[ "$pool" != user* && "$pool" != disk* && "$pool" != remotes && "$pool" != addons ]] || exit 1
mountpoint -q "/mnt/$pool"
chmod 700 "$base"
if docker inspect nixx-unraid >/dev/null 2>&1; then
test "$(docker inspect -f '{{.Config.Image}}' nixx-unraid)" = local/nixx-unraid:v2
docker rm -f nixx-unraid
fi
if docker image inspect local/nixx-unraid:v2 >/dev/null 2>&1; then docker image rm local/nixx-unraid:v2; fi
echo "Service removed. Source and key retained."
