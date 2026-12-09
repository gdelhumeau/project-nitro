// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Rockets.js
//  Description : The rockets the cars fire, straight ahead: they fly, hit a
//                wall (and stop) or a car (which blows up). Positions are
//                in metres of the physics world, y going up.
//  License     : GNU General Public License 3
//
// **********************************************************************

import { PIXELS_PER_METRE } from "./PhysicsEngine.js";

/** The speed of a rocket, more than the car which fires it (m/s); how far it goes (m); the time before a car can fire again (s) */
export const ROCKET_SPEED = 70;
export const ROCKET_RANGE = 110;
export const ROCKET_RELOAD = 5;
/** A rocket starts this far in front of the middle of the car (m), and does not hit the car which fired it for a moment (s) */
export const ROCKET_MUZZLE = 3.3;
const OWN_CAR_SAFE_TIME = 0.3;
const SMOKE_TIME = 0.5;
/** A rocket which breaks up does it after this long (s), into three which go this far apart (rad) */
export const FRAG_TIME = 0.8;
export const FRAG_FAN = 0.3;
/** The body of a car, for a rocket: half length and half width (m), a little more than the car */
const HIT_HALF_LENGTH = 2.6;
const HIT_HALF_WIDTH = 1.5;

/** The way a car looks, as a unit vector of the physics world (see Car) */
export const heading_of = (car) => ({ x: -Math.sin(car.get_angle()), y: Math.cos(car.get_angle()) });

/** Is the point on the body of the car? */
export function hits_car(car, x, y) {
	const { x: cx, y: cy } = car.get_position();
	const heading = heading_of(car);
	const [dx, dy] = [x - cx, y - cy];
	const along = dx * heading.x + dy * heading.y;
	const across = dx * -heading.y + dy * heading.x;
	return Math.abs(along) <= HIT_HALF_LENGTH && Math.abs(across) <= HIT_HALF_WIDTH;
}

export class Rockets {

	constructor() {
		this.list = [];
		/** The smoke left behind by the rockets: { x, y, age } */
		this.smoke = [];
	}

	/** A rocket leaves the nose of the car, in the way it looks, faster than the car */
	fire(car, { frag = false } = {}) {
		const heading = heading_of(car);
		const { x, y } = car.get_position();
		const speed = ROCKET_SPEED + Math.max(0, car.get_speed());
		const rocket = {
			owner: car, age: 0, travelled: 0, frag,
			x: x + heading.x * ROCKET_MUZZLE, y: y + heading.y * ROCKET_MUZZLE,
			vx: heading.x * speed, vy: heading.y * speed
		};
		this.list.push(rocket);
		return rocket;
	}

	/**
	* The rockets fly for dt seconds. cars: the cars which can be hit; wall(from, to): the point where a wall is on the way
	* from a point to another ({ x, y }) or null. Gives what happened: [{ type: "car", car, x, y }, { type: "target", ref, x, y }, { type: "wall", x, y }].
	* A rocket which hits something, or has gone too far, is gone.
	*/
	update(dt, cars, wall, targets = []) {
		const events = [];
		const spawned = [];
		for (const puff of this.smoke) puff.age += dt;
		this.smoke = this.smoke.filter((puff) => puff.age < SMOKE_TIME);
		this.list = this.list.filter((rocket) => {
			rocket.age += dt;
			const from = { x: rocket.x, y: rocket.y };
			const to = { x: rocket.x + rocket.vx * dt, y: rocket.y + rocket.vy * dt };
			const stop = wall(from, to);
			// The cars on the way, in the steps of a metre (a rocket is fast, a car is short)
			const length = Math.hypot(to.x - from.x, to.y - from.y);
			const steps = Math.max(1, Math.ceil(length));
			const limit = stop ? Math.hypot(stop.x - from.x, stop.y - from.y) : Infinity;
			for (let i = 1; i <= steps && (i / steps) * length <= limit + 1e-9; ++i) {
				const [x, y] = [from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps];
				const car = cars.find((other) => (other !== rocket.owner || rocket.age > OWN_CAR_SAFE_TIME) && hits_car(other, x, y));
				if (car) {
					events.push({ type: "car", car, x, y, owner: rocket.owner });
					return false;
				}
				// Other things to hit, as circles: { x, y, radius, ref } (the dogs)
				const target = targets.find((other) => Math.hypot(other.x - x, other.y - y) <= other.radius);
				if (target) {
					events.push({ type: "target", ref: target.ref, x, y, owner: rocket.owner });
					return false;
				}
			}
			if (stop) {
				events.push({ type: "wall", x: stop.x, y: stop.y, owner: rocket.owner });
				return false;
			}
			this.smoke.push({ x: from.x, y: from.y, age: 0 });
			if (rocket.frag && rocket.age >= FRAG_TIME) {
				// It breaks up: three rockets in a fan, each as fast as it was
				const speed = Math.hypot(rocket.vx, rocket.vy);
				const angle = Math.atan2(rocket.vy, rocket.vx);
				for (const turn of [-FRAG_FAN, 0, FRAG_FAN]) {
					spawned.push({ owner: rocket.owner, age: OWN_CAR_SAFE_TIME + 0.1, travelled: rocket.travelled + length, frag: false,
						x: to.x, y: to.y, vx: Math.cos(angle + turn) * speed, vy: Math.sin(angle + turn) * speed });
				}
				events.push({ type: "split", x: to.x, y: to.y, owner: rocket.owner });
				return false;
			}
			rocket.x = to.x;
			rocket.y = to.y;
			rocket.travelled += length;
			return rocket.travelled < ROCKET_RANGE;
		});
		this.list.push(...spawned);
		return events;
	}

	/** The smoke, then the rockets */
	draw(gc, scroll_x, scroll_y) {
		const screen = (x, y) => [x * PIXELS_PER_METRE - scroll_x, -y * PIXELS_PER_METRE - scroll_y];
		for (const puff of this.smoke) {
			const fade = 1 - puff.age / SMOKE_TIME;
			gc.globalAlpha = 0.5 * fade;
			gc.fillStyle = puff.age < 0.1 ? "#ffb347" : "#bbb";
			gc.beginPath();
			gc.arc(...screen(puff.x, puff.y), 2 + 4 * (1 - fade), 0, 2 * Math.PI);
			gc.fill();
		}
		for (const rocket of this.list) {
			gc.globalAlpha = 1;
			gc.save();
			gc.translate(...screen(rocket.x, rocket.y));
			gc.rotate(Math.atan2(-rocket.vy, rocket.vx));
			// The flame behind, which flickers, then the body and the red nose
			gc.fillStyle = rocket.age * 40 % 2 < 1 ? "#ffd23a" : "#ff8a1c";
			gc.beginPath();
			gc.moveTo(-7, 0); gc.lineTo(-15 - (rocket.age * 60 % 5), 3); gc.lineTo(-15 - (rocket.age * 60 % 5), -3);
			gc.closePath();
			gc.fill();
			gc.fillStyle = "#e8e8e8";
			gc.fillRect(-8, -2.5, 14, 5);
			gc.fillStyle = "#d22";
			gc.beginPath();
			gc.moveTo(6, -2.5); gc.lineTo(11, 0); gc.lineTo(6, 2.5);
			gc.closePath();
			gc.fill();
			gc.fillStyle = "#555";
			gc.fillRect(-8, -4.5, 4, 2); gc.fillRect(-8, 2.5, 4, 2);
			gc.restore();
		}
	}
}
