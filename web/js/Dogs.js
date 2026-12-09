// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Dogs.js
//  Description : The dogs which cross the road, to and fro, in a level. A car
//                which hits one is thrown away as by a spring.
//  License     : GNU General Public License 3
//
// **********************************************************************

import { PIXELS_PER_METRE } from "./PhysicsEngine.js";

/** The most dogs a level can have */
export const MAX_DOGS = 30;
/** How fast a dog trots (m/s), how long it waits at each end (s), how long it is dazed when hit (s) */
export const DOG_SPEED = 5;
export const DOG_WAIT = 1.5;
export const DOG_DAZE = 1.2;
/** A dog which a rocket blew up comes back after this long (s) */
export const DOG_GONE = 8;
/** The size of a dog for a car: the radius of the circle (m) */
export const DOG_RADIUS = 0.9;
/** The two kinds of animal: the dog trots; the cow walks slowly, stays long in the middle of the road, and is big (radius in m for the car, the scale of the picture) */
export const DOG = { name: "dog", speed: DOG_SPEED, wait: DOG_WAIT, radius: DOG_RADIUS, scale: 0.5 };
export const COW = { name: "cow", speed: 1.4, wait: 4, radius: 2.1, scale: 0.9 };
/** The picture of a dog is drawn for 10 px to the metre at this scale: about 2 m from the nose to the tail, 1.3 m for the body */
const DRAW_SCALE = 0.5;

/** Why the dogs are wrong, or null. A dog is { a: [x, y], b: [x, y] }: the two ends of its way, in whole pixels of the map */
export function dogs_error(dogs, map_width, map_height, what_they_are = "dog") {
	if (!Array.isArray(dogs)) return what_they_are + "s is a list";
	if (dogs.length > MAX_DOGS) return "more than " + MAX_DOGS + " " + what_they_are + "s";
	for (const [i, dog] of dogs.entries()) {
		const what = what_they_are + " " + (i + 1) + ": ";
		if (typeof dog !== "object" || dog === null || Array.isArray(dog)) return what + "a " + what_they_are + " is an object";
		for (const key of Object.keys(dog)) if (!["a", "b"].includes(key)) return what + "unknown field " + key;
		for (const end of [dog.a, dog.b]) {
			if (!Array.isArray(end) || end.length !== 2 || !Number.isInteger(end[0]) || !Number.isInteger(end[1])
				|| end[0] < 0 || end[0] > map_width || end[1] < 0 || end[1] > map_height) return what + "a and b are two whole pixels of the map";
		}
		if (dog.a[0] === dog.b[0] && dog.a[1] === dog.b[1]) return what + "a and b are the same point";
	}
	return null;
}

export class Dogs {

	/** list: the dogs of the level, [{ a, b }] in pixels of the map. Each starts at another moment of its way. */
	constructor(list = [], kind = DOG) {
		this.kind = kind;
		this.dogs = list.map(({ a, b }, i) => {
			const length = Math.hypot(b[0] - a[0], b[1] - a[1]) / PIXELS_PER_METRE;
			const trip = length / kind.speed + kind.wait;
			return { a, b, length, trip, time: (i * 1.7) % (2 * trip), daze: 0, gone: 0, was_moving: false };
		});
	}

	/** Where a dog is, in pixels of the map, and the way it looks (radians on the map, y down), and whether it is on the move */
	state(dog) {
		const { a, b, length, trip } = dog;
		const t = dog.time % (2 * trip);
		const [leg, back] = t < trip ? [t, false] : [t - trip, true];
		const walk = Math.max(0, Math.min(1, (leg - this.kind.wait / 2) / (length / this.kind.speed)));
		const along = back ? 1 - walk : walk;
		const moving = walk > 0 && walk < 1;
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const angle = Math.atan2(back ? -dy : dy, back ? -dx : dx);
		return { x: a[0] + dx * along, y: a[1] + dy * along, angle, moving };
	}

	/** The position of a dog in the physics world (metres, y going up) */
	position(dog) {
		const { x, y } = this.state(dog);
		return { x: x / PIXELS_PER_METRE, y: -y / PIXELS_PER_METRE };
	}

	/** The dogs go on for dt seconds (a dazed one stays where it is). Gives the dogs which bark: each one which starts to cross, [{ x, y }] (physics world) */
	update(dt) {
		const barks = [];
		for (const dog of this.dogs) {
			if (dog.gone > 0) { dog.gone = Math.max(0, dog.gone - dt); continue; }
			if (dog.daze > 0) dog.daze = Math.max(0, dog.daze - dt);
			else dog.time += dt;
			const { moving } = this.state(dog);
			if (moving && !dog.was_moving) barks.push(this.position(dog));
			dog.was_moving = moving;
		}
		return barks;
	}

	/** Which dogs does a car touch? The car is a point and a circle around it: cars = [{ car, x, y }] (metres), radius in metres */
	hits(bodies) {
		const hits = [];
		for (const dog of this.dogs) {
			if (dog.daze > 0 || dog.gone > 0) continue;
			const there = this.position(dog);
			for (const { car, points } of bodies) {
				if (points.some((p) => Math.hypot(p.x - there.x, p.y - there.y) < this.kind.radius)) {
					dog.daze = DOG_DAZE;
					hits.push({ car, x: there.x, y: there.y });
					break;
				}
			}
		}
		return hits;
	}

	/** The dogs a rocket can hit, as circles of the physics world: [{ x, y, radius, ref }] */
	targets() {
		return this.dogs.filter((dog) => dog.gone <= 0).map((dog) => ({ ...this.position(dog), radius: this.kind.radius + 0.4, ref: dog }));
	}

	/** A rocket blew the dog up: it is gone for a while, then comes back from where it started */
	blow_up(dog) {
		dog.gone = DOG_GONE;
		dog.time = 0;
		dog.daze = 0;
		dog.was_moving = false;
	}

	/** A cow from above: white with black patches, a pink nose, little horns, legs which move slowly, a tail. Same units as the dog. */
	_draw_cow(gc, dazed, moving, now) {
		const step = moving ? Math.sin(now * 5) * 3 : 0;
		gc.fillStyle = "#2a1a0a";
		for (const [lx, ly, s] of [[10, -9, 1], [10, 9, -1], [-10, -9, -1], [-10, 9, 1]]) gc.fillRect(lx - 3 + s * step, ly - 2, 7, 4);
		gc.fillStyle = "rgba(0, 0, 0, 0.3)";
		gc.beginPath();
		gc.ellipse(2, 3, 22, 12, 0, 0, 2 * Math.PI);
		gc.fill();
		gc.strokeStyle = "#222";
		gc.lineWidth = 2;
		gc.fillStyle = dazed ? "#ffe8e8" : "#f6f6f0";
		gc.beginPath();
		gc.ellipse(0, 0, 20, 11, 0, 0, 2 * Math.PI);
		gc.fill();
		gc.stroke();
		gc.fillStyle = "#222";
		for (const [px, py, rx, ry] of [[-8, -3, 6, 4], [4, 4, 5, 4], [-2, -7, 3, 2]]) {
			gc.beginPath();
			gc.ellipse(px, py, rx, ry, 0.4, 0, 2 * Math.PI);
			gc.fill();
		}
		gc.fillStyle = dazed ? "#ffe8e8" : "#f6f6f0";
		gc.beginPath();
		gc.ellipse(22, 0, 8, 6.5, 0, 0, 2 * Math.PI);
		gc.fill();
		gc.stroke();
		gc.fillStyle = "#f0a0b0";
		gc.beginPath();
		gc.ellipse(28, 0, 3, 4, 0, 0, 2 * Math.PI);
		gc.fill();
		gc.fillStyle = "#e8e0b0";
		gc.fillRect(19, -9, 3, 3); gc.fillRect(19, 6, 3, 3);
		gc.fillStyle = "#222";
		gc.fillRect(24, -4, 2, 2); gc.fillRect(24, 2, 2, 2);
		gc.strokeStyle = "#222";
		gc.lineWidth = 2;
		gc.beginPath();
		gc.moveTo(-19, 0);
		gc.lineTo(-27, Math.sin(now * 2) * 4);
		gc.stroke();
	}

	/** The dogs, drawn from above: a brown body, a head, a tail, legs which move when it trots */
	draw(gc, scroll_x, scroll_y, now) {
		for (const dog of this.dogs) {
			if (dog.gone > 0) continue;
			const { x, y, angle, moving } = this.state(dog);
			const dazed = dog.daze > 0;
			gc.save();
			gc.translate(x - scroll_x, y - scroll_y);
			gc.rotate(dazed ? angle + dog.daze * 14 : angle);
			gc.scale(this.kind.scale, this.kind.scale);
			if (this.kind === COW) { this._draw_cow(gc, dazed, moving, now); gc.restore(); continue; }
			gc.lineJoin = "round";
			// A shadow, so that it stands out of the ground
			gc.fillStyle = "rgba(0, 0, 0, 0.3)";
			gc.beginPath();
			gc.ellipse(1.5, 2, 14, 7, 0, 0, 2 * Math.PI);
			gc.fill();
			const step = moving ? Math.sin(now * 14) * 4 : 0;
			gc.fillStyle = "#3a2a1a";
			for (const [lx, ly, s] of [[7, -6, 1], [7, 6, -1], [-7, -6, -1], [-7, 6, 1]]) gc.fillRect(lx - 3 + s * step, ly - 1.5, 6, 3);
			gc.fillStyle = dazed ? "#f0d8a8" : "#d9923f";
			gc.strokeStyle = "#2a1a0a";
			gc.lineWidth = 2;
			gc.beginPath();
			gc.ellipse(0, 0, 13, 6.5, 0, 0, 2 * Math.PI);
			gc.fill();
			gc.stroke();
			gc.beginPath();
			gc.ellipse(14, 0, 5, 4.5, 0, 0, 2 * Math.PI);
			gc.fill();
			gc.stroke();
			// A white patch on the back, to see which way it goes
			gc.fillStyle = "#fff4dc";
			gc.beginPath();
			gc.ellipse(-2, 0, 6, 3, 0, 0, 2 * Math.PI);
			gc.fill();
			gc.fillStyle = "#5a3a1a";
			gc.fillRect(15, -5.5, 3, 3); gc.fillRect(15, 2.5, 3, 3);
			gc.fillStyle = "#222";
			gc.fillRect(17.5, -1, 2.5, 2);
			gc.strokeStyle = "#2a1a0a";
			gc.lineWidth = 3;
			gc.beginPath();
			gc.moveTo(-12, 0);
			gc.lineTo(-19, Math.sin(now * (moving ? 20 : 4)) * 4);
			gc.stroke();
			gc.restore();
		}
	}
}
