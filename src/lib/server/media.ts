import { openAsBlob } from "node:fs";
import { join } from "node:path";
import type { Media } from "../catalog";
import { dataDir } from "./catalog";
import { publicOrigin } from "./site";

export async function mediaResponse(media: Media | undefined, request: Request) {
	if (!media || !/^[a-f0-9]{24}$/.test(media.key)) return new Response(null, { status: 404 });
	const path = join(dataDir, "media", media.key + ".webp");
	try {
		const file = await openAsBlob(path, { type: "image/webp" });
		const etag = `"${media.key}"`;
		const headers = {
			"Content-Type": file.type,
			"Cache-Control": publicOrigin ? "public, max-age=900, must-revalidate" : "private, no-store",
			"X-Content-Type-Options": "nosniff",
			ETag: etag
		};
		const matches = request.headers
			.get("if-none-match")
			?.split(",")
			.some(value => value.trim().replace(/^W\//, "") === etag || value.trim() === "*");
		if (matches) return new Response(null, { status: 304, headers });
		return new Response(request.method === "HEAD" ? null : file.stream(), { headers: { ...headers, "Content-Length": String(file.size) } });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Response(null, { status: 404 });
		throw error;
	}
}
