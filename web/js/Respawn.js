// **********************************************************************
//
//  Project Nitro (web port)
//  File        : Respawn.js
//  Description : Where a car which blew up comes back: set back on
//                the way of the course, facing forward
//  License     : GNU General Public License 3
//
// **********************************************************************

import { facing_angle } from "./Race.js";

/** How far back (m): the points of the way are about STEP metres apart, and the car comes back at the BACK-th one */
const STEP = 3;
const BACK = 4;

/**
* A place for a car which blew up at (x, y) (metres of the physics world, y going up): set back, 10 to 17 m behind where
* it was, on the way back to the last gate it crossed, and before that gate (so that nothing is counted twice). It looks the
* way of the course, that is towards where it blew up. Gives { position, angle }, or null when there is no such place (the car
* is near the gate, or there is no way back): the caller then takes the middle of the last gate (Race.recovery).
*/
export function respawn_place(navigation, race, x, y) {
	if (!race.active) return null;
	const way = navigation.way(navigation.field(race.last), x, y, STEP, BACK + 2);
	if (way.length < BACK + 1) return null;
	const [toward_car, here] = [way[BACK - 1], way[BACK]];
	if (!navigation.open(here.x, here.y)) return null;
	// The way goes back, the car looks the other way: from this place towards the car (the direction on the map has y going down)
	return { position: { x: here.x, y: here.y }, angle: facing_angle([toward_car.x - here.x, -(toward_car.y - here.y)]) };
}
