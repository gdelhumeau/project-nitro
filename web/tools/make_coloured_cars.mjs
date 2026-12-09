// Paints the cars of the AI (red, blue, green) from the yellow one (resources/cars/YellowF1),
// with a script: the yellow of the body changes its hue, and the black, the greys and the
// wheels stay as they are; the blue stripes stay too, except on the blue car where they become
// yellow (blue on blue would not be seen). It writes resources/cars/<Name>/ and <Name>.cres (a
// zip, as the game reads it). Running it again gives the same files.
//
//   node web/tools/make_coloured_cars.mjs

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { decode_png, encode_png } from "./png.mjs";

const folder = (name) => new URL("../../resources/cars/" + name + "/", import.meta.url);

/** The cars: the hue of the body in degrees, and the hue of the stripes if they are changed */
export const CARS = {
	RedF1: { hue: 2 },
	BlueF1: { hue: 215, stripes: 50 },
	GreenF1: { hue: 125 },
	PurpleF1: { hue: 280, stripes: 50 },
	PinkF1: { hue: 330, sat: 0.55, val: 1.1 },
	OrangeF1: { hue: 24 },
	LightBlueF1: { hue: 192, sat: 0.6, val: 1.1, stripes: 50 },
	BlackF1: { hue: 0, sat: 0, val: 0.3 },
	GreyF1: { hue: 0, sat: 0, val: 0.72 }
};

function to_hsv([r, g, b]) {
	const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
	const d = max - min;
	let hue = 0;
	if (d > 0) hue = max === r ? 60 * (((g - b) / d + 6) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
	return [hue, max === 0 ? 0 : d / max, max / 255];
}

function from_hsv([hue, s, v]) {
	const f = (n) => {
		const k = (n + hue / 60) % 6;
		return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
	};
	return [f(5), f(3), f(1)];
}

/**
* The colour of a pixel of the car in another colour: the yellow (a hue between 30 and 70 degrees with some
* colour in it) takes the hue of the body (and its saturation and brightness are multiplied by sat and val: a pink is paler, a black is dark and grey), the blue of the stripes (200 to 270) takes the hue of the stripes if they
* change, and the rest stays the same.
*/
export function recolour([r, g, b, a], { hue, stripes, sat = 1, val = 1 }) {
	if (a === 0) return [r, g, b, a];
	const [h, s, v] = to_hsv([r, g, b]);
	if (s < 0.5) return [r, g, b, a];
	if (h >= 30 && h <= 70) return [...from_hsv([hue, Math.min(1, s * sat), Math.min(1, v * val)]), a];
	if (stripes !== undefined && h >= 200 && h <= 270) return [...from_hsv([stripes, s, v]), a];
	return [r, g, b, a];
}

export function coloured_body(picture, colours) {
	const pixels = picture.pixels.slice();
	for (let i = 0; i < pixels.length; i += 4) pixels.set(recolour([...pixels.slice(i, i + 4)], colours), i);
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
	const wheel = readFileSync(new URL("wheel.png", yellow));
	const xml = readFileSync(new URL("car_resources.xml", yellow));
	for (const [name, colours] of Object.entries(CARS)) {
		const body = encode_png(coloured_body(decode_png(readFileSync(new URL("body.png", yellow))), colours));
		mkdirSync(folder(name), { recursive: true });
		writeFileSync(new URL("body.png", folder(name)), body);
		writeFileSync(new URL("wheel.png", folder(name)), wheel);
		writeFileSync(new URL("car_resources.xml", folder(name)), xml);
		writeFileSync(new URL("../" + name + ".cres", folder(name)), stored_zip([["body.png", body], ["car_resources.xml", xml], ["wheel.png", wheel]]));
		console.log(name + " written");
	}
}
