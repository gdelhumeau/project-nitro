// Draws the level `riverside`, with a script: wide roads (6 tiles, 30 m), a figure of eight with a
// crossroads, two bridges over a river, forests, mud, oil, arrows, a start grid, gates, and dogs.
//
//   node web/tools/make_riverside.mjs
//
// Running it again gives the same file (the trees come from a seed). Change the numbers here, not the file.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { level_text } from "./json_format.mjs";

const [COLS, ROWS, T] = [68, 54, 50];
/** The middle lines of the roads, in tiles: a road is 6 tiles wide, 3 on each side of the line, which is the edge of tile c */
const [BEFORE, AFTER] = [3, 2];
const [XL, XM, XR, YT, YM, YB] = [10, 34, 58, 8, 26, 44];
/** The river: its columns */
const [RIVER_FROM, RIVER_TO] = [22, 26];
const id = (n) => "TID_" + String(n).padStart(3, "0");

let seed = 11;
const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const pick = (list) => list[Math.floor(random() * list.length)];

const cells = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
const put = (x, y, n, rotation = 0) => { if (x >= 0 && y >= 0 && x < COLS && y < ROWS) cells[y][x] = [id(n), rotation]; };
const get = (x, y) => cells[y]?.[x]?.[0];

// The path of the course: the figure of eight, through the crossroads twice (east, then south)
const path = [[XL, YM], [XR, YM], [XR, YT], [XM, YT], [XM, YB], [XL, YB]];
const segments = path.map((from, i) => ({ from, to: path[(i + 1) % path.length] }));
const sign = (n) => Math.sign(n);

/** The grass, with a few tufts */
for (let y = 0; y < ROWS; ++y) for (let x = 0; x < COLS; ++x) put(x, y, random() < 0.15 ? 65 : 66);

/** The river, with water all along */
for (let y = 0; y < ROWS; ++y) for (let x = RIVER_FROM; x <= RIVER_TO; ++x) put(x, y, 91);

/** The roads: asphalt three tiles wide */
const road = new Set();
for (const { from: [x1, y1], to: [x2, y2] } of segments) {
	for (let x = Math.min(x1, x2) - BEFORE; x <= Math.max(x1, x2) + AFTER; ++x) for (let y = Math.min(y1, y2) - BEFORE; y <= Math.max(y1, y2) + AFTER; ++y) {
		put(x, y, 0);
		road.add(x + "," + y);
	}
}
const is_road = (x, y) => road.has(x + "," + y);
const near_road = (x, y, d) => { for (let i = -d; i <= d; ++i) for (let j = -d; j <= d; ++j) if (is_road(x + i, y + j)) return true; return false; };

/** Soft corners: the outer corner of each bend is cut at 45 degrees (the tile 136 is half road, half brick kerb, along a diagonal) */
const CUT = 4;
for (const [i, { from: [vx, vy], to }] of segments.entries()) {
	const before = segments[(i + path.length - 1) % path.length];
	const d_in = [sign(vx - before.from[0]), sign(vy - before.from[1])];
	const d_out = [sign(to[0] - vx), sign(to[1] - vy)];
	const [cx, cy] = [sign(d_in[0] - d_out[0]), sign(d_in[1] - d_out[1])];
	const [tx, ty] = [cx > 0 ? vx + AFTER : vx - BEFORE, cy > 0 ? vy + AFTER : vy - BEFORE];
	// The brick is at the corner: its rotation by the side of the corner (tile 136 has the road at the bottom left)
	const rotation = cx < 0 ? (cy < 0 ? 270 : 180) : (cy < 0 ? 0 : 90);
	for (let a = 0; a <= CUT; ++a) for (let b = 0; a + b <= CUT; ++b) {
		const [x, y] = [tx - cx * a, ty - cy * b];
		if (a + b < CUT) { put(x, y, 66); road.delete(x + "," + y); }
		else put(x, y, 136, rotation);
	}
}

/** The forests: trees in two big woods and a strip, never near the roads (the trunks are walls) */
const wood = (x, y) => (x < 22 && y < 21) || (x >= 38 && y >= 31 && y < 51) || (x >= 38 && y < 5) || (x >= 29 && x < 33 && y > 30 && y < 41) || (x < 22 && y > 30 && y < 41 && x > 14);
for (let y = 2; y < ROWS - 2; ++y) for (let x = 2; x < COLS - 2; ++x) {
	if (get(x, y) === id(91) || is_road(x, y) || near_road(x, y, 2) || !wood(x, y) || x >= RIVER_FROM - 1 && x <= RIVER_TO + 1) continue;
	if (random() < 0.8) put(x, y, random() < 0.6 ? pick([85, 86, 88, 89]) : pick([83, 84, 87, 90]));
}

/** The walls around the map */
for (let y = 0; y < ROWS; ++y) for (let x = 0; x < COLS; ++x) if (x < 2 || y < 2 || x >= COLS - 2 || y >= ROWS - 2) put(x, y, 56);

/** The crossroads: bricks in its four corners */
for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i < 2; ++i) for (let j = 0; j < 2; ++j) put(sx > 0 ? XM + AFTER + 1 + i : XM - BEFORE - 1 - i, sy > 0 ? YM + AFTER + 1 + j : YM - BEFORE - 1 - j, 133);

/** The lines in the middle of the roads, then stop lines at the crossroads */
const dogs_at = [];
for (const { from: [x1, y1], to: [x2, y2] } of segments) {
	const [dx, dy] = [sign(x2 - x1), sign(y2 - y1)];
	for (let [x, y] = [x1, y1]; ; [x, y] = [x + dx, y + dy]) {
		const corner = Math.min(Math.abs(x - x1) + Math.abs(y - y1), Math.abs(x - x2) + Math.abs(y - y2)) < 4;
		const at_cross = Math.abs(x - XM) <= 5 && Math.abs(y - YM) <= 5;
		const on_bridge = dy === 0 && x >= RIVER_FROM - 1 && x <= RIVER_TO + 1;
		if (!corner && !at_cross && !on_bridge) put(x, y, 2, dx === 0 ? 90 : 0);
		if (x === x2 && y === y2) break;
	}
}
for (const [x, y, rotation] of [[XM, YM - BEFORE - 1, 0], [XM, YM + AFTER + 1, 180], [XM - BEFORE - 1, YM, 270], [XM + AFTER + 1, YM, 90]]) {
	for (let k = -BEFORE; k <= AFTER; ++k) put(x + (rotation % 180 ? 0 : k), y + (rotation % 180 ? k : 0), 3, rotation);
}

/** The arrows: straight ones along the straights, one which turns before each corner. They replace the dashes. */
const ARROW = { "0,-1": 4, "0,1": 145, "-1,0": 146, "1,0": 147 };
const turning = (d, next) => {
	const cross = d[0] * next[1] - d[1] * next[0]; // > 0: to the right on the screen (y down)
	return cross > 0 ? 141 : 134;
};
const ROTATION = { "0,-1": 0, "1,0": 90, "0,1": 180, "-1,0": 270 };
for (const [i, { from: [x1, y1], to: [x2, y2] }] of segments.entries()) {
	const d = [sign(x2 - x1), sign(y2 - y1)];
	const [nx, ny] = segments[(i + 1) % segments.length].to;
	const next = [sign(nx - x2), sign(ny - y2)];
	const length = Math.abs(x2 - x1) + Math.abs(y2 - y1);
	// The two lanes of the way: on each side of the dashes, 2 and 1 tiles from the line
	const sides = d[0] === 0 ? [[-2, 0], [1, 0]] : [[0, -2], [0, 1]];
	for (let k = 8; k < length - 6; k += 6) {
		const [x, y] = [x1 + d[0] * k, y1 + d[1] * k];
		if (Math.abs(x - XM) <= 6 && Math.abs(y - YM) <= 6 || x >= RIVER_FROM - 2 && x <= RIVER_TO + 2 && d[1] === 0) continue;
		if (i === 0 && x < 19) continue;
		for (const [sx, sy] of sides) if (get(x + sx, y + sy) === id(0)) put(x + sx, y + sy, ARROW[d.join()]);
	}
	// Before the corner
	const [tx, ty] = [x2 - d[0] * 6, y2 - d[1] * 6];
	for (const [sx, sy] of sides) if (get(tx + sx, ty + sy) === id(0)) put(tx + sx, ty + sy, turning(d, next), ROTATION[d.join()]);
}

/** The bridges: where the road at y = YM and y = YB crosses the river. Ramps, asphalt, walls on both sides. */
for (const y of [YM, YB]) {
	for (let x = RIVER_FROM; x <= RIVER_TO; ++x) {
		const end = x === RIVER_FROM || x === RIVER_TO;
		for (let j = -BEFORE; j <= AFTER; ++j) {
			if (end) put(x, y + j, 96, x === RIVER_FROM ? 90 : 270);
			else put(x, y + j, j === 0 ? 196 : 195, j === 0 ? 90 : 0);
		}
		if (!end) { put(x, y - BEFORE - 1, 193, 90); put(x, y + AFTER + 1, 192, 90); }
	}
}

/** Mud on the outer side of the right-hand bend, oil on the way back (more of both below, with springs and water) */
for (let y = 13; y <= 21; ++y) for (const x of [XR + 1, XR + 2]) put(x, y, (x + y) % 3 === 1 ? 214 : 213);
for (const x of [14, 15, 16]) for (const y of [YB - 1, YB]) put(x, y, 216);

/** Chaos: springs, oil, mud, water and stones on the road, each on one side or in the middle, never across the whole road (the AI drives round them) */
const patch = (x, y, w, h, tile, rotation = 0) => { for (let i = 0; i < w; ++i) for (let j = 0; j < h; ++j) put(x + i, y + j, typeof tile === "function" ? tile(i, j) : tile, rotation); };
const hazards = [
	// the road to the east: rows 23 to 28
	[40, 24, 1, 1, 217], [48, 27, 1, 1, 217], [37, 26, 3, 3, 215], [52, 23, 3, 3, (i, j) => ((i + j) % 2 ? 214 : 213)],
	// the top road: rows 5 to 10
	[44, 9, 1, 1, 217], [50, 6, 3, 3, 215], [40, 5, 2, 2, 91], [54, 8, 1, 1, 217],
	// the road down the middle: columns 31 to 36
	[32, 20, 1, 1, 217], [34, 31, 3, 3, 215], [31, 40, 2, 3, (i, j) => ((i + j) % 2 ? 214 : 213)], [35, 12, 2, 2, 91], [36, 28 + 7, 1, 1, 217],
	// the road to the west at the bottom: rows 41 to 46, from x = 10 to 34 (the bridge is at 22 to 26)
	[30, 42, 1, 1, 217], [29, 44, 3, 2, 215], [18, 43, 2, 2, 91], [14, 45, 1, 1, 217],
	// the road up on the left: columns 7 to 12
	[11, 37, 1, 1, 217], [10, 29, 3, 3, 215], [7, 33, 2, 3, (i, j) => ((i + j) % 2 ? 214 : 213)], [8, 40, 1, 1, 217]
];
for (const [x, y, w, h, tile] of hazards) patch(x, y, w, h, tile);

/** Fences along the roads, on the grass: they keep the cars (and the AI) on the road. 075 is a fence along the top of its tile, 076 along the top and the right. */
const OPEN = new Set([0, 2, 3, 4, 145, 146, 147, 134, 141, 136, 133, 195, 196, 96, 216, 213, 214, 215, 217, 91].map(id));
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // top, right, bottom, left: the rotation of the fence is 90 degrees times the place
const fences = [];
for (let y = 0; y < ROWS; ++y) for (let x = 0; x < COLS; ++x) {
	if (get(x, y) !== id(65) && get(x, y) !== id(66)) continue;
	const facing = SIDES.map(([dx, dy]) => OPEN.has(get(x + dx, y + dy)));
	if (!facing.some(Boolean)) continue;
	const corner = facing.findIndex((on, k) => on && facing[(k + 1) % 4]);
	fences.push(corner >= 0 ? [x, y, 76, corner * 90] : [x, y, 75, facing.indexOf(true) * 90]);
}
for (const [x, y, tile, rotation] of fences) put(x, y, tile, rotation);

/** The start: a grid on the road to the east, and the first gate (the start line) in front of it */
const px = (tile) => (tile + 0.5) * T;
/** The middle line of a road, in pixels */
const line = (c) => c * T;
const spawns = [[830, 1230], [830, 1370], [760, 1300], [690, 1230], [690, 1370], [620, 1300], [550, 1230], [550, 1370], [480, 1300], [480, 1400]].map(([x, y]) => ({ x, y, angle: 0 }));
const gate_at = ([x, y], d, half = 150) => {
	const r = [-d[1], d[0]];
	return { a: [x - r[0] * half, y - r[1] * half], b: [x + r[0] * half, y + r[1] * half] };
};
const checkpoints = [
	gate_at([900, line(YM)], [1, 0]),
	gate_at([px(46), line(YM)], [1, 0]),
	gate_at([line(XR), px(17)], [0, -1]),
	gate_at([px(46), line(YT)], [-1, 0]),
	gate_at([line(XM), px(15)], [0, 1]),
	gate_at([line(XM), px(37)], [0, 1]),
	gate_at([px(16), line(YB)], [-1, 0]),
	gate_at([line(XL), px(35)], [0, -1])
];

/** The dogs: they cross the road to and fro, from one verge to the other (a road is 150 px from its line to its edge) */
const REACH = 190;
const dogs = [
	{ a: [px(44), line(YM) - REACH], b: [px(44), line(YM) + REACH] },
	{ a: [px(50), line(YM) + REACH], b: [px(50), line(YM) - REACH] },
	{ a: [px(46), line(YT) - REACH], b: [px(46), line(YT) + REACH] },
	{ a: [line(XM) - REACH, px(36)], b: [line(XM) + REACH, px(36)] },
	{ a: [line(XM) - REACH, px(18)], b: [line(XM) + REACH, px(18)] },
	{ a: [px(15), line(YB) - REACH], b: [px(15), line(YB) + REACH] },
	{ a: [line(XL) - REACH, px(33)], b: [line(XL) + REACH, px(33)] }
];

/** The cows: slow and big, they cross the road and stay long in the middle of it (a road is 150 px from its line to its edge) */
const cows = [
	{ a: [px(38), line(YT) - REACH], b: [px(38), line(YT) + REACH] },
	{ a: [line(XR) + REACH, px(11)], b: [line(XR) - REACH, px(11)] },
	{ a: [line(XL) - REACH, px(35)], b: [line(XL) + REACH, px(35)] }
];

/** The crates: in rows across the road (three of them, 8 m apart, so that there is one for everybody), after the start, the bends and the bridges */
const across = (x, y, vertical) => [-1, 0, 1].map((k) => (vertical ? { x: Math.round(x + k * 80), y: Math.round(y) } : { x: Math.round(x), y: Math.round(y + k * 80) }));
const crates = [
	...across(px(30), line(YM), false), ...across(px(55), line(YM), false),
	...across(line(XR), px(20), true), ...across(px(46), line(YT), false),
	...across(line(XM), px(22) - 50, true), ...across(line(XM), px(34), true),
	...across(px(30), line(YB), false), ...across(line(XL), px(30), true)
];

export function riverside() {
	const round = ([x, y]) => [Math.round(x), Math.round(y)];
	return {
		version: 2, tileset: "default", cols: COLS, rows: ROWS,
		checkpoints: checkpoints.map(({ a, b }) => ({ a: round(a), b: round(b) })), spawns,
		dogs: dogs.map(({ a, b }) => ({ a: round(a), b: round(b) })), cows: cows.map(({ a, b }) => ({ a: round(a), b: round(b) })), crates, cells
	};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	writeFileSync(new URL("../../resources/levels/riverside.json", import.meta.url), level_text(riverside()));
	console.log("resources/levels/riverside.json");
}
