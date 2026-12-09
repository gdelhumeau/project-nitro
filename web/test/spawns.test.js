import test from "node:test";
import assert from "node:assert/strict";
import { SmallLevel as Level } from "./helpers.js";
import { EditorModel } from "../js/editor/EditorModel.js";
import { draw_spawns, spawn_direction, spawn_error, spawn_placement, spawns_error } from "../js/Spawns.js";

const TILESET = { version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" }] };

/** A map of 4 x 3 cells (200 x 150 pixels) */
function model(spawns) {
	const level = new Level();
	const cells = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => [0, 0]));
	level.load_json({ version: 1, tileset: "default", cols: 4, rows: 3, cells, ...(spawns ? { spawns } : {}) }, TILESET);
	return new EditorModel(level);
}

const S1 = { x: 50, y: 50, angle: 0 };
const S2 = { x: 100, y: 100, angle: 90 };

test("a start is a point of the map and a way in whole degrees", () => {
	assert.equal(spawn_error(S1, 200, 150), null);
	assert.match(spawn_error({ ...S1, x: 201 }, 200, 150), /x/);
	assert.match(spawn_error({ ...S1, y: 1.5 }, 200, 150), /y/);
	assert.match(spawn_error({ ...S1, angle: 360 }, 200, 150), /angle/);
	assert.match(spawn_error({ ...S1, angle: -1 }, 200, 150), /angle/);
	assert.match(spawn_error({ ...S1, speed: 3 }, 200, 150), /unknown/);
	assert.match(spawns_error([S1, { x: 1 }], 200, 150), /^spawn 2: /);
	assert.equal(spawns_error([], 200, 150), null);
	assert.ok(spawns_error(Array.from({ length: 31 }, () => S1), 200, 150));
});

test("the way of a start is the way the car looks: 0 is the right of the map, 90 the bottom", () => {
	const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " ~ " + b);
	const [right, down] = [spawn_direction({ angle: 0 }), spawn_direction({ angle: 90 })];
	near(right[0], 1); near(right[1], 0); near(down[0], 0); near(down[1], 1);
	// In the physics world a car at the start of the game looks to the right with the angle -PI/2; y goes up
	const place = spawn_placement({ x: 300, y: 200, angle: 0 });
	assert.deepEqual(place.position, { x: 30, y: -20 });
	near(place.angle, -Math.PI / 2);
	const down_place = spawn_placement({ x: 0, y: 0, angle: 90 });
	// A car which looks to the bottom of the map goes towards y smaller in the world: its heading is (-sin, cos) = (0, -1)
	near(-Math.sin(down_place.angle), 0); near(Math.cos(down_place.angle), -1);
});

test("the places are drawn by chance: each one once, the same draw with the same random, another with another", () => {
	const places = Array.from({ length: 6 }, (_, i) => ({ x: i, y: 0, angle: 0 }));
	let seed = 5;
	const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
	const drawn = draw_spawns(places, random);
	assert.deepEqual(drawn.map(({ x }) => x).sort(), [0, 1, 2, 3, 4, 5]);
	assert.equal(places[0].x, 0, "the list of the level is not changed");
	seed = 5;
	assert.deepEqual(draw_spawns(places, random), drawn);
	const orders = new Set();
	for (let i = 0; i < 20; ++i) orders.add(draw_spawns(places).map(({ x }) => x).join());
	assert.ok(orders.size > 5, "chance gives many orders: " + orders.size);
});

test("a level keeps its starts, and has none by default (the file is then as it was)", () => {
	assert.deepEqual(model().level.spawns, []);
	assert.equal("spawns" in model().level.to_json(), false);
	assert.deepEqual(model([S1, S2]).level.to_json().spawns, [S1, S2]);
	assert.throws(() => model([{ x: 1, y: 1, angle: 400 }]), /Spawns/);
});

test("the editor adds, moves and removes starts, and undo and redo take them back", () => {
	const m = model();
	assert.equal(m.add_spawn(S1), true);
	assert.equal(m.add_spawn({ ...S2, x: 999 }), false, "outside of the map");
	assert.equal(m.add_spawn(S2), true);
	assert.equal(m.modified, true);
	assert.equal(m.move_spawn(0, S1), false, "nothing changes");
	assert.equal(m.move_spawn(0, { ...S1, angle: 180 }), true);
	assert.equal(m.remove_spawn(1), true);
	assert.deepEqual(m.level.spawns, [{ ...S1, angle: 180 }]);
	assert.equal(m.undo(), "spawns");
	assert.deepEqual(m.level.spawns, [{ ...S1, angle: 180 }, S2]);
	m.undo();
	assert.deepEqual(m.level.spawns, [S1, S2]);
	m.undo(); m.undo();
	assert.deepEqual(m.level.spawns, []);
	assert.equal(m.modified, false, "all taken back: as saved");
	m.redo();
	assert.deepEqual(m.level.spawns, [S1]);
	m.mark_saved();
	assert.equal(m.modified, false);
});

test("the editor puts a start on the grid, inside the map, with the way in steps of 15 degrees", () => {
	const m = model();
	assert.deepEqual(m.snap_spawn(52, 48, 22), { x: 50, y: 50, angle: 15 });
	assert.deepEqual(m.snap_spawn(-30, 999, -10), { x: 0, y: 150, angle: 345 });
	assert.equal(m.snap_spawn(0, 0, 359).angle, 0);
});

test("the start line is a chequered strip with black and white squares in turn, and flags at both ends", async () => {
	const { chequers, draw_start_line, draw_start_flags } = await import("../js/StartLine.js");
	const { columns, squares } = chequers(60);
	assert.equal(columns, 10);
	assert.equal(squares.length, columns * 2);
	for (const a of squares) for (const b of squares) {
		if (Math.abs(a.column - b.column) + Math.abs(a.row - b.row) === 1) assert.notEqual(a.white, b.white, "neighbours have another colour");
	}
	const calls = [];
	const gc = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); }, set: (_, name, value) => { calls.push(["set " + name, value]); return true; } });
	draw_start_line(gc, { a: [100, 100], b: [100, 160] }, 0, 0);
	assert.equal(calls.filter(([name]) => name === "fillRect").length, 20);
	assert.deepEqual(calls.find(([name]) => name === "translate"), ["translate", 100, 100], "it starts at the end a of the gate");
	calls.length = 0;
	draw_start_flags(gc, { a: [100, 100], b: [100, 160] }, 0, 0, 1);
	assert.equal(calls.filter(([name]) => name === "arc").length, 2, "a pole at each end");
	assert.ok(calls.filter(([name]) => name === "fillRect").length >= 24, "a flag at each end");
	assert.equal(calls.filter(([name]) => name === "save").length, calls.filter(([name]) => name === "restore").length);
});
