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

/**
* A track stays as long as it can be seen: it is forgotten when it is far from the car (further than the
* screen), not because of its age. The most tracks of a wheel keeps the memory bounded when the car goes
* round and round.
*/
const MAX_TRACKS = 5000;
/** In metres: further than any screen */
const FORGET_DISTANCE = 150;
const MUD_COLOR = "#6b4423";
/** In pixels of the screen */
const MUD_TRACK_RADIUS = 3.5;

function distance(a, b) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

/** A single tire track (just a point) */
export class TireTrack {

	/** m : magnitude, the opacity of the trace ; mud : a brown track, left by a wheel which is dirty */
	constructor(pos, m, mud = false) {
		this.pos = { x: pos.x, y: pos.y };
		this.m = m;
		this.mud = mud;
	}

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

	/** Forget the traces which are far away from the car: the ones which can be seen stay */
	update(car_pos) {
		this.tracks = this.tracks.filter((track) => distance(car_pos, track.pos) <= FORGET_DISTANCE);
		if (this.tracks.length > MAX_TRACKS) this.tracks.splice(0, this.tracks.length - MAX_TRACKS);
	}

	draw(gc, scroll_x, scroll_y, car_pos) {
		for (const track of this.tracks) {
			if (distance(track.pos, car_pos) >= 200) continue;
			if (track.mud) {
				gc.globalAlpha = Math.max(0, Math.min(1, track.m));
				gc.fillStyle = MUD_COLOR;
				gc.beginPath();
				gc.arc(track.pos.x * 10 - scroll_x, -track.pos.y * 10 - scroll_y, MUD_TRACK_RADIUS, 0, 2 * Math.PI);
				gc.fill();
				gc.globalAlpha = 1;
				continue;
			}
			this._trace.set_alpha(track.m);
			this._trace.draw(gc, track.pos.x * 10 - scroll_x, -track.pos.y * 10 - scroll_y);
		}
	}
}
