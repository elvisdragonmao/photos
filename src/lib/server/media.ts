import { openAsBlob } from "node:fs";
import { join } from "node:path";
import type { Media, PhotoDownload } from "../catalog";
import { dataDir } from "./catalog";
import { publicOrigin } from "./site";

async function fileResponse(path: string, request: Request, headers: Record<string, string>) {
	try {
		const file = await openAsBlob(path);
		const etag = headers.ETag;
		const matches =
			etag &&
			request.headers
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

export function mediaResponse(media: Media | undefined, request: Request) {
	if (!media || !/^[a-f0-9]{24}$/.test(media.key)) return new Response(null, { status: 404 });
	return fileResponse(join(dataDir, "media", media.key + ".webp"), request, {
		"Content-Type": "image/webp",
		"Cache-Control": publicOrigin ? "public, max-age=900, must-revalidate" : "private, no-store",
		"X-Content-Type-Options": "nosniff",
		ETag: `"${media.key}"`
	});
}

export function downloadResponse(download: PhotoDownload | undefined, request: Request) {
	if (!download || !/^[a-f0-9]{24}$/.test(download.key)) return new Response(null, { status: 404 });
	const filename = download.filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
	const unicode = encodeURIComponent(download.filename).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
	return fileResponse(join(dataDir, "downloads", download.key + ".jpg"), request, {
		"Content-Type": "image/jpeg",
		"Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${unicode}`,
		"Cache-Control": "private, no-store",
		"X-Content-Type-Options": "nosniff"
	});
}
