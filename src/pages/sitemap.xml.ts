import type { APIRoute } from "astro";
import { albumPath, getAlbum, imagePath, pagePath, pageSize, personPath, photoPath, portraitPath } from "../lib/paths";
import { getCatalog } from "../lib/server/catalog";
import { absolute, publicOrigin } from "../lib/server/site";

function escape(text: string) {
	return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function entry(path: string, image?: string) {
	const loc = escape(absolute(path)!);
	return `<url><loc>${loc}</loc>${image ? `<image:image><image:loc>${escape(absolute(image)!)}</image:loc></image:image>` : ""}</url>`;
}

function pages(path: string, length: number, image?: string) {
	return Array.from({ length: Math.ceil(length / pageSize) }, (_, index) => entry(pagePath(path, index + 1), index === 0 ? image : undefined));
}

export const GET: APIRoute = async () => {
	if (!publicOrigin) return new Response(null, { status: 404 });
	const catalog = await getCatalog();
	const entries = [
		entry("/"),
		...(catalog.people.length ? [entry("/people/")] : []),
		...catalog.albums.flatMap(album => {
			const cover = catalog.photoById.get(album.coverId)!;
			return pages(albumPath(album), album.photoIds.length, imagePath(cover, getAlbum(catalog, cover)));
		}),
		...catalog.people.flatMap(person => pages(personPath(person), person.photoIds.length, person.portrait && portraitPath(person))),
		...catalog.photos.map(photo => {
			const album = getAlbum(catalog, photo);
			return entry(photoPath(photo, album), imagePath(photo, album));
		})
	];
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join("\n")}\n</urlset>\n`,
		{ headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } }
	);
};
