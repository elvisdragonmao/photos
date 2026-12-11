import { siteName } from "../paths";

function siteOrigin() {
	const value = process.env.SITE_URL;
	if (!value) return undefined;
	const url = new URL(value);
	if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
		throw new Error("SITE_URL must be a public origin, such as https://photos.example.com");
	}
	return url.origin;
}

export const publicOrigin = siteOrigin();
export const absolute = (path: string) => (publicOrigin ? new URL(path, publicOrigin).href : undefined);

export function pageTitle(title?: string, page = 1) {
	return title ? `${title}${page > 1 ? `（第 ${page} 頁）` : ""}｜${siteName}` : siteName;
}
