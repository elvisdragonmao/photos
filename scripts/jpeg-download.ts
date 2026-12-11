function orientationSegment(orientation: number) {
	const exif = Buffer.from("ffe100224578696600004d4d002a00000008000101120003000000010000000000000000", "hex");
	exif.writeUInt16BE(orientation, 28);
	return exif;
}

// Keep the JPEG scan bytes, color profile and orientation while dropping private metadata.
export function jpegDownload(source: Buffer, orientation = 1) {
	if (source[0] !== 0xff || source[1] !== 0xd8) return;
	const parts = [source.subarray(0, 2)];
	let offset = 2;
	let keepFrom = offset;
	let scan: boolean = false;
	let keepOrientation = orientation > 1 && orientation <= 8;

	while (offset < source.length) {
		const start: number = scan ? source.indexOf(0xff, offset) : offset;
		if (start < 0 || source[start] !== 0xff) return;
		let code = start + 1;
		while (source[code] === 0xff) code++;
		const marker = source[code++];
		if ((scan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) || marker === 0x01) {
			offset = code;
			continue;
		}
		if (marker === 0xd9) {
			parts.push(source.subarray(keepFrom, code));
			return Buffer.concat(parts);
		}
		if (code + 2 > source.length || marker === 0 || marker === 0xd8) return;

		const length = source.readUInt16BE(code);
		const end = code + length;
		if (length < 2 || end > source.length) return;
		const app = marker >= 0xe0 && marker <= 0xef;
		const keepApp =
			(marker === 0xe0 && source.toString("ascii", code + 2, code + 7) === "JFIF\0") ||
			(marker === 0xe2 && source.toString("ascii", code + 2, code + 14) === "ICC_PROFILE\0") ||
			(marker === 0xee && source.toString("ascii", code + 2, code + 7) === "Adobe");
		if ((app && !keepApp) || marker === 0xfe) {
			parts.push(source.subarray(keepFrom, start));
			if (keepOrientation && marker === 0xe1 && source.toString("ascii", code + 2, code + 8) === "Exif\0\0") {
				parts.push(orientationSegment(orientation));
				keepOrientation = false;
			}
			keepFrom = end;
		}
		scan = marker === 0xda || (scan && marker === 0xdc);
		offset = end;
	}
}
