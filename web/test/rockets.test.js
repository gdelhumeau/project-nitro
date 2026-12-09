import test from "node:test";
import assert from "node:assert/strict";
import { PhysicsEngine, TIME_STEP } from "../js/PhysicsEngine.js";
import { Car } from "../js/Car.js";
import { Level } from "../js/Level.js";
import { Driver } from "../js/Driver.js";
import { Race } from "../js/Race.js";
import { ROCKET_RANGE, ROCKET_SPEED, Rockets, heading_of, hits_car } from "../js/Rockets.js";

/** A map of 80 x 80 tiles of 50 px, empty, with the boxes of the given walls (metres: x, y of the middle, half sizes) */
function world(walls = []) {
	const level = new Level();
	level.load_json({ version: 2, tileset: "t", cols: 80, rows: 80, cells: Array.from({ length: 80 }, () => Array(80).fill(null)) },
		{ version: 2, tile_width: 50, tile_height: 50, tiles: [{ id: "T0", image: "a" }] });
	const engine = new PhysicsEngine();
	engine.init_level(level);
	for (const [x, y, hx, hy] of walls) engine._add_static_box(x, y, hx, hy, 0);
	const make = (position, angle = -Math.PI / 2) => {
		const car = new Car();
		car.init({ set_alpha() {}, draw() {} });
		car.init_physics(engine, { position, angle });
		engine.add_car(car);
		return car;
	};
	return { engine, make };
}

/** Flies the rockets for some seconds; gives the events */
function fly(rockets, engine, cars, seconds) {
	const events = [];
	for (let i = 0; i < seconds / TIME_STEP; ++i) {
		events.push(...rockets.update(TIME_STEP, cars, (from, to) => engine.wall_between(from, to)));
		engine.step();
	}
	return events;
}

test("a rocket leaves the nose of the car, straight ahead, faster than the car", () => {
	const { make } = world();
	const car = make({ x: 100, y: -100 }, -Math.PI / 2);
	const rocket = new Rockets().fire(car);
	const heading = heading_of(car);
	assert.ok(Math.hypot(rocket.vx, rocket.vy) >= ROCKET_SPEED - 0.01);
	assert.ok(rocket.vx * heading.x + rocket.vy * heading.y > ROCKET_SPEED - 0.01, "in the way the car looks");
	assert.ok((rocket.x - 100) * heading.x + (rocket.y + 100) * heading.y > 2.5, "in front of the car, not in it");
});

test("a rocket which hits a car makes it a hit, and the cars it flies past are not touched", () => {
	const { engine, make } = world();
	const shooter = make({ x: 100, y: -100 });
	const target = make({ x: 140, y: -100 });
	const beside = make({ x: 120, y: -108 });
	const rockets = new Rockets();
	rockets.fire(shooter);
	const events = fly(rockets, engine, [shooter, target, beside], 1);
	const hits = events.filter(({ type }) => type === "car");
	assert.equal(hits.length, 1);
	assert.equal(hits[0].car, target);
	assert.equal(rockets.list.length, 0, "the rocket is gone");
	assert.ok(hits[0].x > 136 && hits[0].x < 142, "it hit the front of the car: " + hits[0].x);
});

test("a rocket does not hit the car which fires it, a wall stops it, and far away it is gone", () => {
	const { engine, make } = world([[130, -100, 1, 10]]);
	const car = make({ x: 100, y: -100 });
	const other = make({ x: 160, y: -100 });
	const rockets = new Rockets();
	rockets.fire(car);
	const events = fly(rockets, engine, [car, other], 1);
	assert.deepEqual(events.map(({ type }) => type), ["wall"], "the wall is in the way of the other car");
	assert.ok(events[0].x > 128 && events[0].x < 130.1, "at the wall: " + events[0].x);
	// Nothing in the way: it goes on to its range and is gone
	const free = world();
	const shooter = free.make({ x: 20, y: -20 });
	const far = new Rockets();
	far.fire(shooter);
	assert.deepEqual(fly(far, free.engine, [shooter], 3), []);
	assert.equal(far.list.length, 0, "gone after " + ROCKET_RANGE + " m");
	assert.ok(far.smoke.length >= 0);
});

test("the body of a car is its length and its width, and no more", () => {
	const { make } = world();
	const car = make({ x: 100, y: -100 }, -Math.PI / 2);
	// It looks to the right (x): long along x, narrow along y
	assert.ok(hits_car(car, 102, -100));
	assert.ok(hits_car(car, 100, -99));
	assert.ok(!hits_car(car, 104, -100));
	assert.ok(!hits_car(car, 100, -97));
});

test("a driver fires at a car in front of it, in line, not at one behind or beside, and the keen ones more often", () => {
	const { make } = world();
	const [shooter, ahead, beside, behind] = [make({ x: 100, y: -100 }), make({ x: 130, y: -100 }), make({ x: 130, y: -112 }), make({ x: 70, y: -100 })];
	let seed = 5;
	const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
	const level = { checkpoints: [] };
	const count = (character, others) => {
		const driver = new Driver({}, new Race(level.checkpoints), "normal", random, character);
		driver.set_others(() => others);
		let fired = 0;
		for (let i = 0; i < 10 / TIME_STEP; ++i) if (driver.should_fire(shooter, TIME_STEP)) ++fired;
		return fired;
	};
	assert.equal(count("bully", [beside, behind]), 0, "nobody in line");
	const [keen, calm] = [count("bully", [ahead]), count("careful", [ahead])];
	assert.ok(keen > 10, "a bully fires: " + keen);
	assert.ok(calm < keen / 3, "a careful driver, much less: " + calm);
});
