import test from "node:test";
import assert from "node:assert/strict";
import { CL_InputContext, CL_KEY_UP, CL_KEY_DOWN, CL_KEY_LEFT, CL_KEY_RIGHT } from "../js/clanlib.js";
import { PhysicsEngine, tile_boxes, tile_polygons } from "../js/PhysicsEngine.js";
import { Car } from "../js/Car.js";
import { scroll_axis, ease } from "../js/WorldDisplay.js";
import { box_from_wall } from "../js/Boxes.js";
import { SmallLevel as Level } from "./helpers.js";
import { SafePlaces } from "../js/SafePlaces.js";
import { load_level } from "./helpers.js";

const close = (actual, expected, tolerance = 1e-6) =>
	assert.ok(Math.abs(actual - expected) <= tolerance, actual + " is not close to " + expected);

// A wall along the top of its tile
const wall = { collision_boxes: [{ x: 25, y: 3, width: 50, height: 5 }] };

test("the box of a tile turns with its picture, clockwise", () => {
	const expected = { 0: [2.5, -0.3], 90: [4.7, -2.5], 180: [2.5, -4.7], 270: [0.3, -2.5] };
	for (const [rotation, [x, y]] of Object.entries(expected)) {
		const [box] = tile_boxes(wall, Number(rotation), 0, 0, 50, 50);
		close(box.x, x);
		close(box.y, y);
		assert.deepEqual([box.half_width, box.half_height], [2.5, 0.25]);
	}
});

test("the box of a tile follows its cell", () => {
	const [box] = tile_boxes(wall, 0, 2, 3, 50, 50);
	close(box.x, 12.5);
	close(box.y, -15.3);
});

function new_car(level) {
	const engine = new PhysicsEngine();
	const car = new Car();
	car.init({ set_alpha() {}, draw() {} });
	car.init_physics(engine);
	if (level) engine.init_level(level);
	engine.set_car(car);
	const ic = new CL_InputContext(() => []);
	/** Hold some keys during a time */
	const drive = (seconds, ...keys) => {
		ic.get_keyboard().release_all();
		for (const key of keys) ic.get_keyboard().press(key);
		car.events(ic);
		for (let i = 0; i < seconds * 80; ++i) engine.step();
	};
	return { engine, car, drive };
}

test("the car stays still without a key", () => {
	const { car, drive } = new_car();
	drive(1);
	close(car.get_position().x, 30, 1e-3);
	close(car.get_position().y, -30, 1e-3);
});

test("up drives straight to the right of the screen", () => {
	const { car, drive } = new_car();
	drive(1, CL_KEY_UP);
	assert.ok(car.get_position().x > 43);
	close(car.get_position().y, -30, 1);
	close(car.get_angle(), -Math.PI / 2, 0.05);
});

test("down drives backwards", () => {
	const { car, drive } = new_car();
	drive(1, CL_KEY_DOWN);
	assert.ok(car.get_position().x < 20);
});

test("left turns to the left, right to the right", () => {
	for (const [key, side] of [[CL_KEY_LEFT, 1], [CL_KEY_RIGHT, -1]]) {
		const { car, drive } = new_car();
		drive(0.5, CL_KEY_UP);
		drive(0.5, CL_KEY_UP, key);
		assert.ok((car.get_angle() + Math.PI / 2) * side > 0.2);
		assert.ok((car.get_position().y + 30) * side > 0.5);
	}
});

test("at full lock the car turns in a circle of 10 to 14 metres of radius", () => {
	const { car, drive } = new_car();
	drive(1, CL_KEY_UP);
	drive(5, CL_KEY_UP, CL_KEY_LEFT);
	const radius = car.get_speed() / car._p_body.getAngularVelocity();
	assert.ok(radius > 9.5 && radius < 14.5, "radius: " + radius);
});

test("the stick turns the wheels in proportion", () => {
	const turned = (stick) => {
		const { engine, car } = new_car();
		const ic = new CL_InputContext(() => []);
		ic.get_keyboard().press(CL_KEY_UP);
		ic.set_stick(stick);
		car.events(ic);
		for (let i = 0; i < 80; ++i) engine.step();
		return car.get_angle() + Math.PI / 2;
	};
	const [half, full] = [turned(-0.5), turned(-1)];
	assert.ok(half > 0.3 && full > half * 1.4, "half " + half + ", full " + full);
	close(turned(0.5), -half, 0.02);
	close(turned(1), -full, 0.02);
	close(turned(0), 0, 0.05);
});

test("the throttle stick gives as much as it is pushed", () => {
	const driven = (throttle) => {
		const { engine, car } = new_car();
		const ic = new CL_InputContext(() => []);
		const start = car.get_position().x;
		ic.set_throttle(throttle);
		car.events(ic);
		for (let i = 0; i < 80; ++i) engine.step();
		return car.get_position().x - start;
	};
	const [half, full] = [driven(0.5), driven(1)];
	assert.ok(half > 5 && full > half * 1.5, "half " + half + ", full " + full);
	assert.ok(driven(-1) < -5, "pulled down, it goes backwards");
	close(driven(0), 0, 0.01);
});

test("a gamepad drives too", () => {
	const { engine, car } = new_car();
	const buttons = [{ pressed: true }, { pressed: false }];
	const ic = new CL_InputContext(() => [null, { axes: [0], buttons }]);
	ic.update_pad();
	car.events(ic);
	for (let i = 0; i < 80; ++i) engine.step();
	assert.ok(car.get_position().x > 43);
});

test("the car stops against a wall", () => {
	const level = {
		nb_cols: 20, nb_rows: 12, tiles_width: 50, tiles_height: 50,
		get_map_width: () => 1000, get_map_height: () => 600,
		get_map_tile: () => [],
		zone_at: () => null,
		zone_hit_at: () => null
	};
	const { car, drive } = new_car(level);
	drive(5, CL_KEY_UP);
	assert.ok(car.get_position().x > 90 && car.get_position().x < 100, "x = " + car.get_position().x);
});

test("the same keys always give the same run on the real level", async () => {
	const level = await load_level("kazu-keph");
	const run = () => {
		const { car, drive } = new_car(level);
		drive(2, CL_KEY_UP);
		drive(2, CL_KEY_UP, CL_KEY_RIGHT);
		drive(2, CL_KEY_UP);
		return [car.get_position().x, car.get_position().y, car.get_angle()];
	};
	const first = run();
	assert.deepEqual(run(), first);
	assert.ok(first[0] > 0 && first[0] < 500 && first[1] < 0 && first[1] > -500, "inside the map: " + first);
});

test("a skid leaves traces which stay limited", () => {
	const { car, drive } = new_car();
	drive(4, CL_KEY_UP);
	assert.equal(car.tire_tracks_rl.tracks.length, 0, "no trace in a straight line");
	drive(1, CL_KEY_UP, CL_KEY_LEFT);
	const tracks = car.tire_tracks_rl.tracks.length;
	assert.ok(tracks > 0 && tracks <= 100, "tracks: " + tracks);
});

test("the scrolling keeps the car near the middle, inside the map", () => {
	assert.equal(scroll_axis(800, 100, 400, 5000), 100);
	close(scroll_axis(800, 100, 500, 5000), 160);
	assert.equal(scroll_axis(800, 100, 100, 5000), 0);
	assert.equal(scroll_axis(800, 4190, 600, 5000), 4200);
});

// A map of 10 x 10 tiles (the car starts at 30 m, 30 m): tile 1 is a solid block, tile 0 is nothing
function small_level(solid_cells = []) {
	const level = new Level();
	const cells = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => [0, 0]));
	for (const [col, row] of solid_cells) cells[row][col] = [1, 0];
	level.load_json(
		{ version: 1, tileset: "t", cols: 10, rows: 10, cells },
		{ version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" },
			{ image: "b.png", collision_boxes: [{ x: 25, y: 25, width: 50, height: 50, angle: 0 }] }] });
	return level;
}

/** Put a tile in a cell, or nothing when `tile` is 0 */
function edit(level, col, row, tile) {
	const [cell] = level.get_map_tile(col, row);
	cell.tile = level.tiles[tile];
}

const WALL_ACROSS_THE_CAR = [[8, 5], [8, 6]];

test("a level is built again without keeping the boxes of the old one", () => {
	const { engine } = new_car(small_level(WALL_ACROSS_THE_CAR));
	const level = small_level(WALL_ACROSS_THE_CAR);
	const bodies = engine.get_world().getBodyCount();
	engine.init_level(level);
	engine.init_level(level);
	assert.equal(engine.get_world().getBodyCount(), bodies);
	assert.equal(new_car(small_level()).engine.get_world().getBodyCount(), bodies - 2);
});

test("the debug view shows the boxes of the new level, and the car", () => {
	const { engine } = new_car(small_level(WALL_ACROSS_THE_CAR));
	const count = (color) => engine._boxes.filter((box) => box.color === color).length;
	assert.deepEqual([count("blue"), count("red")], [2, 5]);
	engine.init_level(small_level([[8, 5]]));
	assert.deepEqual([count("blue"), count("red")], [1, 5]);
});

test("a tile removed from the level stops blocking the car once the level is built again", () => {
	const level = small_level(WALL_ACROSS_THE_CAR);
	const { engine, car, drive } = new_car(level);
	drive(5, CL_KEY_UP);
	assert.ok(car.get_position().x < 40, "the wall stops the car at " + car.get_position().x);
	for (const [col, row] of WALL_ACROSS_THE_CAR) edit(level, col, row, 0);
	engine.init_level(level);
	drive(5, CL_KEY_UP);
	assert.ok(car.get_position().x > 45, "the car went on to " + car.get_position().x);
});

test("a tile added to the level blocks the car once the level is built again", () => {
	const level = small_level();
	const { engine, car, drive } = new_car(level);
	for (const [col, row] of WALL_ACROSS_THE_CAR) edit(level, col, row, 1);
	engine.init_level(level);
	drive(5, CL_KEY_UP);
	assert.ok(car.get_position().x < 40, "the car is at " + car.get_position().x);
});

test("the car is put back at its start, still, with its wheels", () => {
	const { car, drive } = new_car(small_level());
	drive(2, CL_KEY_UP, CL_KEY_LEFT);
	assert.ok(Math.hypot(car.get_position().x - 30, car.get_position().y + 30) > 5, "the car moved");
	car.reset();
	close(car.get_position().x, 30);
	close(car.get_position().y, -30);
	close(car.get_angle(), -Math.PI / 2);
	close(car.get_speed(), 0);
	drive(1, CL_KEY_UP);
	assert.ok(car.get_position().x > 40, "it drives again from the start: " + car.get_position().x);
	close(car.get_position().y, -30, 1);
});

// A map of 40 x 10 tiles (2000 x 500 pixels) where a wide band of tiles (from 15 to 50 m down) is water, oil or mud
// from the column given: the car starts at 300, 300 and drives to the right
function level_with_zones(...zones) {
	const level = new Level();
	const whole = (type) => ({ type, x: 0, y: 0, width: 50, height: 50 });
	const cell = (col) => { const zone = zones.find(([, from]) => col >= Math.floor(from / 50)); return zone ? [{ water: 1, oil: 2, mud: 3, spring: 4 }[zone[0]], 0] : null; };
	level.load_json(
		{ version: 1, tileset: "t", cols: 40, rows: 10, cells: Array.from({ length: 10 }, (_, row) => Array.from({ length: 40 }, (_, col) => (row >= 3 && row <= 9 && col < 39) ? cell(col) : null)) },
		{ version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" }, ...["water", "oil", "mud", "spring"].map((type) => ({ image: type + ".png", zones: [whole(type)] }))] });
	return level;
}

test("the zone under a point of the physics world: metres, y going up", () => {
	const { engine } = new_car(level_with_zones(["mud", 400]));
	const at = (x, y) => engine.surface_at({ x, y });
	assert.equal(at(45, -30), "mud");
	assert.equal(at(39.9, -30), null);
	assert.equal(at(45, -10), null, "10 m down is above the zone, which is between 15 and 50 m down");
	assert.equal(at(45, -55), null);
	const level = level_with_zones();
	const { engine: other } = new_car(level);
	assert.equal(other.surface_at({ x: 45, y: -30 }), null);
	level.set_cell(9, 6, [2, 0]);
	assert.equal(other.surface_at({ x: 45, y: -30 }), "oil", "a tile put later is seen without building the level again");
	assert.equal(new PhysicsEngine().surface_at({ x: 1, y: 1 }), null, "no level, no zone");
});

test("mud slows the car down a lot, but it still moves", () => {
	const speed = (level) => {
		const { car, drive } = new_car(level);
		drive(2, CL_KEY_UP);
		return car.get_speed();
	};
	const normal = speed(level_with_zones());
	const in_mud = speed(level_with_zones(["mud", 310]));
	assert.ok(in_mud > 2, "it moves: " + in_mud);
	assert.ok(in_mud < normal * 0.5, "mud " + in_mud + " against " + normal);
});

// The car runs up to 52 m on a normal road, where the oil (if any) begins at 50 m
const at_the_oil = (level) => {
	const run = new_car(level);
	for (let i = 0; i < 100 && run.car.get_position().x < 52; ++i) run.drive(0.1, CL_KEY_UP);
	return run;
};

test("on oil the car keeps sliding sideways where a tire would have gripped", () => {
	const slide = (level) => {
		const { car, drive } = at_the_oil(level);
		drive(0.5, CL_KEY_UP, CL_KEY_LEFT);
		// The car may spin on oil: what counts is the most it slid sideways while it did
		let most = 0;
		for (let i = 0; i < 20; ++i) { drive(0.05); most = Math.max(most, Math.abs(car.get_sideways_speed())); }
		return most;
	};
	const normal = slide(level_with_zones());
	const on_oil = slide(level_with_zones(["oil", 500]));
	assert.ok(on_oil > 1.4 * normal && on_oil > 15, "the car slides more sideways on oil: " + on_oil + " against " + normal + " on a road");
});

test("on oil the car really slides: it coasts without losing its speed, and the brakes hardly bite", () => {
	const run = (level, seconds, ...keys) => {
		const { car, drive } = at_the_oil(level);
		const before = { speed: car.get_speed(), x: car.get_position().x };
		drive(seconds, ...keys);
		return { kept: car.get_speed() / before.speed, travelled: car.get_position().x - before.x };
	};
	const coast_road = run(level_with_zones(), 1.5);
	const coast_oil = run(level_with_zones(["oil", 500]), 1.5);
	assert.ok(coast_oil.kept > 0.8 && coast_road.kept < 0.4, "coasting: oil keeps " + coast_oil.kept + " of its speed, a road " + coast_road.kept);
	const brake_road = run(level_with_zones(), 1.5, CL_KEY_DOWN);
	const brake_oil = run(level_with_zones(["oil", 500]), 1.5, CL_KEY_DOWN);
	assert.ok(brake_oil.travelled > 3 * Math.max(1, brake_road.travelled), "braking: " + brake_oil.travelled + " m on oil against " + brake_road.travelled + " on a road");
});

test("the car which falls in the water goes back where it was before, still, and not in the water", () => {
	const { car, drive } = new_car(level_with_zones(["water", 400]));
	assert.equal(car.is_in_water(), false);
	for (let i = 0; i < 10 && !car.is_in_water(); ++i) drive(0.2, CL_KEY_UP);
	assert.equal(car.is_in_water(), true);
	assert.ok(car.get_position().x > 40);
	const fell_at = car.recover();
	assert.ok(fell_at.x > 40, "the place where it fell is given back, for the splash");
	assert.equal(car.is_in_water(), false);
	assert.ok(car.get_position().x < 40);
	close(car.get_speed(), 0);
});

test("a car which starts in the water goes back to its start", () => {
	const level = level_with_zones();
	level.set_cell(5, 5, [1, 0]);
	level.set_cell(6, 5, [1, 0]);
	level.set_cell(5, 6, [1, 0]);
	level.set_cell(6, 6, [1, 0]);
	const { car, drive } = new_car(level);
	drive(0.1);
	assert.equal(car.is_in_water(), true);
	car.recover();
	close(car.get_position().x, 30);
});

test("the places kept for the car which falls: one every interval, the oldest ones forgotten", () => {
	const places = new SafePlaces(0.25, 3);
	assert.equal(places.oldest(), null);
	places.update(0.2, { x: 1, y: 0, angle: 0 });
	assert.equal(places.oldest(), null, "not yet a quarter of a second");
	for (let i = 2; i <= 6; ++i) places.update(0.25, { x: i, y: 0, angle: 0 });
	assert.equal(places.oldest().x, 4, "the last 3 places: 4, 5, 6");
	places.clear();
	assert.equal(places.oldest(), null);
});

test("a box which is turned is turned in the world, with its tile", () => {
	// A wall of 40 x 6 pixels, turned by 45 degrees (clockwise on the screen), in the middle of a tile
	const diagonal = { collision_boxes: [{ x: 25, y: 25, width: 40, height: 6, angle: 45 }] };
	for (const [rotation, screen_angle] of [[0, 45], [90, 135], [270, 315]]) {
		const [box] = tile_boxes(diagonal, rotation, 0, 0, 50, 50);
		close(box.angle, -screen_angle * Math.PI / 180, 1e-9);
		close(box.half_width, 2, 1e-9);
	}
	// The end of a wall from the top left to the bottom right of the tile, in the physics world (y goes up)
	const wall = { collision_boxes: [box_from_wall([0, 0], [50, 50], 4)] };
	const [box] = tile_boxes(wall, 0, 0, 0, 50, 50);
	const corner = [box.x + Math.cos(box.angle) * box.half_width, box.y + Math.sin(box.angle) * box.half_width];
	close(corner[0], 5, 0.05);
	close(corner[1], -5, 0.05);
});

test("a car stops against a wall in biais, and slides along it rather than going through", () => {
	const level = new Level();
	// The wall goes from the top left to the bottom right of the tile at column 6, row 5 (x 300 to 350)
	const cells = Array.from({ length: 10 }, (_, row) => Array.from({ length: 40 }, (_, col) => (row === 5 && col === 7) ? [0, 0] : null));
	level.load_json({ version: 1, tileset: "t", cols: 40, rows: 10, cells },
		{ version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png", collision_boxes: [box_from_wall([0, 0], [50, 50], 6)] }] });
	const { car, drive } = new_car(level);
	drive(3, CL_KEY_UP);
	assert.ok(car.get_position().x < 41, "the car did not go through: x = " + car.get_position().x);
});

test("a polygon of walls turns with its tile, in the physics world", () => {
	// The triangle of the top left corner of a tile of 50 pixels
	const corner = { collision_polygons: [{ points: [[0, 0], [30, 0], [0, 30]] }] };
	const at = (rotation) => tile_polygons(corner, rotation, 2, 1, 50, 50)[0].map(({ x, y }) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
	// The tile at column 2, row 1 is from x 10 to 15 m, from y -5 to -10 m
	assert.deepEqual(at(0), [[10, -5], [13, -5], [10, -8]]);
	assert.deepEqual(at(90), [[15, -5], [15, -8], [12, -5]], "the top left corner goes to the top right");
	assert.deepEqual(at(180), [[15, -10], [12, -10], [15, -7]]);
});

test("a car stops against a triangle of walls and does not go through", () => {
	const level = new Level();
	const cells = Array.from({ length: 10 }, (_, row) => Array.from({ length: 40 }, (_, col) => (row >= 3 && row <= 9 && col === 7) ? [0, 0] : null));
	level.load_json({ version: 1, tileset: "t", cols: 40, rows: 10, cells },
		{ version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png", collision_polygons: [{ points: [[0, 0], [50, 0], [50, 50], [0, 50]] }] }] });
	const { car, drive } = new_car(level);
	drive(3, CL_KEY_UP);
	assert.ok(car.get_position().x < 36, "x = " + car.get_position().x);
});

// A road with a patch of mud between 40 and 70 m (400 to 700 pixels), on the way of the car
function level_with_mud_patch() {
	const level = new Level();
	const cells = Array.from({ length: 10 }, (_, row) => Array.from({ length: 40 }, (_, col) => (row >= 3 && row <= 9 && col >= 8 && col < 14) ? [1, 0] : null));
	level.load_json({ version: 1, tileset: "t", cols: 40, rows: 10, cells },
		{ version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" }, { image: "mud.png", zones: [{ type: "mud", x: 0, y: 0, width: 50, height: 50 }] }] });
	return level;
}

const mud_tracks = (car) => car._tire_tracks().flatMap((manager) => manager.tracks.filter((track) => track.mud));

test("the wheels leave brown tracks in the mud, and none on a clean road", () => {
	const { car, drive } = new_car(level_with_mud_patch());
	drive(0.5, CL_KEY_UP);
	assert.ok(car.get_position().x < 40, "still before the mud: " + car.get_position().x);
	assert.equal(mud_tracks(car).length, 0, "no brown track before the mud");
	for (let i = 0; i < 30 && car.get_position().x < 55; ++i) drive(0.1, CL_KEY_UP);
	assert.ok(car.get_position().x >= 55, "in the mud: " + car.get_position().x);
	for (const manager of car._tire_tracks()) assert.ok(manager.tracks.some((track) => track.mud), "each wheel leaves brown tracks");
});

test("the mud sticks to the wheels after the patch: brown tracks on the road, fading, then none", () => {
	const { car, drive } = new_car(level_with_mud_patch());
	for (let i = 0; i < 100 && car.get_position().x < 72; ++i) drive(0.1, CL_KEY_UP);
	assert.ok(car.get_position().x >= 72, "out of the mud: " + car.get_position().x);
	// Right after the patch, a track is made at about every 0.5 m, with a good deal of mud
	const strength = (since) => Math.max(0, ...mud_tracks(car).filter((t) => t.pos.x >= since).map((t) => t.m));
	const newest_x = () => Math.max(...mud_tracks(car).map((t) => t.pos.x));
	const near = strength(70);
	assert.ok(near > 0.3, "brown tracks just after the mud: " + near);
	const start = car.get_position().x;
	let far_x = start;
	for (let i = 0; i < 100 && car.get_position().x < start + 40; ++i) drive(0.1, CL_KEY_UP);
	far_x = newest_x();
	assert.ok(far_x < start + 25, "the mud wears off along the road, the last track is at " + (far_x - start) + " m from the start of the road");
	assert.ok(far_x > start + 3, "but it sticks a little: " + (far_x - start));
});

test("the mud does not stick to the car after a reset", () => {
	const { car, drive } = new_car(level_with_mud_patch());
	for (let i = 0; i < 100 && car.get_position().x < 60; ++i) drive(0.1, CL_KEY_UP);
	car.reset();
	for (const manager of car._tire_tracks()) manager.tracks = [];
	drive(0.2);
	assert.equal(mud_tracks(car).length, 0);
});

test("the tracks stay as long as they can be seen, and are forgotten when they are far away", () => {
	const { car, drive } = new_car();
	drive(1, CL_KEY_UP);
	const manager = car.tire_tracks_rl;
	manager.add({ pos: { x: car.get_position().x - 5, y: car.get_position().y }, m: 0.5 });
	manager.add({ pos: { x: car.get_position().x - 200, y: car.get_position().y }, m: 0.5 });
	drive(30);
	assert.equal(manager.tracks.length, 1, "30 seconds later the near track is still there, the far one is gone");
	assert.equal(manager.tracks[0].m, 0.5, "and it has not faded");
});

test("as in the original game, the car which comes in fast on oil spins, a full turn and more, while it slides", () => {
	const turn = (level) => {
		const { car, drive } = at_the_oil(level);
		const before = car.get_angle();
		drive(1.5, CL_KEY_UP);
		return Math.abs(car.get_angle() - before);
	};
	assert.ok(turn(level_with_zones()) < 0.3, "a road does not turn it");
	const on_oil = turn(level_with_zones(["oil", 500]));
	assert.ok(on_oil > 2 * Math.PI, "a full turn on oil: " + (on_oil / Math.PI / 2).toFixed(2) + " turns");
});

test("the spin of the oil goes the way the car was steering, and stops when it is off the oil", () => {
	const spin = (key) => {
		const { car, drive } = new_car(level_with_zones(["oil", 700]));
		for (let i = 0; i < 100 && car.get_position().x < 62; ++i) drive(0.1, CL_KEY_UP);
		const before = car.get_angle();
		drive(0.5, CL_KEY_UP, key);
		return car.get_angle() - before;
	};
	assert.ok(spin(CL_KEY_LEFT) * spin(CL_KEY_RIGHT) < 0, "left and right make it turn the other way");
	// A short patch of oil: once off it the car does not go on spinning
	const level = new Level();
	const cells = Array.from({ length: 10 }, (_, row) => Array.from({ length: 40 }, (_, col) => (row >= 3 && row <= 9 && col >= 11 && col <= 12) ? [1, 0] : null));
	level.load_json({ version: 1, tileset: "t", cols: 40, rows: 10, cells },
		{ version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" }, { image: "o.png", zones: [{ type: "oil", x: 0, y: 0, width: 50, height: 50 }] }] });
	const { car, drive } = new_car(level);
	for (let i = 0; i < 100 && car.get_position().x < 90; ++i) drive(0.1, CL_KEY_UP);
	drive(3);
	assert.ok(Math.abs(car._p_body.getAngularVelocity()) < 0.7, "it stopped spinning: " + car._p_body.getAngularVelocity());
});

test("a car which comes in slowly on oil is not set spinning, only sliding", () => {
	const spin_at = (seconds) => {
		const { car, drive } = new_car(level_with_zones(["oil", 340]));
		// Starting on the oil: it enters it at once, with the speed it has had for so long
		drive(seconds, CL_KEY_UP);
		return { speed: car.get_speed(), turned: Math.abs(car.get_angle() + Math.PI / 2) };
	};
	const slow = spin_at(0.1);
	assert.ok(slow.speed < 10, "slow: " + slow.speed);
	assert.ok(slow.turned < 0.3, "a car which is slow does not spin: " + slow.turned);
});

test("a spring throws the car back, hard, the way it came", () => {
	const { car, drive } = new_car(level_with_zones(["spring", 800]));
	for (let i = 0; i < 100 && car.get_position().x < 70; ++i) drive(0.1, CL_KEY_UP);
	drive(0.3);
	assert.ok(car._p_body.getLinearVelocity().x < -20, "thrown back: " + car._p_body.getLinearVelocity().x);
	assert.ok(car.take_bounce(), "the game is told, for the sound");
	assert.equal(car.take_bounce(), null);
});

test("a spring is not a wall: it throws once per hit, not a hundred times", () => {
	const { car, drive } = new_car(level_with_zones(["spring", 800]));
	for (let i = 0; i < 100 && car.get_position().x < 70; ++i) drive(0.1, CL_KEY_UP);
	drive(3);
	assert.ok(car.get_position().x < 76, "it goes away from the spring: " + car.get_position().x);
});

test("the smooth camera glides to its target at the same speed whatever the frame rate", () => {
	assert.equal(ease(0, 100, 0, 0.45), 0);
	assert.ok(ease(0, 100, 1000, 0.45) > 99.9, "after a long time it is there");
	// One second in one step or in sixty: the same place
	let slow = 0;
	for (let i = 0; i < 60; ++i) slow = ease(slow, 100, 1 / 60, 0.45);
	close(ease(0, 100, 1, 0.45), slow);
	// It never goes beyond the target, and it moves a part of the way, not all of it at once
	const step = ease(0, 100, 1 / 60, 0.45);
	assert.ok(step > 0 && step < 10, "a small step: " + step);
});
