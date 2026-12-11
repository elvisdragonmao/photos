import { defineMiddleware } from "astro:middleware";
import { publicOrigin } from "./lib/server/site";

export const onRequest = defineMiddleware(async (_, next) => {
	const response = await next();
	if (!publicOrigin) response.headers.set("X-Robots-Tag", "noindex, nofollow");
	response.headers.set("X-Content-Type-Options", "nosniff");
	response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
	return response;
});
