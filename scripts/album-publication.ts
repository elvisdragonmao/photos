import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import { join } from "node:path";
import { parseDocument } from "yaml";

async function publicAlbumName(root: string, folder: string) {
	const directory = join(root, folder);
	try {
		if ((await realpath(directory)) !== directory) return;
		const file = await open(join(directory, ".albumprops"), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
		try {
			const stats = await file.stat();
			if (!stats.isFile() || stats.size > 65_536) return;
			const document = parseDocument(await file.readFile("utf8"), { strict: true, uniqueKeys: true });
			if (document.errors.length) throw document.errors[0];
			const properties = document.toJS({ maxAliasCount: 0 });
			if (!properties || !Object.hasOwn(properties, "public") || properties.public !== true) return;
			const name = properties.override_name ?? folder;
			return typeof name === "string" && name.trim() ? name.trim() : undefined;
		} finally {
			await file.close();
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.warn(`Skipped album properties for ${folder}.`);
	}
}

export async function loadAlbumPublication(albums: { id: string; name: string }[], paths: string[], photosDir: string, importPath: string) {
	const root = await realpath(photosDir);
	const prefix = importPath.replace(/\/+$/, "") + "/";
	const sourceFolder = (path: string) => {
		if (!path.startsWith(prefix)) return;
		const parts = path.slice(prefix.length).split("/");
		if (parts.length < 2 || parts.some(part => !part || part === ".." || part === ".")) return;
		return parts[0];
	};
	const folders = new Set(paths.map(sourceFolder).filter(folder => folder !== undefined));

	// A name collision must never allow a second album to inherit publication.
	const byName = new Map<string, string | null>();
	for (const album of albums) {
		const name = album.name.trim();
		byName.set(name, byName.has(name) ? null : album.id);
	}
	const allowed = new Map<string, string>();
	await Promise.all(
		[...folders].map(async folder => {
			const name = await publicAlbumName(root, folder);
			const id = name && byName.get(name);
			if (id) allowed.set(folder, id);
		})
	);

	return (path: string, albumIds: string[]) => {
		const folder = sourceFolder(path);
		const id = folder && allowed.get(folder);
		return id && albumIds.includes(id) ? [id] : [];
	};
}
