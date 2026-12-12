#!/usr/bin/env bash
# Installed as a forced SSH command for this app's restricted deployment key.
set -euo pipefail
umask 077
app=a-short-stay-in-hell
image="ghcr.io/seezatnap/$app"
cd /srv/seezatnap
if [[ ! ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([0-9a-f]{40})$ ]]; then
  echo 'Expected a deployment commit.' >&2
  exit 2
fi
revision=${BASH_REMATCH[1]}
IFS= read -r actor
[[ $actor =~ ^[a-zA-Z0-9_-]+(\[bot\])?$ ]] || exit 2

# The read-only registry login exists only for this pull, separate from the
# deploy user's normal Docker credentials and all other services.
(
  DOCKER_CONFIG=$(mktemp -d)
  export DOCKER_CONFIG
  trap 'rm -f -- "$DOCKER_CONFIG/config.json"; rmdir -- "$DOCKER_CONFIG"' EXIT
  docker login ghcr.io -u "$actor" --password-stdin
  docker pull "$image:$revision"
)
[[ $(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image:$revision") == "$revision" ]]

previous=$(docker image inspect --format '{{.Id}}' "$image:latest" 2>/dev/null || true)
docker image tag "$image:$revision" "$image:latest"
activate() {
  docker compose up --wait --wait-timeout 90 --no-deps --pull never "$app"
}
if ! activate; then
  if [[ -n "$previous" ]]; then
    echo "Health check failed. Restoring the previous image." >&2
    docker image tag "$previous" "$image:latest"
    activate
  fi
  exit 1
fi
docker compose ps "$app"
