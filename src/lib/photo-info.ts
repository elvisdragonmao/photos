import type { Album, Person, Photo } from "./catalog";

const time = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei", dateStyle: "short" });

export function photoDate(photo: Photo) {
	return photo.metadata?.localTime?.slice(0, 10) ?? time.format(new Date(photo.capturedAt));
}

export function photoAlt(album: Album, people: Person[], photo?: Photo) {
	const names = people
		.map(person => person.name)
		.filter(Boolean)
		.join("、");
	return names ? `${album.title}現場，${names}` : `${album.title}${photo ? `，${photoDate(photo)}` : ""}活動照片`;
}

export const licenseUrl = "https://creativecommons.org/licenses/by/4.0/";

export function isLicensed(album: Album) {
	return /\bCC\s*BY\s*4\.0\b/i.test(album.description);
}

export function albumDescription(album: Album) {
	return album.description
		.split("\n")
		.filter(line => line.trim() !== album.title && (!isLicensed(album) || !/\bCC\s*BY\s*4\.0\b/i.test(line)))
		.join("\n")
		.trim();
}
