import test from "node:test";
import assert from "node:assert/strict";
import { LEADER_DELAY, LEADER_HOLD, LEADER_MARGIN, LeaderTracker } from "../js/Leader.js";

test("the leader is the car which is ahead, and it changes at once at an overtaking", () => {
	const tracker = new LeaderTracker();
	assert.equal(tracker.update([1, 3.5, 2], 0), 1);
	assert.equal(tracker.update([1, 3.5, 3.6], 0.01), 2);
	assert.equal(tracker.update([4, 3.5, 3.6], 0.02), 0);
});

test("equal cars do not take the lead from each other", () => {
	const tracker = new LeaderTracker();
	assert.equal(tracker.update([2, 2, 2], 0), 0);
	assert.equal(tracker.update([2, 2, 2], 1), 0);
	assert.equal(tracker.update([2, 3, 3], 2), 1);
	assert.equal(tracker.update([2, 3, 3], 3), 1);
});

test("the waits are off by default, and can be put to calm a camera", () => {
	assert.deepEqual([LEADER_MARGIN, LEADER_DELAY, LEADER_HOLD], [0, 0, 0]);
});

test("after a reset the next update takes the car which is ahead", () => {
	const tracker = new LeaderTracker();
	tracker.update([1, 0], 0);
	tracker.reset();
	assert.equal(tracker.update([0, 1], 0.1), 1);
});

test("a click picks the car under it, or under its label, and nothing elsewhere", async () => {
	const { pick_car } = await import("../js/Leader.js");
	const cars = [{ x: 100, y: 100 }, { x: 140, y: 100 }, null];
	assert.equal(pick_car(cars, 101, 99), 0, "on the body");
	assert.equal(pick_car(cars, 139, 110), 1);
	assert.equal(pick_car(cars, 100, 100 - 40), 0, "on the label, 40 px above");
	assert.equal(pick_car(cars, 400, 400), -1);
	assert.equal(pick_car(cars, 100, 100 - 40, { label_height: 0 }), -1, "without the label, 40 px above is not the body");
	assert.equal(pick_car([null], 0, 0), -1, "a car which is out (null) is not picked");
	// Between two cars: the nearest one
	assert.equal(pick_car(cars, 125, 100), 1);
	assert.equal(pick_car(cars, 115, 100), 0);
});
