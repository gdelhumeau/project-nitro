// One-time migration: from the old files of the Java editor (a tile set `.ts`
// and levels `.lvl` which each carry a copy of their tiles) to
//
//   <out>/tilesets/<name>/tileset.json + tiles/*.png    the tiles, once
//   <out>/levels/<level>.json                           the map, which names its tile set
//
//   node web/tools/migrate_to_tileset.mjs default.ts resources default resources/levels/kazu.lvl resources/levels/kazu-keph.lvl
//
// The tiles of the .ts keep their numbers. A tile of a level whose picture is
// already in the tile set is the same tile; the others are added at the end.
// The collision boxes and the tags belong to the tile: a picture which has
// boxes in one level has them in every level.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { CL_VirtualFileSystem } from "../js/clanlib.js";
import { parse_xml } from "../test/helpers.js";

const VALID_ROTATIONS = [0, 90, 180, 270];

function attribute(element, name) {
	const value = element.getAttribute(name);
	if (value === null) throw new Error("Missing attribute " + name + " on " + element.tagName);
	return value;
}

function number(element, name) {
	const value = Number(attribute(element, name));
	if (!Number.isFinite(value)) throw new Error("Attribute " + name + " on " + element.tagName + " is not a number");
	return value;
}

const children = (element, tag_name) => element.children.filter((child) => child.tagName === tag_name);

/** The tags, the boxes and the lines of a <tile> element */
function read_tile(element, index) {
	if (parseInt(attribute(element, "id").split("_")[1], 10) !== index) throw new Error("Error with tile ID " + index);
	const tile = {};
	const tags = children(element, "tag").map((tag) => attribute(tag, "name"));
	if (tags.length) tile.tags = tags;
	const collision_boxes = [];
	const collision_lines = [];
	for (const collisions of children(element, "collisions")) {
		for (const collision of collisions.children) {
			if (collision.tagName === "collision-box") {
				collision_boxes.push({
					x: number(collision, "x"), y: number(collision, "y"),
					width: number(collision, "width"), height: number(collision, "height"),
					angle: number(collision, "angle")
				});
			} else if (collision.tagName === "collision-line") {
				collision_lines.push({
					x1: number(collision, "x1"), y1: number(collision, "y1"),
					x2: number(collision, "x2"), y2: number(collision, "y2")
				});
			} else {
				throw new Error("Tile " + index + ": unknown collision " + collision.tagName);
			}
		}
	}
	if (collision_boxes.length) tile.collision_boxes = collision_boxes;
	if (collision_lines.length) tile.collision_lines = collision_lines;
	return tile;
}

const same = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

export class TileSetBuilder {
	constructor(tile_width, tile_height) {
		this.tile_width = tile_width;
		this.tile_height = tile_height;
		this.tiles = [];
		this.pictures = []; // the bytes of the PNG of each tile
		this._by_hash = new Map();
	}

	/** The number of the tile with this picture. The tile is created when it's new. */
	add(picture, properties) {
		const hash = createHash("sha256").update(picture).digest("hex");
		let index = this._by_hash.get(hash);
		if (index === undefined) {
			index = this.tiles.length;
			this._by_hash.set(hash, index);
			this.pictures.push(picture);
			this.tiles.push({ image: "tiles/TID_" + String(index).padStart(3, "0") + ".png", ...properties });
			return index;
		}
		const tile = this.tiles[index];
		for (const key of ["collision_boxes", "collision_lines"]) {
			if (properties[key] && tile[key] && !same(properties[key], tile[key])) {
				throw new Error("The picture of tile " + index + " has two different sets of " + key);
			}
			if (properties[key] && !tile[key]) tile[key] = properties[key];
		}
		const tags = [...new Set([...(tile.tags ?? []), ...(properties.tags ?? [])])];
		if (tags.length) tile.tags = tags;
		return index;
	}

	toJSON() {
		return { version: 1, tile_width: this.tile_width, tile_height: this.tile_height, tiles: this.tiles };
	}
}

/** Adds the tiles of a .ts file, which keep their numbers */
export async function read_tileset_file(bytes) {
	const vfs = new CL_VirtualFileSystem(bytes);
	const root = parse_xml(await vfs.read_text("tileset.xml"));
	const [tiles] = children(root, "tiles");
	const builder = new TileSetBuilder(number(tiles, "width"), number(tiles, "height"));
	const elements = children(tiles, "tile");
	for (const [index, element] of elements.entries()) {
		const picture = await vfs.read_file(attribute(element, "image"));
		// Two tiles with the same picture stay two tiles: their numbers are used by the editor
		const properties = read_tile(element, index);
		const before = builder.tiles.length;
		const number_of_tile = builder.add(picture, properties);
		if (number_of_tile !== before) {
			builder.tiles.push({ image: "tiles/TID_" + String(index).padStart(3, "0") + ".png", ...properties });
			builder.pictures.push(picture);
		}
	}
	return builder;
}

/** Reads a .lvl file and adds its tiles to the tile set; returns the level */
export async function migrate_level(bytes, builder) {
	const vfs = new CL_VirtualFileSystem(bytes);
	const root = parse_xml(await vfs.read_text("level.xml"));
	const [tiles] = children(root, "tiles");
	const [map] = children(root, "map");
	if (!tiles) throw new Error("This level has no tiles of its own");
	if (number(tiles, "width") !== builder.tile_width || number(tiles, "height") !== builder.tile_height) {
		throw new Error("The tiles of the level don't have the size of the tile set");
	}
	const numbers = [];
	for (const [index, element] of children(tiles, "tile").entries()) {
		numbers.push(builder.add(await vfs.read_file(attribute(element, "image")), read_tile(element, index)));
	}

	const cols = number(map, "nbCols");
	const rows = number(map, "nbRows");
	const cells = Array.from({ length: cols * rows }, () => null);
	for (const element of map.children) {
		const [col, row] = attribute(element, "pos").split(",").map(Number);
		const tile = numbers[parseInt(attribute(element, "tile").split("_")[1], 10)];
		if (!(col >= 0 && col < cols && row >= 0 && row < rows) || tile === undefined) {
			throw new Error("Invalid map tile at " + element.getAttribute("pos"));
		}
		if (cells[col + cols * row]) throw new Error("Two tiles at " + element.getAttribute("pos"));
		let rotation = element.getAttribute("rotation") === null ? 0 : number(element, "rotation");
		// The Java editor wrote 260 when it meant 270
		if (rotation === 260) rotation = 270;
		if (!VALID_ROTATIONS.includes(rotation)) throw new Error("Rotation " + rotation + " at " + element.getAttribute("pos"));
		cells[col + cols * row] = [tile, rotation];
	}
	return {
		cols, rows,
		cells: Array.from({ length: rows }, (_, row) => cells.slice(row * cols, (row + 1) * cols))
	};
}

/** One tile per line, to read the diffs */
export function tileset_json(builder) {
	const { tiles, ...header } = builder.toJSON();
	return json_with_lines(header, "tiles", tiles);
}

/** One row of the map per line; null is an empty cell */
export function level_json(tileset_name, level) {
	const { cells, ...rest } = level;
	return json_with_lines({ version: 1, tileset: tileset_name, ...rest }, "cells", cells);
}

function json_with_lines(header, list_name, list) {
	const lines = ["{"];
	for (const [key, value] of Object.entries(header)) lines.push("\t" + JSON.stringify(key) + ": " + JSON.stringify(value) + ",");
	lines.push("\t" + JSON.stringify(list_name) + ": [", list.map((item) => "\t\t" + JSON.stringify(item)).join(",\n"), "\t]", "}", "");
	return lines.join("\n");
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
	const [ts_file, out, name, ...lvl_files] = process.argv.slice(2);
	if (!ts_file || !out || !name) {
		console.error("Usage: node migrate_to_tileset.mjs tileset.ts output_folder tileset_name level.lvl...");
		process.exit(1);
	}
	const builder = await read_tileset_file(readFileSync(ts_file));
	const levels = [];
	for (const file of lvl_files) {
		levels.push([basename(file, ".lvl"), await migrate_level(readFileSync(file), builder)]);
	}
	const folder = join(out, "tilesets", name);
	for (const [index, tile] of builder.tiles.entries()) {
		const target = join(folder, tile.image);
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, builder.pictures[index]);
	}
	writeFileSync(join(folder, "tileset.json"), tileset_json(builder));
	mkdirSync(join(out, "levels"), { recursive: true });
	for (const [level_name, level] of levels) {
		writeFileSync(join(out, "levels", level_name + ".json"), level_json(name, level));
	}
	console.log(folder + ": " + builder.tiles.length + " tiles; " + levels.map(([n]) => n).join(", "));
}
