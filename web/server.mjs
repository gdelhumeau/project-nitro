// The local server of the game and of its editor: it serves the repository,
// and it lets the editor save a level or a tile set in resources/.
//
//   node web/server.mjs          then open http://localhost:8080/web/
//
// Saving is the only thing which writes, and only here:
//   PUT /save/levels/<name>.json
//   PUT /save/tilesets/<name>/tileset.json
// The body is checked before anything is written (see check_level and
// check_tileset). Git is the undo button: nothing is backed up here.

import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { readFile, rename, stat, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { level_text, tileset_text } from "./tools/json_format.mjs";
import { checkpoints_error } from "./js/Checkpoints.js";
import { spawns_error } from "./js/Spawns.js";
import { dogs_error } from "./js/Dogs.js";
import { crates_error } from "./js/Crates.js";
import { zone_error } from "./js/Zones.js";

const TYPES = {
	".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg",
	".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".lvl": "application/zip", ".cres": "application/zip"
};
const MAX_BODY = 8 * 1024 * 1024;
const NAME = /^[\w-]+$/;
const ROTATIONS = [0, 90, 180, 270];

class Refused extends Error {
	constructor(message, status = 400) {
		super(message);
		this.status = status;
	}
}

const is_integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const is_number = (value) => typeof value === "number" && Number.isFinite(value);

function only_keys(object, keys, what) {
	if (typeof object !== "object" || object === null || Array.isArray(object)) throw new Refused(what + " must be an object");
	for (const key of Object.keys(object)) if (!keys.includes(key)) throw new Refused(what + ": unknown field " + key);
}

/** The tile set of a level must exist, to check the tile numbers of its map */
function read_tileset(root, name) {
	const file = join(root, "resources", "tilesets", name, "tileset.json");
	if (!existsSync(file)) throw new Refused("Unknown tile set " + name);
	return JSON.parse(readFileSync(file, "utf8"));
}

export function check_level(root, data) {
	only_keys(data, ["version", "tileset", "cols", "rows", "checkpoints", "spawns", "dogs", "cows", "crates", "cells"], "level");
	if (data.version !== 2) throw new Refused("Unknown version");
	if (typeof data.tileset !== "string" || !NAME.test(data.tileset)) throw new Refused("Invalid tile set name");
	if (!is_integer(data.cols, 1, 2000) || !is_integer(data.rows, 1, 2000)) throw new Refused("Invalid size of map");
	const tileset = read_tileset(root, data.tileset);
	const ids = new Set(tileset.tiles.map(({ id }) => id));
	if (!Array.isArray(data.cells) || data.cells.length !== data.rows) throw new Refused("The map doesn't have " + data.rows + " rows");
	for (const [row, cells] of data.cells.entries()) {
		if (!Array.isArray(cells) || cells.length !== data.cols) throw new Refused("Row " + row + " doesn't have " + data.cols + " cells");
		for (const [col, cell] of cells.entries()) {
			if (cell === null) continue;
			if (!Array.isArray(cell) || cell.length !== 2 || !ids.has(cell[0]) || !ROTATIONS.includes(cell[1])) {
				throw new Refused("Invalid cell at " + col + "," + row);
			}
		}
	}
	if (data.checkpoints !== undefined) {
		const tile = tileset;
		const error = checkpoints_error(data.checkpoints, data.cols * tile.tile_width, data.rows * tile.tile_height);
		if (error) throw new Refused(error);
	}
	if (data.spawns !== undefined) {
		const error = spawns_error(data.spawns, data.cols * tileset.tile_width, data.rows * tileset.tile_height);
		if (error) throw new Refused(error);
	}
	if (data.dogs !== undefined) {
		const error = dogs_error(data.dogs, data.cols * tileset.tile_width, data.rows * tileset.tile_height);
		if (error) throw new Refused(error);
	}
	if (data.cows !== undefined) {
		const error = dogs_error(data.cows, data.cols * tileset.tile_width, data.rows * tileset.tile_height, "cow");
		if (error) throw new Refused(error);
	}
	if (data.crates !== undefined) {
		const error = crates_error(data.crates, data.cols * tileset.tile_width, data.rows * tileset.tile_height);
		if (error) throw new Refused(error);
	}
	return level_text(data);
}

export function check_tileset(root, name, data) {
	only_keys(data, ["version", "tile_width", "tile_height", "tiles"], "tile set");
	if (data.version !== 2) throw new Refused("Unknown version");
	if (!is_integer(data.tile_width, 1, 1000) || !is_integer(data.tile_height, 1, 1000)) throw new Refused("Invalid size of tiles");
	if (!Array.isArray(data.tiles) || data.tiles.length > 10000) throw new Refused("Invalid tiles");
	for (const [index, tile] of data.tiles.entries()) {
		const what = "tile " + index;
		only_keys(tile, ["id", "image", "tags", "collision_boxes", "collision_lines", "collision_polygons", "zones"], what);
		if (typeof tile.id !== "string" || !NAME.test(tile.id) || data.tiles.findIndex(({ id }) => id === tile.id) !== index) {
			throw new Refused(what + ": the id is missing, wrong or used twice");
		}
		if (typeof tile.image !== "string" || !/^tiles\/TID_\d{3,}\.png$/.test(tile.image)
			|| !existsSync(join(root, "resources", "tilesets", name, tile.image))) {
			throw new Refused(what + ": unknown picture");
		}
		if (tile.tags !== undefined && (!Array.isArray(tile.tags) || !tile.tags.every((t) => typeof t === "string" && NAME.test(t)))) {
			throw new Refused(what + ": invalid tags");
		}
		for (const box of tile.collision_boxes ?? []) {
			only_keys(box, ["x", "y", "width", "height", "angle"], what + " box");
			if (!["x", "y", "width", "height", "angle"].every((k) => is_number(box[k])) || box.width <= 0 || box.height <= 0) throw new Refused(what + ": invalid box");
		}
		if (tile.zones !== undefined && (!Array.isArray(tile.zones) || tile.zones.length > 100)) throw new Refused(what + ": invalid zones");
		for (const [i, zone] of (tile.zones ?? []).entries()) {
			const error = zone_error(zone, data.tile_width, data.tile_height);
			if (error) throw new Refused(what + ": zone " + i + ": " + error);
		}
		if (tile.collision_polygons !== undefined && (!Array.isArray(tile.collision_polygons) || tile.collision_polygons.length > 100)) throw new Refused(what + ": invalid polygons");
		for (const polygon of tile.collision_polygons ?? []) {
			only_keys(polygon, ["points"], what + " polygon");
			const ok = Array.isArray(polygon.points) && polygon.points.length >= 3 && polygon.points.length <= 12
				&& polygon.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(is_number));
			if (!ok) throw new Refused(what + ": invalid polygon");
		}
		for (const line of tile.collision_lines ?? []) {
			only_keys(line, ["x1", "y1", "x2", "y2"], what + " line");
			if (!["x1", "y1", "x2", "y2"].every((k) => is_number(line[k]))) throw new Refused(what + ": invalid line");
		}
	}
	return tileset_text(data);
}

async function read_body(request) {
	const chunks = [];
	let size = 0;
	for await (const chunk of request) {
		size += chunk.length;
		if (size > MAX_BODY) throw new Refused("Too big", 413);
		chunks.push(chunk);
	}
	try {
		return JSON.parse(Buffer.concat(chunks).toString("utf8"));
	} catch {
		throw new Refused("Not JSON");
	}
}

/** A page of another site must not be able to write here: only our own pages, with our header */
function check_origin(request, host_names) {
	const host = request.headers.host ?? "";
	if (!host_names.some((name) => host === name || host.startsWith(name + ":"))) throw new Refused("Wrong host", 403);
	const origin = request.headers.origin;
	if (origin !== undefined) {
		let origin_host = null;
		try {
			origin_host = new URL(origin).host;
		} catch { /* "null" for instance: refused below */ }
		if (origin_host !== host) throw new Refused("Wrong origin", 403);
	}
	if (request.headers["x-nitro-save"] !== "1") throw new Refused("Missing header", 403);
	if (!String(request.headers["content-type"] ?? "").startsWith("application/json")) throw new Refused("Not JSON", 415);
}

async function save(root, request, pathname) {
	const level = /^\/save\/levels\/([\w-]+)\.json$/.exec(pathname);
	const tileset = /^\/save\/tilesets\/([\w-]+)\/tileset\.json$/.exec(pathname);
	if (!level && !tileset) throw new Refused("Nothing to save here", 404);
	const data = await read_body(request);
	const [text, file] = level
		? [check_level(root, data), join(root, "resources", "levels", level[1] + ".json")]
		: [check_tileset(root, tileset[1], data), join(root, "resources", "tilesets", tileset[1], "tileset.json")];
	// Written beside the file then renamed: a crash never leaves half a level
	await writeFile(file + ".tmp", text);
	await rename(file + ".tmp", file);
	return { saved: pathname.slice("/save/".length), bytes: Buffer.byteLength(text) };
}

async function serve_file(root, request, response, pathname) {
	let decoded;
	try {
		decoded = decodeURIComponent(pathname);
	} catch {
		throw new Refused("Bad address");
	}
	let file = resolve(root, "." + decoded);
	if (file !== root && !file.startsWith(root + sep)) throw new Refused("Not found", 404);
	if (!existsSync(file)) throw new Refused("Not found", 404);
	if ((await stat(file)).isDirectory()) file = join(file, "index.html");
	if (!existsSync(file)) throw new Refused("Not found", 404);
	const content = await readFile(file);
	response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Content-Length": content.length, "Cache-Control": "no-store" });
	response.end(request.method === "HEAD" ? undefined : content);
}

/** The server for the repository in `root`; it is not listening yet */
export function create_server(root) {
	root = resolve(root);
	const host_names = ["localhost", "127.0.0.1", "[::1]"];
	return createServer(async (request, response) => {
		const send = (status, body) => {
			const text = JSON.stringify(body);
			response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(text) });
			response.end(text);
		};
		try {
			const { pathname } = new URL(request.url, "http://localhost");
			if (request.method === "PUT") {
				check_origin(request, host_names);
				send(200, await save(root, request, pathname));
			} else if (request.method === "GET" || request.method === "HEAD") {
				await serve_file(root, request, response, pathname);
			} else {
				throw new Refused("Method not allowed", 405);
			}
		} catch (error) {
			if (!(error instanceof Refused)) console.error(error);
			send(error instanceof Refused ? error.status : 500, { error: error instanceof Refused ? error.message : "Server error" });
		}
	});
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const port = Number(process.env.PORT ?? 8080);
	// Only this computer can reach it: it can write files
	create_server(fileURLToPath(new URL("..", import.meta.url))).listen(port, "127.0.0.1", () => {
		console.log("Open http://localhost:" + port + "/web/");
	});
}
