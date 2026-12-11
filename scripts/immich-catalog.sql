BEGIN READ ONLY;

WITH albums AS (
	SELECT a.id, a."albumName" AS name, a.description, a."albumThumbnailAssetId" AS "coverId", a."updatedAt" AS "modifiedAt"
	FROM album a
	WHERE a."deletedAt" IS NULL
),
members AS (
	SELECT aa."albumId", x.id, x."originalFileName" AS filename, x."originalPath" AS "sourcePath", x."ownerId", x."fileCreatedAt" AS "capturedAt",
		x."updatedAt" AS "modifiedAt", rendition.path AS preview
	FROM album_asset aa
	JOIN albums a ON a.id = aa."albumId"
	JOIN asset x ON x.id = aa."assetId"
	JOIN library l ON l.id = x."libraryId" AND l."deletedAt" IS NULL
	JOIN LATERAL (
		SELECT f.path
		FROM asset_file f
		WHERE f."assetId" = x.id AND f.type = 'preview' AND f."isEdited" = x."isEdited"
		ORDER BY f."updatedAt" DESC, f.id
		LIMIT 1
	) rendition ON true
	WHERE l.id = :'library_id'::uuid
		AND x.type = 'IMAGE' AND x.status = 'active' AND x.visibility IN ('timeline', 'archive')
		AND x."deletedAt" IS NULL AND NOT x."isOffline"
),
photos AS (
	SELECT id, filename, "sourcePath", "ownerId", "capturedAt", "modifiedAt", preview, array_agg("albumId" ORDER BY "albumId") AS "albumIds"
	FROM members
	GROUP BY id, filename, "sourcePath", "ownerId", "capturedAt", "modifiedAt", preview
),
faces AS (
	SELECT p."personGroupId" AS id, trim(p.name) AS name, x.id AS "photoId",
		f."imageWidth" AS width, f."imageHeight" AS height,
		f."boundingBoxX1" AS left, f."boundingBoxY1" AS top, f."boundingBoxX2" AS right, f."boundingBoxY2" AS bottom
	FROM photos x
	JOIN asset_face f ON f."assetId" = x.id AND f."isVisible" AND f."deletedAt" IS NULL
	JOIN person p ON p."ownerId" = x."ownerId" AND p."personGroupId" = f."personGroupId"
	WHERE NOT p."isHidden" AND trim(p.name) <> ''
)
SELECT json_build_object(
	'albums', coalesce((SELECT json_agg(a ORDER BY a.id) FROM albums a WHERE EXISTS (SELECT 1 FROM members m WHERE m."albumId" = a.id)), '[]'),
	'photos', coalesce((SELECT json_agg(x ORDER BY x."capturedAt", x.id) FROM (SELECT id, filename, "sourcePath", "capturedAt", "modifiedAt", preview, "albumIds" FROM photos) x), '[]'),
	'faces', coalesce((SELECT json_agg(f ORDER BY f.name, f.id, f."photoId") FROM faces f), '[]')
);

ROLLBACK;
