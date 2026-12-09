import test from "node:test";
import assert from "node:assert/strict";
import { dedupe_tiles, turn_picture, turn_shapes } from "../tools/dedupe_tiles.mjs";

const SIZE = 4;
// A picture which looks different when it is turned: a number in each pixel
const picture = (seed) => Uint8Array.from({ length: SIZE * SIZE * 4 }, (_, i) => (i >> 2) * 7 + seed + (i & 3) * 3);
const turned = (pixels, times) => { for (let i = 0; i < times; ++i) pixels = turn_picture(pixels, SIZE); return pixels; };
const tile = (id, extra = {}) => ({ id, image: "tiles/" + id + ".png", ...extra });
const set = (...tiles) => ({ version: 2, tile_width: SIZE, tile_height: SIZE, tiles });
const level = (...cells) => ({ version: 2, tileset: "default", cols: cells.length, rows: 1, cells: [cells] });

test("a picture turned four times is the same, and a quarter turn is clockwise", () => {
	const p = picture(1);
	assert.deepEqual(turned(p, 4), p);
	// The top left pixel goes to the top right
	assert.deepEqual(turned(p, 1).subarray((SIZE - 1) * 4, SIZE * 4), p.subarray(0, 4));
});

test("a tile which is another tile turned is removed, and its cells show the same thing", () => {
	const a = picture(1);
	const pictures = new Map([["A", a], ["B", turned(a, 2)], ["C", picture(50)], ["D", turned(a, 1)], ["E", a]]);
	const tileset = set(tile("A"), tile("B"), tile("C"), tile("D"), tile("E"));
	const { tileset: out, levels, removed, kept } = dedupe_tiles(tileset, pictures, [level(["B", 90], ["C", 0], ["D", 270], ["E", 0], ["A", 90], null)]);
	assert.deepEqual(out.tiles.map((t) => t.id), ["A", "C"]);
	assert.deepEqual(removed.map(({ id, same_as, degrees }) => [id, same_as, degrees]), [["B", "A", 180], ["D", "A", 90], ["E", "A", 0]]);
	assert.deepEqual(kept, []);
	assert.deepEqual(levels[0].cells[0], [["A", 270], ["C", 0], ["A", 0], ["A", 0], ["A", 90], null], "B at 90 is A at 180 + 90; D at 270 is A at 90 + 270");
	assert.equal(tileset.tiles.length, 5, "what was given is not changed");
});

test("a tile whose picture is only symmetric with itself is not mistaken for another", () => {
	const pictures = new Map([["A", picture(1)], ["B", picture(2)]]);
	const { removed } = dedupe_tiles(set(tile("A"), tile("B")), pictures, []);
	assert.deepEqual(removed, []);
});

test("the shapes of a tile turn with it", () => {
	const wall = tile("A", { collision_boxes: [{ x: 3, y: 1, width: 2, height: 1, angle: 0 }], zones: [{ type: "water", x: 0, y: 0, width: 2, height: 4 }], collision_polygons: [{ points: [[0, 0], [2, 0], [0, 2]] }] });
	const quarter = turn_shapes(wall, 90, SIZE);
	assert.deepEqual(quarter.zones, [{ type: "water", x: 0, y: 0, width: 4, height: 2 }], "the left half goes to the top half");
	assert.deepEqual(quarter.collision_boxes, [{ x: 3, y: 3, width: 2, height: 1, angle: 90 }]);
	assert.deepEqual(quarter.collision_polygons[0].points, [[4, 0], [4, 2], [2, 0]]);
	assert.deepEqual(turn_shapes({ ...wall, ...quarter }, -90, SIZE).zones, wall.zones, "turned back");
});

test("the shapes of the copy go to the original, turned back, when it has none", () => {
	const a = picture(1);
	const original = tile("A");
	const copy = tile("B", { tags: ["wall"], zones: [{ type: "mud", x: 2, y: 0, width: 2, height: 4 }] });
	const { tileset } = dedupe_tiles(set(original, copy), new Map([["A", a], ["B", turned(a, 1)]]), []);
	assert.deepEqual(tileset.tiles, [tile("A", { tags: ["wall"], zones: [{ type: "mud", x: 0, y: 0, width: 4, height: 2 }] })]);
});

test("the original keeps its shapes, and the copy gets the same ones when it had none", () => {
	const a = picture(1);
	const zones = [{ type: "oil", x: 0, y: 0, width: 4, height: 2 }];
	const { tileset, removed } = dedupe_tiles(set(tile("A", { zones }), tile("B")), new Map([["A", a], ["B", turned(a, 2)]]), []);
	assert.equal(removed.length, 1);
	assert.deepEqual(tileset.tiles, [tile("A", { zones })]);
});

test("two tiles with shapes which say the same thing are merged, and ones which differ are kept and said", () => {
	const a = picture(1);
	const pictures = new Map([["A", a], ["B", turned(a, 2)], ["C", turned(a, 2)]]);
	const top = [{ type: "water", x: 0, y: 0, width: 4, height: 2 }];
	const bottom = [{ type: "water", x: 0, y: 2, width: 4, height: 2 }];
	const same = dedupe_tiles(set(tile("A", { zones: top }), tile("B", { zones: bottom })), pictures, []);
	assert.deepEqual(same.removed.map((r) => r.id), ["B"], "B is A turned by 180: its bottom half is the top half of A");
	const other = dedupe_tiles(set(tile("A", { zones: top }), tile("C", { zones: top })), pictures, []);
	assert.deepEqual(other.removed, []);
	assert.equal(other.kept[0].id, "C");
	assert.match(other.kept[0].why, /not the ones of A/);
	assert.equal(other.tileset.tiles.length, 2);
});
