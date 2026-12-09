// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Leader.js
//  Description : Which car leads, for a camera: the one which is ahead, at
//                once (with optional waits to calm the camera)
//  License     : GNU General Public License 3
//
// **********************************************************************

/**
* The leader changes at once when another car is ahead. A margin (progress, in gates), a delay (s) and a minimum time
* for a leader (s) can be put here to make the camera calmer: 0 means no wait.
*/
export const LEADER_MARGIN = 0;
export const LEADER_DELAY = 0;
export const LEADER_HOLD = 0;

export class LeaderTracker {

	constructor() {
		this.leader = null;
		this._since = 0;
		this._challenger = null;
		this._challenger_since = 0;
	}

	/** Forget the leader: the next update takes the car which is ahead at once */
	reset() {
		this.leader = null;
		this._challenger = null;
	}

	/** progress: the progress of each car (a number each); now: the time, in seconds. Gives the index of the leader. */
	update(progress, now) {
		let best = 0;
		progress.forEach((value, i) => { if (value > progress[best]) best = i; });
		if (this.leader === null || this.leader >= progress.length) {
			this.leader = best;
			this._since = now;
			return best;
		}
		const ahead = best !== this.leader && progress[best] > progress[this.leader] + LEADER_MARGIN;
		if (!ahead) {
			this._challenger = null;
			return this.leader;
		}
		if (this._challenger !== best) {
			this._challenger = best;
			this._challenger_since = now;
		}
		if (now - this._challenger_since >= LEADER_DELAY && now - this._since >= LEADER_HOLD) {
			this.leader = best;
			this._since = now;
			this._challenger = null;
		}
		return this.leader;
	}
}

/**
* The car under a click: the nearest one whose body is at the point (radius px around its middle) or whose label is
* (a box around the label, `label_height` px above the middle). cars: [{ x, y }] in pixels of the map; gives an index or -1.
*/
export function pick_car(cars, x, y, { radius = 28, label_height = 40, label_width = 60, label_box = 9 } = {}) {
	let best = -1;
	let best_distance = Infinity;
	cars.forEach((car, i) => {
		if (!car) return;
		const on_body = Math.hypot(car.x - x, car.y - y);
		const on_label = Math.abs(car.x - x) <= label_width && Math.abs(car.y - label_height - y) <= label_box;
		if (on_body > radius && !on_label) return;
		const distance = on_body <= radius ? on_body : Math.hypot(car.x - x, car.y - label_height - y) + radius;
		if (distance < best_distance) [best, best_distance] = [i, distance];
	});
	return best;
}
