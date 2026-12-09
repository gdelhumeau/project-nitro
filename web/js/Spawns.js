// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Spawns.js
//  Description : The places where the cars start, in a level
//  License     : GNU General Public License 3
//
// **********************************************************************

import { facing_angle } from "./Race.js";

/** The most places a level can have */
export const MAX_SPAWNS = 30;

/** The editor puts the places on a grid of this many pixels of the map, and the way by steps of this many degrees */
export const SPAWN_SNAP = 5;
export const SPAWN_ANGLE_SNAP = 15;

/**
* Why a place is wrong, or null when it is right. A place is { x, y, angle }: whole pixels of the map (y going down) and
* the way the car looks, in whole degrees from 0 (towards the right of the map) to 359, turning towards the bottom of the map.
*/
export function spawn_error(spawn, map_width, map_height) {
	if (typeof spawn !== "object" || spawn === null || Array.isArray(spawn)) return "a spawn is an object";
	for (const key of Object.keys(spawn)) if (!["x", "y", "angle"].includes(key)) return "unknown field " + key;
	if (!Number.isInteger(spawn.x) || spawn.x < 0 || spawn.x > map_width) return "x is not a pixel of the map";
	if (!Number.isInteger(spawn.y) || spawn.y < 0 || spawn.y > map_height) return "y is not a pixel of the map";
	if (!Number.isInteger(spawn.angle) || spawn.angle < 0 || spawn.angle > 359) return "angle is a whole number of degrees, 0 to 359";
	return null;
}

export function spawns_error(spawns, map_width, map_height) {
	if (!Array.isArray(spawns)) return "spawns is a list";
	if (spawns.length > MAX_SPAWNS) return "more than " + MAX_SPAWNS + " spawns";
	for (const [i, spawn] of spawns.entries()) {
		const error = spawn_error(spawn, map_width, map_height);
		if (error) return "spawn " + (i + 1) + ": " + error;
	}
	return null;
}

/** The way a place looks, as a unit vector of the map (y going down) */
export function spawn_direction({ angle }) {
	const radians = angle * Math.PI / 180;
	return [Math.cos(radians), Math.sin(radians)];
}

/** A place as the physics world has it: the position in metres (y going up) and the angle of the car (see Car) */
export function spawn_placement(spawn, pixels_per_metre = 10) {
	return {
		position: { x: spawn.x / pixels_per_metre, y: -spawn.y / pixels_per_metre },
		angle: facing_angle(spawn_direction(spawn))
	};
}

/**
* Who starts where: the places are drawn by chance (random() gives a number from 0 to 1), one for each car, the first
* ones of the list when there are not enough places. Gives the places in the order of the cars.
*/
export function draw_spawns(spawns, random = Math.random) {
	const places = [...spawns];
	for (let i = places.length - 1; i > 0; --i) {
		const j = Math.floor(random() * (i + 1));
		[places[i], places[j]] = [places[j], places[i]];
	}
	return places;
}
