// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Level.js
//  Description : Level : reading of the .lvl files and display
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { map_point, tile_point, zone_at, zone_error } from "./Zones.js";
import { checkpoints_error } from "./Checkpoints.js";
import { spawns_error } from "./Spawns.js";
import { dogs_error } from "./Dogs.js";
import { crates_error } from "./Crates.js";
import { CL_VirtualFileSystem, CL_Sprite, child_elements, parse_xml, image_from_bytes, load_image } from "./clanlib.js";

function integer(element, name, default_value) {
	const value = parseInt(element.getAttribute(name), 10);
	if (!Number.isNaN(value)) return value;
	if (default_value !== undefined) return default_value;
	throw new Error("Missing attribute " + name + " on " + element.tagName);
}

/** "TID_012" gives 12 */
function tile_number(id) {
	return parseInt(id.slice(id.indexOf("_") + 1), 10);
}

function read_tile(element, index, warnings) {
	if (tile_number(element.getAttribute("id")) !== index) throw new Error("Error with tile ID " + index);
	const tile = { image_file: element.getAttribute("image"), collision_boxes: [], collision_polygons: [], zones: [] };
	for (const collisions of child_elements(element, "collisions")) {
		for (const collision of child_elements(collisions)) {
			if (collision.tagName === "collision-box") {
				// The angle of a box is ignored, as in the C++ game: the JSON files keep it
				tile.collision_boxes.push({
					x: integer(collision, "x"),
					y: integer(collision, "y"),
					width: integer(collision, "width"),
					height: integer(collision, "height"),
					angle: 0
				});
			} else {
				warnings.push("Tile " + index + ": " + collision.tagName + " is not supported");
			}
		}
	}
	return tile;
}

export class Level {

	constructor() {
		this.tiles_width = 0;
		this.tiles_height = 0;
		this.nb_cols = 0;
		this.nb_rows = 0;
		this.tiles = [];
		this.warnings = [];
		/** The gates of the course, in order: [{ a: [x, y], b: [x, y] }], pixels of the map (see Checkpoints.js) */
		this.checkpoints = [];
		/** Where the cars start: [{ x, y, angle }] (see Spawns.js) */
		this.spawns = [];
		/** The dogs which cross the road: [{ a: [x, y], b: [x, y] }] in pixels of the map */
		this.dogs = [];
		/** The cows, the same way: [{ a, b }]: slow, big, they stay long on the road */
		this.cows = [];
		/** The crates with a weapon in them: [{ x, y }] in pixels of the map */
		this.crates = [];
		this._map = [];
	}

	/** Read the root element of level.xml */
	load_xml(root) {
		const [tiles] = child_elements(root, "tiles");
		if (!tiles) throw new Error("This level has no tiles of its own: only levels with embedded tiles can be read");
		this.tiles_width = integer(tiles, "width");
		this.tiles_height = integer(tiles, "height");
		this.tiles = child_elements(tiles, "tile").map((element, i) => read_tile(element, i, this.warnings));

		const [map] = child_elements(root, "map");
		this.nb_cols = integer(map, "nbCols");
		this.nb_rows = integer(map, "nbRows");
		this._map = Array.from({ length: this.nb_cols * this.nb_rows }, () => []);
		for (const element of child_elements(map, "mapTile")) {
			const tile = this.tiles[tile_number(element.getAttribute("tile"))];
			const [col, row] = element.getAttribute("pos").split(",").map(Number);
			if (!tile || !(col >= 0 && col < this.nb_cols && row >= 0 && row < this.nb_rows)) {
				throw new Error("Invalid map tile at " + element.getAttribute("pos"));
			}
			let rotation = integer(element, "rotation", 0);
			// The Java editor wrote 260 when it meant 270
			if (rotation === 260) rotation = 270;
			this.get_map_tile(col, row).push({ tile, rotation });
		}
	}

	/** Read a level.json and the tileset.json it names (see "Levels" in web/README.md) */
	load_json(data, tileset) {
		if (data.version !== 2 || tileset.version !== 2) throw new Error("Unknown level version: " + data.version + "/" + tileset.version);
		this.tiles_width = tileset.tile_width;
		this.tiles_height = tileset.tile_height;
		this.nb_cols = data.cols;
		this.nb_rows = data.rows;
		this.tileset_name = data.tileset;
		// What is written in tileset.json, kept whole (angles of the boxes, lines...) to be written back
		this._tileset = structuredClone(tileset);
		this.tiles = tileset.tiles.map((tile, index) => {
			for (const line of tile.collision_lines ?? []) this.warnings.push("Tile " + index + ": collision-line is not supported");
			if (typeof tile.id !== "string" || !/^[\w-]+$/.test(tile.id)) throw new Error("Tile " + index + ": it has no valid id");
			return {
				// What the files call the tile: it never changes, whatever the place of the tile in the list
				id: tile.id,
				image_file: tile.image,
				tags: tile.tags ?? [],
				collision_boxes: (tile.collision_boxes ?? []).map(({ x, y, width, height, angle }) => ({ x, y, width, height, angle: angle ?? 0 })),
				// Convex polygons of walls: { points: [[x, y], ...] } in pixels of the picture
				collision_polygons: (tile.collision_polygons ?? []).map(({ points }) => ({ points: points.map(([x, y]) => [x, y]) })),
				// Where the tile is water, oil or mud: rectangles of its picture, in pixels
				zones: (tile.zones ?? []).map((zone) => {
					const error = zone_error(zone, tileset.tile_width, tileset.tile_height);
					if (error) throw new Error("Tile " + index + ": zone: " + error);
					return { ...zone };
				})
			};
		});
		if (new Set(this.tiles.map(({ id }) => id)).size !== this.tiles.length) throw new Error("Two tiles have the same id");
		const gates_error = checkpoints_error(data.checkpoints ?? [], data.cols * tileset.tile_width, data.rows * tileset.tile_height);
		if (gates_error) throw new Error("Checkpoints: " + gates_error);
		this.checkpoints = (data.checkpoints ?? []).map(({ a, b }) => ({ a: [...a], b: [...b] }));
		const places_error = spawns_error(data.spawns ?? [], data.cols * tileset.tile_width, data.rows * tileset.tile_height);
		if (places_error) throw new Error("Spawns: " + places_error);
		this.spawns = (data.spawns ?? []).map((spawn) => ({ ...spawn }));
		const walkers_error = dogs_error(data.dogs ?? [], data.cols * tileset.tile_width, data.rows * tileset.tile_height);
		if (walkers_error) throw new Error("Dogs: " + walkers_error);
		this.dogs = (data.dogs ?? []).map(({ a, b }) => ({ a: [...a], b: [...b] }));
		const herd_error = dogs_error(data.cows ?? [], data.cols * tileset.tile_width, data.rows * tileset.tile_height, "cow");
		if (herd_error) throw new Error("Cows: " + herd_error);
		this.cows = (data.cows ?? []).map(({ a, b }) => ({ a: [...a], b: [...b] }));
		const boxes_error = crates_error(data.crates ?? [], data.cols * tileset.tile_width, data.rows * tileset.tile_height);
		if (boxes_error) throw new Error("Crates: " + boxes_error);
		this.crates = (data.crates ?? []).map((crate) => ({ ...crate }));
		if (data.zones !== undefined) throw new Error("The zones belong to the tiles now, not to the level");
		if (data.cells.length !== this.nb_rows || data.cells.some((row) => row.length !== this.nb_cols)) {
			throw new Error("The map is not " + this.nb_cols + " x " + this.nb_rows);
		}
		this._map = Array.from({ length: this.nb_cols * this.nb_rows }, () => []);
		data.cells.forEach((row, row_index) => row.forEach((cell, col) => {
			if (cell === null) return;
			const [tile_id, rotation] = cell;
			const tile_index = this.tiles.findIndex(({ id }) => id === tile_id);
			if (tile_index < 0) throw new Error("Invalid map tile " + JSON.stringify(tile_id) + " at " + col + "," + row_index);
			this.get_map_tile(col, row_index).push({ tile: this.tiles[tile_index], rotation });
		}));
	}

	/** Put a gate at a place of the list (the others after it move up by one) */
	insert_checkpoint(index, gate) {
		this.checkpoints.splice(index, 0, { a: [...gate.a], b: [...gate.b] });
	}

	/** Take a gate out of the list and give it back */
	remove_checkpoint(index) {
		return this.checkpoints.splice(index, 1)[0];
	}

	/** Put another gate in place of one; gives back the one which was there */
	replace_checkpoint(index, gate) {
		const before = this.checkpoints[index];
		this.checkpoints[index] = { a: [...gate.a], b: [...gate.b] };
		return before;
	}

	/** Put a start place at a place of the list */
	insert_spawn(index, spawn) {
		this.spawns.splice(index, 0, { ...spawn });
	}

	remove_spawn(index) {
		return this.spawns.splice(index, 1)[0];
	}

	/** Put another start place instead of one; gives back the one which was there */
	replace_spawn(index, spawn) {
		const before = this.spawns[index];
		this.spawns[index] = { ...spawn };
		return before;
	}

	/** What is in a cell : [place of the tile in the list, rotation], or null when it is empty (the files say the id of the tile, not its place) */
	get_cell(col, row) {
		const [top] = this.get_map_tile(col, row);
		return top ? [this.tiles.indexOf(top.tile), top.rotation] : null;
	}

	/** Put a tile in a cell, replacing what was there; null empties the cell */
	set_cell(col, row, cell) {
		if (!(col >= 0 && col < this.nb_cols && row >= 0 && row < this.nb_rows)) throw new Error("No cell at " + col + "," + row);
		if (cell !== null && !this.tiles[cell[0]]) throw new Error("No tile " + cell[0]);
		this._map[col + this.nb_cols * row] = cell === null ? [] : [{ tile: this.tiles[cell[0]], rotation: cell[1] }];
	}

	/**
	* The zone at a point of the map in pixels (x to the right, y down), or null:
	* the zone of the tile there, turned as the tile is.
	*/
	zone_at(x, y) { return this.zone_hit_at(x, y)?.zone ?? null; }

	/** Like zone_at, with the middle of the zone on the map (pixels): { zone, x, y }, or null */
	zone_hit_at(x, y) {
		const col = Math.floor(x / this.tiles_width);
		const row = Math.floor(y / this.tiles_height);
		if (!(col >= 0 && col < this.nb_cols && row >= 0 && row < this.nb_rows)) return null;
		const [top] = this.get_map_tile(col, row);
		if (!top?.tile.zones.length) return null;
		const [tx, ty] = tile_point(x, y, col, row, top.rotation, this.tiles_width, this.tiles_height);
		const zone = zone_at(top.tile.zones, tx, ty);
		if (!zone) return null;
		const [mx, my] = map_point([zone.x + zone.width / 2, zone.y + zone.height / 2], col, row, top.rotation, this.tiles_width, this.tiles_height);
		return { zone, x: mx, y: my };
	}

	/** Add a zone to a tile, over the others of the tile; returns its number in the tile */
	add_tile_zone(index, zone) {
		const error = zone_error(zone, this.tiles_width, this.tiles_height);
		if (error) throw new Error("Zone: " + error);
		const zones = this._zones_of(index);
		zones.push({ ...zone });
		this._write_zones(index);
		return zones.length - 1;
	}

	/** Put back a zone of a tile which was removed, at its place among the others */
	insert_tile_zone(index, number, zone) {
		this._zones_of(index).splice(number, 0, { ...zone });
		this._write_zones(index);
	}

	remove_tile_zone(index, number) {
		const [zone] = this._zones_of(index).splice(number, 1);
		this._write_zones(index);
		return zone;
	}

	_zones_of(index) {
		if (!this.tiles[index]) throw new Error("No tile " + index);
		return this.tiles[index].zones;
	}

	/** What is written in tileset.json follows: no zone, no key */
	_write_zones(index) {
		const zones = this.tiles[index].zones;
		if (zones.length) this._tileset.tiles[index].zones = zones.map((zone) => ({ ...zone }));
		else delete this._tileset.tiles[index].zones;
	}

	/** Add a collision box to a tile; returns its number in the tile */
	add_tile_box(index, box) {
		const boxes = this._boxes_of(index);
		boxes.push({ ...box });
		this._write_boxes(index);
		return boxes.length - 1;
	}

	/** Put back a box of a tile which was removed, at its place among the others */
	insert_tile_box(index, number, box) {
		this._boxes_of(index).splice(number, 0, { ...box });
		this._write_boxes(index);
	}

	remove_tile_box(index, number) {
		const [box] = this._boxes_of(index).splice(number, 1);
		this._write_boxes(index);
		return box;
	}

	_boxes_of(index) {
		if (!this.tiles[index]) throw new Error("No tile " + index);
		return this.tiles[index].collision_boxes;
	}

	/** What is written in tileset.json follows: no box, no key */
	_write_boxes(index) {
		const boxes = this.tiles[index].collision_boxes;
		if (boxes.length) this._tileset.tiles[index].collision_boxes = boxes.map((box) => ({ ...box }));
		else delete this._tileset.tiles[index].collision_boxes;
	}

	/** Add a polygon of walls to a tile ({ points }); returns its number in the tile */
	add_tile_polygon(index, polygon) {
		const polygons = this._polygons_of(index);
		polygons.push({ points: polygon.points.map(([x, y]) => [x, y]) });
		this._write_polygons(index);
		return polygons.length - 1;
	}

	insert_tile_polygon(index, number, polygon) {
		this._polygons_of(index).splice(number, 0, { points: polygon.points.map(([x, y]) => [x, y]) });
		this._write_polygons(index);
	}

	remove_tile_polygon(index, number) {
		const [polygon] = this._polygons_of(index).splice(number, 1);
		this._write_polygons(index);
		return polygon;
	}

	_polygons_of(index) {
		if (!this.tiles[index]) throw new Error("No tile " + index);
		return this.tiles[index].collision_polygons;
	}

	_write_polygons(index) {
		const polygons = this.tiles[index].collision_polygons;
		if (polygons.length) this._tileset.tiles[index].collision_polygons = polygons.map(({ points }) => ({ points: points.map(([x, y]) => [x, y]) }));
		else delete this._tileset.tiles[index].collision_polygons;
	}

	/** Give a tile its tags (free words, which the game reads to give an effect to the tile) */
	set_tags(index, tags) {
		if (!this.tiles[index]) throw new Error("No tile " + index);
		this.tiles[index].tags = [...tags];
		if (tags.length) this._tileset.tiles[index].tags = [...tags];
		else delete this._tileset.tiles[index].tags;
	}

	/** The content of a tileset.json, with the tags as they are now */
	to_tileset_json() {
		if (!this._tileset) throw new Error("This level was not read from a tile set");
		return structuredClone(this._tileset);
	}

	/** The content of a level.json, with the map as it is now */
	to_json() {
		const cells = Array.from({ length: this.nb_rows }, (_, row) =>
			Array.from({ length: this.nb_cols }, (_, col) => {
				const [top] = this.get_map_tile(col, row);
				return top ? [top.tile.id, top.rotation] : null;
			}));
		const json = { version: 2, tileset: this.tileset_name, cols: this.nb_cols, rows: this.nb_rows };
		const checkpoints = this.checkpoints.map(({ a, b }) => ({ a: [...a], b: [...b] }));
		const spawns = this.spawns.map((spawn) => ({ ...spawn }));
		const dogs = this.dogs.map(({ a, b }) => ({ a: [...a], b: [...b] }));
		const cows = this.cows.map(({ a, b }) => ({ a: [...a], b: [...b] }));
		const crates = this.crates.map((crate) => ({ ...crate }));
		return { ...json, ...(checkpoints.length ? { checkpoints } : {}), ...(spawns.length ? { spawns } : {}), ...(dogs.length ? { dogs } : {}), ...(cows.length ? { cows } : {}), ...(crates.length ? { crates } : {}), cells };
	}

	/** Load a level (levels/<name>.json) with its tile set (tilesets/<name>/tileset.json) and the pictures */
	async load_level_json(levels_url, name) {
		const get_json = async (url) => {
			const response = await fetch(url);
			if (!response.ok) throw new Error("Can't load " + url);
			return response.json();
		};
		const data = await get_json(levels_url + "/" + name + ".json");
		if (!/^[\w-]+$/.test(data.tileset)) throw new Error("Invalid tile set name");
		const tileset_url = levels_url + "/../tilesets/" + data.tileset;
		this.load_json(data, await get_json(tileset_url + "/tileset.json"));
		await Promise.all(this.tiles.map(async (tile) => {
			tile.sprite = new CL_Sprite(await load_image(tileset_url + "/" + tile.image_file));
		}));
		for (const warning of this.warnings) console.warn(warning);
	}

	/** Load a .lvl file : level.xml and the pictures of its tiles */
	async load_level_file(url, xml_parser = parse_xml) {
		const vfs = await CL_VirtualFileSystem.from_url(url);
		this.load_xml(xml_parser(await vfs.read_text("level.xml")));
		await Promise.all(this.tiles.map(async (tile) => {
			tile.sprite = new CL_Sprite(await image_from_bytes(await vfs.read_file(tile.image_file)));
		}));
		for (const warning of this.warnings) console.warn(warning);
	}

	/** The tiles stacked in a cell, the lowest first */
	get_map_tile(col, row) { return this._map[col + this.nb_cols * row]; }

	get_map_width() { return this.nb_cols * this.tiles_width; }

	get_map_height() { return this.nb_rows * this.tiles_height; }

	draw(gc, screen_width, screen_height, scroll_x, scroll_y) {
		const begin_col = Math.trunc(scroll_x / this.tiles_width);
		const begin_row = Math.trunc(scroll_y / this.tiles_height);
		const pixel_x = Math.trunc(scroll_x) % this.tiles_width;
		const pixel_y = Math.trunc(scroll_y) % this.tiles_height;
		const end_col = Math.min(Math.trunc(screen_width / this.tiles_width) + begin_col + 2, this.nb_cols);
		const end_row = Math.min(Math.trunc(screen_height / this.tiles_height) + begin_row + 2, this.nb_rows);
		for (let col = Math.max(begin_col, 0); col < end_col; ++col) {
			for (let row = Math.max(begin_row, 0); row < end_row; ++row) {
				const x = (col - begin_col) * this.tiles_width - pixel_x;
				const y = (row - begin_row) * this.tiles_height - pixel_y;
				for (const { tile, rotation } of this.get_map_tile(col, row)) {
					tile.sprite.set_angle(rotation * Math.PI / 180);
					tile.sprite.draw(gc, x, y);
				}
			}
		}
	}
}
