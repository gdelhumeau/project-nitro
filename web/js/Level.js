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

import { CL_VirtualFileSystem, CL_Sprite, child_elements, parse_xml, image_from_bytes } from "./clanlib.js";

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
	const tile = { image_file: element.getAttribute("image"), collision_boxes: [] };
	for (const collisions of child_elements(element, "collisions")) {
		for (const collision of child_elements(collisions)) {
			if (collision.tagName === "collision-box") {
				// The angle of a box is ignored, as in the C++ game
				tile.collision_boxes.push({
					x: integer(collision, "x"),
					y: integer(collision, "y"),
					width: integer(collision, "width"),
					height: integer(collision, "height")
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
