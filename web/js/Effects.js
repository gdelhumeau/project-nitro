// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Effects.js
//  Description : Short animations on the map: a car which blows up, and
//                a car which comes back. Positions are pixels of the map.
//  License     : GNU General Public License 3
//
// **********************************************************************

/** How long each lasts, in seconds */
export const EXPLOSION_TIME = 1.4;
export const MATERIALIZE_TIME = 0.8;

const FIRE = ["#fff8c0", "#ffd23a", "#ff8a1c", "#e0391a", "#5a1c10"];

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const mix = (low, high, t) => low + (high - low) * t;

/** The colour of a flame at a part of its life (0 to 1): white, yellow, orange, red, then burnt */
export function fire_colour(life) {
	return FIRE[Math.min(FIRE.length - 1, Math.floor(clamp01(life) * FIRE.length))];
}

export class Effects {

	/** random() gives numbers from 0 to 1: a seeded one makes the same explosion each time (for the tests) */
	constructor(random = Math.random) {
		this._random = random;
		this.list = [];
	}

	_between(low, high) { return mix(low, high, this._random()); }

	/** A car blows up here: a flash and a ring, flames, smoke and pieces of the car flying off */
	explode(x, y, scale = 1) {
		const particles = (count, make) => Array.from({ length: count }, () => make(this._between(0, 2 * Math.PI)));
		this.list.push({
			kind: "explosion", x, y, scale, age: 0, duration: EXPLOSION_TIME * Math.min(1, 0.5 + scale / 2),
			flames: particles(16, (angle) => ({ angle, speed: this._between(50, 170), size: this._between(6, 15), life: this._between(0.45, 0.9) })),
			smoke: particles(9, (angle) => ({ angle, speed: this._between(10, 45), size: this._between(9, 18), life: this._between(0.8, 1.4) })),
			pieces: particles(11, (angle) => ({ angle, speed: this._between(100, 270), size: this._between(2, 5), life: this._between(0.6, 1.1), spin: this._between(-12, 12) }))
		});
	}

	/** A car comes back here: rings which close on the place, then a flash */
	materialize(x, y) {
		this.list.push({ kind: "materialize", x, y, age: 0, duration: MATERIALIZE_TIME });
	}

	update(dt) {
		for (const effect of this.list) effect.age += dt;
		this.list = this.list.filter((effect) => effect.age < effect.duration);
	}

	draw(gc, scroll_x, scroll_y) {
		for (const effect of this.list) {
			gc.save();
			gc.translate(effect.x - scroll_x, effect.y - scroll_y);
			if (effect.kind === "explosion") this._draw_explosion(gc, effect);
			else this._draw_materialize(gc, effect);
			gc.restore();
		}
	}

	_draw_explosion(gc, { age, smoke, flames, pieces, scale }) {
		gc.scale(scale, scale);
		// Smoke, under the fire: grey puffs which rise and grow
		for (const { angle, speed, size, life } of smoke) {
			const t = age / life;
			if (t >= 1) continue;
			gc.globalAlpha = 0.5 * (1 - t);
			gc.fillStyle = "#333";
			gc.beginPath();
			gc.arc(Math.cos(angle) * speed * age, Math.sin(angle) * speed * age - 14 * age, size * (1 + 1.8 * t), 0, 2 * Math.PI);
			gc.fill();
		}
		// The flash: white then yellow, quickly
		const flash = age / 0.28;
		if (flash < 1) {
			gc.globalAlpha = 1 - flash;
			gc.fillStyle = flash < 0.4 ? "#fff" : "#ffd23a";
			gc.beginPath();
			gc.arc(0, 0, mix(14, 62, Math.sqrt(flash)), 0, 2 * Math.PI);
			gc.fill();
		}
		// The ring of the blast
		const blast = age / 0.5;
		if (blast < 1) {
			gc.globalAlpha = 1 - blast;
			gc.strokeStyle = "#ff9a2e";
			gc.lineWidth = mix(7, 1, blast);
			gc.beginPath();
			gc.arc(0, 0, mix(8, 100, Math.sqrt(blast)), 0, 2 * Math.PI);
			gc.stroke();
		}
		// The flames: they shrink and go from white to burnt
		for (const { angle, speed, size, life } of flames) {
			const t = age / life;
			if (t >= 1) continue;
			const distance = speed * (1 - Math.exp(-4 * age)) / 4;
			gc.globalAlpha = 1 - t * t;
			gc.fillStyle = fire_colour(t);
			gc.beginPath();
			gc.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, size * (1 - 0.7 * t), 0, 2 * Math.PI);
			gc.fill();
		}
		// The pieces: small and dark, turning
		for (const { angle, speed, size, life, spin } of pieces) {
			const t = age / life;
			if (t >= 1) continue;
			gc.save();
			gc.globalAlpha = 1 - t;
			gc.translate(Math.cos(angle) * speed * age * (1 - 0.4 * t), Math.sin(angle) * speed * age * (1 - 0.4 * t));
			gc.rotate(spin * age);
			gc.fillStyle = "#222";
			gc.fillRect(-size, -size / 2, size * 2, size);
			gc.restore();
		}
		gc.globalAlpha = 1;
	}

	_draw_materialize(gc, { age, duration }) {
		const t = age / duration;
		// Three rings, one after the other, closing on the place
		for (let i = 0; i < 3; ++i) {
			const ring = clamp01((t - i * 0.12) / 0.6);
			if (ring <= 0 || ring >= 1) continue;
			gc.globalAlpha = 0.9 * Math.sin(Math.PI * ring);
			gc.strokeStyle = i === 1 ? "#fff" : "#6fe3ff";
			gc.lineWidth = 3;
			gc.beginPath();
			gc.arc(0, 0, mix(60, 6, ring), 0, 2 * Math.PI);
			gc.stroke();
		}
		// Sparks which turn and fall in
		gc.fillStyle = "#cff6ff";
		for (let i = 0; i < 8; ++i) {
			const angle = i * Math.PI / 4 + t * 5;
			const distance = mix(48, 4, clamp01(t / 0.8));
			gc.globalAlpha = 1 - clamp01(t / 0.9);
			gc.beginPath();
			gc.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, 2.5, 0, 2 * Math.PI);
			gc.fill();
		}
		// The flash at the end
		if (t > 0.65) {
			gc.globalAlpha = Math.sin(Math.PI * (t - 0.65) / 0.35) * 0.8;
			gc.fillStyle = "#fff";
			gc.beginPath();
			gc.arc(0, 0, 26, 0, 2 * Math.PI);
			gc.fill();
		}
		gc.globalAlpha = 1;
	}
}
