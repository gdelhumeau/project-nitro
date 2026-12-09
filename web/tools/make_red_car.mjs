// Paints a red car from the yellow one (resources/cars/YellowF1), with a script: the
// yellow of the body becomes red, the rest (the blue stripes, the black, the greys) stays
// as it is. It writes resources/cars/RedF1/ and RedF1.cres (a zip, as the game reads it).
// Running it again gives the same files.
//
//   node web/tools/make_red_car.mjs

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { decode_png, encode_png } from "./png.mjs";

const folder = (name) => new URL("../../resources/cars/" + name + "/", import.meta.url);

/** Yellow is a hue between 30 and 70 degrees with some colour in it; red is a hue of 2 degrees */
export function redden([r, g, b, a]) {
	const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
	const saturation = max === 0 ? 0 : (max - min) / max;
	if (a === 0 || saturation < 0.5) return [r, g, b, a];
	const hue = max === r ? 60 * (((g - b) / (max - min)) % 6) : max === g ? 60 * ((b - r) / (max - min) + 2) : 60 * ((r - g) / (max - min) + 4);
	if (hue < 30 || hue > 70) return [r, g, b, a];
	// The same brightness and colour, with a red hue: green goes down to a little of the blue
	const green = Math.round(min + (max - min) * 0.03);
	return [max, green, min, a];
}

export function red_body(picture) {
	const pixels = picture.pixels.slice();
	for (let i = 0; i < pixels.length; i += 4) pixels.set(redden([...pixels.slice(i, i + 4)]), i);
	return { ...picture, pixels };
}

/** A zip of files which are not compressed (the game reads that too) */
export function stored_zip(files) {
	const parts = [];
	const central = [];
	let offset = 0;
	for (const [name, data] of files) {
		const [name_bytes, crc] = [Buffer.from(name), crc32(data)];
		const header = Buffer.alloc(30);
		header.writeUInt32LE(0x04034b50, 0);
		header.writeUInt16LE(20, 4);
		header.writeUInt32LE(crc, 14);
		header.writeUInt32LE(data.length, 18);
		header.writeUInt32LE(data.length, 22);
		header.writeUInt16LE(name_bytes.length, 26);
		parts.push(header, name_bytes, data);
		const entry = Buffer.alloc(46);
		entry.writeUInt32LE(0x02014b50, 0);
		entry.writeUInt16LE(20, 4);
		entry.writeUInt16LE(20, 6);
		entry.writeUInt32LE(crc, 16);
		entry.writeUInt32LE(data.length, 20);
		entry.writeUInt32LE(data.length, 24);
		entry.writeUInt16LE(name_bytes.length, 28);
		entry.writeUInt32LE(offset, 42);
		central.push(entry, name_bytes);
		offset += header.length + name_bytes.length + data.length;
	}
	const size = central.reduce((sum, part) => sum + part.length, 0);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(files.length, 8);
	end.writeUInt16LE(files.length, 10);
	end.writeUInt32LE(size, 12);
	end.writeUInt32LE(offset, 16);
	return Buffer.concat([...parts, ...central, end]);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
	const yellow = folder("YellowF1");
	const body = encode_png(red_body(decode_png(readFileSync(new URL("body.png", yellow)))));
	const wheel = readFileSync(new URL("wheel.png", yellow));
	const xml = readFileSync(new URL("car_resources.xml", yellow));
	mkdirSync(folder("RedF1"), { recursive: true });
	writeFileSync(new URL("body.png", folder("RedF1")), body);
	writeFileSync(new URL("wheel.png", folder("RedF1")), wheel);
	writeFileSync(new URL("car_resources.xml", folder("RedF1")), xml);
	writeFileSync(new URL("../RedF1.cres", folder("RedF1")), stored_zip([["body.png", body], ["car_resources.xml", xml], ["wheel.png", wheel]]));
	console.log("RedF1 written");
}
