import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode_png } from "../tools/png.mjs";
import { draw_surface_tiles, SIZE, SURFACE_TILES, tile_id } from "../tools/make_surface_tiles.mjs";

const folder = new URL("../../resources/tilesets/default/", import.meta.url);
const asphalt = decode_png(readFileSync(new URL("tiles/TID_000.png", folder)));

test("the tiles of oil and mud have the size of a tile and always come out the same", () => {
	const first = draw_surface_tiles(asphalt);
	assert.equal(first.length, SURFACE_TILES.length);
	for (const { width, height } of first) assert.deepEqual([width, height], [SIZE, SIZE]);
	assert.deepEqual(draw_surface_tiles(asphalt).map((p) => [...p.pixels]), first.map((p) => [...p.pixels]));
});

test("the tiles to put side by side join: the left side goes with the right side, and the top with the bottom", () => {
	const [mud, , oil] = draw_surface_tiles(asphalt);
	const pixel = ({ pixels }, x, y) => [...pixels.subarray((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3)];
	const gap = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);
	for (const tile of [mud, oil]) {
		let seam = 0, inside = 0;
		for (let i = 0; i < SIZE; ++i) {
			seam += gap(pixel(tile, SIZE - 1, i), pixel(tile, 0, i)) + gap(pixel(tile, i, SIZE - 1), pixel(tile, i, 0));
			inside += gap(pixel(tile, 24, i), pixel(tile, 25, i)) + gap(pixel(tile, i, 24), pixel(tile, i, 25));
		}
		assert.ok(seam < inside * 1.5 + 50, "seam " + seam + " against " + inside);
	}
});

test("the files of the tile set are what the script draws, with the tags which sort them", () => {
	const tileset = JSON.parse(readFileSync(new URL("tileset.json", folder), "utf8"));
	draw_surface_tiles(asphalt).forEach((picture, i) => {
		const tile = tileset.tiles.find(({ id }) => id === tile_id(i));
		assert.deepEqual(tile.tags, SURFACE_TILES[i].tags);
		const file = decode_png(readFileSync(new URL(tile.image, folder)));
		assert.deepEqual([...file.pixels], [...picture.pixels], tile.image);
	});
});
