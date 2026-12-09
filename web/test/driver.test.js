import test from "node:test";
import assert from "node:assert/strict";
import { Level } from "../js/Level.js";
import { PhysicsEngine, TIME_STEP } from "../js/PhysicsEngine.js";
import { Car } from "../js/Car.js";
import { Navigation } from "../js/Navigation.js";
import { Race, facing_angle } from "../js/Race.js";
import { Driver } from "../js/Driver.js";

// A map of 40 x 30 tiles (200 x 150 m): a block of walls in the middle, and a road of 40 m all around it.
// The gates are on the road, clockwise, the first on the top (the car starts before it, facing east).
const GATES = [
	{ a: [1000, 100], b: [1000, 400] },
	{ a: [1700, 750], b: [1400, 750] },
	{ a: [1000, 1400], b: [1000, 1100] },
	{ a: [100, 750], b: [600, 750] }
];

function ring_level({ water = false } = {}) {
	const cells = Array.from({ length: 30 }, (_, row) => Array.from({ length: 40 }, (_, col) => {
		if (col >= 12 && col < 28 && row >= 8 && row < 22) return ["WALL", 0];
		if (water && col >= 14 && col < 26 && row >= 24 && row < 28) return ["WATER", 0];
		return null;
	}));
	const level = new Level();
	level.load_json({ version: 2, tileset: "t", cols: 40, rows: 30, cells, checkpoints: GATES }, {
		version: 2, tile_width: 50, tile_height: 50,
		tiles: [{ id: "EMPTY", image: "a" },
			{ id: "WALL", image: "w", collision_boxes: [{ x: 25, y: 25, width: 50, height: 50, angle: 0 }] },
			{ id: "WATER", image: "x", zones: [{ type: "water", x: 0, y: 0, width: 50, height: 50 }] }]
	});
	return level;
}

/** A random number generator which always gives the same numbers: the drivers make the same mistakes every time */
function seeded(seed) {
	let state = seed;
	return () => (state = (state * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** Drives a car round the level with a driver; gives what happened */
function run(level, { skill = "normal", character = "balanced", seconds = 90, start = { x: 70, y: -25 }, angle = -Math.PI / 2 } = {}) {
	const engine = new PhysicsEngine();
	const car = new Car();
	car.init({ set_alpha() {}, draw() {} });
	car.init_physics(engine);
	engine.init_level(level);
	engine.set_car(car);
	car.reset(start, angle);
	const race = new Race(level.checkpoints);
	const driver = new Driver(new Navigation(engine, level), race, skill, seeded(7), character);
	const point = () => [car.get_position().x * 10, -car.get_position().y * 10];
	let last = point();
	const result = { falls: 0, lap_time: null, gates: [], time: 0, slip: 0 };
	for (let i = 0; i < seconds / TIME_STEP; ++i) {
		car.drive(driver.controls(car, TIME_STEP));
		engine.step();
		result.time = (i + 1) * TIME_STEP;
		const here = point();
		const [speed, sideways] = [car.get_speed(), car.get_sideways_speed()];
		if (speed > 8) result.slip = Math.max(result.slip, Math.abs(Math.atan2(sideways, Math.sqrt(Math.max(0, speed * speed - sideways * sideways)))));
		if (race.update(last, here)) {
			result.gates.push(+result.time.toFixed(1));
			if (race.lap === 1 && result.lap_time === null) { result.lap_time = result.time; break; }
		}
		last = here;
		if (car.is_in_water()) { ++result.falls; car.recover(); last = point(); }
	}
	return { ...result, race, car };
}

test("a driver goes round a road with a block in the middle, and does a lap", () => {
	const { lap_time, falls } = run(ring_level());
	assert.ok(lap_time !== null, "it did not do a lap in 90 s");
	assert.ok(lap_time < 60, "a lap in " + lap_time + " s");
	assert.equal(falls, 0);
});

test("a driver which starts facing a wall backs up and finds its way", () => {
	// On the top of the block, facing south, in the wall
	const { gates, time } = run(ring_level(), { start: { x: 100, y: -37 }, angle: 0 + Math.PI, seconds: 60 });
	assert.ok(gates.length >= 1, "it was stuck: " + JSON.stringify(gates) + " after " + time + " s");
});

test("a driver goes round the water, not into it", () => {
	const { falls, lap_time } = run(ring_level({ water: true }));
	assert.equal(falls, 0);
	assert.ok(lap_time !== null, "and it does its lap");
});

test("the levels of difficulty give different times: hard is faster than easy", () => {
	const easy = run(ring_level(), { skill: "easy", seconds: 120 }).lap_time;
	const hard = run(ring_level(), { skill: "hard" }).lap_time;
	assert.ok(easy !== null && hard !== null, "both do a lap: " + easy + " " + hard);
	assert.ok(hard < easy * 0.9, "hard " + hard + " s, easy " + easy + " s");
});

test("the controls of a driver are those of a player: gas and brake from 0 to 1, steering from -1 to 1", () => {
	const level = ring_level();
	const engine = new PhysicsEngine();
	const car = new Car();
	car.init({ set_alpha() {}, draw() {} });
	car.init_physics(engine);
	engine.init_level(level);
	car.reset({ x: 70, y: -25 }, -Math.PI / 2);
	const driver = new Driver(new Navigation(engine, level), new Race(level.checkpoints));
	for (let i = 0; i < 400; ++i) {
		const { gas, brake, steering } = driver.controls(car, TIME_STEP);
		assert.ok(gas >= 0 && gas <= 1 && brake >= 0 && brake <= 1 && steering >= -1 && steering <= 1, JSON.stringify({ gas, brake, steering }));
		car.drive({ gas, brake, steering });
		engine.step();
	}
	assert.ok(facing_angle([1, 0]) !== undefined);
});

test("four cars at once: they hit each other, and all of them still do a lap", () => {
	const level = ring_level();
	const engine = new PhysicsEngine();
	engine.init_level(level);
	const navigation = new Navigation(engine, level);
	// The grid: two by two, as in the game
	const slots = [{ x: 70, y: -25 }, { x: 70, y: -32 }, { x: 60, y: -25 }, { x: 60, y: -32 }];
	const racers = slots.map((position, i) => {
		const car = new Car();
		car.init({ set_alpha() {}, draw() {} });
		car.init_physics(engine, { position, angle: -Math.PI / 2 });
		engine.add_car(car);
		const race = new Race(level.checkpoints);
		return { car, race, driver: new Driver(navigation, race, "normal", seeded(i + 1)), last: [position.x * 10, -position.y * 10], lap_time: null };
	});
	for (let i = 0; i < 150 / TIME_STEP; ++i) {
		for (const racer of racers) racer.car.drive(racer.driver.controls(racer.car, TIME_STEP));
		engine.step();
		for (const racer of racers) {
			const here = [racer.car.get_position().x * 10, -racer.car.get_position().y * 10];
			racer.race.update(racer.last, here);
			racer.last = here;
			if (racer.race.lap === 1 && racer.lap_time === null) racer.lap_time = i * TIME_STEP;
		}
		if (racers.every(({ lap_time }) => lap_time !== null)) break;
	}
	assert.deepEqual(racers.map(({ lap_time }) => lap_time !== null), [true, true, true, true], "lap times: " + racers.map(({ lap_time }) => lap_time));
});

/** Two cars in the same lane of the ring road, a fast one behind a slow one: how long they touch, and who is ahead after a while */
function follow(avoid, character = "balanced") {
	const level = ring_level();
	const engine = new PhysicsEngine();
	engine.init_level(level);
	const navigation = new Navigation(engine, level);
	const racers = [{ x: 30, skill: "easy", seed: 1 }, { x: 14, skill: "hard", seed: 2 }].map(({ x, skill, seed }) => {
		const car = new Car();
		car.init({ set_alpha() {}, draw() {} });
		car.init_physics(engine, { position: { x, y: -25 }, angle: -Math.PI / 2 });
		engine.add_car(car);
		return { car, driver: new Driver(navigation, new Race(level.checkpoints), skill, seeded(seed), skill === "hard" ? character : "balanced") };
	});
	if (avoid) for (const racer of racers) racer.driver.set_others(() => racers.filter((other) => other !== racer).map(({ car }) => car));
	let touching = 0;
	for (let i = 0; i < 9 / TIME_STEP; ++i) {
		for (const { car, driver } of racers) car.drive(driver.controls(car, TIME_STEP));
		engine.step();
		const [a, b] = racers.map(({ car }) => car.get_position());
		if (Math.hypot(a.x - b.x, a.y - b.y) < 5.5) ++touching;
	}
	return { touching: touching * TIME_STEP, slow: racers[0].car.get_position().x, fast: racers[1].car.get_position().x };
}

test("a fast car behind a slow one goes round it or follows it, and does not push it all the way", () => {
	const alone = follow(false);
	const aware = follow(true);
	assert.ok(alone.touching > 1, "without looking, the fast car runs into the slow one: " + alone.touching + " s");
	assert.ok(aware.touching < alone.touching / 3 && aware.touching < 1.5, "looking, they touch for " + aware.touching + " s against " + alone.touching);
	assert.ok(aware.fast > 70, "and the fast one is still going: it is at " + aware.fast + " m");
});

test("each driver follows the way a little to one side, always the same side, never into a wall", () => {
	const level = ring_level();
	const engine = new PhysicsEngine();
	engine.init_level(level);
	const navigation = new Navigation(engine, level);
	const car = new Car();
	car.init({ set_alpha() {}, draw() {} });
	car.init_physics(engine, { position: { x: 30, y: -25 }, angle: -Math.PI / 2 });
	const aim = (lane) => {
		const driver = new Driver(navigation, new Race(level.checkpoints), "normal", seeded(1));
		driver.lane = lane;
		driver.controls(car, TIME_STEP);
		return driver.target;
	};
	const [middle, left, right] = [aim(0), aim(2), aim(-2)];
	// The car goes to the right of the map: its left is the top of the map (y up in the world)
	assert.ok(left.y > middle.y + 1 && right.y < middle.y - 1, "left " + left.y + ", middle " + middle.y + ", right " + right.y);
	assert.deepEqual(aim(2), left, "always the same");
	// Very far to the side: not in the wall, the aim comes back towards the middle
	const far = aim(40);
	assert.ok(navigation.open(far.x, far.y), "the aim is on the road");
	const drivers = Array.from({ length: 20 }, (_, i) => new Driver(navigation, new Race(level.checkpoints), "normal", seeded(i + 1)).lane);
	assert.ok(Math.max(...drivers) - Math.min(...drivers) > 2, "the drivers do not all have the same lane");
});

test("the view of the navigation: red for what nobody crosses, yellow to orange for what costs, nothing for a free road", async () => {
	const { cell_colour, draw_navigation_grid, draw_way } = await import("../js/NavigationView.js");
	assert.match(cell_colour(0), /^rgba\(255, 0, 0/);
	assert.equal(cell_colour(1), null);
	assert.notEqual(cell_colour(2), cell_colour(6), "the more it costs, the darker");
	const level = ring_level();
	const engine = new PhysicsEngine();
	engine.init_level(level);
	const navigation = new Navigation(engine, level);
	const calls = [];
	const gc = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); }, set: () => true });
	draw_navigation_grid(gc, navigation, 0, 0, 100, 100);
	const rects = calls.filter(([name]) => name === "fillRect");
	assert.ok(rects.length > 10 && rects.length <= 100, "only the cells which are seen: " + rects.length);
	assert.ok(rects.every(([, x, y, w, h]) => x >= 0 && y >= 0 && w === 10 && h === 10), "cells of 1 m = 10 px");
	calls.length = 0;
	draw_way(gc, { x: 1, y: -1 }, [{ x: 2, y: -1 }, { x: 3, y: -1 }], "#fff", 0, 0);
	assert.equal(calls.filter(([name]) => name === "lineTo").length, 2);
	assert.deepEqual(calls.find(([name]) => name === "moveTo"), ["moveTo", 10, 10]);
});

test("a car which blew up comes back 10 to 17 m behind, on the way back, looking forward, and not at all where nothing leads", async () => {
	const { respawn_place } = await import("../js/Respawn.js");
	const level = ring_level();
	const engine = new PhysicsEngine();
	engine.init_level(level);
	const navigation = new Navigation(engine, level);
	const race = new Race(level.checkpoints);
	// It has crossed the gate after the start line, and blows up some way after it
	race.update([0, 0], [0, 0]);
	const gate = level.checkpoints[race.next];
	race.last = race.next;
	race.next = (race.next + 1) % race.gates.length;
	const middle = [(gate.a[0] + gate.b[0]) / 2, (gate.a[1] + gate.b[1]) / 2];
	const [dx, dy] = [gate.b[1] - gate.a[1], gate.a[0] - gate.b[0]];
	const length = Math.hypot(dx, dy);
	// 40 m after the gate, in the way of the course (to the left of a to b, y down), in the world (y up)
	const from = { x: (middle[0] + dx / length * 400) / 10, y: -(middle[1] + dy / length * 400) / 10 };
	const place = respawn_place(navigation, race, from.x, from.y);
	assert.ok(place, "a place");
	const gone = Math.hypot(place.position.x - from.x, place.position.y - from.y);
	assert.ok(gone > 8 && gone < 20, "10 to 17 m back: " + gone);
	assert.ok(navigation.open(place.position.x, place.position.y), "on the road");
	// The car looks forward: its heading (-sin, cos) points from the new place to the old one
	const heading = [-Math.sin(place.angle), Math.cos(place.angle)];
	const way = [from.x - place.position.x, from.y - place.position.y];
	assert.ok(heading[0] * way[0] + heading[1] * way[1] > 0, "looking forward, towards where it was");
	assert.equal(respawn_place(navigation, race, -50, -50), null, "outside of the map");
	assert.equal(respawn_place(navigation, new Race([]), from.x, from.y), null, "no course");
});

test("each character changes the driving: the numbers are complete, and the way of driving follows them", async () => {
	const { PERSONALITIES } = await import("../js/Driver.js");
	const keys = Object.keys(PERSONALITIES.balanced).sort();
	for (const [name, character] of Object.entries(PERSONALITIES)) {
		assert.deepEqual(Object.keys(character).sort(), keys, name);
		assert.ok(character.label.length > 0);
	}
	assert.equal(new Set(Object.values(PERSONALITIES).map(({ label }) => label)).size, Object.keys(PERSONALITIES).length, "each has its own name");
	// Fast and brave against slow and careful, on the same road
	const racer = run(ring_level(), { character: "racer" }).lap_time;
	const careful = run(ring_level(), { character: "careful", seconds: 120 }).lap_time;
	assert.ok(racer !== null && careful !== null, "both do a lap: " + racer + " " + careful);
	assert.ok(racer < careful * 0.85, "racer " + racer + " s, careful " + careful + " s");
	// Behind a slow car: the bully goes into it, the others keep away
	const touching = Object.fromEntries(["balanced", "careful", "bully"].map((name) => [name, follow(true, name).touching]));
	assert.ok(touching.bully > 3, "bully touches for " + touching.bully + " s");
	assert.ok(touching.bully > 2 * touching.careful && touching.bully > 2 * touching.balanced, JSON.stringify(touching));
});

test("a drifter slides through the bends, sideways, and goes round about as fast as a balanced driver, without falling", async () => {
	const { PERSONALITIES } = await import("../js/Driver.js");
	assert.equal(PERSONALITIES.drifter.drift, 1);
	assert.equal(PERSONALITIES.balanced.drift, 0);
	const level = ring_level();
	const [drifter, balanced] = [run(level, { character: "drifter", seconds: 60 }), run(level, { character: "balanced", seconds: 60 })];
	assert.equal(drifter.falls, 0);
	assert.ok(drifter.slip > 0.3, "it slides: " + drifter.slip);
	assert.ok(balanced.slip < drifter.slip / 1.5, "the balanced one grips: " + balanced.slip);
	assert.ok(drifter.lap_time !== null && drifter.lap_time < balanced.lap_time * 1.2, "not slower by much: " + drifter.lap_time + " / " + balanced.lap_time);
});
