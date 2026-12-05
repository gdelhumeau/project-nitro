import test from "node:test";
import assert from "node:assert/strict";
import { CL_InputDevice } from "../js/clanlib.js";
import { TouchControls } from "../js/TouchControls.js";
import { view_scale } from "../js/Window.js";

function new_controls() {
	const keyboard = new CL_InputDevice();
	const controls = new TouchControls(keyboard);
	const keys = () => {
		keyboard.end_frame();
		return [...keyboard.down].sort();
	};
	return { controls, keys };
}

test("two fingers accelerate and turn at once", () => {
	const { controls, keys } = new_controls();
	controls.down(1, "ArrowUp");
	controls.down(2, "ArrowLeft");
	assert.deepEqual(keys(), ["ArrowLeft", "ArrowUp"]);
	controls.up(2);
	assert.deepEqual(keys(), ["ArrowUp"]);
});

test("a thumb slides from a button to the other, or leaves them", () => {
	const { controls, keys } = new_controls();
	controls.down(1, "ArrowLeft");
	controls.move(1, "ArrowRight");
	assert.deepEqual(keys(), ["ArrowRight"]);
	controls.move(1, null);
	assert.deepEqual(keys(), []);
	controls.move(1, "ArrowLeft");
	assert.deepEqual(keys(), ["ArrowLeft"]);
	controls.up(1);
	assert.deepEqual(keys(), []);
});

test("a finger which started outside the buttons does nothing", () => {
	const { controls, keys } = new_controls();
	controls.down(1, null);
	controls.move(1, "ArrowUp");
	assert.deepEqual(keys(), []);
});

test("a button stays pressed while one finger is left on it", () => {
	const { controls, keys } = new_controls();
	controls.down(1, "ArrowUp");
	controls.down(2, "ArrowUp");
	controls.up(1);
	assert.deepEqual(keys(), ["ArrowUp"]);
	controls.release_all();
	assert.deepEqual(keys(), []);
});

test("a phone shows more of the map, a computer is unchanged", () => {
	assert.equal(view_scale(390, 844, false), 1);
	assert.equal(view_scale(1920, 1080, true), 1);
	assert.equal(view_scale(390, 844, true), 0.65);
	assert.equal(view_scale(844, 390, true), 0.65);
	assert.equal(view_scale(320, 480, true), 0.5);
});
