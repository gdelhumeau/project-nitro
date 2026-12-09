// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : WorldDisplay.js
//  Description : Display world (level, cars, ...)
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { draw_start_flags, draw_start_line } from "./StartLine.js";

const SCROLLING_LIMIT = 0.45;

/** The new scrolling on one axis : the car stays near the middle */
export function scroll_axis(screen_size, scroll, car_pos_on_screen, map_size) {
	if (car_pos_on_screen < screen_size * SCROLLING_LIMIT) {
		scroll += car_pos_on_screen - screen_size * SCROLLING_LIMIT;
	} else if (car_pos_on_screen > screen_size * (1 - SCROLLING_LIMIT)) {
		scroll += car_pos_on_screen - screen_size * (1 - SCROLLING_LIMIT);
	}
	if (scroll < 0) return 0;
	if (scroll + screen_size >= map_size) return Math.max(0, map_size - screen_size);
	return scroll;
}

/**
* One step of a smooth camera: the scrolling goes towards its target, a part of the way each time, whatever
* the time between two frames is (dt, in seconds; tau is the time it takes to cover two thirds of the way).
*/
export function ease(current, target, dt, tau) {
	return current + (target - current) * (1 - Math.exp(-Math.max(0, dt) / tau));
}

/** The camera of a player looks ahead of the car by this many seconds of its speed (at most this part of the screen), and follows it this fast (s) */
const LOOK_TIME = 1;
const LOOK_MAX = 0.3;
const LOOK_SMOOTH = 0.7;
const FOLLOW_TIME = 0.15;

/** In a smooth camera, in seconds: about how long the screen takes to go from one car to another */
const SMOOTH_TIME = 0.45;

export class WorldDisplay {

	constructor() {
		this._smooth = false;
		this._last_time = null;
		this.scroll_x = 0;
		this.scroll_y = 0;
		this._screen_width = 0;
		this._screen_height = 0;
	}

	set_level(level) { this._p_level = level; }

	/** The car the screen follows: it can change at any time (see set_smooth for how the screen goes to the new one) */
	set_main_car(car) { this._p_main_car = car; }

	/**
	* A smooth camera keeps the car in the middle of the screen and goes to another car by gliding, not by a jump:
	* for a spectator, who changes car. Without it the car stays near the middle (the way of a player).
	*/
	set_smooth(on) {
		this._smooth = on;
		this._last_time = null;
	}

	/** The other cars, drawn with the main car (which the screen follows) */
	set_other_cars(cars) { this._others = cars; }

	_compute_scrolling(width, height) {
		// If the screen has been resized, we have to update scrolling
		if (width !== this._screen_width) {
			this.scroll_x += Math.trunc((width - this._screen_width) / 2);
			this._screen_width = width;
		}
		if (height !== this._screen_height) {
			this.scroll_y += Math.trunc((height - this._screen_height) / 2);
			this._screen_height = height;
		}
		const car = this._p_main_car.get_position();
		const now = performance.now();
		// The first time, the screen is where the car is at once
		const dt = this._last_time === null ? 1e9 : Math.min((now - this._last_time) / 1000, 0.2);
		this._last_time = now;
		// The screen looks ahead: the more the car goes, the more of the road in front of it (and the less behind it)
		const velocity = this._p_main_car.get_velocity();
		const look = (speed, size) => Math.max(-LOOK_MAX * size, Math.min(LOOK_MAX * size, speed * 10 * LOOK_TIME));
		const [want_x, want_y] = [look(velocity.x, width), look(-velocity.y, height)];
		this._look_x = ease(this._look_x ?? want_x, want_x, dt, LOOK_SMOOTH);
		this._look_y = ease(this._look_y ?? want_y, want_y, dt, LOOK_SMOOTH);
		const aim = (centre, size, map) => Math.max(0, Math.min(centre - size / 2, map - size));
		this.scroll_x = ease(this.scroll_x, aim(car.x * 10 + this._look_x, width, this._p_level.get_map_width()), dt, this._smooth ? SMOOTH_TIME : FOLLOW_TIME);
		this.scroll_y = ease(this.scroll_y, aim(-car.y * 10 + this._look_y, height, this._p_level.get_map_height()), dt, this._smooth ? SMOOTH_TIME : FOLLOW_TIME);
	}

	draw(gc, width, height) {
		this._compute_scrolling(width, height);
		const car = this._p_main_car.get_position();
		this._p_level.draw(gc, width, height, this.scroll_x, this.scroll_y);
		const others = this._others ?? [];
		const [start] = this._p_level.checkpoints;
		if (start) draw_start_line(gc, start, this.scroll_x, this.scroll_y);
		for (const other of [...others, this._p_main_car]) other.draw_tire_tracks(gc, this.scroll_x, this.scroll_y);
		for (const other of [...others, this._p_main_car]) {
			const { x, y } = other.get_position();
			other.draw(gc, x * 10 - this.scroll_x, -y * 10 - this.scroll_y);
		}
		if (start) draw_start_flags(gc, start, this.scroll_x, this.scroll_y, performance.now() / 1000);
	}
}
