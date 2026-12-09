// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Crates.js
//  Description : The crates on the road: a car which drives into one takes a
//                weapon out of it (one at a time), and the crate comes back
//                a little later.
//  License     : GNU General Public License 3
//
// **********************************************************************

import { PIXELS_PER_METRE } from "./PhysicsEngine.js";

/** The most crates a level can have */
export const MAX_CRATES = 60;
/** What is in a crate, chosen by chance: the name of the weapon, what the screen says, and its colour */
export const WEAPONS = [
	{ id: "shockwave", label: "Shockwave", colour: "#4ac" },
	{ id: "mine", label: "Mine", colour: "#c44" },
	{ id: "mud", label: "Mud bomb", colour: "#963" },
	{ id: "turbo", label: "Turbo", colour: "#fa2" },
	{ id: "harpoon", label: "Harpoon", colour: "#6b6" },
	{ id: "frag", label: "Frag rocket", colour: "#c6c" }
];
export const weapon_label = (id) => WEAPONS.find((weapon) => weapon.id === id)?.label ?? id;
/** A car takes a crate when its middle is this near (m); the crate is back after this long (s) */
export const CRATE_RADIUS = 2.6;
export const CRATE_BACK = 12;

/** Why the crates are wrong, or null: [{ x, y }] in whole pixels of the map */
export function crates_error(crates, map_width, map_height) {
	if (!Array.isArray(crates)) return "crates is a list";
	if (crates.length > MAX_CRATES) return "more than " + MAX_CRATES + " crates";
	for (const [i, crate] of crates.entries()) {
		const what = "crate " + (i + 1) + ": ";
		if (typeof crate !== "object" || crate === null || Array.isArray(crate)) return what + "a crate is an object";
		for (const key of Object.keys(crate)) if (!["x", "y"].includes(key)) return what + "unknown field " + key;
		if (!Number.isInteger(crate.x) || crate.x < 0 || crate.x > map_width) return what + "x is not a pixel of the map";
		if (!Number.isInteger(crate.y) || crate.y < 0 || crate.y > map_height) return what + "y is not a pixel of the map";
	}
	return null;
}

export class Crates {

	constructor(list = [], random = Math.random) {
		this._random = random;
		/** back: the seconds before the crate is there again (0: it is there) */
		this.crates = list.map(({ x, y }) => ({ x, y, back: 0 }));
	}

	/** The position of a crate in the physics world (metres, y going up) */
	position(crate) { return { x: crate.x / PIXELS_PER_METRE, y: -crate.y / PIXELS_PER_METRE }; }

	update(dt) {
		for (const crate of this.crates) crate.back = Math.max(0, crate.back - dt);
	}

	/**
	* The cars which take a weapon now: cars = [{ car, free }] (free: it holds nothing). A car takes the crate which is
	* near it. Gives [{ car, weapon, crate }]; the crate goes away for a while.
	*/
	take(cars) {
		const taken = [];
		for (const crate of this.crates) {
			if (crate.back > 0) continue;
			const there = this.position(crate);
			const found = cars.find(({ car, free }) => {
				if (!free || taken.some((other) => other.car === car)) return false;
				const here = car.get_position();
				return Math.hypot(here.x - there.x, here.y - there.y) < CRATE_RADIUS;
			});
			if (!found) continue;
			crate.back = CRATE_BACK;
			taken.push({ car: found.car, weapon: WEAPONS[Math.floor(this._random() * WEAPONS.length)].id, crate });
		}
		return taken;
	}

	/** A wooden crate with a question mark, which bobs a little; one which has been taken is a faint outline coming back */
	draw(gc, scroll_x, scroll_y, now) {
		for (const crate of this.crates) {
			const bob = Math.sin(now * 3 + crate.x) * 1.5;
			gc.save();
			gc.translate(crate.x - scroll_x, crate.y - scroll_y + bob);
			if (crate.back > 0) {
				gc.globalAlpha = 0.15 + 0.35 * Math.max(0, 1 - crate.back / 3);
				if (crate.back > 3) gc.globalAlpha = 0.12;
			}
			gc.fillStyle = "rgba(0, 0, 0, 0.3)";
			gc.fillRect(-13, -11, 28, 28);
			gc.fillStyle = "#c98a3c";
			gc.strokeStyle = "#5a3510";
			gc.lineWidth = 2;
			gc.fillRect(-14, -14, 28, 28);
			gc.strokeRect(-14, -14, 28, 28);
			gc.beginPath();
			gc.moveTo(-14, -14); gc.lineTo(14, 14); gc.moveTo(14, -14); gc.lineTo(-14, 14);
			gc.globalAlpha *= 0.3;
			gc.stroke();
			gc.globalAlpha = crate.back > 0 ? gc.globalAlpha / 0.3 : 1;
			gc.fillStyle = "#fff";
			gc.strokeStyle = "#5a3510";
			gc.lineWidth = 3;
			gc.font = "bold 20px Verdana, sans-serif";
			gc.textAlign = "center";
			gc.textBaseline = "middle";
			gc.strokeText("?", 0, 1);
			gc.fillText("?", 0, 1);
			gc.restore();
		}
	}
}
