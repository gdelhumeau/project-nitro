// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Respawn.js
//  Description : Where a car which blew up comes back: a little further on
//                the way of the course, facing it
//  License     : GNU General Public License 3
//
// **********************************************************************

import { facing_angle } from "./Race.js";

/** How far ahead (m): the points of the way are STEP metres apart, and the car comes back at the AHEAD-th one */
const STEP = 3;
const AHEAD = 4;

/**
* A place for a car which blew up at (x, y) (metres of the physics world, y going up): on the way to its next gate, 10 to 17 m
* ahead of where it was (the points are about 3 m apart), looking along the way. It stays well before the gate, so that the car still has to cross it.
* Gives { position, angle }, or null when there is no such place (the car is near the gate, or it is not on a way
* which leads there): the caller then takes the last gate it crossed (Race.recovery).
*/
export function respawn_place(navigation, race, x, y) {
	if (!race.active) return null;
	const way = navigation.way(navigation.field(race.next), x, y, STEP, AHEAD + 2);
	if (way.length < AHEAD + 1) return null;
	const [before, here] = [way[AHEAD - 1], way[AHEAD]];
	if (!navigation.open(here.x, here.y)) return null;
	// The direction on the map has y going down
	return { position: { x: here.x, y: here.y }, angle: facing_angle([here.x - before.x, -(here.y - before.y)]) };
}
