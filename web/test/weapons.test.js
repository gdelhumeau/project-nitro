import test from "node:test";
import assert from "node:assert/strict";
import { Level } from "../js/Level.js";
import { PhysicsEngine, TIME_STEP } from "../js/PhysicsEngine.js";
import { Car } from "../js/Car.js";
import { Driver } from "../js/Driver.js";
import { Race } from "../js/Race.js";
import { Dogs } from "../js/Dogs.js";
import { CRATE_BACK, Crates, WEAPONS, crates_error } from "../js/Crates.js";
import { FRAG_TIME, Rockets } from "../js/Rockets.js";
import { MINE_ARMED, MUD_LIFE, Weapons, harpoon_target } from "../js/Weapons.js";

/** An empty map of 80 x 80 tiles, and a way to put cars on it (they look to the right of the map) */
function world() {
	const level = new Level();
	level.load_json({ version: 2, tileset: "t", cols: 80, rows: 80, cells: Array.from({ length: 80 }, () => Array(80).fill(null)) },
		{ version: 2, tile_width: 50, tile_height: 50, tiles: [{ id: "T0", image: "a" }] });
	const engine = new PhysicsEngine();
	engine.init_level(level);
	const make = (x, y) => {
		const car = new Car();
		car.init({ set_alpha() {}, draw() {} });
		car.init_physics(engine, { position: { x, y }, angle: -Math.PI / 2 });
		engine.add_car(car);
		return car;
	};
	return { engine, make };
}
const run = (engine, seconds, each = () => {}) => { for (let i = 0; i < seconds / TIME_STEP; ++i) { each(i * TIME_STEP); engine.step(); } };

test("crates in a level are checked: whole pixels of the map, not too many", () => {
	assert.equal(crates_error([{ x: 10, y: 20 }], 100, 100), null);
	assert.match(crates_error([{ x: 1.5, y: 20 }], 100, 100), /x is not a pixel/);
	assert.match(crates_error([{ x: 10, y: 200 }], 100, 100), /y is not a pixel/);
	assert.match(crates_error([{ x: 10, y: 20, kind: 1 }], 100, 100), /unknown field/);
	assert.match(crates_error(Array.from({ length: 61 }, () => ({ x: 1, y: 1 })), 100, 100), /more than 60/);
});

test("a car which drives into a crate takes a weapon, one which holds one does not, and the crate is back later", () => {
	const { make } = world();
	const [near, busy, far] = [make(100, -100), make(101, -100), make(140, -100)];
	let n = 0;
	const crates = new Crates([{ x: 1000, y: 1000 }], () => (n++ % WEAPONS.length) / WEAPONS.length);
	const taken = crates.take([{ car: far, free: true }, { car: busy, free: false }, { car: near, free: true }]);
	assert.deepEqual(taken.map(({ car }) => car), [near]);
	assert.equal(taken[0].weapon, WEAPONS[0].id);
	assert.deepEqual(crates.take([{ car: near, free: true }]), [], "the crate is gone");
	crates.update(CRATE_BACK + 0.1);
	assert.equal(crates.take([{ car: busy, free: true }]).length, 1, "and back");
});

test("every weapon of the crates can be drawn, by chance", () => {
	const seen = new Set();
	const crates = new Crates([{ x: 0, y: 0 }]);
	const { make } = world();
	const car = make(0, 0);
	for (let i = 0; i < 300; ++i) {
		crates.crates[0].back = 0;
		for (const { weapon } of crates.take([{ car, free: true }])) seen.add(weapon);
	}
	assert.deepEqual([...seen].sort(), WEAPONS.map(({ id }) => id).sort());
});

test("the shockwave throws the cars round it away, not the ones which are far, nor the one which sends it, and dazes the animals", () => {
	const { engine, make } = world();
	const [me, near, far] = [make(100, -100), make(106, -100), make(140, -100)];
	const dogs = new Dogs([{ a: [1040, 1000], b: [1240, 1000] }]);
	const weapons = new Weapons(engine);
	assert.ok(weapons.use("shockwave", me, { cars: [me, near, far], herds: [dogs], rockets: new Rockets() }));
	run(engine, 0.1);
	assert.ok(near.get_speed() > 20 && near.get_position().x > 106, "it is thrown away: " + near.get_speed());
	assert.ok(far.get_speed() < 1 && me.get_speed() < 1);
	assert.ok(dogs.dogs[0].daze > 2, "the dog is dazed");
});

test("a mine is put behind the car, goes off on a car which comes near, but not at once", () => {
	const { engine, make } = world();
	const [me, other] = [make(100, -100), make(100, -150)];
	const weapons = new Weapons(engine);
	weapons.use("mine", me, { cars: [me, other] });
	assert.ok(weapons.mines[0].x < 98, "behind the car");
	const car_on_it = make(weapons.mines[0].x, weapons.mines[0].y);
	assert.deepEqual(weapons.update(MINE_ARMED / 2, [car_on_it]), [], "not armed yet");
	const events = weapons.update(MINE_ARMED, [car_on_it]);
	assert.equal(events.length, 1);
	assert.equal(events[0].type, "mine");
	assert.equal(events[0].car, car_on_it);
	assert.deepEqual(weapons.update(1, [car_on_it]), [], "it is gone");
});

test("a mud bomb lands ahead and leaves mud for a while, in which the wheels are in the mud", () => {
	const { engine, make } = world();
	const me = make(100, -100);
	const weapons = new Weapons(engine);
	weapons.use("mud", me, { cars: [me] });
	assert.equal(engine.surface_at({ x: 124, y: -100 }), null, "not yet");
	const events = [];
	for (let t = 0; t < 1; t += 0.05) events.push(...weapons.update(0.05, [me]));
	assert.equal(events.filter(({ type }) => type === "mud").length, 1);
	assert.equal(engine.surface_at({ x: 124, y: -100 }), "mud");
	assert.equal(engine.surface_at({ x: 124, y: -120 }), null, "round, not a line");
	run(engine, MUD_LIFE + 0.5);
	assert.equal(engine.surface_at({ x: 124, y: -100 }), null, "it dries");
});

test("the turbo makes a car much faster, for a short time only", () => {
	const speed_after = (turbo) => {
		const { engine, make } = world();
		const car = make(100, -100);
		const weapons = new Weapons(engine);
		if (turbo) weapons.use("turbo", car, { cars: [car] });
		run(engine, 1.5, () => car.drive({ gas: 1 }));
		return { speed: car.get_speed(), boosting: car.boosting };
	};
	const [plain, boosted] = [speed_after(false), speed_after(true)];
	assert.ok(boosted.speed > plain.speed * 1.4, "boosted " + boosted.speed + " against " + plain.speed);
	const { engine, make } = world();
	const car = make(100, -100);
	car.boost(0.5);
	run(engine, 0.6);
	assert.equal(car.boosting, false, "it ends");
});

test("the harpoon hooks the nearest car ahead, in line, and pulls its owner towards it; with nobody it is not used", () => {
	const { engine, make } = world();
	const [me, ahead, aside, behind] = [make(100, -100), make(130, -100), make(130, -125), make(70, -100)];
	assert.equal(harpoon_target(me, [me, ahead, aside, behind]), ahead);
	assert.equal(harpoon_target(me, [me, aside, behind]), null);
	const weapons = new Weapons(engine);
	assert.equal(weapons.use("harpoon", me, { cars: [me, aside, behind] }), false);
	assert.equal(weapons.use("harpoon", me, { cars: [me, ahead] }), true);
	run(engine, 1, () => weapons.update(TIME_STEP, [me, ahead]));
	assert.ok(me.get_position().x > 105 && me.get_speed() > 15, "pulled: x " + me.get_position().x);
});

test("a fragmentation rocket breaks up into three, in a fan", () => {
	const { engine, make } = world();
	const me = make(100, -100);
	const rockets = new Rockets();
	new Weapons(engine).use("frag", me, { cars: [me], rockets });
	assert.equal(rockets.list.length, 1);
	const events = [];
	for (let t = 0; t < FRAG_TIME + 0.1; t += TIME_STEP) events.push(...rockets.update(TIME_STEP, [me], () => null));
	assert.equal(events.filter(({ type }) => type === "split").length, 1);
	assert.equal(rockets.list.length, 3);
	const angles = rockets.list.map((rocket) => Math.atan2(rocket.vy, rocket.vx)).sort((a, b) => a - b);
	assert.ok(angles[2] - angles[0] > 0.5, "a fan: " + angles);
});

test("a driver uses the weapon at its moment, and not for nothing", () => {
	const { make } = world();
	const [me, behind_me, ahead] = [make(100, -100), make(90, -100), make(125, -100)];
	let seed = 3;
	const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
	const wants = (held, others, seconds = 20) => {
		const driver = new Driver({}, new Race([]), "normal", random, "bully");
		driver.set_others(() => others);
		for (let t = 0; t < seconds; t += 0.05) if (driver.item_wanted(me, held, 0.05)) return true;
		return false;
	};
	assert.equal(wants(undefined, [ahead]), false, "nothing held");
	assert.equal(wants("mine", [ahead]), false, "a mine is for the car behind");
	assert.equal(wants("mine", [behind_me]), true);
	assert.equal(wants("frag", [behind_me]), false, "a rocket is for the car ahead");
	assert.equal(wants("frag", [ahead]), true);
	assert.equal(wants("mud", [ahead]), true);
	assert.equal(wants("shockwave", [ahead]), false, "too far for a shockwave");
	assert.equal(wants("shockwave", [make(104, -100)]), true);
});
