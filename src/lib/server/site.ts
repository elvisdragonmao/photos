export const siteName = process.env.SITE_NAME?.trim() || "活動相簿";
export const siteBrand = process.env.SITE_BRAND?.trim() || "PHOTOS";
export const siteCreator = process.env.SITE_CREATOR?.trim();

export function readHttpUrl(name: string) {
	const value = process.env[name]?.trim();
	if (!value) return undefined;
	const url = new URL(value);
	if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
		throw new Error(`${name} must be an HTTP(S) URL without credentials`);
	}
	return url;
}

function siteOrigin() {
	const url = readHttpUrl("SITE_URL");
	if (!url) return undefined;
	if (url.pathname !== "/" || url.search || url.hash) {
		throw new Error("SITE_URL must be a public origin, such as https://photos.example.com");
	}
	return url.origin;
}

export const publicOrigin = siteOrigin();
export const siteSource = readHttpUrl("SITE_SOURCE_URL")?.href;
export const absolute = (path: string) => (publicOrigin ? new URL(path, publicOrigin).href : undefined);

export function pageTitle(title?: string) {
	return title ? `${title}｜${siteName}` : siteName;
}
