import type { APIRoute } from "astro";
import { isUuid } from "../../lib/catalog";
import { getCatalog } from "../../lib/server/catalog";
import { downloadResponse } from "../../lib/server/media";

export const GET: APIRoute = async ({ params, request }) => {
	if (!isUuid(params.id)) return new Response(null, { status: 404 });
	const catalog = await getCatalog();
	return downloadResponse(catalog.photoById.get(params.id)?.download, request);
};

export const HEAD = GET;
