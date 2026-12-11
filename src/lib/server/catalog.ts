import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import type { Snapshot } from "../catalog";
import { albumKey } from "../paths";

export const dataDir = resolve(process.env.PHOTOS_DATA_DIR || ".cache/photos");

function index(snapshot: Snapshot) {
	const counts = new Map<string, number>();
	for (const album of snapshot.albums) {
		const key = albumKey(album);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const albums = snapshot.albums.map(album => {
		const key = albumKey(album);
		return { ...album, urlKey: counts.get(key) === 1 ? key : `${key}~${album.id}` };
	});
	return {
		...snapshot,
		albums,
		albumById: new Map(albums.map(album => [album.id, album])),
		albumByUrlKey: new Map(albums.map(album => [album.urlKey, album])),
		photoById: new Map(snapshot.photos.map(photo => [photo.id, photo])),
		personById: new Map(snapshot.people.map(person => [person.id, person]))
	};
}

const empty = index({ albums: [], photos: [], people: [] });
let cached: { version: string; catalog: ReturnType<typeof index> } | undefined;

export async function getCatalog() {
	const path = resolve(dataDir, "catalog.json");
	try {
		const file = await stat(path);
		const version = `${file.ino}:${file.mtimeMs}:${file.size}`;
		if (cached?.version === version) return cached.catalog;
		const catalog = index(JSON.parse(await readFile(path, "utf8")) as Snapshot);
		cached = { version, catalog };
		return catalog;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return empty;
		throw error;
	}
}

export type Catalog = Awaited<ReturnType<typeof getCatalog>>;
