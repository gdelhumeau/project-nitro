// A small PNG codec, to draw the tiles with a script: 8 bits, RGB or RGBA,
// not interlaced. Nothing else is needed for the pictures of the game.

import { deflateSync, inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; ++k) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

function crc32(bytes) {
	let crc = 0xffffffff;
	for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 255] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
	const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([length, body, crc]);
}

/** A picture: { width, height, pixels } where pixels is a Uint8Array of RGBA, row after row */
export function encode_png({ width, height, pixels }) {
	if (pixels.length !== width * height * 4) throw new Error("The pixels don't fit the size");
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA, deflate, no filter method, not interlaced
	const rows = Buffer.alloc((width * 4 + 1) * height);
	for (let y = 0; y < height; ++y) {
		// Filter 0 (none) at the start of each row
		rows.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
	}
	return Buffer.concat([SIGNATURE, chunk("IHDR", header), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

const paeth = (a, b, c) => {
	const p = a + b - c;
	const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
	return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** The picture of a PNG file, as { width, height, pixels } (RGBA) */
export function decode_png(bytes) {
	const data = Buffer.from(bytes);
	if (!data.subarray(0, 8).equals(SIGNATURE)) throw new Error("Not a PNG");
	let width = 0, height = 0, color_type = 0;
	const parts = [];
	for (let position = 8; position < data.length;) {
		const length = data.readUInt32BE(position);
		const type = data.toString("ascii", position + 4, position + 8);
		const body = data.subarray(position + 8, position + 8 + length);
		if (type === "IHDR") {
			[width, height, color_type] = [body.readUInt32BE(0), body.readUInt32BE(4), body[9]];
			if (body[8] !== 8 || ![2, 6].includes(color_type) || body[12] !== 0) throw new Error("Only 8 bits RGB or RGBA pictures, not interlaced");
		} else if (type === "IDAT") {
			parts.push(body);
		}
		position += 12 + length;
	}
	const channels = color_type === 6 ? 4 : 3;
	const raw = inflateSync(Buffer.concat(parts));
	const stride = width * channels;
	const lines = Buffer.alloc(stride * height);
	for (let y = 0; y < height; ++y) {
		const filter = raw[y * (stride + 1)];
		for (let x = 0; x < stride; ++x) {
			const value = raw[y * (stride + 1) + 1 + x];
			const left = x >= channels ? lines[y * stride + x - channels] : 0;
			const up = y > 0 ? lines[(y - 1) * stride + x] : 0;
			const up_left = x >= channels && y > 0 ? lines[(y - 1) * stride + x - channels] : 0;
			const predicted = [0, left, up, (left + up) >> 1, paeth(left, up, up_left)][filter];
			if (predicted === undefined) throw new Error("Unknown filter " + filter);
			lines[y * stride + x] = (value + predicted) & 255;
		}
	}
	const pixels = new Uint8Array(width * height * 4);
	for (let i = 0; i < width * height; ++i) {
		pixels.set(lines.subarray(i * channels, i * channels + 3), i * 4);
		pixels[i * 4 + 3] = channels === 4 ? lines[i * channels + 3] : 255;
	}
	return { width, height, pixels };
}
