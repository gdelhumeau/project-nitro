// One-time: the files of version 1 name a tile by its place in the list; the
// files of version 2 name it by an id (`TID_040`, from its picture) which
// never changes, so that a tile can be removed or moved without losing the map.
//
//   node web/tools/migrate_to_ids.mjs
//
// Reads tilesets/*/tileset.json and levels/*.json of version 1, and writes them
// again in version 2. Files which are already in version 2 are left alone.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { level_text, tileset_text } from "./json_format.mjs";

/** A tile set of version 1, in version 2: each tile gets the id of its picture, put first */
export function tileset_to_ids(tileset) {
	const tiles = tileset.tiles.map(({ image, ...rest }) => ({ id: image.replace(/^tiles\//, "").replace(/\.png$/, ""), image, ...rest }));
	return { ...tileset, version: 2, tiles };
}

/** A level of version 1, in version 2, with the tile set it names (version 1) */
export function level_to_ids(level, tileset) {
	const ids = tileset_to_ids(tileset).tiles.map(({ id }) => id);
	const cells = level.cells.map((row) => row.map((cell) => cell === null ? null : [ids[cell[0]], cell[1]]));
	return { ...level, version: 2, cells };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const resources = new URL("../../resources/", import.meta.url);
	const read = (url) => JSON.parse(readFileSync(url, "utf8"));
	const old_tilesets = new Map();
	for (const name of readdirSync(new URL("tilesets/", resources))) {
		const url = new URL("tilesets/" + name + "/tileset.json", resources);
		const tileset = read(url);
		if (tileset.version !== 1) continue;
		old_tilesets.set(name, tileset);
		writeFileSync(url, tileset_text(tileset_to_ids(tileset)));
		console.log("tile set " + name + ": " + tileset.tiles.length + " tiles");
	}
	for (const file of readdirSync(new URL("levels/", resources)).filter((f) => f.endsWith(".json"))) {
		const url = new URL("levels/" + file, resources);
		const level = read(url);
		if (level.version !== 1) continue;
		if (!old_tilesets.has(level.tileset)) throw new Error(file + ": its tile set " + level.tileset + " is not in version 1 any more");
		writeFileSync(url, level_text(level_to_ids(level, old_tilesets.get(level.tileset))));
		console.log("level " + file);
	}
}
