// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : EditorModel.js
//  Description : What the level editor knows, without any screen : the
//                view (zoom and scrolling), the tile in the hand, and the
//                history of the changes to undo and redo them.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { CHECKPOINT_SNAP, MAX_CHECKPOINTS, checkpoint_error } from "../Checkpoints.js";
import { MAX_SPAWNS, SPAWN_ANGLE_SNAP, SPAWN_SNAP, spawn_error } from "../Spawns.js";
import { ZONE_SNAP, zone_at } from "../Zones.js";
import { box_contains, box_from_corners, box_from_wall, convex_hull, polygon_contains } from "../Boxes.js";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

const kind = (entry) => entry.cells ? "cells" : entry.checkpoints ? "checkpoints" : entry.spawns ? "spawns" : entry.tags ? "tags" : (entry.boxes || entry.polygons) ? "boxes" : "zones";

const same_cell = (a, b) => (a === null || b === null) ? a === b : a[0] === b[0] && a[1] === b[1];

export class EditorModel {

	constructor(level) {
		this.level = level;
		this.zoom = 1;
		/** The point of the map, in pixels of the map, which is at the top left of the screen */
		this.scroll_x = 0;
		this.scroll_y = 0;
		/** The tile in the hand : its number, or null to erase */
		this.tile = 0;
		this.rotation = 0;
		/** The type of the zones which are drawn: water, oil, mud; null to erase them */
		this.zone_type = "water";
		this._undo = [];
		this._redo = [];
		this._stroke = null;
		// How many changes of each kind there are, and how many there were when it was saved
		this._revision = { cells: 0, checkpoints: 0, spawns: 0, tags: 0, zones: 0, boxes: 0 };
		this._saved = { cells: 0, checkpoints: 0, spawns: 0, tags: 0, zones: 0, boxes: 0 };
	}

	/************************** View **************************/

	/** The point of the map under a point of the screen */
	map_point(screen_x, screen_y) {
		return [screen_x / this.zoom + this.scroll_x, screen_y / this.zoom + this.scroll_y];
	}

	/** The cell under a point of the screen, or null outside of the map */
	cell_at(screen_x, screen_y) {
		const [x, y] = this.map_point(screen_x, screen_y);
		const col = Math.floor(x / this.level.tiles_width);
		const row = Math.floor(y / this.level.tiles_height);
		return col >= 0 && col < this.level.nb_cols && row >= 0 && row < this.level.nb_rows ? [col, row] : null;
	}

	/** Like cell_at, but a point outside of the map gives the nearest cell of the map */
	cell_clamped(screen_x, screen_y) {
		const [x, y] = this.map_point(screen_x, screen_y);
		const { nb_cols, nb_rows, tiles_width, tiles_height } = this.level;
		return [Math.max(0, Math.min(nb_cols - 1, Math.floor(x / tiles_width))),
			Math.max(0, Math.min(nb_rows - 1, Math.floor(y / tiles_height)))];
	}

	/** Zoom by a factor, the point under the cursor staying where it is */
	zoom_at(screen_x, screen_y, factor) {
		const [x, y] = this.map_point(screen_x, screen_y);
		this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom * factor));
		this.scroll_x = x - screen_x / this.zoom;
		this.scroll_y = y - screen_y / this.zoom;
	}

	/** Move the map by a number of pixels of the screen */
	pan(dx, dy) {
		this.scroll_x -= dx / this.zoom;
		this.scroll_y -= dy / this.zoom;
	}

	/**
	* Show the whole map in the middle of a screen, except for the bands of the
	* screen covered by the tools (left and top, in pixels of the screen)
	*/
	fit(screen_width, screen_height, { left = 0, top = 0, right = 0 } = {}) {
		const map_width = this.level.get_map_width();
		const map_height = this.level.get_map_height();
		const free_width = screen_width - left - right;
		const free_height = screen_height - top;
		this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, free_width / map_width, free_height / map_height));
		this.scroll_x = map_width / 2 - (left + free_width / 2) / this.zoom;
		this.scroll_y = map_height / 2 - (top + free_height / 2) / this.zoom;
	}

	/** Centre the screen on a point of the map */
	centre_on(x, y, screen_width, screen_height) {
		this.scroll_x = x - screen_width / this.zoom / 2;
		this.scroll_y = y - screen_height / this.zoom / 2;
	}

	/************************** Tile in the hand **************************/

	rotate(degrees = 90) {
		this.rotation = (this.rotation + degrees + 360) % 360;
	}

	/** Take what is in a cell in the hand, as a pipette */
	pick(col, row) {
		const cell = this.level.get_cell(col, row);
		this.tile = cell ? cell[0] : null;
		this.rotation = cell ? cell[1] : 0;
	}

	/************************** Changes **************************/

	/** A stroke is what is done between pressing and releasing the mouse: one undo takes it all back */
	begin_stroke() {
		this._stroke = new Map();
	}

	/** Put the tile in the hand in a cell (or nothing, when it is null, or with erase) */
	paint(col, row, erase = false) {
		this._change(col, row, erase || this.tile === null ? null : [this.tile, this.rotation]);
	}

	/** Paint every cell of the rectangle between two cells, the corners included, whichever way they are given */
	paint_rect(col0, row0, col1, row1, erase = false) {
		for (let row = Math.min(row0, row1); row <= Math.max(row0, row1); ++row) {
			for (let col = Math.min(col0, col1); col <= Math.max(col0, col1); ++col) this.paint(col, row, erase);
		}
	}

	_change(col, row, cell) {
		if (!this._stroke) throw new Error("No stroke has begun");
		const before = this.level.get_cell(col, row);
		if (same_cell(before, cell)) return;
		const key = col + "," + row;
		if (!this._stroke.has(key)) this._stroke.set(key, { col, row, before });
		this._stroke.get(key).after = cell;
		this.level.set_cell(col, row, cell);
	}

	/** Returns how many cells really changed */
	end_stroke() {
		const changes = [...this._stroke.values()].filter(({ before, after }) => !same_cell(before, after));
		this._stroke = null;
		if (changes.length) this._record({ cells: changes });
		return changes.length;
	}

	/** Change the tags of a tile, in the same history as the cells; false when nothing changes */
	set_tags(index, tags) {
		const before = [...(this.level.tiles[index].tags ?? [])];
		const after = [...new Set(tags)];
		if (before.join() === after.join()) return false;
		this.level.set_tags(index, after);
		this._record({ tags: { index, before, after } });
		return true;
	}

	/************************** Zones **************************/

	/** A point of the picture of a tile, in pixels, under a point of the zone canvas: kept in the tile, on the grid of the zones */
	snap_tile_point(x, y) {
		const snap = (value, size) => Math.max(0, Math.min(size, Math.round(value / ZONE_SNAP) * ZONE_SNAP));
		return [snap(x, this.level.tiles_width), snap(y, this.level.tiles_height)];
	}

	/** Draw a zone of the type in the hand on the tile in the hand, between two points of its picture; false when it would be empty */
	add_zone(from, to) {
		const x = Math.min(from[0], to[0]);
		const y = Math.min(from[1], to[1]);
		const width = Math.abs(to[0] - from[0]);
		const height = Math.abs(to[1] - from[1]);
		if (this.tile === null || !this.zone_type || width === 0 || height === 0) return false;
		const zone = { type: this.zone_type, x, y, width, height };
		this._record({ zones: { op: "add", tile: this.tile, index: this.level.add_tile_zone(this.tile, zone), zone } });
		return true;
	}

	/** Erase the zone of the tile in the hand at a point of its picture (the one which is seen: the last drawn); false when there is none */
	remove_zone_at(x, y) {
		if (this.tile === null) return false;
		const zone = zone_at(this.level.tiles[this.tile].zones, x, y);
		if (!zone) return false;
		const index = this.level.tiles[this.tile].zones.indexOf(zone);
		this._record({ zones: { op: "remove", tile: this.tile, index, zone: this.level.remove_tile_zone(this.tile, index) } });
		return true;
	}

	/************************** Collision boxes **************************/

	/** A point of the picture of a tile, in pixels, on the grid of the boxes (1 pixel), inside the tile */
	snap_box_point(x, y) {
		const snap = (value, size) => Math.max(0, Math.min(size, Math.round(value)));
		return [snap(x, this.level.tiles_width), snap(y, this.level.tiles_height)];
	}

	/** Add a box to the tile in the hand; false when there is no tile or the box is empty */
	add_box(box) {
		if (this.tile === null || box.width <= 0 || box.height <= 0) return false;
		this._record({ boxes: { op: "add", tile: this.tile, index: this.level.add_tile_box(this.tile, box), box } });
		return true;
	}

	/** A box between two corners, not turned */
	add_box_rect(from, to) { return this.add_box(box_from_corners(from, to)); }

	/** A wall from one point to another, with a thickness: a box which can be turned any way */
	add_box_wall(from, to, thickness) { return this.add_box(box_from_wall(from, to, thickness)); }

	/**
	* A polygon of walls on the tile in the hand, with the points which were clicked: it is the convex
	* hull of them, as the physics takes no other. False when they make no surface.
	*/
	add_polygon(points) {
		const hull = convex_hull(points);
		if (this.tile === null || !hull.length) return false;
		const polygon = { points: hull };
		this._record({ polygons: { op: "add", tile: this.tile, index: this.level.add_tile_polygon(this.tile, polygon), polygon } });
		return true;
	}

	/** Erase the box or the polygon of the tile in the hand at a point of its picture (the last drawn, which is seen on top); false when there is none */
	remove_box_at(x, y) {
		if (this.tile === null) return false;
		const { collision_boxes: boxes, collision_polygons: polygons } = this.level.tiles[this.tile];
		const polygon = polygons.findLastIndex((p) => polygon_contains(p, x, y));
		if (polygon >= 0) {
			this._record({ polygons: { op: "remove", tile: this.tile, index: polygon, polygon: this.level.remove_tile_polygon(this.tile, polygon) } });
			return true;
		}
		const index = boxes.findLastIndex((box) => box_contains(box, x, y));
		if (index < 0) return false;
		this._record({ boxes: { op: "remove", tile: this.tile, index, box: this.level.remove_tile_box(this.tile, index) } });
		return true;
	}

	/************************** Checkpoints **************************/

	/** A point of the map, in pixels, on the grid of the gates, inside the map */
	snap_checkpoint_point(x, y) {
		const snap = (value, size) => Math.max(0, Math.min(size, Math.round(value / CHECKPOINT_SNAP) * CHECKPOINT_SNAP));
		return [snap(x, this.level.get_map_width()), snap(y, this.level.get_map_height())];
	}

	/** Add a gate at the end of the course; false when it has no length or the course is full */
	add_checkpoint(a, b) {
		const gate = { a: [...a], b: [...b] };
		const { checkpoints } = this.level;
		if (checkpoints.length >= MAX_CHECKPOINTS || checkpoint_error(gate, this.level.get_map_width(), this.level.get_map_height())) return false;
		const index = checkpoints.length;
		this.level.insert_checkpoint(index, gate);
		this._record({ checkpoints: { op: "add", index, gate } });
		return true;
	}

	/** Take a gate out of the course (the numbers of the next ones go down by one); false when there is none */
	remove_checkpoint(index) {
		if (!this.level.checkpoints[index]) return false;
		this._record({ checkpoints: { op: "remove", index, gate: this.level.remove_checkpoint(index) } });
		return true;
	}

	/** Move the ends of a gate; false when nothing changes or the gate would have no length */
	move_checkpoint(index, a, b) {
		const before = this.level.checkpoints[index];
		const after = { a: [...a], b: [...b] };
		if (!before || checkpoint_error(after, this.level.get_map_width(), this.level.get_map_height())) return false;
		if (before.a.join() === after.a.join() && before.b.join() === after.b.join()) return false;
		this.level.replace_checkpoint(index, after);
		this._record({ checkpoints: { op: "move", index, before: { a: [...before.a], b: [...before.b] }, after } });
		return true;
	}

	/** Give a gate another place in the course (the numbers of the others follow); false when nothing changes */
	reorder_checkpoint(from, to) {
		const { checkpoints } = this.level;
		if (!checkpoints[from] || to < 0 || to >= checkpoints.length || from === to) return false;
		this.level.insert_checkpoint(to, this.level.remove_checkpoint(from));
		this._record({ checkpoints: { op: "reorder", from, to } });
		return true;
	}

	/************************** Spawns **************************/

	/** A start place from a point of the map and the way: on the grid, inside the map, the way in whole steps of degrees */
	snap_spawn(x, y, degrees) {
		const snap = (value, size) => Math.max(0, Math.min(size, Math.round(value / SPAWN_SNAP) * SPAWN_SNAP));
		const angle = ((Math.round(degrees / SPAWN_ANGLE_SNAP) * SPAWN_ANGLE_SNAP) % 360 + 360) % 360;
		return { x: snap(x, this.level.get_map_width()), y: snap(y, this.level.get_map_height()), angle };
	}

	/** Add a start place; false when it is wrong or there are too many */
	add_spawn(spawn) {
		if (this.level.spawns.length >= MAX_SPAWNS || spawn_error(spawn, this.level.get_map_width(), this.level.get_map_height())) return false;
		const index = this.level.spawns.length;
		this.level.insert_spawn(index, spawn);
		this._record({ spawns: { op: "add", index, spawn: { ...spawn } } });
		return true;
	}

	remove_spawn(index) {
		if (!this.level.spawns[index]) return false;
		this._record({ spawns: { op: "remove", index, spawn: this.level.remove_spawn(index) } });
		return true;
	}

	/** Change a start place (where it is, or the way it looks); false when nothing changes */
	move_spawn(index, spawn) {
		const before = this.level.spawns[index];
		if (!before || spawn_error(spawn, this.level.get_map_width(), this.level.get_map_height())) return false;
		if (before.x === spawn.x && before.y === spawn.y && before.angle === spawn.angle) return false;
		this.level.replace_spawn(index, spawn);
		this._record({ spawns: { op: "move", index, before: { ...before }, after: { ...spawn } } });
		return true;
	}

	_record(entry) {
		this._undo.push(entry);
		this._redo = [];
		++this._revision[kind(entry)];
	}

	can_undo() { return this._undo.length > 0; }

	can_redo() { return this._redo.length > 0; }

	/** Takes back the last change: returns what it was ("cells", "tags" or "zones"), or false when there is none */
	undo() {
		const entry = this._undo.pop();
		if (!entry) return false;
		this._apply(entry, "before");
		this._redo.push(entry);
		--this._revision[kind(entry)];
		return kind(entry);
	}

	/** Does again what was undone: returns what it was ("cells", "tags" or "zones"), or false when there is none */
	redo() {
		const entry = this._redo.pop();
		if (!entry) return false;
		this._apply(entry, "after");
		this._undo.push(entry);
		++this._revision[kind(entry)];
		return kind(entry);
	}

	_apply(entry, side) {
		if (entry.cells) {
			for (const change of entry.cells) this.level.set_cell(change.col, change.row, change[side]);
		} else if (entry.checkpoints) {
			const { op, index, gate, before, after, from, to } = entry.checkpoints;
			if (op === "move") this.level.replace_checkpoint(index, side === "before" ? before : after);
			else if (op === "reorder") {
				const [source, target] = side === "before" ? [to, from] : [from, to];
				this.level.insert_checkpoint(target, this.level.remove_checkpoint(source));
			} else if ((op === "add") === (side === "before")) this.level.remove_checkpoint(index);
			else this.level.insert_checkpoint(index, gate);
		} else if (entry.spawns) {
			const { op, index, spawn, before, after } = entry.spawns;
			if (op === "move") this.level.replace_spawn(index, side === "before" ? before : after);
			else if ((op === "add") === (side === "before")) this.level.remove_spawn(index);
			else this.level.insert_spawn(index, spawn);
		} else if (entry.tags) {
			this.level.set_tags(entry.tags.index, entry.tags[side]);
		} else if (entry.polygons) {
			const { op, tile, index, polygon } = entry.polygons;
			if ((op === "add") === (side === "before")) this.level.remove_tile_polygon(tile, index);
			else this.level.insert_tile_polygon(tile, index, polygon);
		} else if (entry.boxes) {
			const { op, tile, index, box } = entry.boxes;
			if ((op === "add") === (side === "before")) this.level.remove_tile_box(tile, index);
			else this.level.insert_tile_box(tile, index, box);
		} else {
			// Taking back the adding of a zone removes it, taking back its erasing puts it back
			const { op, tile, index, zone } = entry.zones;
			if ((op === "add") === (side === "before")) this.level.remove_tile_zone(tile, index);
			else this.level.insert_tile_zone(tile, index, zone);
		}
	}

	/** True when the map is not the one which was saved last */
	get level_modified() { return this._revision.cells !== this._saved.cells || this._revision.checkpoints !== this._saved.checkpoints || this._revision.spawns !== this._saved.spawns; }

	/** True when the tags, the zones or the collision boxes of the tiles are not the ones which were saved last */
	get tileset_modified() { return ["tags", "zones", "boxes"].some((name) => this._revision[name] !== this._saved[name]); }

	get modified() { return this.level_modified || this.tileset_modified; }

	mark_saved() {
		this._saved.cells = this._revision.cells;
		this._saved.checkpoints = this._revision.checkpoints;
		this._saved.spawns = this._revision.spawns;
	}

	mark_tileset_saved() {
		this._saved.tags = this._revision.tags;
		this._saved.zones = this._revision.zones;
		this._saved.boxes = this._revision.boxes;
	}
}

/** A tag as the game knows it: letters, digits, - and _, in lower case; null when it is not one */
export function normalize_tag(text) {
	const tag = text.trim().toLowerCase();
	return /^[\w-]+$/.test(tag) ? tag : null;
}
