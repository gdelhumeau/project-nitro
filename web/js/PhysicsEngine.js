// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : PhysicsEngine.js
//  Description : The physics world, run with planck.js. There is no thread
//                any more, and the whole map is built at once instead of
//                streaming the cells around the car.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { World, Vec2, Box, Polygon } from "../vendor/planck.mjs";

/** One metre of the physics world is 10 pixels. Its y axis goes up. */
export const PIXELS_PER_METRE = 10;

export const TIME_STEP = 1 / 80;

const ITERATIONS = 10;

/**
* The boxes of a map tile, in the physics world : centre, half sizes and
* angle. The position of a box turns with the picture of its tile, and so does
* its angle (degrees, clockwise on the screen): the angle of the physics world
* is the other way, as y goes up.
*/
export function tile_boxes(tile, rotation, col, row, tile_width, tile_height) {
	const angle = rotation * Math.PI / 180;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	return tile.collision_boxes.map((box) => {
		// From the centre of the tile, in pixels, y going down
		const dx = box.x - Math.trunc(tile_width / 2);
		const dy = box.y - Math.trunc(tile_height / 2);
		return {
			x: col * tile_width / 10 + tile_width / 20 + (dx * cos - dy * sin) / 10,
			y: -row * tile_height / 10 - tile_height / 20 - (dx * sin + dy * cos) / 10,
			half_width: box.width / 20,
			half_height: box.height / 20,
			angle: -(rotation + (box.angle ?? 0)) * Math.PI / 180
		};
	});
}

/**
* The polygons of walls of a map tile, in the physics world (metres, y going up):
* the points of its picture, turned with the tile.
*/
export function tile_polygons(tile, rotation, col, row, tile_width, tile_height) {
	const angle = rotation * Math.PI / 180;
	const cos = Math.round(Math.cos(angle) * 1e9) / 1e9;
	const sin = Math.round(Math.sin(angle) * 1e9) / 1e9;
	return (tile.collision_polygons ?? []).map(({ points }) => points.map(([px, py]) => {
		const dx = px - tile_width / 2;
		const dy = py - tile_height / 2;
		return {
			x: col * tile_width / 10 + tile_width / 20 + (dx * cos - dy * sin) / 10,
			y: -row * tile_height / 10 - tile_height / 20 - (dx * sin + dy * cos) / 10
		};
	}));
}

export class PhysicsEngine {

	constructor() {
		this._world = new World({ gravity: Vec2(0, 0), allowSleep: false });
		this._boxes = [];
		this._polygons = [];
		this._level_bodies = [];
		this._level = null;
		/** The cars, all in the same world: they hit each other */
		this._cars = [];
		/** Zones which are there for a while (the mud of a bomb): { type, x, y, radius, life } */
		this._temporary_zones = [];
	}

	/**
	* The type of zone ("water", "oil", "mud", "spring") at a point of the physics world
	* (metres, y going up), or null. The zones of the level are read as they are:
	* one drawn in the editor is seen at once.
	*/
	surface_at(position) {
		const temporary = this._temporary_zones.find(({ x, y, radius }) => Math.hypot(position.x - x, position.y - y) < radius);
		if (temporary) return temporary.type;
		return this._level?.zone_at(position.x * PIXELS_PER_METRE, -position.y * PIXELS_PER_METRE)?.type ?? null;
	}

	/** Like surface_at, with the middle of the zone in the physics world: { type, x, y }, or null */
	zone_hit_at(position) {
		const hit = this._level?.zone_hit_at(position.x * PIXELS_PER_METRE, -position.y * PIXELS_PER_METRE);
		return hit ? { type: hit.zone.type, x: hit.x / PIXELS_PER_METRE, y: -hit.y / PIXELS_PER_METRE } : null;
	}

	/** A zone of this type ("mud"), round, in metres, for so many seconds */
	add_zone(type, x, y, radius, seconds) {
		this._temporary_zones.push({ type, x, y, radius, life: seconds });
	}

	/** The mud of the bombs is gone (the race starts again) */
	clear_zones() { this._temporary_zones = []; }

	/** The zones which are there for a while (to draw them) */
	temporary_zones() { return this._temporary_zones; }

	get_world() { return this._world; }

	/** The static bodies of the level: its walls (a driver looks at them to find its way) */
	level_bodies() { return this._level_bodies; }

	/** Where a wall is on the way from a point to another (metres, y going up): { x, y } of the nearest one, or null */
	wall_between(from, to) {
		let hit = null;
		this._world.rayCast(Vec2(from.x, from.y), Vec2(to.x, to.y), (fixture, point, normal, fraction) => {
			// Only the walls of the level (static): not the cars, nor what is not solid
			if (fixture.isSensor() || !fixture.getBody().isStatic()) return -1;
			hit = { x: point.x, y: point.y };
			return fraction;
		});
		return hit;
	}

	/** Remember a box, to show it in the debug view */
	add_box(body, half_width, half_height, color) {
		this._boxes.push({ body, half_width, half_height, color });
	}

	/** The only car of the world (the cars there were are taken away) */
	set_car(car) { this._cars = [car]; }

	add_car(car) { if (!this._cars.includes(car)) this._cars.push(car); }

	remove_car(car) { this._cars = this._cars.filter((other) => other !== car); }

	_add_static_polygon(points) {
		const body = this._world.createBody({ type: "static" });
		body.createFixture({ shape: new Polygon(points.map(({ x, y }) => Vec2(x, y))) });
		this._level_bodies.push(body);
		return body;
	}

	_add_static_box(x, y, half_width, half_height, angle) {
		const body = this._world.createBody({ position: Vec2(x, y), angle });
		body.createFixture({ shape: new Box(half_width, half_height) });
		this._level_bodies.push(body);
		return body;
	}

	/** Remove the walls and the boxes of the level, and nothing else (the car stays) */
	clear_level() {
		for (const body of this._level_bodies) this._world.destroyBody(body);
		const removed = new Set(this._level_bodies);
		this._boxes = this._boxes.filter(({ body }) => !removed.has(body));
		this._polygons = this._polygons.filter(({ body }) => !removed.has(body));
		this._level_bodies = [];
	}

	/**
	* The four walls around the map and the boxes of its tiles. It can be called
	* again after the level has been edited : what it built before is removed first.
	*/
	init_level(level) {
		this.clear_level();
		this._level = level;
		const width = level.get_map_width() / 10;
		const height = level.get_map_height() / 10;
		this._add_static_box(width / 2, 0, width, 0.1, 0);
		this._add_static_box(width / 2, -height, width, 0.1, 0);
		this._add_static_box(0, -height / 2, 0.1, height, 0);
		this._add_static_box(width, -height / 2, 0.1, height, 0);

		for (let col = 0; col < level.nb_cols; ++col) {
			for (let row = 0; row < level.nb_rows; ++row) {
				for (const { tile, rotation } of level.get_map_tile(col, row)) {
					for (const box of tile_boxes(tile, rotation, col, row, level.tiles_width, level.tiles_height)) {
						const body = this._add_static_box(box.x, box.y, box.half_width, box.half_height, box.angle);
						this.add_box(body, box.half_width, box.half_height, "blue");
					}
					for (const points of tile_polygons(tile, rotation, col, row, level.tiles_width, level.tiles_height)) {
						this._polygons.push({ body: this._add_static_polygon(points), points, color: "blue" });
					}
				}
			}
		}
	}

	/** One step of 1/80 second */
	step() {
		for (const zone of this._temporary_zones) zone.life -= TIME_STEP;
		if (this._temporary_zones.some(({ life }) => life <= 0)) this._temporary_zones = this._temporary_zones.filter(({ life }) => life > 0);
		for (const car of this._cars) car.update_physics(TIME_STEP);
		this._world.step(TIME_STEP, ITERATIONS, ITERATIONS);
	}

	/** Debug view : the outline of every box */
	draw(gc, scroll_x, scroll_y) {
		for (const { points, color } of this._polygons) {
			gc.beginPath();
			for (const { x, y } of points) gc.lineTo(x * PIXELS_PER_METRE - scroll_x, -y * PIXELS_PER_METRE - scroll_y);
			gc.closePath();
			gc.strokeStyle = color;
			gc.lineWidth = 1;
			gc.stroke();
		}
		for (const { body, half_width, half_height, color } of this._boxes) {
			const corners = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([sx, sy]) =>
				body.getWorldPoint(Vec2(sx * half_width, sy * half_height)));
			gc.beginPath();
			for (const corner of corners) {
				gc.lineTo(corner.x * PIXELS_PER_METRE - scroll_x, -corner.y * PIXELS_PER_METRE - scroll_y);
			}
			gc.closePath();
			gc.strokeStyle = color;
			gc.lineWidth = 1;
			gc.stroke();
		}
	}
}
