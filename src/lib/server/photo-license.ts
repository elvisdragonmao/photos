import type { Album } from "../catalog";
import { readHttpUrl } from "./site";

const name = process.env.PHOTO_LICENSE_NAME?.trim();
const url = readHttpUrl("PHOTO_LICENSE_URL");
const note = process.env.PHOTO_LICENSE_NOTE?.trim();
const marker = process.env.PHOTO_LICENSE_MARKER?.trim().toLowerCase();
const photographer = process.env.PHOTO_PHOTOGRAPHER?.trim();
const creditText = process.env.PHOTO_CREDIT_TEXT?.trim() || (photographer ? `攝影／${photographer}` : undefined);

if (Boolean(name) !== Boolean(url)) {
	throw new Error("Set PHOTO_LICENSE_NAME and PHOTO_LICENSE_URL together");
}

const cc = url?.hostname === "creativecommons.org" && url.pathname.startsWith("/licenses/by");
const license = name && url ? { name, url: url.href, note, cc, photographer, creditText } : undefined;
export type PhotoLicense = NonNullable<typeof license>;

export function photoLicense(album: Album) {
	if (!marker || album.description.toLowerCase().includes(marker)) return license;
}

export function albumDescription(album: Album) {
	return album.description
		.split("\n")
		.filter(line => line.trim() !== album.title && (!license || !marker || !line.toLowerCase().includes(marker)))
		.join("\n")
		.trim();
}
