// Draws the tiles of oil and mud, with a script, and adds them to the tile set
// `default` (the tiles TID_213 to TID_217), with the zones of oil and mud which they are. Running it again gives the same files.
//
//   node web/tools/make_surface_tiles.mjs
//
// Nothing is drawn by hand: the pictures are made of noise, with a seed, so the
// colours and the shapes are numbers to change here. The tiles which are meant
// to be put side by side (mud, oil) wrap around: their left side goes with
// their right side, and their top with their bottom.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { decode_png, encode_png } from "./png.mjs";
import { tileset_text } from "./json_format.mjs";

export const SIZE = 50;
/** The number in the id of the first tile drawn here: TID_213 (the ids stay when the tiles around are removed) */
export const FIRST_TILE = 213;
export const tile_id = (i) => "TID_" + String(FIRST_TILE + i).padStart(3, "0");

/** What is drawn: the name of the picture, the tags which sort it in the editor, and what it is for */
export const SURFACE_TILES = [
	{ name: "mud", tags: ["mud"], zones: [{ type: "mud", x: 0, y: 0, width: 50, height: 50 }], what: "mud, to be put side by side" },
	{ name: "mud_puddles", tags: ["mud"], zones: [{ type: "mud", x: 0, y: 0, width: 50, height: 50 }], what: "mud with puddles, which fits the tile of mud" },
	{ name: "oil", tags: ["oil"], zones: [{ type: "oil", x: 0, y: 0, width: 50, height: 50 }], what: "oil, to be put side by side" },
	{ name: "oil_stain", tags: ["oil"], zones: [{ type: "oil", x: 10, y: 10, width: 30, height: 30 }], what: "a stain of oil on the asphalt (tile 0)" },
	{ name: "spring", tags: ["spring"], zones: [{ type: "spring", x: 8, y: 8, width: 34, height: 34 }], what: "a spring pad on the asphalt (tile 0): the car which hits it is thrown back" }
];

/************************** Small tools **************************/

/** A random number generator which always gives the same numbers for a seed */
function random_generator(seed) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

/** Noise which wraps around the tile: a grid of random numbers, `period` of them on each side, smoothly joined */
function tileable_noise(period, random) {
	const grid = Array.from({ length: period * period }, random);
	return (x, y) => {
		const gx = x / SIZE * period;
		const gy = y / SIZE * period;
		const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
		const [fx, fy] = [smooth(gx - ix), smooth(gy - iy)];
		const at = (i, j) => grid[(j % period) * period + (i % period)];
		const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
		const bottom = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
		return top * (1 - fy) + bottom * fy;
	};
}

/** Several noises, from broad to fine, which all wrap around (the periods divide the size of the tile) */
function layered_noise(seed, periods = [5, 10, 25, 50], weights = [0.4, 0.3, 0.2, 0.1]) {
	const random = random_generator(seed);
	const layers = periods.map((period) => tileable_noise(period, random));
	return (x, y) => layers.reduce((sum, layer, i) => sum + layer(x, y) * weights[i], 0);
}

class Canvas {
	constructor() {
		this.pixels = new Uint8Array(SIZE * SIZE * 4);
	}

	static from_picture(picture) {
		const canvas = new Canvas();
		canvas.pixels.set(picture.pixels);
		return canvas;
	}

	get(x, y) {
		const i = (y * SIZE + x) * 4;
		return [this.pixels[i], this.pixels[i + 1], this.pixels[i + 2]];
	}

	set(x, y, [r, g, b]) {
		this.pixels.set([Math.round(clamp(r, 0, 255)), Math.round(clamp(g, 0, 255)), Math.round(clamp(b, 0, 255)), 255], (y * SIZE + x) * 4);
	}

	each(draw) {
		for (let y = 0; y < SIZE; ++y) for (let x = 0; x < SIZE; ++x) this.set(x, y, draw(x, y, this.get(x, y)));
	}

	picture() {
		return { width: SIZE, height: SIZE, pixels: this.pixels };
	}
}

/************************** Mud **************************/

const MUD_DARK = [58, 36, 19];
const MUD_LIGHT = [118, 80, 43];

function mud_colour(x, y, broad, grain, wet) {
	let colour = mix(MUD_DARK, MUD_LIGHT, clamp(broad(x, y) * 1.4 - 0.2));
	// Wet places are darker, and drier crumbs lighter
	colour = mix(colour, [38, 24, 14], clamp((wet(x, y) - 0.55) * 3) * 0.7);
	const crumb = grain(x, y);
	if (crumb > 0.8) colour = mix(colour, [160, 118, 76], (crumb - 0.8) * 3);
	return colour;
}

function draw_mud() {
	const broad = layered_noise(11);
	const grain = layered_noise(12, [50], [1]);
	const wet = layered_noise(13, [5, 10], [0.6, 0.4]);
	const canvas = new Canvas();
	canvas.each((x, y) => mud_colour(x, y, broad, grain, wet));
	return canvas;
}

/** The mud, with puddles: dark and shiny, with a ring of wet mud around */
function draw_mud_puddles() {
	const canvas = draw_mud();
	const random = random_generator(14);
	const outline = layered_noise(15, [5, 10], [0.6, 0.4]);
	const puddles = [[15, 16, 8], [36, 12, 5], [32, 34, 9], [10, 39, 4]]
		.map(([x, y, radius]) => ({ x: x + (random() - 0.5) * 3, y: y + (random() - 0.5) * 3, radius }));
	canvas.each((x, y, colour) => {
		for (const puddle of puddles) {
			const distance = Math.hypot(x - puddle.x, y - puddle.y);
			// The edge is not a circle: the noise pushes it in and out
			const edge = puddle.radius * (0.7 + outline(x, y) * 0.6);
			const inside = clamp((edge - distance) / 1.5);
			const wet_ring = clamp((edge + 3 - distance) / 3) * 0.5;
			colour = mix(colour, [30, 19, 11], wet_ring);
			if (inside > 0) {
				const sky = clamp(1 - ((x - puddle.x) + (y - puddle.y)) / (puddle.radius * 1.2));
				// Dark water, with the sky in it at the top left
				colour = mix(colour, mix([34, 25, 19], [92, 108, 128], sky * sky * 0.55), inside);
			}
		}
		return colour;
	});
	return canvas;
}

/************************** Oil **************************/

/** A film of oil on water: dark, with colours which change with the thickness */
function oil_colour(x, y, thickness, glint) {
	const t = thickness(x, y);
	const rainbow = [0, 1, 2].map((channel) => 0.5 + 0.5 * Math.cos(2 * Math.PI * (t * 1.6 + [0, 0.33, 0.67][channel])));
	const colour = [12, 10, 18].map((value, i) => value + rainbow[i] * [40, 52, 62][i] * clamp(t * 1.6 - 0.3));
	const shine = glint(x, y);
	return shine > 0.95 ? mix(colour, [190, 195, 220], (shine - 0.95) * 10) : colour;
}

function draw_oil() {
	const thickness = layered_noise(21, [2, 5, 10], [0.5, 0.35, 0.15]);
	const glint = layered_noise(22, [50], [1]);
	const canvas = new Canvas();
	canvas.each((x, y) => oil_colour(x, y, thickness, glint));
	return canvas;
}

/** A stain of oil on a picture of asphalt: ragged, with drops around it, and a wet halo */
function draw_oil_stain(asphalt) {
	const canvas = Canvas.from_picture(asphalt);
	const random = random_generator(23);
	const thickness = layered_noise(21, [2, 5, 10], [0.5, 0.35, 0.15]);
	const glint = layered_noise(22, [50], [1]);
	// The radius of the stain, for each angle: a few waves with random phases
	const waves = [2, 3, 5, 7].map((count) => ({ count, phase: random() * 2 * Math.PI, size: 0.22 / count + 0.01 }));
	const radius_at = (angle) => 15 * (1 + waves.reduce((sum, { count, phase, size }) => sum + Math.sin(count * angle + phase) * size, 0));
	const drops = Array.from({ length: 5 }, (_, i) => {
		const angle = (i + random() * 0.8) * 2 * Math.PI / 5;
		const distance = 19 + random() * 4;
		return { x: 25 + Math.cos(angle) * distance, y: 25 + Math.sin(angle) * distance, radius: 1.5 + random() * 2.2 };
	});
	canvas.each((x, y, ground) => {
		const [dx, dy] = [x - 25, y - 25];
		const reach = radius_at(Math.atan2(dy, dx));
		const distance = Math.hypot(dx, dy);
		let colour = mix(ground, ground.map((v) => v * 0.7), clamp((reach + 3 - distance) / 3));
		let covered = clamp((reach - distance) / 1.4);
		for (const drop of drops) covered = Math.max(covered, clamp((drop.radius - Math.hypot(x - drop.x, y - drop.y)) / 1.2));
		if (covered > 0) colour = mix(colour, oil_colour(x, y, thickness, glint), covered);
		return colour;
	});
	return canvas;
}

/** A spring pad seen from above, on the asphalt: a dark rim, rings of red and yellow like a coil, and a shiny middle */
function draw_spring(asphalt) {
	const canvas = Canvas.from_picture(asphalt);
	canvas.each((x, y, ground) => {
		const distance = Math.hypot(x - 24.5, y - 24.5);
		if (distance > 19) return mix(ground, ground.map((v) => v * 0.6), clamp((20.5 - distance) / 1.5)); // shadow
		if (distance > 17) return [40, 40, 48]; // rim
		if (distance > 4) {
			const ring = Math.floor((distance - 4) / 3) % 2;
			const shade = 1 - (distance - 4) / 40;
			return (ring ? [235, 190, 30] : [205, 40, 35]).map((v) => Math.round(v * shade));
		}
		return mix([255, 245, 190], [235, 190, 30], distance / 4); // the top of the coil, shiny
	});
	return canvas;
}

/************************** All of them **************************/

/** The pictures, in the order of SURFACE_TILES. `asphalt` is the picture of the tile 0. */
export function draw_surface_tiles(asphalt) {
	return [draw_mud(), draw_mud_puddles(), draw_oil(), draw_oil_stain(asphalt), draw_spring(asphalt)].map((canvas) => canvas.picture());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const folder = new URL("../../resources/tilesets/default/", import.meta.url);
	const tileset = JSON.parse(readFileSync(new URL("tileset.json", folder), "utf8"));
	const asphalt = decode_png(readFileSync(new URL("tiles/TID_000.png", folder)));
	const names = SURFACE_TILES.map((_, i) => "tiles/" + tile_id(i) + ".png");
	mkdirSync(new URL("tiles/", folder), { recursive: true });
	draw_surface_tiles(asphalt).forEach((picture, i) => {
		writeFileSync(new URL(names[i], folder), encode_png(picture));
		const tile = { id: tile_id(i), image: names[i], tags: SURFACE_TILES[i].tags, zones: SURFACE_TILES[i].zones };
		// Already there: it is drawn again in place (what was added to it in the editor is kept)
		const place = tileset.tiles.findIndex(({ id }) => id === tile.id);
		if (place >= 0) tileset.tiles[place] = { ...tileset.tiles[place], image: tile.image };
		else tileset.tiles.push(tile);
		console.log(tile.id + ": " + SURFACE_TILES[i].what);
	});
	writeFileSync(new URL("tileset.json", folder), tileset_text(tileset));
}
