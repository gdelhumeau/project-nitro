import test from "node:test";
import assert from "node:assert/strict";
import { CL_ResourceManager } from "../js/clanlib.js";
import { Level } from "../js/Level.js";
import { load_level, open_resource, parse_xml } from "./helpers.js";

function count(level) {
	let tiles = 0;
	let boxes = 0;
	for (let col = 0; col < level.nb_cols; ++col) {
		for (let row = 0; row < level.nb_rows; ++row) {
			for (const { tile } of level.get_map_tile(col, row)) {
				++tiles;
				boxes += tile.collision_boxes.length;
			}
		}
	}
	return { tiles, boxes };
}

test("kazu-keph is read with its collision boxes", async () => {
	const level = await load_level("kazu-keph");
	assert.deepEqual([level.nb_cols, level.nb_rows, level.tiles_width, level.tiles_height], [100, 100, 50, 50]);
	assert.equal(level.tiles.length, 121);
	assert.deepEqual(count(level), { tiles: 10000, boxes: 1470 });
	assert.deepEqual(level.warnings, ["Tile 59: collision-line is not supported"]);
});

test("the older level kazu is read too, it has no box", async () => {
	const level = await load_level("kazu");
	assert.deepEqual([level.nb_cols, level.nb_rows, level.tiles.length], [90, 90, 192]);
	assert.deepEqual(count(level), { tiles: 3711, boxes: 0 });
});

test("every tile picture named by a level is in its archive", async () => {
	const level = await load_level("kazu-keph");
	const vfs = open_resource("levels/kazu-keph.lvl");
	for (const tile of level.tiles) {
		const bytes = await vfs.read_file(tile.image_file);
		assert.deepEqual([...bytes.subarray(1, 4)], [..."PNG"].map((c) => c.charCodeAt(0)));
	}
});

test("a rotation written 260 by the editor means 270", () => {
	const level = new Level();
	level.load_xml(parse_xml(`<level><tiles width="50" height="50"><tile id="TID_000" image="a.png" /></tiles>
		<map nbCols="1" nbRows="1"><mapTile tile="TID_000" pos="0,0" rotation="260" /></map></level>`));
	assert.equal(level.get_map_tile(0, 0)[0].rotation, 270);
});

test("a level without its own tiles is refused", () => {
	assert.throws(() => new Level().load_xml(parse_xml('<level tileset="default"><map nbCols="1" nbRows="1" /></level>')),
		/embedded tiles/);
});

test("the resources of the car are read", async () => {
	const vfs = open_resource("cars/YellowF1.cres");
	const resources = new CL_ResourceManager(parse_xml(await vfs.read_text("car_resources.xml")));
	assert.equal(resources.get_image_file("sprites/body"), "body.png");
	assert.equal(resources.get_integer_resource("informations/center-x", 0), 32);
});
