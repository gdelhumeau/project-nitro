import test from "node:test";
import assert from "node:assert/strict";
import { TouchStick } from "../js/TouchControls.js";
import { view_scale } from "../js/Window.js";

test("a phone shows more of the map, a computer is unchanged", () => {
	assert.equal(view_scale(390, 844, false), 1);
	assert.equal(view_scale(1920, 1080, true), 1);
	assert.equal(view_scale(390, 844, true), 0.65);
	assert.equal(view_scale(844, 390, true), 0.65);
	assert.equal(view_scale(320, 480, true), 0.5);
});

test("the further the stick is pushed, the more it steers", () => {
	const stick = new TouchStick();
	stick.down(1, 0);
	assert.equal(stick.value, 0);
	stick.move(1, 0.05);
	assert.equal(stick.value, 0, "dead zone");
	stick.move(1, 0.54);
	assert.ok(Math.abs(stick.value - 0.5) < 1e-9);
	stick.move(1, -3);
	assert.equal(stick.value, -1, "no more than full lock");
});

test("the stick follows one finger and comes back to the centre", () => {
	const values = [];
	const stick = new TouchStick((value) => values.push(value));
	stick.down(1, 1);
	stick.down(2, -1);
	stick.move(2, -1);
	assert.equal(stick.value, 1);
	stick.up(2);
	assert.equal(stick.value, 1);
	stick.up(1);
	assert.deepEqual(values, [1, 0]);
});
