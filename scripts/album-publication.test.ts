import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadAlbumPublication } from "./album-publication";

const importPath = "/mnt/photos";
const photo = (folder: string) => `${importPath}/${folder}/photo.jpg`;

test("publication requires an explicit YAML boolean and the matching Immich album", async t => {
	const root = await mkdtemp(join(tmpdir(), "photos-publication-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const settings = {
		Open: "override_name: '獸無限 2026'\npublic: true\n",
		Default: undefined,
		Closed: "public: false\n",
		String: "public: 'true'\n",
		Invalid: "public: true\npublic: false\n"
	};
	for (const [name, contents] of Object.entries(settings)) {
		await mkdir(join(root, name));
		if (contents) await writeFile(join(root, name, ".albumprops"), contents);
	}
	const albums = [
		{ id: "public-album", name: "獸無限 2026" },
		...Object.keys(settings)
			.slice(1)
			.map(name => ({ id: name, name }))
	];
	const paths = Object.keys(settings).map(photo);
	const matches = await loadAlbumPublication(albums, paths, root, importPath);
	assert.deepEqual(matches(photo("Open"), ["private-album", "public-album"]), ["public-album"]);
	assert.deepEqual(matches(photo("Open"), ["private-album"]), []);
	for (const name of Object.keys(settings).slice(1)) assert.deepEqual(matches(photo(name), [name, "public-album"]), []);

	await writeFile(join(root, "Open", ".albumprops"), "override_name: '獸無限 2026'\npublic: false\n");
	const revoked = await loadAlbumPublication(albums, paths, root, importPath);
	assert.deepEqual(revoked(photo("Open"), ["public-album"]), []);
});

test("ambiguous album names and linked settings files do not opt in", async t => {
	const root = await mkdtemp(join(tmpdir(), "photos-publication-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, "Duplicate"));
	await mkdir(join(root, "Linked"));
	await writeFile(join(root, "Duplicate", ".albumprops"), "public: true\n");
	await symlink(join(root, "Duplicate", ".albumprops"), join(root, "Linked", ".albumprops"));
	const albums = [
		{ id: "one", name: "Duplicate" },
		{ id: "two", name: "Duplicate" },
		{ id: "three", name: "Linked" }
	];
	const matches = await loadAlbumPublication(albums, [photo("Duplicate"), photo("Linked")], root, importPath);
	assert.deepEqual(matches(photo("Duplicate"), ["one", "two"]), []);
	assert.deepEqual(matches(photo("Linked"), ["three"]), []);
});
