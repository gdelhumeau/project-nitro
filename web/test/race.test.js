import test from "node:test";
import assert from "node:assert/strict";
import { Race } from "../js/Race.js";


test("a gate is crossed the way of the course, not against it", () => {
	const race = new Race([{ a: [100, 0], b: [100, 100] }, { a: [300, 0], b: [300, 100] }]);
	assert.equal(race.next, 1);
	assert.equal(race.update([320, 50], [280, 50]), false, "going west through gate 2: wrong way");
	assert.equal(race.update([280, 50], [320, 50]), true, "going east: the right way");
	assert.equal(race.next, 0);
	assert.equal(race.last, 1);
});

test("a gate is crossed within its two ends, and only by crossing it", () => {
	const race = new Race([{ a: [100, 0], b: [100, 100] }, { a: [300, 0], b: [300, 100] }]);
	assert.equal(race.update([280, 150], [320, 150]), false, "below the gate");
	assert.equal(race.update([280, 50], [299, 50]), false, "not yet there");
	assert.equal(race.update([280, 50], [280, 60]), false, "not moving towards it");
	assert.equal(race.update([280, 90], [320, 10]), true, "on a slant");
});

test("the gates are crossed in order: a gate which is not the next counts for nothing", () => {
	const race = new Race([{ a: [100, 0], b: [100, 100] }, { a: [300, 0], b: [300, 100] }, { a: [500, 0], b: [500, 100] }]);
	assert.equal(race.update([480, 50], [520, 50]), false, "gate 3 before gate 2");
	assert.equal(race.next, 1);
	assert.equal(race.update([280, 50], [320, 50]), true);
	assert.equal(race.update([480, 50], [520, 50]), true);
	assert.equal(race.lap, 0, "a lap is done at the start line only");
});

test("a lap is done when the start line is crossed after all the other gates", () => {
	const race = new Race([{ a: [100, 0], b: [100, 100] }, { a: [300, 0], b: [300, 100] }, { a: [500, 0], b: [500, 100] }]);
	race.update([280, 50], [320, 50]);
	race.update([480, 50], [520, 50]);
	assert.equal(race.lap, 0);
	race.update([80, 50], [120, 50]);
	assert.equal(race.lap, 1);
	assert.equal(race.next, 1, "the next is gate 2 again");
	race.update([280, 50], [320, 50]);
	race.update([480, 50], [520, 50]);
	race.update([80, 50], [120, 50]);
	assert.equal(race.lap, 2);
	race.reset();
	assert.equal(race.lap, 0);
	assert.equal(race.next, 1);
});

test("with one gate only, every crossing is a lap; with none, there is no course", () => {
	const one = new Race([{ a: [100, 0], b: [100, 100] }]);
	one.update([80, 50], [120, 50]);
	one.update([80, 50], [120, 50]);
	assert.equal(one.lap, 2);
	const none = new Race([]);
	assert.equal(none.active, false);
	assert.equal(none.update([0, 0], [100, 100]), false);
	assert.equal(none.progress([5, 5]), 0);
});

test("progress grows along the course, and tells who leads", () => {
	const gates = [{ a: [100, 0], b: [100, 100] }, { a: [300, 0], b: [300, 100] }, { a: [500, 0], b: [500, 100] }];
	const race = new Race(gates);
	const at_start = race.progress([100, 50]);
	const half_way = race.progress([200, 50]);
	assert.ok(half_way > at_start && half_way < at_start + 1, "half way to gate 2: " + at_start + " then " + half_way);
	assert.equal(race.progress([-500, 50]), at_start, "behind the start line it is nothing yet");
	race.update([280, 50], [320, 50]);
	assert.ok(race.progress([310, 50]) >= at_start + 1, "gate 2 is behind: a whole gate more");
	assert.ok(race.progress([400, 50]) > race.progress([310, 50]));
	race.update([480, 50], [520, 50]);
	const last_gate = race.progress([520, 50]);
	race.update([80, 50], [120, 50]);
	assert.ok(race.progress([120, 50]) > last_gate, "a lap is worth more than any place of the lap before");
	assert.ok(race.progress([120, 50]) >= 3);
});

test("the car is put back at the last gate crossed, facing the way of the course", () => {
	const race = new Race([{ a: [100, 0], b: [100, 100] }, { a: [300, 0], b: [300, 100] }, { a: [500, 0], b: [500, 100] }]);
	let { x, y, direction } = race.recovery();
	assert.deepEqual([x, y], [100, 50], "at the start the start line");
	assert.deepEqual(direction.map(Math.round), [1, 0]);
	race.update([280, 50], [320, 50]);
	({ x, y } = race.recovery());
	assert.deepEqual([x, y], [300, 50]);
});

test("the car put back faces the way of the course, in the physics world", async () => {
	const { facing_angle } = await import("../js/Race.js");
	const { PhysicsEngine } = await import("../js/PhysicsEngine.js");
	const { Car } = await import("../js/Car.js");
	const { Level } = await import("../js/Level.js");
	const level = new Level();
	level.load_json({ version: 2, tileset: "t", cols: 2, rows: 2, cells: [[null, null], [null, null]] },
		{ version: 2, tile_width: 50, tile_height: 50, tiles: [{ id: "T0", image: "a" }] });
	const engine = new PhysicsEngine();
	const car = new Car();
	car.init({ set_alpha() {}, draw() {} });
	car.init_physics(engine);
	engine.init_level(level);
	engine.set_car(car);
	// The car faces its front: angle 0 faces up (y of the physics), a quarter turn anticlockwise faces left
	const heading = () => { const a = car.get_angle(); return [-Math.sin(a), Math.cos(a)].map((v) => Math.round(v * 1e6) / 1e6 + 0); };
	for (const [direction, facing] of [[[1, 0], [1, 0]], [[0, 1], [0, -1]], [[-1, 0], [-1, 0]], [[0, -1], [0, 1]]]) {
		car.reset({ x: 5, y: -5 }, facing_angle(direction));
		assert.deepEqual(heading(), facing, "map direction " + direction + " (y down) is " + facing + " in the physics (y up)");
	}
});
