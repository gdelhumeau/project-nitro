// The JSON files of levels and tile sets are written with one tile, or one row
// of the map, per line: Git diffs stay readable.

function json_with_lines(header, lists) {
	const lines = ["{"];
	for (const [key, value] of Object.entries(header)) lines.push("\t" + JSON.stringify(key) + ": " + JSON.stringify(value) + ",");
	lists.forEach(([name, list], i) => {
		lines.push("\t" + JSON.stringify(name) + ": [", list.map((item) => "\t\t" + JSON.stringify(item)).join(",\n"),
			"\t]" + (i < lists.length - 1 ? "," : ""));
	});
	lines.push("}", "");
	return lines.join("\n");
}

/** The text of a tileset.json: { version, tile_width, tile_height, tiles } */
export function tileset_text({ tiles, ...header }) {
	return json_with_lines(header, [["tiles", tiles]]);
}

/** The text of a level.json: { version, tileset, cols, rows, checkpoints?, spawns?, cells }; a null cell is empty, a checkpoint or a spawn takes a line */
export function level_text({ cells, checkpoints, spawns, dogs, cows, crates, ...header }) {
	return json_with_lines(header, [...(checkpoints?.length ? [["checkpoints", checkpoints]] : []), ...(spawns?.length ? [["spawns", spawns]] : []), ...(dogs?.length ? [["dogs", dogs]] : []), ...(cows?.length ? [["cows", cows]] : []), ...(crates?.length ? [["crates", crates]] : []), ["cells", cells]]);
}
