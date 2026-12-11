import { isUuid, slugify, type Album, type Person, type Photo } from "./catalog";

export const siteName = "伊甸的相簿";
export const pageSize = 48;

function segment(value: string, id: string) {
	const slug = slugify(value);
	return encodeURIComponent(slug ? `${slug}-${id}` : id);
}

export function routeId(value: string | undefined) {
	const id = value?.slice(-36);
	return isUuid(id) ? id.toLowerCase() : undefined;
}

export const albumPath = (album: Album) => `/events/${segment(album.title, album.id)}/`;
export const personPath = (person: Person) => `/people/${segment(person.name, person.id)}/`;
export const photoPath = (photo: Photo, album: Album) => `/photos/${segment(`${album.title}-${photo.slug}`, photo.id)}/`;

const sizes = { small: "480", medium: "960", large: "1600" };
export const imageName = (photo: Photo, album: Album) => `${slugify(album.title) || "photo"}-${photo.slug}`;
export const imagePath = (photo: Photo, album: Album, size: keyof Photo["media"] = "large") => `/images/${photo.id}/${sizes[size]}/${encodeURIComponent(imageName(photo, album))}.webp`;
export const portraitPath = (person: Person) => `/portraits/${person.id}/${encodeURIComponent(slugify(person.name) || "portrait")}.webp`;

export function pagePath(path: string, page: number) {
	return page > 1 ? `${path}?page=${page}` : path;
}

export function pageOf<T>(items: T[], value: string | null) {
	const total = Math.max(1, Math.ceil(items.length / pageSize));
	const page = value === null ? 1 : Number(value);
	const valid = Number.isSafeInteger(page) && page >= 1 && page <= total;
	return { total, page, valid, items: valid ? items.slice((page - 1) * pageSize, page * pageSize) : [] };
}

export function getAlbum(catalog: { albumById: Map<string, Album> }, photo: Photo) {
	return catalog.albumById.get(photo.albumIds[0])!;
}
