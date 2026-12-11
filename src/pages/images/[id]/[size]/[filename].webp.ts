import type { APIRoute } from "astro";
import { isUuid, type Photo } from "../../../../lib/catalog";
import { getAlbum, imageName } from "../../../../lib/paths";
import { getCatalog } from "../../../../lib/server/catalog";
import { mediaResponse } from "../../../../lib/server/media";

const sizes = new Map<string, keyof Photo["media"]>([
	["480", "small"],
	["960", "medium"],
	["1600", "large"]
]);

export const GET: APIRoute = async ({ params, request }) => {
	const { id, size } = params;
	const variant = size && sizes.get(size);
	if (!variant || !isUuid(id)) return new Response(null, { status: 404 });
	const catalog = await getCatalog();
	const photo = catalog.photoById.get(id);
	if (!photo || params.filename !== imageName(photo, getAlbum(catalog, photo))) return new Response(null, { status: 404 });
	return mediaResponse(photo.media[variant], request);
};
export const HEAD = GET;
