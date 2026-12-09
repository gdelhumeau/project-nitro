import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { decode_png, encode_png } from "../tools/png.mjs";
import { redden, red_body, stored_zip } from "../tools/make_red_car.mjs";
import { Level } from "../js/Level.js";
import { PhysicsEngine, TIME_STEP } from "../js/PhysicsEngine.js";
import { Car } from "../js/Car.js";

const cars = new URL("../../resources/cars/", import.meta.url);

test("the yellow of the body becomes red, and the blue, the black and the greys stay", () => {
	const [r, g, b] = redden([233, 188, 10, 255]);
	assert.ok(r > 200 && g < 40 && b < 40, "yellow gives red: " + [r, g, b]);
	for (const colour of [[6, 114, 244, 255], [64, 0, 254, 255], [0, 0, 0, 255], [148, 148, 148, 255], [63, 63, 63, 255], [0, 0, 0, 0]]) {
		assert.deepEqual(redden(colour), colour);
	}
});

test("the red car is the yellow one painted again, with the same size, and the files are what the script gives", () => {
	const yellow = decode_png(readFileSync(new URL("YellowF1/body.png", cars)));
	const red = decode_png(readFileSync(new URL("RedF1/body.png", cars)));
	assert.deepEqual([red.width, red.height], [yellow.width, yellow.height]);
	assert.deepEqual([...red.pixels], [...red_body(yellow).pixels]);
	// What is not yellow is the same pixel for pixel: the shape, the stripes, the wheels
	for (let i = 0; i < yellow.pixels.length; i += 4) {
		assert.equal(red.pixels[i + 3], yellow.pixels[i + 3], "the same shape");
	}
	assert.deepEqual(readFileSync(new URL("RedF1/wheel.png", cars)), readFileSync(new URL("YellowF1/wheel.png", cars)));
	assert.deepEqual(readFileSync(new URL("RedF1/body.png", cars)), encode_png(red_body(yellow)));
});

test("RedF1.cres is a zip which has the three files, read as the game reads them", () => {
	const bytes = readFileSync(new URL("RedF1.cres", cars));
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
	assert.deepEqual(Object.keys(files).sort(), ["body.png", "car_resources.xml", "wheel.png"]);
	assert.deepEqual(files["body.png"], readFileSync(new URL("RedF1/body.png", cars)));
	assert.match(files["car_resources.xml"].toString(), /center-x/);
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
	for (let i = 0; i < 80; ++i) {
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
