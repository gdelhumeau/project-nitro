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

/** What a zone does: the car falls in water, slides on oil, sticks in mud */
export const ZONE_TYPES = ["water", "oil", "mud"];

/** The editor puts the sides of a zone on a grid of this many pixels of the map */
export const ZONE_SNAP = 5;

/** Why a zone is wrong, or null when it is right. Sizes of the map in pixels. */
export function zone_error(zone, map_width, map_height) {
	if (typeof zone !== "object" || zone === null || Array.isArray(zone)) return "a zone is an object";
	for (const key of Object.keys(zone)) {
		if (!["type", "x", "y", "width", "height"].includes(key)) return "unknown field " + key;
	}
	if (!ZONE_TYPES.includes(zone.type)) return "unknown type " + zone.type;
	for (const key of ["x", "y", "width", "height"]) {
		if (!Number.isInteger(zone[key])) return key + " is not an integer";
	}
	if (zone.width <= 0 || zone.height <= 0) return "a zone has a size";
	if (zone.x < 0 || zone.y < 0 || zone.x + zone.width > map_width || zone.y + zone.height > map_height) return "a zone is in the map";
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
