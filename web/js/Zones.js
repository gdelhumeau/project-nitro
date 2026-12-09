// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Zones.js
//  Description : The zones of a level : rectangles of the map, painted in the
//                editor, which change how the car behaves. The pictures of the
//                tiles say nothing about it : a tile may be half water.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

/** What a zone does: the car falls in water, slides on oil, sticks in mud, and is thrown back by a spring */
export const ZONE_TYPES = ["water", "oil", "mud", "spring"];

/** The editor puts the sides of a zone on a grid of this many pixels of the map */
export const ZONE_SNAP = 5;

/** Why a zone is wrong, or null when it is right. The zones belong to a tile: sizes of the tile in pixels. */
export function zone_error(zone, tile_width, tile_height) {
	if (typeof zone !== "object" || zone === null || Array.isArray(zone)) return "a zone is an object";
	for (const key of Object.keys(zone)) {
		if (!["type", "x", "y", "width", "height"].includes(key)) return "unknown field " + key;
	}
	if (!ZONE_TYPES.includes(zone.type)) return "unknown type " + zone.type;
	for (const key of ["x", "y", "width", "height"]) {
		if (!Number.isInteger(zone[key])) return key + " is not an integer";
	}
	if (zone.width <= 0 || zone.height <= 0) return "a zone has a size";
	if (zone.x < 0 || zone.y < 0 || zone.x + zone.width > tile_width || zone.y + zone.height > tile_height) return "a zone is in the tile";
	return null;
}

/** The zone at a point of the map, in pixels; where zones overlap the last one wins. null if there is none. */
export function zone_at(zones, x, y) {
	for (let i = zones.length - 1; i >= 0; --i) {
		const zone = zones[i];
		if (x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height) return zone;
	}
	return null;
}

/**
* A point of the map, in pixels, as a point of the picture of the tile which is
* there before it was turned (rotation in degrees, a multiple of 90): the zones
* of a tile turn with its picture, as its collision boxes do.
*/
export function tile_point(x, y, col, row, rotation, tile_width, tile_height) {
	const angle = rotation * Math.PI / 180;
	// Exact for the right angles
	const cos = Math.round(Math.cos(angle) * 1e9) / 1e9;
	const sin = Math.round(Math.sin(angle) * 1e9) / 1e9;
	const dx = x - (col * tile_width + tile_width / 2);
	const dy = y - (row * tile_height + tile_height / 2);
	return [tile_width / 2 + dx * cos + dy * sin, tile_height / 2 - dx * sin + dy * cos];
}

/** The other way: a point of the picture of a tile (pixels), as a point of the map, with the tile turned */
export function map_point([x, y], col, row, rotation, tile_width, tile_height) {
	const angle = rotation * Math.PI / 180;
	const cos = Math.round(Math.cos(angle) * 1e9) / 1e9;
	const sin = Math.round(Math.sin(angle) * 1e9) / 1e9;
	const dx = x - tile_width / 2;
	const dy = y - tile_height / 2;
	return [col * tile_width + tile_width / 2 + dx * cos - dy * sin, row * tile_height + tile_height / 2 + dx * sin + dy * cos];
}
