import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { jpegDownload } from "./jpeg-download";

test("JPEG downloads preserve the progressive image, profile and orientation without the original EXIF and XMP", async () => {
	const input = await sharp({
		create: { width: 72, height: 48, channels: 3, background: "#714822" }
	})
		.jpeg({ progressive: true })
		.withMetadata({ orientation: 6, exif: { IFD0: { Artist: "Private author" } } })
		.withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/">private coordinates</x:xmpmeta>')
		.toBuffer();
	const original = await sharp(input).metadata();
	const output = jpegDownload(input, original.orientation);
	assert.ok(output);
	assert.ok(input.includes("Private author"));
	assert.ok(input.includes("private coordinates"));
	assert.ok(!output.includes("Private author"));
	assert.ok(!output.includes("private coordinates"));
	const copy = await sharp(output).metadata();
	assert.equal(copy.orientation, 6);
	assert.equal(copy.isProgressive, original.isProgressive);
	assert.deepEqual(copy.icc, original.icc);
	assert.deepEqual(await sharp(output).raw().toBuffer(), await sharp(input).raw().toBuffer());
});
