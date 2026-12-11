#!/usr/bin/env bash
set -euo pipefail

image=${1:?Usage: bash scripts/docker-smoke.sh IMAGE}
directory=$(mktemp -d)
project="photos-smoke-${directory##*.}"
project=${project,,}
docker_compose() {
	docker compose --env-file "$directory/.env" -p "$project" -f "$directory/compose.yaml" "$@"
}
cleanup() {
	docker_compose down --remove-orphans || true
	rm -rf "$directory"
}
trap cleanup EXIT

cp "$(dirname -- "${BASH_SOURCE[0]}")/../compose.yaml" "$directory/compose.yaml"
mkdir -p "$directory/data" "$directory/photos/Public" "$directory/photos/Private" "$directory/photos/Second" "$directory/thumbs"
printf 'public: true\n' > "$directory/photos/Public/.albumprops"
printf 'public: true\n' > "$directory/photos/Second/.albumprops"
cat > "$directory/.env" <<ENV
PHOTOS_IMAGE=$image
PHOTOS_UID=$(id -u)
PHOTOS_GID=$(id -g)
PHOTOS_HTTP_PORT=0
PHOTOS_DATA_DIR=./data
IMMICH_PHOTOS_DIR=./photos
IMMICH_THUMBS_DIR=./thumbs
IMMICH_LIBRARY_ID=00000000-0000-4000-8000-000000000001
SITE_NAME=Docker Smoke Test
ENV

docker run --rm -i --user "$(id -u):$(id -g)" -v "$directory/thumbs:/thumbs" -v "$directory/photos:/photos" "$image" node --input-type=module > "$directory/export.json" <<'JS'
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
const picture = sharp({ create: { width: 64, height: 48, channels: 3, background: '#67a' } });
await picture.clone().webp().toFile('/thumbs/preview.webp');
const original = await picture.jpeg().toBuffer();
await Promise.all(['Public', 'Private', 'Second'].map(name => writeFile('/photos/' + name + '/sample.jpg', original)));
const uuid = suffix => '00000000-0000-4000-8000-00000000000' + suffix;
const rows = [['Public', 2, 4], ['Private', 3, 5], ['Second', 6, 7], ['Public', 2, 8]].map(([name, albumSuffix, photoSuffix]) => {
	const id = uuid(albumSuffix);
	const photoId = uuid(photoSuffix);
	const date = '2026-12-01T10:00:00.000Z';
	return {
		album: { id, name, description: '', coverId: photoId, modifiedAt: date },
		photo: {
			id: photoId, filename: 'sample.jpg', sourcePath: '/mnt/photos/' + name + '/sample.jpg',
			albumIds: [id], capturedAt: date, modifiedAt: date, preview: '/data/thumbs/preview.webp', metadata: {}
		}
	};
});
const albums = [...new Map(rows.map(row => [row.album.id, row.album])).values()];
const faces = [rows[0], rows[2]].map(({ photo }) => ({
	id: uuid(9), name: 'Example', photoId: photo.id, width: 64, height: 48, left: 12, top: 8, right: 32, bottom: 28
}));
console.log(JSON.stringify({ albums, photos: rows.map(row => row.photo), faces }));
JS

docker_compose run --rm -T sync < "$directory/export.json"
docker_compose up -d --wait --wait-timeout 60 photos
origin="http://$(docker_compose port photos 4327)"
curl -fsS "$origin/" -o "$directory/home.html"
grep -q '<title>Docker Smoke Test</title>' "$directory/home.html"
grep -q '/events/public/' "$directory/home.html"
curl -fsS "$origin/images/00000000-0000-4000-8000-000000000004/480/public-sample.webp" -o "$directory/image.webp"
test -s "$directory/image.webp"
test "$(curl -sS -o /dev/null -w '%{http_code}' "$origin/events/private/")" = 404

person=00000000-0000-4000-8000-000000000009
public_photo=/photos/public-sample-00000000-0000-4000-8000-000000000004/
second_photo=/photos/second-sample-00000000-0000-4000-8000-000000000007/
curl -fsS "$origin/people/example-$person/" -o "$directory/person.html"
grep -Fq "href=\"$second_photo?person=$person\"" "$directory/person.html"
curl -fsS "$origin$second_photo?person=$person" -o "$directory/viewer.html"
grep -Fq "data-next=\"$public_photo?person=$person\"" "$directory/viewer.html"
curl -fsS "$origin$public_photo" -o "$directory/album-viewer.html"
grep -Fq 'data-next="/photos/public-sample-00000000-0000-4000-8000-000000000008/"' "$directory/album-viewer.html"
curl -fsS "$origin/downloads/00000000-0000-4000-8000-000000000004/" -D "$directory/download.headers" -o "$directory/download.jpg"
grep -iq '^content-type: image/jpeg' "$directory/download.headers"
grep -iq 'filename="sample.jpg"' "$directory/download.headers"
cmp "$directory/photos/Public/sample.jpg" "$directory/download.jpg"
test "$(curl -sS -o /dev/null -w '%{http_code}' "$origin/downloads/00000000-0000-4000-8000-000000000005/")" = 404
