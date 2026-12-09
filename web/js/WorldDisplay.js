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

export class WorldDisplay {

	constructor() {
		this.scroll_x = 0;
		this.scroll_y = 0;
		this._screen_width = 0;
		this._screen_height = 0;
	}

	set_level(level) { this._p_level = level; }

	set_main_car(car) { this._p_main_car = car; }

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
		this.scroll_x = scroll_axis(width, this.scroll_x, car.x * 10 - this.scroll_x, this._p_level.get_map_width());
		this.scroll_y = scroll_axis(height, this.scroll_y, -car.y * 10 - this.scroll_y, this._p_level.get_map_height());
	}

	draw(gc, width, height) {
		this._compute_scrolling(width, height);
		const car = this._p_main_car.get_position();
		this._p_level.draw(gc, width, height, this.scroll_x, this.scroll_y);
		const others = this._others ?? [];
		for (const other of [...others, this._p_main_car]) other.draw_tire_tracks(gc, this.scroll_x, this.scroll_y);
		for (const other of [...others, this._p_main_car]) {
			const { x, y } = other.get_position();
			other.draw(gc, x * 10 - this.scroll_x, -y * 10 - this.scroll_y);
		}
	}
}
