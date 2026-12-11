export type Media = {
	key: string;
	width: number;
	height: number;
};

export type PhotoDownload = {
	key: string;
	filename: string;
};

export type Album = {
	id: string;
	urlKey?: string;
	title: string;
	description: string;
	date: string;
	modifiedAt: string;
	coverId: string;
	photoIds: string[];
};

export type PhotoMetadata = {
	filename: string;
	localTime: string | null;
	width: number | null;
	height: number | null;
	bytes: number | null;
	make: string | null;
	model: string | null;
	lens: string | null;
	exposure: string | null;
	aperture: number | null;
	focalLength: number | null;
	iso: number | null;
};

export type Photo = {
	id: string;
	albumIds: string[];
	personIds: string[];
	capturedAt: string;
	modifiedAt: string;
	slug: string;
	metadata?: PhotoMetadata;
	download?: PhotoDownload;
	media: { small: Media; medium: Media; large: Media };
};

export type Person = {
	id: string;
	name: string;
	photoIds: string[];
	portrait?: Media;
};

export type Snapshot = { albums: Album[]; photos: Photo[]; people: Person[] };

export function slugify(value: string) {
	return value
		.normalize("NFKC")
		.toLowerCase()
		.replace(/[^\p{Letter}\p{Number}]+/gu, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60)
		.replace(/-+$/g, "");
}

export function isUuid(value: string | undefined): value is string {
	return !!value && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
