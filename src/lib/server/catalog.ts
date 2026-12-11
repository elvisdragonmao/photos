import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import type { Snapshot } from "../catalog";

export const dataDir = resolve(process.env.PHOTOS_DATA_DIR || ".cache/photos");

function index(snapshot: Snapshot) {
	return {
		...snapshot,
		albumById: new Map(snapshot.albums.map(album => [album.id, album])),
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
