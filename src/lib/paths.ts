import { isUuid, slugify, type Album, type Person, type Photo } from "./catalog";

function segment(value: string, id: string) {
	const slug = slugify(value);
	return encodeURIComponent(slug ? `${slug}-${id}` : id);
}

export function routeId(value: string | undefined) {
	const id = value?.slice(-36);
	return isUuid(id) ? id.toLowerCase() : undefined;
}

export const albumKey = (album: Album) => album.urlKey ?? (slugify(album.title) || album.id);
export const albumPath = (album: Album) => `/events/${encodeURIComponent(albumKey(album))}/`;
export const personPath = (person: Person) => `/people/${segment(person.name, person.id)}/`;
export function photoPath(photo: Photo, album: Album, personId?: string) {
	const path = `/photos/${segment(`${album.title}-${photo.slug}`, photo.id)}/`;
	return personId ? `${path}?person=${encodeURIComponent(personId)}` : path;
}

const sizes = { small: "480", medium: "960", large: "1600" };
export const imageName = (photo: Photo, album: Album) => `${slugify(album.title) || "photo"}-${photo.slug}`;
export const imagePath = (photo: Photo, album: Album, size: keyof Photo["media"] = "large") => `/images/${photo.id}/${sizes[size]}/${encodeURIComponent(imageName(photo, album))}.webp`;
export const portraitPath = (person: Person) => `/portraits/${person.id}/${encodeURIComponent(slugify(person.name) || "portrait")}.webp`;

export const photoAnchor = (id: string) => `photo-${id}`;

export function galleryRedirect(path: string, url: URL, photoIds: string[]) {
	if (url.pathname === path && !url.search) return;
	const page = Number(url.searchParams.get("page"));
	const legacyPageSize = 48;
	const firstPhoto = Number.isSafeInteger(page) && page > 1 ? photoIds[(page - 1) * legacyPageSize] : undefined;
	return firstPhoto ? `${path}#${photoAnchor(firstPhoto)}` : path;
}

export function getAlbum(catalog: { albumById: Map<string, Album> }, photo: Photo) {
	return catalog.albumById.get(photo.albumIds[0])!;
}
