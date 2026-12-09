import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { decode_png, encode_png } from "../tools/png.mjs";
import { CARS, recolour, coloured_body, stored_zip } from "../tools/make_coloured_cars.mjs";
import { Level } from "../js/Level.js";
import { PhysicsEngine, TIME_STEP } from "../js/PhysicsEngine.js";
import { Car } from "../js/Car.js";

const cars = new URL("../../resources/cars/", import.meta.url);

test("the yellow of the body changes its hue, and the black, the greys and the transparency stay", () => {
	const yellow = [233, 188, 10, 255];
	const [r, g, b] = recolour(yellow, CARS.RedF1);
	assert.ok(r > 200 && g < 40 && b < 40, "red: " + [r, g, b]);
	const [br, bg, bb] = recolour(yellow, CARS.BlueF1);
	assert.ok(bb > 200 && bb > br + 80 && bb > bg, "blue: " + [br, bg, bb]);
	const [gr, gg, gb] = recolour(yellow, CARS.GreenF1);
	assert.ok(gg > 200 && gg > gr + 80 && gg > gb + 80, "green: " + [gr, gg, gb]);
	for (const colour of [[0, 0, 0, 255], [148, 148, 148, 255], [63, 63, 63, 255], [0, 0, 0, 0]]) {
		for (const colours of Object.values(CARS)) assert.deepEqual(recolour(colour, colours), colour);
	}
});

test("the blue stripes stay blue, except on the blue car where blue on blue would not be seen: they are yellow", () => {
	const stripe = [6, 114, 244, 255];
	assert.deepEqual(recolour(stripe, CARS.RedF1), stripe);
	assert.deepEqual(recolour(stripe, CARS.GreenF1), stripe);
	const [r, g, b] = recolour(stripe, CARS.BlueF1);
	assert.ok(r > 150 && g > 100 && b < 80, "yellow: " + [r, g, b]);
});

test("the cars are the yellow one painted again, with the same size, and the files are what the script gives", () => {
	const yellow = decode_png(readFileSync(new URL("YellowF1/body.png", cars)));
	for (const [name, colours] of Object.entries(CARS)) {
		const painted = decode_png(readFileSync(new URL(name + "/body.png", cars)));
		assert.deepEqual([painted.width, painted.height], [yellow.width, yellow.height]);
		for (let i = 3; i < yellow.pixels.length; i += 4) assert.equal(painted.pixels[i], yellow.pixels[i], name + ": the same shape");
		assert.deepEqual(readFileSync(new URL(name + "/body.png", cars)), encode_png(coloured_body(yellow, colours)));
		assert.deepEqual(readFileSync(new URL(name + "/wheel.png", cars)), readFileSync(new URL("YellowF1/wheel.png", cars)));
	}
});

/** The files of a .cres, read as the game reads them */
function read_zip(bytes) {
	const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
	const count = bytes.readUInt16LE(end + 10);
	let offset = bytes.readUInt32LE(end + 16);
	const files = {};
	for (let i = 0; i < count; ++i) {
		const [method, size, name_length, extra, comment, local] = [bytes.readUInt16LE(offset + 10), bytes.readUInt32LE(offset + 24), bytes.readUInt16LE(offset + 28), bytes.readUInt16LE(offset + 30), bytes.readUInt16LE(offset + 32), bytes.readUInt32LE(offset + 42)];
		const name = bytes.subarray(offset + 46, offset + 46 + name_length).toString();
		const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
		const data = bytes.subarray(start, start + size);
		files[name] = method === 8 ? inflateRawSync(data) : data;
		offset += 46 + name_length + extra + comment;
	}
	return files;
}

test("each .cres is a zip which has the three files", () => {
	for (const name of Object.keys(CARS)) {
		const files = read_zip(readFileSync(new URL(name + ".cres", cars)));
		assert.deepEqual(Object.keys(files).sort(), ["body.png", "car_resources.xml", "wheel.png"]);
		assert.deepEqual(files["body.png"], readFileSync(new URL(name + "/body.png", cars)));
		assert.match(files["car_resources.xml"].toString(), /center-x/);
	}
	assert.deepEqual(stored_zip([["a", Buffer.from("x")]]).subarray(0, 4), Buffer.from([0x50, 0x4b, 0x03, 0x04]));
});

/** An empty map of 80 x 80 tiles (400 m), and an engine with it */
function empty_world() {
	const level = new Level();
	level.load_json({ version: 2, tileset: "t", cols: 80, rows: 80, cells: Array.from({ length: 80 }, () => Array(80).fill(null)) },
		{ version: 2, tile_width: 50, tile_height: 50, tiles: [{ id: "T0", image: "a" }] });
	const engine = new PhysicsEngine();
	engine.init_level(level);
	const make = (position, angle = -Math.PI / 2) => {
		const car = new Car();
		car.init({ set_alpha() {}, draw() {} });
		car.init_physics(engine, { position, angle });
		return car;
	};
	return { engine, make };
}

test("a car goes back to its own start, not to the start of another car", () => {
	const { make } = empty_world();
	const car = make({ x: 100, y: -100 }, 0);
	car.drive({ gas: 1 });
	car.reset();
	assert.deepEqual([car.get_position().x, car.get_position().y, car.get_angle()], [100, -100, 0]);
});

test("two cars are in the same world: one which drives into the other pushes it", () => {
	const { engine, make } = empty_world();
	const [back, front] = [make({ x: 100, y: -200 }), make({ x: 112, y: -200 })];
	engine.add_car(back);
	engine.add_car(front);
	for (let i = 0; i < 160; ++i) {
		back.drive({ gas: 1 });
		front.drive({});
		engine.step();
	}
	assert.ok(front.get_position().x > 112 + 3, "the car in front was pushed: " + front.get_position().x);
	assert.ok(back.get_position().x < front.get_position().x, "and the one behind did not go through it");
});

test("a car which is not active does not move and is not hit; active again, it is back", () => {
	const { engine, make } = empty_world();
	const [driver, parked] = [make({ x: 100, y: -200 }), make({ x: 112, y: -200 })];
	engine.add_car(driver);
	engine.add_car(parked);
	parked.set_active(false);
	for (let i = 0; i < 120; ++i) {
		driver.drive({ gas: 1 });
		engine.step();
	}
	assert.ok(driver.get_position().x > 118, "it drove through the place of the car which is not there: " + driver.get_position().x);
	assert.equal(parked.get_position().x, 112);
	engine.remove_car(parked);
	parked.set_active(true);
	engine.add_car(parked);
	parked.reset();
	assert.equal(parked.get_position().x, 112);
	assert.ok(TIME_STEP > 0);
});

test("the tracks of another car stay as long as the screen of the player can see them, wherever that car has gone", () => {
	const { engine, make } = empty_world();
	const [player, other] = [make({ x: 100, y: -200 }), make({ x: 100, y: -160 })];
	engine.add_car(player);
	engine.add_car(other);
	other.set_viewpoint(() => player.get_position());
	other.tire_tracks_rl.add({ pos: { x: 105, y: -200 }, m: 0.5 });
	other.tire_tracks_rl.add({ pos: { x: 300, y: -200 }, m: 0.5 });
	// The other car goes 300 m away, much further than a track is kept from the car which made it
	other.reset({ x: 390, y: -380 });
	engine.step();
	assert.equal(other.tire_tracks_rl.tracks.length, 1, "the track near the player is kept, the one 200 m from the player is forgotten");
	assert.equal(other.tire_tracks_rl.tracks[0].pos.x, 105);
	const drawn = [];
	other.tire_tracks_rl.init({ set_alpha() {}, draw: (gc, x, y) => drawn.push([x, y]) });
	other.tire_tracks_rl.add({ pos: { x: 105, y: -200 }, m: 0.5 });
	other.draw_tire_tracks({}, 0, 0);
	assert.equal(drawn.length, 1, "and it is drawn, though the car which made it is 300 m away");
	other.clear_tracks();
	assert.equal(other.tire_tracks_rl.tracks.length, 0);
});

test("a car at rest with no controls stays where it is; the brake alone backs it up (so the countdown gives no brake)", () => {
	const { engine, make } = empty_world();
	const [idle, braking] = [make({ x: 100, y: -100 }), make({ x: 100, y: -200 })];
	engine.add_car(idle);
	engine.add_car(braking);
	for (let i = 0; i < 3 / TIME_STEP; ++i) {
		idle.drive({ gas: 0, brake: 0, steering: 0 });
		braking.drive({ gas: 0, brake: 1, steering: 0 });
		engine.step();
	}
	const moved = (car, y) => Math.hypot(car.get_position().x - 100, car.get_position().y - y);
	assert.ok(moved(idle, -100) < 0.05, "idle moved " + moved(idle, -100));
	assert.ok(moved(braking, -200) > 1, "the brake backs it up: " + moved(braking, -200));
});

test("an explosion goes on for its time, is the same with the same chance, and every drawing stays in the screen's opacity range", async () => {
	const { Effects, EXPLOSION_TIME, MATERIALIZE_TIME, fire_colour } = await import("../js/Effects.js");
	let seed = 7;
	const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
	const effects = new Effects(random);
	effects.explode(100, 200);
	effects.materialize(300, 200);
	assert.equal(effects.list.length, 2);
	const [{ flames, smoke, pieces }] = effects.list;
	assert.ok(flames.length > 8 && smoke.length > 4 && pieces.length > 6);
	seed = 7;
	const again = new Effects(random);
	again.explode(100, 200);
	assert.deepEqual(again.list[0].flames, flames, "the same chance, the same flames");
	// Drawn at every moment: the opacity is always from 0 to 1, and the pictures are saved and restored in pairs
	const calls = [];
	const gc = new Proxy({}, { get: (_, name) => (...args) => { calls.push([name, ...args]); }, set: (_, name, value) => { calls.push(["set " + name, value]); return true; } });
	for (let t = 0; t < EXPLOSION_TIME; t += 0.05) {
		effects.draw(gc, 10, 20);
		effects.update(0.05);
	}
	const alphas = calls.filter(([name]) => name === "set globalAlpha").map(([, value]) => value);
	assert.ok(alphas.length > 50 && alphas.every((alpha) => alpha >= 0 && alpha <= 1), "alpha: " + Math.min(...alphas) + " to " + Math.max(...alphas));
	assert.equal(calls.filter(([name]) => name === "save").length, calls.filter(([name]) => name === "restore").length);
	assert.deepEqual(calls.find(([name]) => name === "translate"), ["translate", 90, 180], "placed on the map, scrolled");
	assert.equal(effects.list.length, 0, "all over after " + EXPLOSION_TIME + " s (the return lasts " + MATERIALIZE_TIME + " s)");
	assert.equal(fire_colour(0), "#fff8c0");
	assert.equal(fire_colour(1), "#5a1c10");
});

test("the slower the car, the tighter it turns; at speed nothing changes", async () => {
	const { steering_lock, WHEEL_MAX_ROTATION } = await import("../js/Car.js");
	assert.ok(WHEEL_MAX_ROTATION > 0);
	assert.ok(steering_lock(0) > 1.8 && steering_lock(0) <= 1.9, "still: " + steering_lock(0));
	assert.equal(steering_lock(22), 1);
	assert.equal(steering_lock(40), 1);
	let last = Infinity;
	for (const speed of [0, 4, 8, 12, 16, 20, 22]) {
		assert.ok(steering_lock(speed) <= last, "never more as the car goes faster");
		last = steering_lock(speed);
	}
	// The turning circle, measured: full lock for a while at 8 and at 30 m/s
	const radius = (target) => {
		const { engine, make } = empty_world();
		const car = make({ x: 200, y: -200 });
		engine.add_car(car);
		const points = [];
		for (let i = 0; i < 14 / TIME_STEP; ++i) {
			const speed = car.get_speed();
			const turning = i * TIME_STEP > 3;
			car.drive({ gas: speed < target ? 1 : 0, brake: speed > target + 2 ? 0.5 : 0, steering: turning ? 1 : 0 });
			engine.step();
			if (i * TIME_STEP > 5) points.push({ ...car.get_position() });
		}
		const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
		return (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)) / 4;
	};
	const [slow, fast] = [radius(8), radius(30)];
	assert.ok(slow < 7 && fast > 10 && fast < 13, "radius at 8 m/s: " + slow + ", at 30 m/s: " + fast);
});
