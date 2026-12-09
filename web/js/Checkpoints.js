// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Checkpoints.js
//  Description : The checkpoints of a level : gates, segments of the map
//                numbered in the order of the course. The first one is the
//                start and finish line. They belong to the level, not to
//                the tiles : a route is not a décor. See ROADMAP.md.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

/** The most gates a level can have */
export const MAX_CHECKPOINTS = 100;

/** The editor puts the ends of a gate on a grid of this many pixels of the map */
export const CHECKPOINT_SNAP = 5;

const is_point = (point, width, height) => Array.isArray(point) && point.length === 2
	&& Number.isInteger(point[0]) && Number.isInteger(point[1])
	&& point[0] >= 0 && point[0] <= width && point[1] >= 0 && point[1] <= height;

/** Why a gate is wrong, or null when it is right. Sizes of the map in pixels. */
export function checkpoint_error(gate, map_width, map_height) {
	if (typeof gate !== "object" || gate === null || Array.isArray(gate)) return "a checkpoint is an object";
	for (const key of Object.keys(gate)) if (key !== "a" && key !== "b") return "unknown field " + key;
	for (const key of ["a", "b"]) {
		if (!is_point(gate[key], map_width, map_height)) return key + " is not a point of the map (two integers)";
	}
	if (Math.hypot(gate.b[0] - gate.a[0], gate.b[1] - gate.a[1]) < 1) return "a gate has a length";
	return null;
}

/** Why the list of the gates is wrong, or null when it is right */
export function checkpoints_error(gates, map_width, map_height) {
	if (!Array.isArray(gates)) return "checkpoints is a list";
	if (gates.length > MAX_CHECKPOINTS) return "more than " + MAX_CHECKPOINTS + " checkpoints";
	for (const [i, gate] of gates.entries()) {
		const error = checkpoint_error(gate, map_width, map_height);
		if (error) return "checkpoint " + (i + 1) + ": " + error;
	}
	return null;
}

/**
* The way of the course through a gate, as a unit vector of the map (y going down):
* to the left of the walk from a to b. A gate is crossed this way only.
*/
export function checkpoint_direction({ a, b }) {
	const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
	const length = Math.hypot(dx, dy);
	return [dy / length, 0 - dx / length];
}

/** The middle of a gate, in pixels of the map */
export function checkpoint_middle({ a, b }) {
	return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}
