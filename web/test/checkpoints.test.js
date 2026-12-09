import test from "node:test";
import assert from "node:assert/strict";
import { SmallLevel as Level } from "./helpers.js";
import { EditorModel } from "../js/editor/EditorModel.js";
import { checkpoint_direction, checkpoint_error, checkpoint_middle, checkpoints_error } from "../js/Checkpoints.js";

const TILESET = { version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" }] };

/** A map of 4 x 3 cells (200 x 150 pixels) */
function model(checkpoints) {
	const level = new Level();
	const cells = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => [0, 0]));
	level.load_json({ version: 1, tileset: "default", cols: 4, rows: 3, cells, ...(checkpoints ? { checkpoints } : {}) }, TILESET);
	return new EditorModel(level);
}

const G1 = { a: [50, 0], b: [50, 100] };
const G2 = { a: [100, 50], b: [150, 50] };
const G3 = { a: [0, 150], b: [200, 150] };

test("a gate is two points of the map, with a length", () => {
	assert.equal(checkpoint_error(G1, 200, 150), null);
	assert.match(checkpoint_error({ a: [0, 0], b: [0, 0] }, 200, 150), /length/);
	assert.match(checkpoint_error({ a: [0, 0], b: [201, 0] }, 200, 150), /point of the map/);
	assert.match(checkpoint_error({ a: [0, 0], b: [1.5, 0] }, 200, 150), /point of the map/);
	assert.match(checkpoint_error({ a: [0, 0], b: [5, 0], c: 1 }, 200, 150), /unknown field c/);
	assert.match(checkpoints_error([G1, { a: [0, 0] }], 200, 150), /^checkpoint 2: /);
	assert.equal(checkpoints_error([], 200, 150), null);
});

test("the course goes to the left of the walk from a to b (y going down)", () => {
	assert.deepEqual(checkpoint_direction({ a: [0, 0], b: [10, 0] }), [0, -1], "walking right, the left is up");
	assert.deepEqual(checkpoint_direction({ a: [50, 0], b: [50, 100] }).map(Math.round), [1, 0], "walking down, the left is the east");
	assert.deepEqual(checkpoint_middle(G2), [125, 50]);
});

test("a level keeps its gates through a save and a load, and has none by default", () => {
	assert.deepEqual(model().level.checkpoints, []);
	assert.equal("checkpoints" in model().level.to_json(), false, "a level without gates is the file it was");
	const { level } = model([G1, G2]);
	assert.deepEqual(level.to_json().checkpoints, [G1, G2]);
	assert.throws(() => model([{ a: [0, 0], b: [0, 0] }]), /Checkpoints: checkpoint 1/);
});

test("the editor adds, moves, removes and reorders gates, and takes each back", () => {
	const m = model();
	const gates = () => m.level.checkpoints.map(({ a, b }) => [...a, ...b].join(","));
	assert.equal(m.add_checkpoint(G1.a, G1.b), true);
	assert.equal(m.add_checkpoint(G2.a, G2.b), true);
	assert.equal(m.add_checkpoint(G3.a, G3.b), true);
	assert.deepEqual(gates(), ["50,0,50,100", "100,50,150,50", "0,150,200,150"]);
	assert.equal(m.add_checkpoint([5, 5], [5, 5]), false, "no length");
	assert.equal(m.move_checkpoint(1, [100, 50], [150, 50]), false, "nothing changes");
	assert.equal(m.move_checkpoint(1, [100, 0], [150, 0]), true);
	assert.equal(m.reorder_checkpoint(2, 0), true);
	assert.deepEqual(gates(), ["0,150,200,150", "50,0,50,100", "100,0,150,0"]);
	assert.equal(m.reorder_checkpoint(0, 0), false);
	assert.equal(m.reorder_checkpoint(0, 3), false);
	assert.equal(m.remove_checkpoint(1), true);
	assert.equal(m.remove_checkpoint(5), false);
	assert.deepEqual(gates(), ["0,150,200,150", "100,0,150,0"]);
	// Everything is taken back, in the opposite order, then done again
	assert.equal(m.undo(), "checkpoints");
	assert.deepEqual(gates(), ["0,150,200,150", "50,0,50,100", "100,0,150,0"]);
	m.undo();
	assert.deepEqual(gates(), ["50,0,50,100", "100,0,150,0", "0,150,200,150"]);
	m.undo();
	assert.deepEqual(gates(), ["50,0,50,100", "100,50,150,50", "0,150,200,150"]);
	m.redo(); m.redo();
	assert.deepEqual(gates(), ["0,150,200,150", "50,0,50,100", "100,0,150,0"]);
	m.redo();
	assert.deepEqual(gates(), ["0,150,200,150", "100,0,150,0"]);
	while (m.can_undo()) m.undo();
	assert.deepEqual(gates(), []);
});

test("gates are part of the level for the save: they make it modified, and saving makes it clean", () => {
	const m = model();
	assert.equal(m.modified, false);
	m.add_checkpoint(G1.a, G1.b);
	assert.equal(m.level_modified, true);
	assert.equal(m.tileset_modified, false, "they are not in the tile set");
	m.mark_saved();
	assert.equal(m.modified, false);
	m.undo();
	assert.equal(m.level_modified, true, "taking back what was saved is a change");
});

test("the ends of a gate are put on a grid of 5 pixels, inside the map", () => {
	const m = model();
	assert.deepEqual(m.snap_checkpoint_point(52, 98), [50, 100]);
	assert.deepEqual(m.snap_checkpoint_point(-30, 400), [0, 150]);
	assert.deepEqual(m.snap_checkpoint_point(203, 3), [200, 5]);
});
