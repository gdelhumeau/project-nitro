// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Race.js
//  Description : Where a car is in the course of the level : the laps, the
//                gate it has to cross next, and its progress, which says who
//                leads. See the checkpoints in Checkpoints.js and ROADMAP.md.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { checkpoint_direction, checkpoint_middle } from "./Checkpoints.js";

/** Does the walk from `from` to `to` cross the segment of the gate? (points of the map in pixels) */
function crosses(gate, from, to) {
	const side = (p) => (gate.b[0] - gate.a[0]) * (p[1] - gate.a[1]) - (gate.b[1] - gate.a[1]) * (p[0] - gate.a[0]);
	const [s0, s1] = [side(from), side(to)];
	// On the same side, or not moving: no crossing. A point exactly on the line counts as being after it.
	if (!(s0 < 0 && s1 >= 0) && !(s0 > 0 && s1 <= 0)) return false;
	// Where the walk meets the line must be between the ends of the gate
	const t = s0 / (s0 - s1);
	const point = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
	const length2 = (gate.b[0] - gate.a[0]) ** 2 + (gate.b[1] - gate.a[1]) ** 2;
	const along = ((point[0] - gate.a[0]) * (gate.b[0] - gate.a[0]) + (point[1] - gate.a[1]) * (gate.b[1] - gate.a[1])) / length2;
	if (along < 0 || along > 1) return false;
	// And the right way: with the course, not against it
	const [dx, dy] = checkpoint_direction(gate);
	return (to[0] - from[0]) * dx + (to[1] - from[1]) * dy > 0;
}

/**
* The angle of a car in the physics world (y going up, 0 facing up, turning anticlockwise) which makes it face a
* direction of the map (pixels, y going down), as a recovery gives it.
*/
export function facing_angle([dx, dy]) {
	return Math.atan2(-dx, -dy);
}

/**
* The course of one car. The car starts on the start line (gate 1): the first gate
* it has to cross is gate 2; a lap is done when it crosses gate 1 again after all the
* others, in order and the right way. With one gate only, every crossing is a lap.
*/
export class Race {

	/** gates : the checkpoints of the level, [{ a: [x, y], b: [x, y] }], in pixels of the map */
	constructor(gates) {
		this.gates = gates;
		this.reset();
	}

	/** Is there a course? Without gates the level is a free ride */
	get active() { return this.gates.length > 0; }

	/** Back to the start line, no lap done */
	reset() {
		/** Laps done */
		this.lap = 0;
		/** The place in the list of the gate to cross next, and of the last one crossed */
		this.next = this.gates.length > 1 ? 1 : 0;
		this.last = 0;
	}

	/** The car went from one point of the map to another (pixels): crosses the gate which is next, if it does */
	update(from, to) {
		if (!this.active) return false;
		if (!crosses(this.gates[this.next], from, to)) return false;
		this.last = this.next;
		if (this.next === 0) ++this.lap;
		this.next = (this.next + 1) % this.gates.length;
		return true;
	}

	/** The gates crossed since the start line in this lap: 0 just after it, all the others (n - 1) just before it */
	get gates_done() {
		return this.next === 0 ? this.gates.length - 1 : this.next - 1;
	}

	/**
	* How far the car is, as a number to compare: whole laps, then the gates, then the part of
	* the way to the next gate which is done (by the straight line from the last gate), always less than one gate.
	*/
	progress([x, y]) {
		if (!this.active) return 0;
		const n = this.gates.length;
		const from = checkpoint_middle(this.gates[this.last]);
		const to = checkpoint_middle(this.gates[this.next]);
		const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
		const part = length > 0 ? 1 - Math.hypot(to[0] - x, to[1] - y) / length : 0;
		return this.lap * n + this.gates_done + Math.max(0, Math.min(0.999, part));
	}

	/**
	* Where to put the car back on the road: the middle of the last gate it crossed, facing the
	* way of that gate (the course there, which the next gate may not be in line with: it can be round a corner).
	* { x, y, direction: [dx, dy] }, in pixels of the map, y going down.
	*/
	recovery() {
		const gate = this.gates[this.last];
		const [x, y] = checkpoint_middle(gate);
		return { x, y, direction: checkpoint_direction(gate) };
	}
}
