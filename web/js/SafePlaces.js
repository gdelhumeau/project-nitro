// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : SafePlaces.js
//  Description : Where the car was a little while ago, when it was not in
//                the water : the car which falls in the water goes back there.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

export class SafePlaces {

	/** A place is kept every `interval` seconds, the last `count` ones: the oldest is `interval * count` seconds old */
	constructor(interval = 0.25, count = 8) {
		this._interval = interval;
		this._count = count;
		this._elapsed = 0;
		this._places = [];
	}

	/** To be called at each step while the car is safe, with its pose ({ x, y, angle }) */
	update(delta_time, pose) {
		this._elapsed += delta_time;
		if (this._elapsed < this._interval) return;
		this._elapsed -= this._interval;
		this._places.push({ ...pose });
		if (this._places.length > this._count) this._places.shift();
	}

	/** The oldest place, or null when there is none */
	oldest() {
		return this._places.length ? { ...this._places[0] } : null;
	}

	clear() {
		this._places = [];
		this._elapsed = 0;
	}
}
