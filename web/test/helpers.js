// Reads the files of the game without a browser
import { readFileSync } from "node:fs";
import { CL_VirtualFileSystem } from "../js/clanlib.js";
import { Level } from "../js/Level.js";

/** Just enough of an XML parser for the files of the game (Node has none) */
export function parse_xml(text) {
	const root = { children: [] };
	const stack = [root];
	const tags = text.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, "").matchAll(/<(\/?)([\w-]+)([^>]*?)(\/?)>/g);
	for (const [, closing, tag_name, attributes, empty] of tags) {
		if (closing) {
			stack.pop();
			continue;
		}
		const values = new Map([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
		const element = { tagName: tag_name, children: [], getAttribute: (name) => values.get(name) ?? null };
		stack.at(-1).children.push(element);
		if (!empty) stack.push(element);
	}
	return root.children[0];
}

export function open_resource(name) {
	return new CL_VirtualFileSystem(readFileSync(new URL("../../resources/" + name, import.meta.url)));
}

export async function load_level(name) {
	const level = new Level();
	level.load_xml(parse_xml(await open_resource("levels/" + name + ".lvl").read_text("level.xml")));
	return level;
}

/**
* The small levels of the tests name their tiles by their place in the list
* (cells [1, 90]); the files name them by an id. This gives the tile number n
* the id "T<n>" and makes the file of version 2.
*/
export function with_ids(data, tileset) {
	return [
		{ ...data, version: 2, cells: data.cells.map((row) => row.map((cell) => cell === null ? null : ["T" + cell[0], cell[1]])) },
		{ ...tileset, version: 2, tiles: tileset.tiles.map((tile, i) => ({ id: "T" + i, ...tile })) }
	];
}

/** A Level which reads such a small level */
export class SmallLevel extends Level {
	load_json(data, tileset) { super.load_json(...with_ids(data, tileset)); }
}
