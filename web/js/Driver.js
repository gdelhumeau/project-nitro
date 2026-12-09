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

/** The levels of difficulty: what the driver aims at, and how well it does it */
export const SKILLS = {
	easy: { top_speed: 30, bend: 16, look: 1, noise: 0.25 },
	normal: { top_speed: 40, bend: 11, look: 1, noise: 0.1 },
	hard: { top_speed: 50, bend: 7, look: 1, noise: 0 }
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

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const turn_between = (a, b) => Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);

export class Driver {

	/**
	* navigation : a Navigation of the level; race : the Race of this car (which gate is next);
	* skill : a level of SKILLS, or its own numbers; random : where its mistakes come from (a seeded one makes a driver which is always the same)
	*/
	constructor(navigation, race, skill = SKILLS.normal, random = Math.random) {
		this._random = random;
		this._navigation = navigation;
		this._race = race;
		this.skill = typeof skill === "string" ? SKILLS[skill] : skill;
		this._slow_for = 0;
		this._reverse_for = 0;
		this._error = 0;
		/** What it decided last, to see it in the tests and on the screen */
		this.target = null;
	}

	/** The controls of the car for the next step of dt seconds: { gas, brake, steering } */
	controls(car, dt) {
		const { x, y } = car.get_position();
		const speed = car.get_speed();
		const field = this._navigation.field(this._race.next);
		const look = (LOOK_MIN + LOOK_PER_SPEED * speed) * this.skill.look;
		const way = this._navigation.way(field, x, y, STEP, POINTS);
		if (way.length < 2) return { gas: 0.3, brake: 0, steering: 0 };

		// Where to aim: the point of the way which is `look` metres ahead
		const target = way[Math.min(way.length - 1, Math.round(look / STEP))];
		this.target = target;
		const heading = { x: -Math.sin(car.get_angle()), y: Math.cos(car.get_angle()) };
		let error = turn_between(heading, { x: target.x - x, y: target.y - y });
		// A driver which is not perfect: its aim wanders, a little
		this._error += (this._random() - 0.5) * 0.2 - this._error * 0.05;
		error += this._error * this.skill.noise;

		// Stuck: the gas is down and nothing moves, so back up, turning the other way, then try again
		if (this._reverse_for > 0) {
			this._reverse_for -= dt;
			return { gas: 0, brake: 1, steering: clamp(-error * STEER_GAIN, -1, 1) };
		}
		this._slow_for = speed < STUCK_SPEED ? this._slow_for + dt : 0;
		if (this._slow_for > STUCK_TIME) {
			this._slow_for = 0;
			this._reverse_for = REVERSE_TIME;
		}

		const steering = clamp(error * STEER_GAIN - car.get_angular_velocity() * SPIN_DAMPING, -1, 1);

		// How fast it can go now so as to take every bend of the way ahead at the speed it allows
		let allowed = this.skill.top_speed;
		let distance = 0;
		for (let i = 2; i < way.length - 1; ++i) {
			distance += STEP;
			const bend = Math.abs(turn_between({ x: way[i - 1].x - way[i - 2].x, y: way[i - 1].y - way[i - 2].y }, { x: way[i + 1].x - way[i].x, y: way[i + 1].y - way[i].y }));
			const curvature = bend / (3 * STEP);
			const limit = Math.max(SLOWEST, this.skill.top_speed / (1 + this.skill.bend * curvature));
			allowed = Math.min(allowed, Math.sqrt(limit * limit + 2 * DECELERATION * distance));
		}
		// The bend it is in now counts too
		allowed = Math.min(allowed, this.skill.top_speed * (1 - 0.5 * Math.min(1, Math.abs(error))));
		if (speed > allowed + 1) return { gas: 0, brake: clamp((speed - allowed) / 6, 0.2, 1), steering };
		return { gas: speed < allowed ? 1 : 0.3, brake: 0, steering };
	}
}
