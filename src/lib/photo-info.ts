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
