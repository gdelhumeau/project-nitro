import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Level } from "../js/Level.js";
import { PhysicsEngine, TIME_STEP } from "../js/PhysicsEngine.js";
import { Car } from "../js/Car.js";
import { Navigation } from "../js/Navigation.js";
import { Race } from "../js/Race.js";
import { Driver } from "../js/Driver.js";
import { Dogs, DOG_RADIUS, dogs_error } from "../js/Dogs.js";
import { Rockets } from "../js/Rockets.js";
import { riverside } from "../tools/make_riverside.mjs";
import { level_text } from "../tools/json_format.mjs";

const resource = (path) => new URL("../../resources/" + path, import.meta.url);
const read_json = (path) => JSON.parse(readFileSync(resource(path), "utf8"));

function load() {
	const data = read_json("levels/riverside.json");
	const level = new Level();
	level.load_json(data, read_json("tilesets/default/tileset.json"));
	const engine = new PhysicsEngine();
	engine.init_level(level);
	return { level, engine, data };
}

test("the file of riverside is what the script draws", () => {
	assert.equal(readFileSync(resource("levels/riverside.json"), "utf8"), level_text(riverside()));
});

test("riverside has its gates, its places on the grid, and its dogs", () => {
	const { level } = load();
	assert.ok(level.checkpoints.length >= 6);
	assert.equal(level.spawns.length, 6);
	assert.ok(level.dogs.length >= 3);
	assert.equal(level.to_json().dogs.length, level.dogs.length, "the dogs are kept when the level is saved");
});

test("a way leads from every gate to the next one, and from every place of the grid to the first", () => {
	const { level, engine } = load();
	const navigation = new Navigation(engine, level);
	const metres = ([x, y]) => ({ x: x / 10, y: -y / 10 });
	const gates = level.checkpoints.map(({ a, b }) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
	for (let i = 0; i < gates.length; ++i) {
		const from = metres(gates[i]);
		assert.ok(navigation.open(from.x, from.y), "the middle of gate " + (i + 1) + " is open to the cars");
		const way = navigation.way(navigation.field((i + 1) % gates.length), from.x, from.y, 3, 5);
		assert.ok(way.length >= 4, "from gate " + (i + 1) + " there is a way to the next one");
	}
	for (const spawn of level.spawns) {
		const here = metres([spawn.x, spawn.y]);
		assert.ok(navigation.open(here.x, here.y), "a place of the grid is on the road: " + spawn.x + "," + spawn.y);
	}
});

test("the cars of the AI go round riverside: bridges, crossroads and dogs", () => {
	const { level, engine } = load();
	const navigation = new Navigation(engine, level);
	let seed = 4;
	const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
	const cars = level.spawns.slice(0, 4).map((spawn, i) => {
		const car = new Car();
		car.init({ set_alpha() {}, draw() {} });
		car.init_physics(engine, { position: { x: spawn.x / 10, y: -spawn.y / 10 }, angle: -Math.PI / 2 });
		engine.add_car(car);
		const race = new Race(level.checkpoints);
		return { car, race, driver: new Driver(navigation, race, "normal", random, "balanced"), last: [spawn.x, spawn.y], falls: 0 };
	});
	for (const one of cars) one.driver.set_others(() => cars.map(({ car }) => car).filter((car) => car !== one.car));
	for (let i = 0; i < 70 / TIME_STEP; ++i) {
		for (const one of cars) one.car.drive(one.driver.controls(one.car, TIME_STEP));
		engine.step();
		for (const one of cars) {
			const { x, y } = one.car.get_position();
			one.race.update(one.last, [x * 10, -y * 10]);
			one.last = [x * 10, -y * 10];
			if (one.car.is_in_water()) { ++one.falls; if (process.env.DBG) console.log("fall", i * TIME_STEP, x * 10, -y * 10, one.race.next); one.car.recover(); }
		}
	}
	const progress = cars.map(({ race, last }) => race.progress(last));
	assert.ok(Math.max(...progress) > 4, "the first car went through at least 4 gates in 70 s, with all the traps: " + progress.map((p) => p.toFixed(1)));
	// The road is full of springs, oil and ponds on purpose: a car is sometimes thrown into the water, but not all the time
	assert.ok(cars.reduce((sum, { falls }) => sum + falls, 0) <= 6, "falls: " + cars.map(({ falls }) => falls));
});

test("a dog goes to and fro across the road, waits at each end, and a car which touches it is thrown away", () => {
	const dogs = new Dogs([{ a: [0, 0], b: [200, 0] }]);
	const [dog] = dogs.dogs;
	const seen = [];
	for (let i = 0; i < 30 / 0.05; ++i) { dogs.update(0.05); seen.push(dogs.state(dog).x); }
	assert.ok(Math.min(...seen) <= 1 && Math.max(...seen) >= 199, "it goes from one end to the other");
	assert.ok(seen.every((x) => x >= -0.001 && x <= 200.001), "and never farther");
	const there = dogs.position(dog);
	const hit = dogs.hits([{ car: "a", points: [{ x: there.x + DOG_RADIUS * 0.5, y: there.y }] }, { car: "b", points: [{ x: there.x + 20, y: there.y }] }]);
	assert.deepEqual(hit.map(({ car }) => car), ["a"]);
	assert.deepEqual(dogs.hits([{ car: "a", points: [there] }]), [], "a dazed dog is not hit twice");

	const { engine } = load();
	const car = new Car();
	car.init({ set_alpha() {}, draw() {} });
	car.init_physics(engine, { position: { x: 60, y: -130 }, angle: -Math.PI / 2 });
	engine.add_car(car);
	assert.ok(car.throw_from(62, -130), "thrown");
	for (let i = 0; i < 5; ++i) engine.step();
	assert.ok(car.get_position().x < 100 && car.get_speed() > 20, "away from the dog, fast: " + car.get_position().x + " " + car.get_speed());
	assert.ok(car.take_bounce(), "the game plays the boing");
});

test("the dogs of a level are checked: whole pixels of the map, two different ends, not too many", () => {
	assert.equal(dogs_error([{ a: [0, 0], b: [10, 0] }], 100, 100), null);
	assert.match(dogs_error([{ a: [0, 0], b: [0, 0] }], 100, 100), /same point/);
	assert.match(dogs_error([{ a: [0, 0], b: [500, 0] }], 100, 100), /pixels of the map/);
	assert.match(dogs_error([{ a: [0, 0.5], b: [5, 0] }], 100, 100), /whole pixels/);
	assert.match(dogs_error([{ a: [0, 0], b: [5, 0], speed: 3 }], 100, 100), /unknown field/);
});

test("a dog barks each time it sets off across the road", () => {
	const dogs = new Dogs([{ a: [0, 0], b: [200, 0] }]);
	let barks = 0;
	for (let i = 0; i < 30 / 0.05; ++i) barks += dogs.update(0.05).length;
	assert.ok(barks >= 4 && barks <= 6, "barks in 30 s: " + barks);
});

test("a rocket blows up a dog, which comes back later from where it started", async () => {
	const { DOG_GONE } = await import("../js/Dogs.js");
	const { engine } = load();
	const shooter = new Car();
	shooter.init({ set_alpha() {}, draw() {} });
	shooter.init_physics(engine, { position: { x: 300, y: -190 }, angle: -Math.PI / 2 });
	engine.add_car(shooter);
	const dogs = new Dogs([{ a: [3200, 1900], b: [3200, 1900 + 200] }]);
	dogs.dogs[0].time = 0;
	const at = dogs.position(dogs.dogs[0]);
	const rockets = new Rockets();
	rockets.fire(shooter);
	const events = [];
	for (let i = 0; i < 1 / TIME_STEP; ++i) events.push(...rockets.update(TIME_STEP, [shooter], (from, to) => engine.wall_between(from, to), dogs.targets()));
	const hit = events.find(({ type }) => type === "target");
	assert.ok(hit && hit.ref === dogs.dogs[0], "the dog is hit: " + JSON.stringify(events.map((e) => e.type)) + " dog at " + JSON.stringify(at));
	dogs.blow_up(hit.ref);
	assert.deepEqual(dogs.targets(), [], "gone");
	assert.deepEqual(dogs.hits([{ car: "a", points: [at] }]), [], "a car does not hit it");
	for (let i = 0; i < (DOG_GONE + 0.5) / 0.05; ++i) dogs.update(0.05);
	assert.equal(dogs.targets().length, 1, "back");
});

test("the cows are slower and bigger than the dogs, and a cow too is thrown at by a car as by a spring", async () => {
	const { COW, DOG } = await import("../js/Dogs.js");
	assert.ok(COW.speed < DOG.speed / 2 && COW.radius > 2 * DOG.radius && COW.scale > DOG.scale);
	const { level } = load();
	assert.ok(level.cows.length >= 1, "riverside has cows");
	assert.equal(level.to_json().cows.length, level.cows.length, "and keeps them");
	const cows = new Dogs([{ a: [0, 0], b: [200, 0] }], COW);
	const cow = cows.dogs[0];
	cows.update(0.05);
	const there = cows.position(cow);
	assert.equal(cows.hits([{ car: "a", points: [{ x: there.x + 1.8, y: there.y }] }]).length, 1, "a car hits it from 1.8 m (a dog would not be touched)");
	const waits = [];
	for (let i = 0; i < 40 / 0.05; ++i) { cows.update(0.05); waits.push(cows.state(cow).moving); }
	assert.ok(waits.filter(Boolean).length * 0.05 > 25, "it spends most of its time walking across the road, slowly");
	assert.match(dogs_error([{ a: [0, 0], b: [0, 0] }], 100, 100, "cow"), /cow 1: a and b are the same point/);
});
