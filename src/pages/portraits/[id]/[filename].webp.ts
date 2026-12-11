import type { APIRoute } from "astro";
import { isUuid, slugify } from "../../../lib/catalog";
import { getCatalog } from "../../../lib/server/catalog";
import { mediaResponse } from "../../../lib/server/media";

export const GET: APIRoute = async ({ params, request }) => {
	if (!isUuid(params.id)) return new Response(null, { status: 404 });
	const catalog = await getCatalog();
	const person = catalog.personById.get(params.id);
	if (!person || params.filename !== (slugify(person.name) || "portrait")) return new Response(null, { status: 404 });
	return mediaResponse(person.portrait, request);
};
export const HEAD = GET;
