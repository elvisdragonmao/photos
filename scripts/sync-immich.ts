import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { constants, readFileSync } from "node:fs";
import { mkdir, open, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import sharp, { type Sharp } from "sharp";
import { isUuid, slugify, type Album, type Media, type Person, type Photo, type PhotoDownload, type PhotoMetadata, type Snapshot } from "../src/lib/catalog";

import { loadAlbumPublication } from "./album-publication";
import { jpegDownload } from "./jpeg-download";

type ImmichAlbum = { id: string; name: string; description: string; coverId: string | null; modifiedAt: string };
type ImmichPhoto = { id: string; filename: string; sourcePath: string; albumIds: string[]; capturedAt: string; modifiedAt: string; preview: string; metadata: PhotoMetadata };
type Face = { id: string; name: string; photoId: string; width: number; height: number; left: number; top: number; right: number; bottom: number };
type Export = { albums: ImmichAlbum[]; photos: ImmichPhoto[]; faces: Face[] };

const thumbsDir = resolve(process.env.IMMICH_THUMBS_DIR || "/srv/immich-upload/thumbs");
const dataDir = resolve(process.env.PHOTOS_DATA_DIR || ".cache/photos");
const mediaDir = join(dataDir, "media");
const downloadsDir = join(dataDir, "downloads");
const temporarySuffix = `.${randomUUID()}.tmp`;
async function exportCatalog() {
	const libraryId = process.env.IMMICH_LIBRARY_ID;
	if (!isUuid(libraryId)) throw new Error("IMMICH_LIBRARY_ID must be set to the source library UUID.");
	if (process.argv.includes("--catalog-stdin")) return readFileSync(0, "utf8");
	const sql = await readFile(new URL("./immich-catalog.sql", import.meta.url), "utf8");
	return execFileSync(
		"docker",
		[
			"exec",
			"-i",
			process.env.IMMICH_POSTGRES_CONTAINER || "immich_postgres",
			"sh",
			"-c",
			'psql -XqAt -v ON_ERROR_STOP=1 -v library_id="$1" -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
			"photos",
			libraryId
		],
		{ input: sql, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
	);
}
const exported = JSON.parse(await exportCatalog()) as Export;

const photosDir = process.env.IMMICH_PHOTOS_DIR;
const importPath = process.env.IMMICH_IMPORT_PATH || "/mnt/photos";
if (!photosDir || !importPath.startsWith("/") || importPath === "/") throw new Error("Configure the host and Immich paths of the photo library.");
const photosRoot = await realpath(photosDir);
const importPrefix = importPath.replace(/\/+$/, "") + "/";

const publicAlbums = await loadAlbumPublication(
	exported.albums,
	exported.photos.map(photo => photo.sourcePath),
	photosDir,
	importPath
);
await Promise.all([mkdir(mediaDir, { recursive: true }), mkdir(downloadsDir, { recursive: true })]);

function signature(...values: (string | number)[]) {
	return createHash("sha256")
		.update(JSON.stringify(["v1", ...values]))
		.digest("hex")
		.slice(0, 24);
}

async function createMedia(key: string, image: () => Sharp): Promise<Media> {
	const path = join(mediaDir, key + ".webp");
	const existing = await sharp(path)
		.metadata()
		.catch(() => undefined);
	if (existing?.width && existing.height) return { key, width: existing.width, height: existing.height };

	const temporary = path + temporarySuffix;
	try {
		const { width, height } = await image().webp({ quality: 84 }).toFile(temporary);
		await rename(temporary, path);
		return { key, width, height };
	} finally {
		await rm(temporary, { force: true });
	}
}

async function createDownload(row: ImmichPhoto): Promise<PhotoDownload | undefined> {
	const filename = basename(row.filename).replace(/[\\\p{Cc}]/gu, "_");
	if (!/\.jpe?g$/i.test(filename)) return;
	const path = join(photosRoot, row.sourcePath.slice(importPrefix.length));
	try {
		if ((await realpath(path)) !== path) return;
		const source = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
		try {
			const file = await source.stat();
			if (!file.isFile()) return;
			const key = signature("jpeg-download", row.id, file.size, file.mtimeMs, file.ctimeMs, file.ino);
			const destination = join(downloadsDir, key + ".jpg");
			if (!(await stat(destination).catch(() => undefined))?.isFile()) {
				const data = await source.readFile();
				const current = await source.stat();
				if (current.size !== file.size || current.mtimeMs !== file.mtimeMs || current.ctimeMs !== file.ctimeMs) return;
				const metadata = await sharp(data)
					.metadata()
					.catch(() => undefined);
				const jpeg = metadata?.format === "jpeg" && jpegDownload(data, metadata.orientation);
				if (!jpeg) return;
				const temporary = destination + temporarySuffix;
				try {
					await writeFile(temporary, jpeg);
					await rename(temporary, destination);
				} finally {
					await rm(temporary, { force: true });
				}
			}
			return { key, filename };
		} finally {
			await source.close();
		}
	} catch (error) {
		if (!["ENOENT", "EACCES", "ENOTDIR", "ELOOP"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
		console.warn(`Immich original unavailable for ${row.id}`);
	}
}

const sourceById = new Map<string, { path: string; revision: string }>();
const photos: Photo[] = [];
const taipeiDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei", dateStyle: "short" });

for (const row of exported.photos) {
	const albumIds = publicAlbums(row.sourcePath, row.albumIds);
	if (!albumIds.length) continue;
	if (!isUuid(row.id) || !/^\/data\/thumbs\/[a-z0-9/_.-]+$/i.test(row.preview) || row.preview.split("/").includes("..")) {
		throw new Error("Unexpected Immich preview path.");
	}
	const path = join(thumbsDir, row.preview.slice("/data/thumbs/".length));
	try {
		const file = await stat(path);
		const revision = signature(row.id, row.preview, file.size, file.mtimeMs, file.ino);
		const resized = (size: number) => createMedia(signature(revision, size), () => sharp(path).autoOrient().resize(size, size, { fit: "inside", withoutEnlargement: true }));
		const [small, medium, large, download] = await Promise.all([resized(480), resized(960), resized(1600), createDownload(row)]);
		photos.push({
			id: row.id,
			albumIds,
			personIds: [],
			capturedAt: row.capturedAt,
			modifiedAt: row.modifiedAt,
			metadata: row.metadata,
			download,
			slug: slugify(basename(row.filename, extname(row.filename))) || "photo",
			media: { small, medium, large }
		});
		sourceById.set(row.id, { path, revision });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		console.warn(`Immich preview missing for ${row.id}`);
	}
}

const photosByAlbum = new Map<string, Photo[]>();
const facesByPerson = new Map<string, Face[]>();
const photoById = new Map(photos.map(photo => [photo.id, photo]));
for (const photo of photos) {
	for (const albumId of photo.albumIds) {
		const members = photosByAlbum.get(albumId) ?? [];
		members.push(photo);
		photosByAlbum.set(albumId, members);
	}
}
for (const face of exported.faces) {
	const photo = photoById.get(face.photoId);
	if (!photo || !isUuid(face.id)) continue;
	if (!photo.personIds.includes(face.id)) photo.personIds.push(face.id);
	const faces = facesByPerson.get(face.id) ?? [];
	faces.push(face);
	facesByPerson.set(face.id, faces);
}

const albums: Album[] = exported.albums
	.flatMap(row => {
		const members = photosByAlbum.get(row.id);
		if (!members?.length) return [];
		const rawTitle = row.name.trim();
		const match = /^(\d{4})(\d{2})(\d{2})\s+(.+)$/u.exec(rawTitle);
		const [first] = members;
		return [
			{
				id: row.id,
				title: match?.[4] || rawTitle || "相簿",
				date: match ? `${match[1]}-${match[2]}-${match[3]}` : (first.metadata?.localTime?.slice(0, 10) ?? taipeiDate.format(new Date(first.capturedAt))),
				description: (row.description ?? "").trim(),
				modifiedAt: row.modifiedAt,
				coverId: row.coverId && members.some(photo => photo.id === row.coverId) ? row.coverId : first.id,
				photoIds: members.map(photo => photo.id)
			}
		];
	})
	.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

function faceArea(face: Face) {
	return ((face.right - face.left) * (face.bottom - face.top)) / (face.width * face.height);
}

async function portrait(face: Face): Promise<Media | undefined> {
	const source = sourceById.get(face.photoId);
	if (!source || !Number.isFinite(faceArea(face)) || faceArea(face) <= 0) return;
	const { width, height } = await sharp(source.path).metadata();
	const centerX = ((face.left + face.right) / 2 / face.width) * width;
	const centerY = ((face.top + face.bottom) / 2 / face.height) * height;
	const size = Math.max(((face.right - face.left) / face.width) * width, ((face.bottom - face.top) / face.height) * height);
	const side = Math.max(1, Math.min(width, height, Math.round(size * 1.85)));
	const left = Math.min(width - side, Math.max(0, Math.round(centerX - side / 2)));
	const top = Math.min(height - side, Math.max(0, Math.round(centerY - side / 2)));
	const key = signature(source.revision, left, top, side);
	return createMedia(key, () => sharp(source.path).extract({ left, top, width: side, height: side }).resize(384, 384, { withoutEnlargement: true }));
}

const people: Person[] = [];
for (const [id, faces] of facesByPerson) {
	const strongest = [...faces].sort((a, b) => faceArea(b) - faceArea(a))[0];
	const ids = new Set(faces.map(face => face.photoId));
	people.push({
		id,
		name: strongest.name,
		photoIds: photos
			.filter(photo => ids.has(photo.id))
			.map(photo => photo.id)
			.reverse(),
		portrait: await portrait(strongest)
	});
}
people.sort((a, b) => Number(!a.name) - Number(!b.name) || a.name.localeCompare(b.name, "zh-Hant") || a.id.localeCompare(b.id));

const snapshot: Snapshot = { albums, photos, people };
const path = join(dataDir, "catalog.json");
await writeFile(path + temporarySuffix, JSON.stringify(snapshot));
await rename(path + temporarySuffix, path);

async function pruneCache(directory: string, usedFiles: Set<string>, pattern: RegExp) {
	for (const entry of await readdir(directory)) {
		if (!pattern.test(entry) || usedFiles.has(entry)) continue;
		const path = join(directory, entry);
		const file = await stat(path).catch(() => undefined);
		if (file && Date.now() - file.mtimeMs > 86_400_000) await rm(path, { force: true });
	}
}

const usedMedia = new Set([...photos.flatMap(photo => Object.values(photo.media)), ...people.flatMap(person => person.portrait ?? [])].map(media => media.key + ".webp"));
const downloads = new Set(photos.flatMap(photo => (photo.download ? [photo.download.key + ".jpg"] : [])));
await Promise.all([pruneCache(mediaDir, usedMedia, /^[a-f0-9]{24}\.webp$/), pruneCache(downloadsDir, downloads, /^[a-f0-9]{24}\.jpg$/)]);

console.log(`Published ${albums.length} albums, ${photos.length} photos, ${people.length} people and ${downloads.size} JPG downloads.`);
