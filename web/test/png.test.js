import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode_png, encode_png } from "../tools/png.mjs";

test("a picture goes through the PNG and comes back the same", () => {
	const pixels = Uint8Array.from({ length: 5 * 3 * 4 }, (_, i) => (i * 37 + 11) & 255);
	const picture = decode_png(encode_png({ width: 5, height: 3, pixels }));
	assert.deepEqual([picture.width, picture.height], [5, 3]);
	assert.deepEqual([...picture.pixels], [...pixels]);
});

test("the PNG files of the game are read, with every filter of their rows", () => {
	for (const name of ["TID_000", "TID_056", "TID_091"]) {
		const picture = decode_png(readFileSync(new URL("../../resources/tilesets/default/tiles/" + name + ".png", import.meta.url)));
		assert.deepEqual([picture.width, picture.height], [50, 50], name);
		assert.ok(picture.pixels.some((v) => v !== 0), name);
	}
	// Reading and writing again keeps the pixels of a file made by another program
	const file = readFileSync(new URL("../../resources/tilesets/default/tiles/TID_000.png", import.meta.url));
	const picture = decode_png(file);
	assert.deepEqual([...decode_png(encode_png(picture)).pixels], [...picture.pixels]);
});

test("what is not a PNG, or a PNG which is not 8 bits, is refused", () => {
	assert.throws(() => decode_png(Buffer.from("not a picture")), /Not a PNG/);
	const wrong = Buffer.from(encode_png({ width: 1, height: 1, pixels: new Uint8Array(4) }));
	wrong[24] = 16; // the bit depth, in the header
	assert.throws(() => decode_png(wrong), /8 bits/);
	assert.throws(() => encode_png({ width: 2, height: 2, pixels: new Uint8Array(4) }), /fit the size/);
});
