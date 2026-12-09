import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Level } from "../js/Level.js";
import { TileSetBuilder, level_json, migrate_level, tileset_json } from "../tools/migrate_to_tileset.mjs";
import { load_level, open_resource, parse_xml } from "./helpers.js";

const LEVELS = ["kazu", "kazu-keph"];
const resource = (path) => new URL("../../resources/" + path, import.meta.url);
const read_json = (path) => JSON.parse(readFileSync(resource(path), "utf8"));

function load(name) {
	const data = read_json("levels/" + name + ".json");
	const level = new Level();
	level.load_json(data, read_json("tilesets/" + data.tileset + "/tileset.json"));
	return level;
}

const picture_of = (tile) => readFileSync(resource("tilesets/default/" + tile.image_file));

for (const name of LEVELS) {
	test(name + ": every cell shows the same picture, with the same rotation, as in the .lvl file", async () => {
		const level = load(name);
		const old = await load_level(name);
		const vfs = open_resource("levels/" + name + ".lvl");
		assert.deepEqual([level.nb_cols, level.nb_rows], [old.nb_cols, old.nb_rows]);
		for (let col = 0; col < old.nb_cols; ++col) {
			for (let row = 0; row < old.nb_rows; ++row) {
				const before = old.get_map_tile(col, row);
				const after = level.get_map_tile(col, row);
				assert.equal(after.length, before.length, col + "," + row);
				for (const [i, { tile, rotation }] of before.entries()) {
					assert.equal(after[i].rotation, rotation, col + "," + row);
					const original = await vfs.read_file(tile.image_file);
					assert.ok(Buffer.from(original).equals(picture_of(after[i].tile)), col + "," + row);
				}
			}
		}
	});
}

test("the collision boxes of kazu-keph are the same as in its .lvl file", async () => {
	const level = load("kazu-keph");
	const old = await load_level("kazu-keph");
	for (let col = 0; col < old.nb_cols; ++col) {
		for (let row = 0; row < old.nb_rows; ++row) {
			assert.deepEqual(level.get_map_tile(col, row)[0].tile.collision_boxes, old.get_map_tile(col, row)[0].tile.collision_boxes);
		}
	}
});

test("kazu, which had no collision box, gets the ones of its tiles", () => {
	const level = load("kazu");
	let boxes = 0;
	for (let col = 0; col < level.nb_cols; ++col) {
		for (let row = 0; row < level.nb_rows; ++row) {
			for (const { tile } of level.get_map_tile(col, row)) boxes += tile.collision_boxes.length;
		}
	}
	assert.ok(boxes > 0);
});

test("the tile set keeps the tags of the editor and has every picture once for each tile", () => {
	const tileset = read_json("tilesets/default/tileset.json");
	const tags = tileset.tiles.flatMap((tile) => tile.tags ?? []);
	for (const [tag, count] of Object.entries({ arrows: 2, grass: 25, pavement: 42, tree: 8, water: 1 })) {
		assert.equal(tags.filter((t) => t === tag).length, count, tag);
	}
	assert.deepEqual(tileset.tiles[91].tags, ["water"]);
	tileset.tiles.forEach((tile, i) => {
		assert.equal(tile.image, "tiles/TID_" + String(i).padStart(3, "0") + ".png");
		assert.deepEqual([...picture_of({ image_file: tile.image }).subarray(1, 4)], [..."PNG"].map((c) => c.charCodeAt(0)));
	});
});

test("a tile of a level whose picture is in the tile set is the same tile; a new picture is added", async () => {
	const builder = new TileSetBuilder(50, 50);
	const a = new Uint8Array([1, 2, 3]);
	const b = new Uint8Array([4, 5, 6]);
	assert.equal(builder.add(a, { tags: ["grass"] }), 0);
	assert.equal(builder.add(b, {}), 1);
	assert.equal(builder.add(new Uint8Array([1, 2, 3]), { tags: ["tree"], collision_boxes: [{ x: 1, y: 1, width: 2, height: 2, angle: 0 }] }), 0);
	assert.deepEqual(builder.tiles[0].tags, ["grass", "tree"]);
	assert.equal(builder.tiles[0].collision_boxes.length, 1);
	assert.equal(builder.tiles.length, 2);
	assert.throws(() => builder.add(a, { collision_boxes: [{ x: 9, y: 9, width: 2, height: 2, angle: 0 }] }), /two different sets/);
});

test("the migration refuses a map tile written twice and a rotation which is not a quarter turn", async () => {
	const lvl = (cells) => zip_of_level(`<level><tiles width="50" height="50"><tile id="TID_000" image="a.png" /></tiles>
		<map nbCols="1" nbRows="1">${cells}</map></level>`);
	const builder = () => new TileSetBuilder(50, 50);
	await assert.rejects(migrate_level(await lvl('<mapTile tile="TID_000" pos="0,0" /><mapTile tile="TID_000" pos="0,0" />'), builder()), /Two tiles/);
	await assert.rejects(migrate_level(await lvl('<mapTile tile="TID_000" pos="0,0" rotation="45" />'), builder()), /Rotation 45/);
	const level = await migrate_level(await lvl('<mapTile tile="TID_000" pos="0,0" rotation="260" />'), builder());
	assert.deepEqual(level.cells, [[[0, 270]]]);
});

test("the JSON files are written with one tile, or one row of the map, per line", () => {
	const builder = new TileSetBuilder(50, 50);
	builder.add(new Uint8Array([1]), {});
	assert.match(tileset_json(builder), /"tiles": \[\n\t\t\{"image":"tiles\/TID_000.png"\}\n\t\]/);
	assert.match(level_json("default", { cols: 1, rows: 1, cells: [[null]] }), /"cells": \[\n\t\t\[null\]\n\t\]/);
});

test("a level.json of another version, with a wrong map size or a wrong tile is refused", () => {
	const tileset = { version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png", tags: ["water"] }] };
	const data = { version: 1, tileset: "default", cols: 2, rows: 1, cells: [[null, [0, 90]]] };
	const level = new Level();
	level.load_json(data, tileset);
	assert.deepEqual(level.get_map_tile(0, 0), []);
	assert.equal(level.get_map_tile(1, 0)[0].rotation, 90);
	assert.deepEqual(level.tiles[0].tags, ["water"]);
	assert.throws(() => new Level().load_json({ ...data, version: 2 }, tileset), /version/);
	assert.throws(() => new Level().load_json({ ...data, cells: [[null]] }, tileset), /not 2 x 1/);
	assert.throws(() => new Level().load_json({ ...data, cells: [[null, [3, 0]]] }, tileset), /Invalid map tile/);
});

/** A .lvl file in memory: a zip with a level.xml and a picture, stored without compression */
async function zip_of_level(xml) {
	const files = { "level.xml": new TextEncoder().encode(xml), "a.png": new Uint8Array([137, 80, 78, 71]) };
	const parts = [];
	const directory = [];
	let offset = 0;
	const u16 = (n) => [n & 255, n >> 8 & 255];
	const u32 = (n) => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24];
	for (const [name, bytes] of Object.entries(files)) {
		const name_bytes = new TextEncoder().encode(name);
		const header = [...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(bytes.length), ...u32(bytes.length), ...u16(name_bytes.length), ...u16(0)];
		parts.push(Uint8Array.from(header), name_bytes, bytes);
		directory.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(bytes.length), ...u32(bytes.length), ...u16(name_bytes.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name_bytes);
		offset += header.length + name_bytes.length + bytes.length;
	}
	const size = directory.reduce((n, d) => n + d.length, 0);
	const end = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(2), ...u16(2), ...u32(size), ...u32(offset), ...u16(0)]);
	return Buffer.concat([...parts, ...directory, end]);
}
