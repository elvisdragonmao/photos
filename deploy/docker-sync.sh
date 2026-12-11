#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]]; then
	printf 'Usage: %s POSTGRES_CONTAINER IMMICH_LIBRARY_ID\n' "$0" >&2
	exit 2
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
docker exec -i "$1" sh -c 'exec psql -XqAt -v ON_ERROR_STOP=1 -v library_id="$1" -U "$POSTGRES_USER" -d "$POSTGRES_DB"' photos "$2" \
	< scripts/immich-catalog.sql |
	docker compose run --rm -T -e "IMMICH_LIBRARY_ID=$2" sync
