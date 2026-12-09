// Removes the tiles which are only another tile turned by a quarter turn (or
// the same picture twice), now that a cell of a level has a rotation.
//
//   node web/tools/dedupe_tiles.mjs          (shows what would be done)
//   node web/tools/dedupe_tiles.mjs --apply  (does it)
//
// For each tile T which is the tile O turned by r degrees:
//  * every cell [T, rot] of the levels becomes [O, rot + r], which shows the same thing;
//  * T goes, with its picture, and what it had which O had not (tags, zones, collision
//    boxes and polygons) goes to O, turned back by r;
//  * if both have zones or collision shapes, and they do not say the same thing, T is
//    kept and said.
// The tiles keep their ids, so the other cells are not touched.

import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { decode_png } from "./png.mjs";
import { level_text, tileset_text } from "./json_format.mjs";
import { box_corners } from "../js/Boxes.js";

const key = (pixels) => Buffer.from(pixels).toString("base64");

/** A picture (RGBA, size x size) turned by a quarter turn clockwise on the screen */
export function turn_picture(pixels, size) {
	const turned = new Uint8Array(pixels.length);
	for (let y = 0; y < size; ++y) {
		for (let x = 0; x < size; ++x) turned.set(pixels.subarray((y * size + x) * 4, (y * size + x) * 4 + 4), (x * size + (size - 1 - y)) * 4);
	}
	return turned;
}

/** A point of the picture of a tile, turned by `degrees` (a multiple of 90, clockwise) around the middle */
function turn_point([x, y], degrees, size) {
	let point = [x, y];
	for (let i = 0; i < ((degrees % 360) + 360) % 360 / 90; ++i) point = [size - point[1], point[0]];
	return point;
}

/** The shapes of a tile (collision boxes, polygons, zones), turned by `degrees` */
export function turn_shapes(tile, degrees, size) {
	const result = {};
	if (tile.collision_boxes?.length) {
		result.collision_boxes = tile.collision_boxes.map((box) => {
			const [x, y] = turn_point([box.x, box.y], degrees, size);
			let angle = (((box.angle ?? 0) + degrees) % 180 + 180) % 180;
			if (angle > 90) angle -= 180;
			return { ...box, x, y, angle };
		});
	}
	if (tile.collision_polygons?.length) {
		result.collision_polygons = tile.collision_polygons.map(({ points }) => ({ points: points.map((p) => turn_point(p, degrees, size)) }));
	}
	if (tile.zones?.length) {
		result.zones = tile.zones.map(({ type, x, y, width, height }) => {
			const [a, b] = [turn_point([x, y], degrees, size), turn_point([x + width, y + height], degrees, size)];
			return { type, x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(b[0] - a[0]), height: Math.abs(b[1] - a[1]) };
		});
	}
	return result;
}

const round = (value) => Math.round(value * 2) / 2;
/** A way to tell whether two lists of shapes say the same thing, whatever their order and the way boxes are written */
function canon(shapes) {
	return JSON.stringify({
		collision_boxes: (shapes.collision_boxes ?? []).map((box) => box_corners(box).map(([x, y]) => [round(x), round(y)]).sort().join(";")).sort(),
		collision_polygons: (shapes.collision_polygons ?? []).map(({ points }) => points.map(([x, y]) => [round(x), round(y)]).sort().join(";")).sort(),
		zones: (shapes.zones ?? []).map(({ type, x, y, width, height }) => [type, round(x), round(y), round(width), round(height)].join()).sort()
	});
}

const SHAPES = ["collision_boxes", "collision_polygons", "zones"];
const has_shapes = (tile) => SHAPES.some((name) => tile[name]?.length);

/**
* tileset: a tile set (version 2); pictures: Map id -> RGBA pixels; levels: the
* levels which use it. Returns { tileset, levels, removed: [{ id, same_as, degrees }],
* kept: [{ id, same_as, degrees, why }] }; nothing given is changed.
*/
export function dedupe_tiles(tileset, pictures, levels) {
	const size = tileset.tile_width;
	if (size !== tileset.tile_height) throw new Error("Only square tiles can be turned");
	const result = structuredClone(tileset);
	const owner = new Map(); // a picture -> [tile, degrees it has to be turned by to give that picture]
	const replace = new Map(); // id of a removed tile -> [id, degrees]
	const removed = [];
	const kept = [];
	const tiles = [];
	for (const tile of result.tiles) {
		const picture = pictures.get(tile.id);
		const found = owner.get(key(picture));
		if (found) {
			const [original, degrees] = found;
			// The shapes of the copy, turned back, are what the original should have
			const back = turn_shapes(tile, -degrees, size);
			const turned_original = turn_shapes(original, degrees, size);
			const [mine, theirs] = [has_shapes(tile), has_shapes(original)];
			if (mine && theirs && canon(turned_original) !== canon(tile)) {
				kept.push({ id: tile.id, same_as: original.id, degrees, why: "its zones or collision shapes are not the ones of " + original.id });
			} else {
				if (mine && !theirs) for (const name of SHAPES) if (back[name]) original[name] = back[name];
				if (tile.tags?.length) original.tags = [...new Set([...(original.tags ?? []), ...tile.tags])];
				replace.set(tile.id, [original.id, degrees]);
				removed.push({ id: tile.id, same_as: original.id, degrees });
				continue;
			}
		}
		tiles.push(tile);
		let turned = picture;
		for (let degrees = 0; degrees < 360; degrees += 90) {
			if (!owner.has(key(turned))) owner.set(key(turned), [tile, degrees]);
			turned = turn_picture(turned, size);
		}
	}
	result.tiles = tiles;
	const new_levels = levels.map((level) => ({
		...level,
		cells: level.cells.map((row) => row.map((cell) => {
			if (!cell || !replace.has(cell[0])) return cell;
			const [id, degrees] = replace.get(cell[0]);
			return [id, (cell[1] + degrees) % 360];
		}))
	}));
	return { tileset: result, levels: new_levels, removed, kept };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const resources = new URL("../../resources/", import.meta.url);
	const folder = new URL("tilesets/default/", resources);
	const read = (url) => JSON.parse(readFileSync(url, "utf8"));
	const tileset = read(new URL("tileset.json", folder));
	const pictures = new Map(tileset.tiles.map((tile) => [tile.id, decode_png(readFileSync(new URL(tile.image, folder))).pixels]));
	const level_files = readdirSync(new URL("levels/", resources)).filter((f) => f.endsWith(".json"));
	const levels = level_files.map((file) => read(new URL("levels/" + file, resources)));
	if (levels.some((level) => level.tileset !== "default")) throw new Error("A level uses another tile set");
	const result = dedupe_tiles(tileset, pictures, levels);
	console.log(tileset.tiles.length + " tiles, " + result.removed.length + " which are another tile turned:");
	for (const { id, same_as, degrees } of result.removed) console.log("  " + id + " = " + same_as + " turned by " + degrees);
	for (const { id, same_as, degrees, why } of result.kept) console.log("  KEPT " + id + " = " + same_as + " turned by " + degrees + ": " + why);
	if (process.argv.includes("--apply")) {
		writeFileSync(new URL("tileset.json", folder), tileset_text(result.tileset));
		level_files.forEach((file, i) => writeFileSync(new URL("levels/" + file, resources), level_text(result.levels[i])));
		for (const { id } of result.removed) {
			const image = tileset.tiles.find((tile) => tile.id === id).image;
			if (existsSync(new URL(image, folder))) rmSync(new URL(image, folder));
		}
		console.log("Done: " + result.tileset.tiles.length + " tiles left.");
	} else {
		console.log("Nothing was changed: add --apply to do it.");
	}
}
