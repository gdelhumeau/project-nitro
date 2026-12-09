// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Navigation.js
//  Description : How a driver which is not a person finds its way: for each
//                gate of the course, a field which says, for every metre of the
//                map, how far the gate is by the road. Walls, water and springs
//                are in the way; the mud and the oil are crossed at a price;
//                the middle of the road is cheaper than the edges.
//                See ROADMAP.md, step 3.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { Vec2 } from "../vendor/planck.mjs";
import { PIXELS_PER_METRE } from "./PhysicsEngine.js";
import { checkpoint_direction } from "./Checkpoints.js";

/** Size of a cell of the grid, in metres */
export const CELL = 1;
/** Rasterising the walls: a point every so many metres on them (a wall is at least 0.2 m thick) */
const SAMPLE = 0.2;
/** The car is about 5 m long and 4.6 m wide with its wheels: nearer than this to a wall, it can't be */
const CLEARANCE = 2.6;
/** Between CLEARANCE and this, the edge of a road costs more than its middle */
const COMFORT = 8;
/** What a metre costs on a surface: the mud and the oil are crossed only to save a long way */
const SURFACE_COST = { mud: 3, oil: 5 };
/** Where the field aims: this far beyond the gate (m), so that it is crossed the right way */
const BEYOND = 4;
const NEIGHBOURS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

/** A heap of [cost, cell] to take the nearest cell first */
class Heap {
	constructor() { this.items = []; }
	get size() { return this.items.length; }
	push(item) {
		const items = this.items;
		items.push(item);
		let i = items.length - 1;
		while (i > 0) {
			const parent = (i - 1) >> 1;
			if (items[parent][0] <= items[i][0]) break;
			[items[parent], items[i]] = [items[i], items[parent]];
			i = parent;
		}
	}
	pop() {
		const items = this.items;
		const top = items[0];
		const last = items.pop();
		if (items.length) {
			items[0] = last;
			let i = 0;
			for (;;) {
				const [left, right] = [2 * i + 1, 2 * i + 2];
				let smallest = i;
				if (left < items.length && items[left][0] < items[smallest][0]) smallest = left;
				if (right < items.length && items[right][0] < items[smallest][0]) smallest = right;
				if (smallest === i) break;
				[items[smallest], items[i]] = [items[i], items[smallest]];
				i = smallest;
			}
		}
		return top;
	}
}

export class Navigation {

	/** engine : the PhysicsEngine, with the level built; level : the Level (its gates and its size) */
	constructor(engine, level) {
		this._level = level;
		this.cols = Math.ceil(level.get_map_width() / PIXELS_PER_METRE / CELL);
		this.rows = Math.ceil(level.get_map_height() / PIXELS_PER_METRE / CELL);
		this._fields = new Map();
		this._build_costs(engine);
	}

	/** The cell of a point of the physics world (metres, y going up), or -1 outside of the map */
	cell_of(x, y) {
		const [col, row] = [Math.floor(x / CELL), Math.floor(-y / CELL)];
		return col >= 0 && col < this.cols && row >= 0 && row < this.rows ? row * this.cols + col : -1;
	}

	/** Can a car be at this point of the physics world (metres, y going up)? Not in a wall, in the water, on a spring, nor too near them */
	open(x, y) {
		const cell = this.cell_of(x, y);
		return cell >= 0 && this.cost[cell] > 0;
	}

	/** The middle of a cell, in the physics world */
	point_of(cell) {
		return { x: ((cell % this.cols) + 0.5) * CELL, y: -(Math.floor(cell / this.cols) + 0.5) * CELL };
	}

	/** What a metre costs in each cell: 0 where the car can't be, 1 on a free road, more on the edges and the rough */
	_build_costs(engine) {
		const { cols, rows } = this;
		const solid = new Uint8Array(cols * rows);
		const mark = (x, y) => {
			const cell = this.cell_of(x, y);
			if (cell >= 0) solid[cell] = 1;
		};
		// The walls: every fixture of the level is sampled
		for (const body of engine.level_bodies()) {
			for (let fixture = body.getFixtureList(); fixture; fixture = fixture.getNext()) {
				if (fixture.isSensor()) continue;
				const { lowerBound: low, upperBound: high } = fixture.getAABB(0);
				for (let x = low.x; x <= high.x + SAMPLE; x += SAMPLE) {
					for (let y = low.y; y <= high.y + SAMPLE; y += SAMPLE) {
						if (fixture.testPoint(Vec2(x, y))) mark(x, y);
					}
				}
			}
		}
		// The edge of the map, water and springs are walls as well; the mud and the oil are rough
		const surface = new Uint8Array(cols * rows);
		for (let cell = 0; cell < cols * rows; ++cell) {
			const kind = engine.surface_at(this.point_of(cell));
			if (kind === "water" || kind === "spring") solid[cell] = 1;
			else if (kind) surface[cell] = kind === "mud" ? 1 : 2;
		}
		for (let col = 0; col < cols; ++col) solid[col] = solid[(rows - 1) * cols + col] = 1;
		for (let row = 0; row < rows; ++row) solid[row * cols] = solid[row * cols + cols - 1] = 1;

		// Distance from each cell to the nearest wall, in metres: two passes over the grid
		const wall = new Float32Array(cols * rows).fill(1e9);
		for (let cell = 0; cell < cols * rows; ++cell) if (solid[cell]) wall[cell] = 0;
		const relax = (cell, other, step) => { if (wall[other] + step < wall[cell]) wall[cell] = wall[other] + step; };
		for (let row = 0; row < rows; ++row) {
			for (let col = 0; col < cols; ++col) {
				const cell = row * cols + col;
				if (col > 0) relax(cell, cell - 1, CELL);
				if (row > 0) {
					relax(cell, cell - cols, CELL);
					if (col > 0) relax(cell, cell - cols - 1, CELL * Math.SQRT2);
					if (col < cols - 1) relax(cell, cell - cols + 1, CELL * Math.SQRT2);
				}
			}
		}
		for (let row = rows - 1; row >= 0; --row) {
			for (let col = cols - 1; col >= 0; --col) {
				const cell = row * cols + col;
				if (col < cols - 1) relax(cell, cell + 1, CELL);
				if (row < rows - 1) {
					relax(cell, cell + cols, CELL);
					if (col < cols - 1) relax(cell, cell + cols + 1, CELL * Math.SQRT2);
					if (col > 0) relax(cell, cell + cols - 1, CELL * Math.SQRT2);
				}
			}
		}
		this.cost = new Float32Array(cols * rows);
		for (let cell = 0; cell < cols * rows; ++cell) {
			const d = wall[cell];
			if (d < CLEARANCE) continue;
			const edge = d < COMFORT ? 1 + (COMFORT - d) * 1.5 : 1;
			this.cost[cell] = edge * (surface[cell] ? SURFACE_COST[surface[cell] === 1 ? "mud" : "oil"] : 1);
		}
	}

	/**
	* The field of a gate: for each cell, the cost of the way to it (0 for a cell the car can't be in is
	* kept as Infinity), or null when the gate can't be reached at all. Made at the first call.
	*/
	field(index) {
		if (!this._fields.has(index)) this._fields.set(index, this._make_field(this._level.checkpoints[index]));
		return this._fields.get(index);
	}

	_make_field(gate) {
		const { cols, rows, cost } = this;
		const to_m = (p) => [p[0] / PIXELS_PER_METRE, -p[1] / PIXELS_PER_METRE];
		const [a, b] = [to_m(gate.a), to_m(gate.b)];
		const [dx, dy] = checkpoint_direction(gate);
		const ahead = [dx * BEYOND, -dy * BEYOND];
		const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const dist = new Float64Array(cols * rows).fill(Infinity);
		const heap = new Heap();
		// The aim is a line a few metres beyond the gate, where the car is free
		for (let t = 0; t <= length; t += CELL / 2) {
			const x = a[0] + (b[0] - a[0]) * t / length + ahead[0];
			const y = a[1] + (b[1] - a[1]) * t / length + ahead[1];
			const cell = this.cell_of(x, y);
			if (cell >= 0 && cost[cell] > 0 && dist[cell] > 0) {
				dist[cell] = 0;
				heap.push([0, cell]);
			}
		}
		if (!heap.size) return null;
		while (heap.size) {
			const [d, cell] = heap.pop();
			if (d > dist[cell]) continue;
			const [col, row] = [cell % cols, Math.floor(cell / cols)];
			for (const [dc, dr, step] of NEIGHBOURS) {
				const [c, r] = [col + dc, row + dr];
				if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
				const next = r * cols + c;
				if (cost[next] === 0) continue;
				const total = d + step * (cost[next] + cost[cell]) / 2 * CELL;
				if (total < dist[next]) {
					dist[next] = total;
					heap.push([total, next]);
				}
			}
		}
		return dist;
	}

	/**
	* The way to follow from a point of the physics world, as points: from the point, going down the field
	* of a gate, one point every `step` metres of way, `count` of them. Fewer when the way ends (the gate is there).
	*/
	way(field, x, y, step, count) {
		const { cols, rows } = this;
		let cell = this.cell_of(x, y);
		if (cell < 0 || !field) return [];
		// A point inside a wall (the car scrapes it) goes to the nearest cell where the field is known
		if (!Number.isFinite(field[cell])) cell = this._nearest_known(field, cell);
		if (cell < 0) return [];
		const points = [];
		let walked = 0;
		for (let i = 0; i < 4000 && points.length < count; ++i) {
			const [col, row] = [cell % cols, Math.floor(cell / cols)];
			let best = cell;
			let best_value = field[cell];
			let best_step = 0;
			for (const [dc, dr, s] of NEIGHBOURS) {
				const [c, r] = [col + dc, row + dr];
				if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
				const next = r * cols + c;
				// Not just the lowest: the one which goes down the most for the way it takes
				const value = field[next];
				if (value < best_value) {
					best = next;
					best_value = value;
					best_step = s * CELL;
				}
			}
			if (best === cell) break;
			cell = best;
			walked += best_step;
			if (walked >= step) {
				points.push(this.point_of(cell));
				walked = 0;
			}
		}
		return points;
	}

	_nearest_known(field, from) {
		const { cols, rows } = this;
		const [col, row] = [from % cols, Math.floor(from / cols)];
		for (let radius = 1; radius < 8; ++radius) {
			let best = -1;
			for (let r = Math.max(0, row - radius); r <= Math.min(rows - 1, row + radius); ++r) {
				for (let c = Math.max(0, col - radius); c <= Math.min(cols - 1, col + radius); ++c) {
					const cell = r * cols + c;
					if (Number.isFinite(field[cell]) && (best < 0 || field[cell] < field[best])) best = cell;
				}
			}
			if (best >= 0) return best;
		}
		return -1;
	}
}
