// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Driver.js
//  Description : A driver which is not a person: it works out the gas, the
//                brake and the steering of a car, the same controls as a
//                player has (Car.drive), so it follows the same physics.
//                It follows the road to the next gate of the course
//                (Navigation.js), slows down before the bends and backs up
//                when it is stuck. See ROADMAP.md, step 3.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { harpoon_target } from "./Weapons.js";
import { steering_lock } from "./Car.js";

/** The levels of difficulty: what the driver aims at, and how well it does it */
export const SKILLS = {
	easy: { top_speed: 30, bend: 16, look: 1, noise: 0.25 },
	normal: { top_speed: 40, bend: 11, look: 1, noise: 0.1 },
	hard: { top_speed: 50, bend: 7, look: 1, noise: 0 }
};

/**
* The characters of the drivers: each number changes one thing of the driving, 1 being the usual (the skill is the level
* of the driver, the character is its way). top: its top speed; corners: how much it slows down for a bend (less is
* braver); braking: how hard it brakes (more is later); noise: how much its aim wanders; lane: how far from the line it
* keeps; avoid: how much it moves away from the cars in its way (0: it does not); gap: the distance it keeps behind
* a car in front (0: on its bumper); ram: 0 to 1, how much it goes towards a car which is next to it, to hit it;
* drift: how much it lets the tail slide in a bend (0: never, 1: always, as far as the car allows);
* fire: how often it fires a rocket at a car in front of it (0: never).
*/
export const PERSONALITIES = {
	balanced: { label: "Balanced", top: 1, corners: 1, braking: 1, noise: 1, lane: 1, avoid: 1, gap: 1, ram: 0, fire: 0.5, drift: 0 },
	hothead: { label: "Hothead", top: 1.05, corners: 0.9, braking: 1, noise: 1.6, lane: 1, avoid: 0.25, gap: 0.5, ram: 0.6, fire: 0.9, drift: 0.4 },
	racer: { label: "Racer", top: 1.1, corners: 0.8, braking: 1.2, noise: 0.5, lane: 0.6, avoid: 0.9, gap: 0.8, ram: 0, fire: 0.5, drift: 0.15 },
	careful: { label: "Careful", top: 0.85, corners: 1.35, braking: 0.9, noise: 0.3, lane: 1.2, avoid: 1.3, gap: 1.6, ram: 0, fire: 0.1, drift: 0 },
	cornerking: { label: "Corner king", top: 0.92, corners: 0.5, braking: 1.1, noise: 1, lane: 1, avoid: 1, gap: 1, ram: 0, fire: 0.3, drift: 0.3 },
	bully: { label: "Bully", top: 0.97, corners: 1, braking: 1, noise: 1, lane: 1, avoid: 0, gap: 0.2, ram: 1, fire: 1, drift: 0 },
	steady: { label: "Steady", top: 1, corners: 1, braking: 1, noise: 0, lane: 0, avoid: 1, gap: 1, ram: 0, fire: 0.4, drift: 0 },
	drafter: { label: "Drafter", top: 1.04, corners: 1, braking: 1, noise: 0.8, lane: 0.4, avoid: 0.4, gap: 0.25, ram: 0, fire: 0.6, drift: 0 },
	latebraker: { label: "Late braker", top: 1.08, corners: 0.9, braking: 1.7, noise: 1, lane: 1, avoid: 1, gap: 1, ram: 0, fire: 0.5, drift: 0.5 },
	drifter: { label: "Drifter", top: 1.02, corners: 0.55, braking: 1, noise: 0.8, lane: 1, avoid: 0.8, gap: 0.7, ram: 0, fire: 0.5, drift: 1 },
	wanderer: { label: "Wanderer", top: 1, corners: 1, braking: 1, noise: 3.2, lane: 2, avoid: 1, gap: 1, ram: 0, fire: 0.2, drift: 0 }
};

/** Distance between the points of the way which are looked at, in metres, and how many of them */
const STEP = 3;
const POINTS = 16;
/** The target is this far ahead (m): a little more, the faster the car goes */
const LOOK_MIN = 7;
const LOOK_PER_SPEED = 0.35;
/** The steering for each radian between where the car points and where it wants to go, and the damping of the spin */
const STEER_GAIN = 2.2;
const SPIN_DAMPING = 0.25;
/** What the brakes do, in m/s each second: how soon the driver brakes for a bend */
const DECELERATION = 45;
/** The car turns with a radius of about 10 m whatever its speed (the steering is at its end): a bend tighter than this is slow */
const SLOWEST = 10;
/** A car which is slower than this (m/s) with the gas down for this long (s) is stuck: it backs up for REVERSE_TIME */
const STUCK_SPEED = 1.5;
const STUCK_TIME = 1.2;
const REVERSE_TIME = 1.1;
/** The other cars: one which is ahead within this distance (m) plus a part of the speed, and within this width on each side, is in the way */
const CAR_RANGE = 12;
const CAR_RANGE_PER_SPEED = 0.6;
const CAR_WIDTH = 6;
/** How hard the steering moves away from a car which is in the way (full lock is 1) */
const AVOID_STEER = 1.3;
/** A car which is slowing down for the one in front keeps this gap (m) */
const GAP = 7;
/** Each driver follows the way a little to one side (at most this far, in m), so that they do not all aim at the same line */
const LANE_WIDTH = 2.4;
/** A driver who drifts starts above this speed (m/s) and this angle to the target (rad), and stops below the smaller angle */
const DRIFT_SPEED = 14;
const DRIFT_ON = 0.3;
const DRIFT_OFF = 0.12;
/** In a drift the steering follows where the car goes: this much counter-steer for each unit of sideways speed over speed */
const COUNTER_STEER = 1.6;
/** A rocket is fired at a car which is between these distances ahead (m) and within this width (m); at most so many times a second */
const FIRE_NEAR = 6;
const FIRE_FAR = 60;
const FIRE_WIDTH = 2.2;
const FIRE_RATE = 3;
/** A driver which has a good moment to use a weapon does it at about this many times a second */
const ITEM_RATE = 2.5;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const turn_between = (a, b) => Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);

export class Driver {

	/**
	* navigation : a Navigation of the level; race : the Race of this car (which gate is next);
	* skill : a level of SKILLS, or its own numbers; random : where its mistakes come from (a seeded one makes a driver which is always the same)
	*/
	constructor(navigation, race, skill = SKILLS.normal, random = Math.random, personality = "balanced") {
		this.personality = typeof personality === "string" ? PERSONALITIES[personality] : personality;
		this._random = random;
		this._navigation = navigation;
		this._race = race;
		this.skill = typeof skill === "string" ? SKILLS[skill] : skill;
		this._slow_for = 0;
		this._reverse_for = 0;
		this._others = () => [];
		/** To pass on one side or the other when a car is right in front: each driver has its own */
		this._side = random() < 0.5 ? 1 : -1;
		/** How far to the left of the way (m, negative: to the right) the driver keeps; it is always the same */
		this.lane = (random() * 2 - 1) * LANE_WIDTH * this.personality.lane;
		/** How many times the driver has been stuck and backed up */
		this.stuck_count = 0;
		this._error = 0;
		this._open = false;
		/** What it decided last, to see it in the tests and on the screen */
		this.target = null;
	}

	/**
	* The point of the way, moved to the side by the lane of the driver: less when there is no room there (a wall, the water),
	* none when there is none: in a narrow road all the cars aim at the middle.
	*/
	_in_lane(way, index) {
		const point = way[index];
		const before = way[Math.max(0, index - 1)];
		const after = way[Math.min(way.length - 1, index + 1)];
		const length = Math.hypot(after.x - before.x, after.y - before.y);
		if (length === 0) return point;
		const left = { x: -(after.y - before.y) / length, y: (after.x - before.x) / length };
		for (let share = 1; share > 0.2; share -= 0.4) {
			const moved = { x: point.x + left.x * this.lane * share, y: point.y + left.y * this.lane * share };
			if (this._navigation.open(moved.x, moved.y)) return moved;
		}
		return point;
	}

	/**
	* Does the driver fire a rocket now? A car is in front of it, in a narrow line and not too near or too far, and the
	* driver wants to (its fire trait: a few times a second for the keenest, by chance). dt: the time of this step.
	*/
	should_fire(car, dt) {
		const { x, y } = car.get_position();
		const heading = { x: -Math.sin(car.get_angle()), y: Math.cos(car.get_angle()) };
		const target = this._others().some((other) => {
			const there = other.get_position();
			const [dx, dy] = [there.x - x, there.y - y];
			const ahead = dx * heading.x + dy * heading.y;
			const across = dx * -heading.y + dy * heading.x;
			return ahead > FIRE_NEAR && ahead < FIRE_FAR && Math.abs(across) < FIRE_WIDTH;
		});
		return target && this._random() < this.personality.fire * FIRE_RATE * dt;
	}

	/**
	* Does the driver use the weapon it holds now? Each weapon has its moment: a shockwave when cars are all round,
	* a mine when one is right behind, a mud bomb or a fragmentation rocket at a car ahead, a harpoon when one can be hooked,
	* a turbo on an open straight. Not at once: by chance, as often as its character likes (even a careful driver does, in time).
	*/
	item_wanted(car, held, dt) {
		if (!held) return false;
		const { x, y } = car.get_position();
		const heading = { x: -Math.sin(car.get_angle()), y: Math.cos(car.get_angle()) };
		const cars = this._others().map((other) => {
			const there = other.get_position();
			const [dx, dy] = [there.x - x, there.y - y];
			return { other, distance: Math.hypot(dx, dy), ahead: dx * heading.x + dy * heading.y, across: dx * -heading.y + dy * heading.x };
		});
		const moment = {
			shockwave: () => cars.filter(({ distance }) => distance < 10).length >= 1,
			mine: () => cars.some(({ ahead, across, distance }) => ahead < -4 && Math.abs(across) < 5 && distance < 20),
			mud: () => cars.some(({ ahead, across }) => ahead > 14 && ahead < 40 && Math.abs(across) < 3.5),
			turbo: () => this._open && car.get_speed() > 10,
			harpoon: () => harpoon_target(car, this._others()) !== null,
			frag: () => cars.some(({ ahead, across }) => ahead > 15 && ahead < 55 && Math.abs(across) < 3.5)
		}[held];
		if (!moment || !moment()) return false;
		return this._random() < (0.4 + 0.6 * this.personality.fire) * ITEM_RATE * dt;
	}

	/** The cars the driver has to keep away from: a function which gives them (not its own) */
	set_others(others) { this._others = others; }

	/** The controls of the car for the next step of dt seconds: { gas, brake, steering } */
	controls(car, dt) {
		const { x, y } = car.get_position();
		const speed = car.get_speed();
		const field = this._navigation.field(this._race.next);
		const look = (LOOK_MIN + LOOK_PER_SPEED * speed) * this.skill.look;
		const way = this._navigation.way(field, x, y, STEP, POINTS);
		if (way.length < 2) return { gas: 0.3, brake: 0, steering: 0 };

		// Where to aim: the point of the way which is `look` metres ahead
		const target = this._in_lane(way, Math.min(way.length - 1, Math.round(look / STEP)));
		this.target = target;
		const heading = { x: -Math.sin(car.get_angle()), y: Math.cos(car.get_angle()) };
		let error = turn_between(heading, { x: target.x - x, y: target.y - y });
		// A driver which is not perfect: its aim wanders, a little
		this._error += (this._random() - 0.5) * 0.2 - this._error * 0.05;
		error += this._error * this.skill.noise * this.personality.noise;

		// Stuck: the gas is down and nothing moves, so back up, turning the other way, then try again
		if (this._reverse_for > 0) {
			this._reverse_for -= dt;
			return { gas: 0, brake: 1, steering: clamp(-error * STEER_GAIN, -1, 1) };
		}
		this._slow_for = speed < STUCK_SPEED ? this._slow_for + dt : 0;
		if (this._slow_for > STUCK_TIME) {
			this._slow_for = 0;
			// A little different each time, so that two cars stuck against each other do not back up and come back together
			this._reverse_for = REVERSE_TIME * (0.7 + 0.8 * this._random());
			++this.stuck_count;
		}

		// A driver with the taste for it lets the tail slide in the bends, and steers into the slide
		const wants = this.personality.drift ?? 0;
		let drift = 0;
		if (wants > 0 && speed > DRIFT_SPEED) {
			if (Math.abs(error) > (this._drifting ? DRIFT_OFF : DRIFT_ON)) this._drifting = true; else this._drifting = false;
			if (this._drifting) drift = wants * Math.min(1, Math.abs(error) / 0.6);
		} else this._drifting = false;
		const counter = this._drifting ? COUNTER_STEER * car.get_sideways_speed() / Math.max(speed, 1) : 0;
		const { steer, speed_limit } = this._keep_away(car, heading, speed);
		// The wheels turn more when the car is slow: the driver asks for less, so that it steers as it was tuned to
		const steering = clamp((error * STEER_GAIN - car.get_angular_velocity() * SPIN_DAMPING + steer - counter) / steering_lock(speed), -1, 1);

		// How fast it can go now so as to take every bend of the way ahead at the speed it allows
		const { top, corners, braking } = this.personality;
		const top_speed = this.skill.top_speed * top;
		let allowed = top_speed;
		let distance = 0;
		for (let i = 2; i < way.length - 1; ++i) {
			distance += STEP;
			const bend = Math.abs(turn_between({ x: way[i - 1].x - way[i - 2].x, y: way[i - 1].y - way[i - 2].y }, { x: way[i + 1].x - way[i].x, y: way[i + 1].y - way[i].y }));
			const curvature = bend / (3 * STEP);
			const limit = Math.max(SLOWEST, top_speed / (1 + this.skill.bend * corners * curvature));
			allowed = Math.min(allowed, Math.sqrt(limit * limit + 2 * DECELERATION * braking * distance));
		}
		// The bend it is in now counts too
		allowed = Math.min(allowed, top_speed * (1 - 0.5 * Math.min(1, Math.abs(error))), speed_limit);
		// Is the road open ahead (nothing slows it down): a good place for a turbo
		this._open = allowed >= top_speed * 0.95;
		if (speed > allowed + 1) return { gas: 0, brake: clamp((speed - allowed) / 6, 0.2, 1), steering, drift };
		return { gas: speed < allowed ? 1 : 0.3, brake: 0, steering, drift };
	}

	/**
	* The cars in the way: a steering away from them (on the side where there is room, or its own side when
	* the car is right in front), and a speed which does not go through the one in front: it follows it at a gap.
	*/
	_keep_away(car, heading, speed) {
		const { x, y } = car.get_position();
		const left = { x: -heading.y, y: heading.x };
		const range = CAR_RANGE + CAR_RANGE_PER_SPEED * speed;
		let steer = 0;
		let speed_limit = Infinity;
		const { avoid, gap, ram } = this.personality;
		for (const other of this._others()) {
			const there = other.get_position();
			const [dx, dy] = [there.x - x, there.y - y];
			const ahead = dx * heading.x + dy * heading.y;
			const side = dx * left.x + dy * left.y;
			if (ahead < -2 || ahead > range || Math.abs(side) > CAR_WIDTH) continue;
			const near = 1 - Math.max(0, ahead) / range;
			let away = Math.abs(side) < 0.8 ? this._side : -Math.sign(side);
			// Not into a wall or the water: if there is no room that side, the other side, and if there is none, straight on
			const room = (way) => this._navigation.open(x + left.x * way * CAR_WIDTH + heading.x * 3, y + left.y * way * CAR_WIDTH + heading.y * 3);
			if (!room(away)) away = room(-away) ? -away : 0;
			steer += away * AVOID_STEER * near * (1 - Math.abs(side) / CAR_WIDTH * 0.5) * avoid;
			// A car which likes contact goes towards the one next to it
			if (ram > 0 && ahead < 10 && Math.abs(side) > 0.5 && Math.abs(side) < 4) steer += Math.sign(side) * ram * 0.6 * (1 - Math.max(0, ahead) / 10);
			// In front and in the way: no faster than it is, a little more when far
			if (ahead > 0 && Math.abs(side) < CAR_WIDTH * 0.6 && ram < 0.5) {
				const v = other.get_velocity();
				const its_speed = Math.max(0, v.x * heading.x + v.y * heading.y);
				speed_limit = Math.min(speed_limit, its_speed + Math.max(0, ahead - GAP * gap) * 1.5 + 3);
			}
		}
		return { steer: clamp(steer, -1, 1), speed_limit };
	}
}
