import test from "node:test";
import assert from "node:assert/strict";
import { box_contains, box_corners, box_from_corners, box_from_wall } from "../js/Boxes.js";

const close = (actual, expected, why) => assert.ok(Math.abs(actual - expected) < 0.01, why + ": " + actual + " instead of " + expected);

test("a box between two corners, whichever the order", () => {
	assert.deepEqual(box_from_corners([10, 5], [40, 25]), { x: 25, y: 15, width: 30, height: 20, angle: 0 });
	assert.deepEqual(box_from_corners([40, 25], [10, 5]), { x: 25, y: 15, width: 30, height: 20, angle: 0 });
});

test("a wall goes from one end to the other, in any direction", () => {
	assert.deepEqual(box_from_wall([0, 7], [50, 7], 4), { x: 25, y: 7, width: 50, height: 4, angle: 0 });
	assert.deepEqual(box_from_wall([50, 7], [0, 7], 4), { x: 25, y: 7, width: 50, height: 4, angle: 0 }, "the other way is the same wall");
	const diagonal = box_from_wall([0, 0], [30, 30], 6);
	close(diagonal.width, 42.43, "length");
	assert.deepEqual([diagonal.x, diagonal.y, diagonal.height, diagonal.angle], [15, 15, 6, 45]);
	assert.equal(box_from_wall([0, 30], [30, 0], 6).angle, -45, "the other diagonal");
	assert.equal(box_from_wall([5, 0], [5, 20], 3).angle, 90, "a vertical wall is turned by 90, not -90");
	assert.equal(box_from_wall([5, 20], [5, 0], 3).angle, 90);
});

test("a point is in a box which is turned", () => {
	const flat = { x: 25, y: 25, width: 40, height: 10 };
	assert.equal(box_contains(flat, 25, 25), true);
	assert.equal(box_contains(flat, 44, 29), true);
	assert.equal(box_contains(flat, 25, 31), false);
	const diagonal = box_from_wall([0, 0], [50, 50], 6);
	assert.equal(box_contains(diagonal, 25, 25), true);
	assert.equal(box_contains(diagonal, 40, 40), true);
	assert.equal(box_contains(diagonal, 40, 20), false, "far from the diagonal");
	assert.equal(box_contains(diagonal, 27, 23), true, "close to it");
});

test("the corners of a turned box", () => {
	const corners = box_corners({ x: 10, y: 10, width: 20, height: 10, angle: 90 });
	const expected = [[15, 0], [15, 20], [5, 20], [5, 0]];
	corners.forEach(([x, y], i) => { close(x, expected[i][0], "x" + i); close(y, expected[i][1], "y" + i); });
});
