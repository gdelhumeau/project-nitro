// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Weapons.js
//  Description : What the cars take out of the crates: a shockwave, a mine, a
//                mud bomb, a turbo, a harpoon and a rocket which breaks up.
//                (The rockets are in Rockets.js.) Positions are in metres of
//                the physics world, y going up.
//  License     : GNU General Public License 3
//
// **********************************************************************

import { PIXELS_PER_METRE } from "./PhysicsEngine.js";
import { heading_of } from "./Rockets.js";

/** The shockwave: how far it throws the cars (m), how long the animals are dazed (s) */
export const SHOCK_RADIUS = 14;
export const SHOCK_DAZE = 3;
/** A mine: put this far behind the car (m), it is armed after a while (s), it goes off when a car is this near (m), it is there for so long (s) */
export const MINE_BEHIND = 4.5;
export const MINE_ARMED = 1;
export const MINE_RADIUS = 2.1;
export const MINE_LIFE = 40;
/** A mud bomb: thrown this far (m), it flies for this long (s), the mud is this wide (radius, m) and stays this long (s) */
export const BOMB_RANGE = 24;
export const BOMB_TIME = 0.55;
export const MUD_RADIUS = 6.5;
export const MUD_LIFE = 14;
/** The turbo lasts this long (s) */
export const TURBO_TIME = 2;
/** The harpoon: a car is hooked when it is between these distances ahead (m) and within this angle (rad); the pull lasts so long (s), in m/s each second */
export const HARPOON_NEAR = 6;
export const HARPOON_FAR = 45;
export const HARPOON_CONE = 0.3;
export const HARPOON_TIME = 1.8;
export const HARPOON_PULL = 45;

/** The nearest car in front of this one, in the cone of the harpoon, or null */
export function harpoon_target(car, cars) {
	const { x, y } = car.get_position();
	const heading = heading_of(car);
	let best = null;
	for (const other of cars) {
		if (other === car) continue;
		const there = other.get_position();
		const [dx, dy] = [there.x - x, there.y - y];
		const distance = Math.hypot(dx, dy);
		if (distance < HARPOON_NEAR || distance > HARPOON_FAR) continue;
		if (Math.acos(Math.max(-1, Math.min(1, (dx * heading.x + dy * heading.y) / distance))) > HARPOON_CONE) continue;
		if (!best || distance < best.distance) best = { car: other, distance };
	}
	return best?.car ?? null;
}

export class Weapons {

	/** engine: the physics engine (the mud is put in it) */
	constructor(engine) {
		this._engine = engine;
		this.mines = [];
		this.bombs = [];
		this.rings = [];
		this.harpoons = [];
	}

	/**
	* A car uses a weapon. context: { cars, herds (the dogs and the cows), rockets }. Gives true when the weapon was used
	* (a harpoon with nobody to hook is not: the car keeps it).
	*/
	use(weapon, car, { cars, herds = [], rockets }) {
		const { x, y } = car.get_position();
		const heading = heading_of(car);
		switch (weapon) {
			case "shockwave":
				this.rings.push({ x, y, age: 0 });
				for (const other of cars) {
					if (other === car) continue;
					const there = other.get_position();
					if (Math.hypot(there.x - x, there.y - y) < SHOCK_RADIUS) other.throw_from(x, y);
				}
				for (const herd of herds) {
					for (const animal of herd.dogs) {
						const there = herd.position(animal);
						if (Math.hypot(there.x - x, there.y - y) < SHOCK_RADIUS) animal.daze = Math.max(animal.daze, SHOCK_DAZE);
					}
				}
				return true;
			case "mine":
				this.mines.push({ x: x - heading.x * MINE_BEHIND, y: y - heading.y * MINE_BEHIND, age: 0, owner: car });
				return true;
			case "mud":
				this.bombs.push({ from: { x, y }, to: { x: x + heading.x * BOMB_RANGE, y: y + heading.y * BOMB_RANGE }, age: 0 });
				return true;
			case "turbo":
				car.boost(TURBO_TIME);
				return true;
			case "harpoon": {
				const target = harpoon_target(car, cars);
				if (!target) return false;
				this.harpoons.push({ owner: car, target, age: 0 });
				return true;
			}
			case "frag":
				rockets.fire(car, { frag: true });
				return true;
		}
		return false;
	}

	/**
	* The weapons go on for dt seconds. cars: the cars which can be hit. Gives what happened: [{ type: "mine", car, x, y },
	* { type: "mud", x, y }].
	*/
	update(dt, cars) {
		const events = [];
		this.mines = this.mines.filter((mine) => {
			mine.age += dt;
			if (mine.age > MINE_LIFE) return false;
			if (mine.age < MINE_ARMED) return true;
			const car = cars.find((other) => {
				const there = other.get_position();
				return Math.hypot(there.x - mine.x, there.y - mine.y) < MINE_RADIUS;
			});
			if (!car) return true;
			events.push({ type: "mine", car, x: mine.x, y: mine.y });
			return false;
		});
		this.bombs = this.bombs.filter((bomb) => {
			bomb.age += dt;
			if (bomb.age < BOMB_TIME) return true;
			this._engine.add_zone("mud", bomb.to.x, bomb.to.y, MUD_RADIUS, MUD_LIFE);
			events.push({ type: "mud", x: bomb.to.x, y: bomb.to.y });
			return false;
		});
		for (const ring of this.rings) ring.age += dt;
		this.rings = this.rings.filter((ring) => ring.age < 0.6);
		this.harpoons = this.harpoons.filter((hook) => {
			hook.age += dt;
			const [a, b] = [hook.owner.get_position(), hook.target.get_position()];
			const distance = Math.hypot(b.x - a.x, b.y - a.y);
			if (hook.age > HARPOON_TIME || distance < 3.5) return false;
			// The car which threw it is pulled towards the other, and goes on straight
			hook.owner.add_velocity((b.x - a.x) / distance * HARPOON_PULL * dt, (b.y - a.y) / distance * HARPOON_PULL * dt);
			return true;
		});
		return events;
	}

	/** Mines, bombs in the air, rings and the ropes of the harpoons */
	draw(gc, scroll_x, scroll_y, now) {
		const screen = ({ x, y }) => [x * PIXELS_PER_METRE - scroll_x, -y * PIXELS_PER_METRE - scroll_y];
		for (const zone of this._engine.temporary_zones()) {
			const [sx, sy] = screen(zone);
			gc.fillStyle = "rgba(110, 70, 30, " + 0.75 * Math.min(1, zone.life / 2) + ")";
			gc.beginPath();
			gc.arc(sx, sy, zone.radius * PIXELS_PER_METRE, 0, 2 * Math.PI);
			gc.fill();
			gc.fillStyle = "rgba(60, 35, 15, " + 0.5 * Math.min(1, zone.life / 2) + ")";
			for (let i = 0; i < 7; ++i) {
				const turn = i * 2.4 + zone.x;
				gc.beginPath();
				gc.arc(sx + Math.cos(turn) * zone.radius * 5, sy + Math.sin(turn) * zone.radius * 5, 6 + (i % 3) * 3, 0, 2 * Math.PI);
				gc.fill();
			}
		}
		for (const mine of this.mines) {
			const [sx, sy] = screen(mine);
			const armed = mine.age >= MINE_ARMED;
			gc.save();
			gc.translate(sx, sy);
			gc.fillStyle = "#222";
			gc.strokeStyle = "#888";
			gc.lineWidth = 2;
			gc.beginPath();
			gc.arc(0, 0, 9, 0, 2 * Math.PI);
			gc.fill();
			gc.stroke();
			for (let i = 0; i < 6; ++i) {
				gc.save();
				gc.rotate(i * Math.PI / 3);
				gc.fillStyle = "#555";
				gc.fillRect(8, -2, 4, 4);
				gc.restore();
			}
			gc.fillStyle = armed && Math.floor(now * 3) % 2 === 0 ? "#f22" : "#611";
			gc.beginPath();
			gc.arc(0, 0, 3, 0, 2 * Math.PI);
			gc.fill();
			gc.restore();
		}
		for (const bomb of this.bombs) {
			const t = Math.min(1, bomb.age / BOMB_TIME);
			const [sx, sy] = screen({ x: bomb.from.x + (bomb.to.x - bomb.from.x) * t, y: bomb.from.y + (bomb.to.y - bomb.from.y) * t });
			const height = Math.sin(t * Math.PI) * 26;
			gc.fillStyle = "rgba(0, 0, 0, 0.25)";
			gc.beginPath();
			gc.ellipse(sx, sy, 7, 4, 0, 0, 2 * Math.PI);
			gc.fill();
			gc.fillStyle = "#7a4a1a";
			gc.strokeStyle = "#2a1a0a";
			gc.lineWidth = 2;
			gc.beginPath();
			gc.arc(sx, sy - height, 8, 0, 2 * Math.PI);
			gc.fill();
			gc.stroke();
		}
		for (const ring of this.rings) {
			const t = ring.age / 0.6;
			const [sx, sy] = screen(ring);
			gc.strokeStyle = "rgba(120, 220, 255, " + (1 - t) + ")";
			gc.lineWidth = 8 * (1 - t) + 2;
			gc.beginPath();
			gc.arc(sx, sy, t * SHOCK_RADIUS * PIXELS_PER_METRE, 0, 2 * Math.PI);
			gc.stroke();
		}
		for (const hook of this.harpoons) {
			const [ax, ay] = screen(hook.owner.get_position());
			const [bx, by] = screen(hook.target.get_position());
			gc.strokeStyle = "#ddd";
			gc.lineWidth = 2.5;
			gc.beginPath();
			gc.moveTo(ax, ay);
			gc.lineTo(bx, by);
			gc.stroke();
			gc.fillStyle = "#aaa";
			gc.beginPath();
			gc.arc(bx, by, 5, 0, 2 * Math.PI);
			gc.fill();
		}
	}
}
