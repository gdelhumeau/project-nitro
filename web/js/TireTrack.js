// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : TireTrack.js
//  Description : The traces left by a skidding tire
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

const MAX_TRACKS = 100;

function distance(a, b) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

/** A single tire track (just a point) */
export class TireTrack {

	/** m : magnitude, the opacity of the trace */
	constructor(pos, m) {
		this.pos = { x: pos.x, y: pos.y };
		this.m = m;
	}

	update(dt) { this.m = Math.max(0, this.m - dt * 0.05); }
}

/** The tire track manager can draw tracks */
export class TireTrackManager {

	constructor() {
		this.tracks = [];
		this._trace = null;
	}

	init(trace_sprite) {
		this.tracks = [];
		this._trace = trace_sprite;
	}

	add(track) { this.tracks.push(track); }

	/** Fade the traces and remove the old ones */
	update(car_pos, delta_time) {
		for (const track of this.tracks) track.update(delta_time);
		this.tracks = this.tracks.filter((track) => distance(car_pos, track.pos) <= 150 && track.m !== 0);
		if (this.tracks.length > MAX_TRACKS) this.tracks.splice(0, this.tracks.length - MAX_TRACKS);
	}

	draw(gc, scroll_x, scroll_y, car_pos) {
		for (const track of this.tracks) {
			if (distance(track.pos, car_pos) >= 200) continue;
			this._trace.set_alpha(track.m);
			this._trace.draw(gc, track.pos.x * 10 - scroll_x, -track.pos.y * 10 - scroll_y);
		}
	}
}
