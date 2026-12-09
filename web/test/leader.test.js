import test from "node:test";
import assert from "node:assert/strict";
import { LEADER_DELAY, LEADER_HOLD, LEADER_MARGIN, LeaderTracker } from "../js/Leader.js";

test("the first leader is the car which is ahead, at once", () => {
	const tracker = new LeaderTracker();
	assert.equal(tracker.update([1, 3.5, 2], 0), 1);
});

test("a car which goes ahead for a moment does not take the lead: it must be clearly ahead, for a while", () => {
	const tracker = new LeaderTracker();
	tracker.update([5, 4.9], 0);
	// A short overtaking: ahead by a little, for a long time: nothing
	for (let t = 1; t < 10; t += 0.5) assert.equal(tracker.update([5, 5 + LEADER_MARGIN / 2], t), 0);
	// Clearly ahead, but only for a moment: nothing
	assert.equal(tracker.update([5, 5 + 2 * LEADER_MARGIN], 10), 0);
	assert.equal(tracker.update([5, 5], 10.5), 0);
	// Clearly ahead and staying: it takes the lead after the delay
	assert.equal(tracker.update([5, 6], 11), 0);
	assert.equal(tracker.update([5, 6], 11 + LEADER_DELAY / 2), 0);
	assert.equal(tracker.update([5, 6], 11 + LEADER_DELAY + 0.1), 1);
});

test("a new leader stays for a while, whatever happens", () => {
	const tracker = new LeaderTracker();
	tracker.update([1, 0], 0);
	tracker.update([1, 2], 1);
	assert.equal(tracker.update([1, 2], 1 + LEADER_DELAY + 0.1) , 0, "the first leader has not held for long enough");
	assert.equal(tracker.update([1, 2], LEADER_HOLD + 0.2), 1);
	// The other goes ahead at once: the lead is kept at least LEADER_HOLD seconds
	tracker.update([4, 2], LEADER_HOLD + 0.3);
	assert.equal(tracker.update([4, 2], LEADER_HOLD + 0.3 + LEADER_DELAY + 0.1), 1);
	assert.equal(tracker.update([4, 2], 2 * LEADER_HOLD + 0.5), 0);
});

test("after a reset the next update takes the car which is ahead at once", () => {
	const tracker = new LeaderTracker();
	tracker.update([1, 0], 0);
	tracker.reset();
	assert.equal(tracker.update([0, 1], 0.1), 1);
});
