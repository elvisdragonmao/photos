import type { APIRoute } from "astro";
import { publicOrigin } from "../lib/server/site";

export const GET: APIRoute = () =>
	new Response(publicOrigin ? `User-agent: *\nAllow: /\nSitemap: ${publicOrigin}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
