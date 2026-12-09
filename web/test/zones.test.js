import test from "node:test";
import assert from "node:assert/strict";
import { SmallLevel as Level } from "./helpers.js";
import { ZONE_TYPES, tile_point, zone_at, zone_error } from "../js/Zones.js";
import { tileset_text } from "../tools/json_format.mjs";

// Tile 1 is water on its left half; the map is 4 x 2 tiles of 50 pixels
const WATER_LEFT = { type: "water", x: 0, y: 0, width: 25, height: 50 };
const TILESET = { version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" }, { image: "b.png", zones: [WATER_LEFT] }] };
const level_data = (cells) => ({ version: 1, tileset: "default", cols: 4, rows: 2, cells: cells ?? [[null, null, null, null], [null, null, null, null]] });

test("the zones are water, oil, mud and spring", () => {
	assert.deepEqual(ZONE_TYPES, ["water", "oil", "mud", "spring"]);
});

test("a zone is checked against the size of its tile", () => {
	const ok = { type: "water", x: 0, y: 0, width: 50, height: 50 };
	assert.equal(zone_error(ok, 50, 50), null);
	for (const [wrong, why] of [
		[{ ...ok, type: "lava" }, /unknown type/],
		[{ ...ok, x: 0.5 }, /not an integer/],
		[{ ...ok, width: 0 }, /has a size/],
		[{ ...ok, width: -5 }, /has a size/],
		[{ ...ok, x: -5 }, /in the tile/],
		[{ ...ok, width: 51 }, /in the tile/],
		[{ ...ok, y: 1 }, /in the tile/],
		[{ ...ok, speed: 3 }, /unknown field/],
		[null, /object/],
		[[], /object/]
	]) assert.match(zone_error(wrong, 50, 50), why, JSON.stringify(wrong));
});

test("the zone at a point is the last one painted, and its right and bottom sides are outside", () => {
	const zones = [{ type: "water", x: 0, y: 0, width: 40, height: 40 }, { type: "mud", x: 20, y: 20, width: 30, height: 10 }];
	assert.equal(zone_at(zones, 10, 10).type, "water");
	assert.equal(zone_at(zones, 25, 25).type, "mud", "painted over the water");
	assert.equal(zone_at(zones, 25, 35).type, "water");
	assert.equal(zone_at(zones, 40, 10), null, "the right side is not in the zone");
	assert.equal(zone_at([], 0, 0), null);
});

test("the zone of a tile is seen where the tile is, with the picture turned", () => {
	const cells = [[null, [1, 0], [1, 90], [1, 180]], [[1, 270], null, null, null]];
	const level = new Level();
	level.load_json(level_data(cells), TILESET);
	const type_at = (x, y) => level.zone_at(x, y)?.type ?? null;
	// Not turned: the left half of the tile at column 1 (x from 50 to 75)
	assert.equal(type_at(55, 25), "water");
	assert.equal(type_at(80, 25), null);
	// Turned by 90 degrees, as the picture is (clockwise on the screen): the left side goes to the top
	assert.equal(type_at(125, 10), "water", "top half of the tile at column 2");
	assert.equal(type_at(125, 40), null);
	// 180: the left side goes to the right
	assert.equal(type_at(190, 25), "water");
	assert.equal(type_at(155, 25), null);
	// 270: the left side goes to the bottom
	assert.equal(type_at(25, 95), "water", "bottom half of the tile at column 0, row 1");
	assert.equal(type_at(25, 55), null);
	assert.equal(type_at(-5, 5), null, "outside of the map");
	assert.equal(type_at(25, 5), null, "an empty cell");
});

test("a point goes back to the picture before the tile was turned", () => {
	assert.deepEqual(tile_point(110, 10, 2, 0, 0, 50, 50), [10, 10]);
	// The tile at column 0, turned by 90: its left side is at the top
	const [x, y] = tile_point(10, 5, 0, 0, 90, 50, 50);
	assert.ok(Math.abs(x - 5) < 1e-6 && Math.abs(y - 40) < 1e-6, x + "," + y);
});

test("the zones are read from the tile set, and a tile without zone has none", () => {
	const level = new Level();
	level.load_json(level_data(), TILESET);
	assert.deepEqual(level.tiles[1].zones, [WATER_LEFT]);
	assert.deepEqual(level.tiles[0].zones, []);
});

test("a tile with a zone which is wrong, or a level with zones of its own, is refused", () => {
	const wrong = { ...TILESET, tiles: [{ image: "a.png", zones: [{ type: "oil", x: 40, y: 0, width: 40, height: 10 }] }] };
	assert.throws(() => new Level().load_json(level_data(), wrong), /Tile 0: zone: a zone is in the tile/);
	assert.throws(() => new Level().load_json({ ...level_data(), zones: [] }, TILESET), /belong to the tiles/);
});

test("zones are added to a tile, removed and put back, and written only when there are some", () => {
	const level = new Level();
	level.load_json(level_data(), TILESET);
	assert.equal("zones" in level.to_tileset_json().tiles[0], false, "a tile without zone is written as it was");
	const first = level.add_tile_zone(0, { type: "oil", x: 0, y: 0, width: 50, height: 50 });
	const second = level.add_tile_zone(0, { type: "mud", x: 5, y: 5, width: 10, height: 10 });
	assert.deepEqual([first, second], [0, 1]);
	assert.deepEqual(level.to_tileset_json().tiles[0].zones.map((z) => z.type), ["oil", "mud"]);
	const removed = level.remove_tile_zone(0, 0);
	assert.deepEqual(level.tiles[0].zones.map((z) => z.type), ["mud"]);
	level.insert_tile_zone(0, 0, removed);
	assert.deepEqual(level.tiles[0].zones.map((z) => z.type), ["oil", "mud"], "back at its place");
	assert.throws(() => level.add_tile_zone(0, { type: "water", x: 0, y: 0, width: 500, height: 50 }), /in the tile/);
	level.remove_tile_zone(0, 1);
	level.remove_tile_zone(0, 0);
	assert.equal("zones" in level.to_tileset_json().tiles[0], false, "no zone, no key");
	const written = level.to_tileset_json();
	written.tiles[1].zones[0].x = 99;
	assert.equal(level.tiles[1].zones[0].x, 0, "what is written is a copy");
});

test("the zones of a tile are written on the line of the tile", () => {
	const text = tileset_text({ version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "tiles/TID_000.png", zones: [WATER_LEFT] }] });
	assert.match(text, /\t\t\{"image":"tiles\/TID_000.png","zones":\[\{"type":"water","x":0,"y":0,"width":25,"height":50\}\]\}\n/);
});

const tile_of = (tileset, id) => tileset.tiles.find((tile) => tile.id === id);

test("the water of the game is in its tiles: all of tile 91, the left part of tile 193", async () => {
	const { readFileSync } = await import("node:fs");
	const tileset = JSON.parse(readFileSync(new URL("../../resources/tilesets/default/tileset.json", import.meta.url), "utf8"));
	const water = (id, x, y) => zone_at(tile_of(tileset, id).zones ?? [], x, y)?.type ?? null;
	for (const [x, y] of [[0, 0], [25, 25], [49, 49]]) assert.equal(water("TID_091", x, y), "water", "91 at " + x + "," + y);
	assert.equal(water("TID_193", 5, 25), "water");
	assert.equal(water("TID_193", 45, 25), null, "the right of tile 193 is a bank");
	for (const tile of tileset.tiles) for (const zone of tile.zones ?? []) assert.equal(zone_error(zone, 50, 50), null, tile.id);
});

test("the diagonal tile 40 is walled on its grey side, with a polygon which covers the whole triangle", async () => {
	const { readFileSync } = await import("node:fs");
	const tileset = JSON.parse(readFileSync(new URL("../../resources/tilesets/default/tileset.json", import.meta.url), "utf8"));
	assert.deepEqual(tile_of(tileset, "TID_040").collision_polygons, [{ points: [[0, 0], [50, 0], [0, 50]] }]);
});
