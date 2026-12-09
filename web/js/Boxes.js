// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Boxes.js
//  Description : The collision boxes of a tile: a rectangle in the picture of
//                the tile, which can be turned. x, y: its centre, in pixels
//                from the top left of the picture; width, height: its sizes
//                before it is turned; angle: in degrees, clockwise on the
//                screen, as the rotation of a tile is.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

const round = (value) => Math.round(value * 100) / 100;

/** The box with two opposite corners, not turned */
export function box_from_corners(from, to) {
	return {
		x: round((from[0] + to[0]) / 2), y: round((from[1] + to[1]) / 2),
		width: round(Math.abs(to[0] - from[0])), height: round(Math.abs(to[1] - from[1])), angle: 0
	};
}

/**
* The box of a wall, with its two ends and its thickness: the long side runs
* from one end to the other, so that a wall can go in any direction.
*/
export function box_from_wall(from, to, thickness) {
	const dx = to[0] - from[0];
	const dy = to[1] - from[1];
	let angle = Math.atan2(dy, dx) * 180 / Math.PI;
	// A wall which is more or less flat is not turned by 180 degrees: -90 to 90, then the angle is the smallest
	if (angle > 90) angle -= 180;
	if (angle <= -90) angle += 180;
	return { x: round((from[0] + to[0]) / 2), y: round((from[1] + to[1]) / 2), width: round(Math.hypot(dx, dy)), height: round(thickness), angle: round(angle) };
}

/** Is a point of the picture in the box (turned as it is) ? */
export function box_contains({ x, y, width, height, angle = 0 }, px, py) {
	const radians = angle * Math.PI / 180;
	const [dx, dy] = [px - x, py - y];
	const local_x = dx * Math.cos(radians) + dy * Math.sin(radians);
	const local_y = -dx * Math.sin(radians) + dy * Math.cos(radians);
	return Math.abs(local_x) <= width / 2 && Math.abs(local_y) <= height / 2;
}

/** The four corners of the box, in the picture of the tile */
export function box_corners({ x, y, width, height, angle = 0 }) {
	const radians = angle * Math.PI / 180;
	const [cos, sin] = [Math.cos(radians), Math.sin(radians)];
	return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
		const [lx, ly] = [sx * width / 2, sy * height / 2];
		return [x + lx * cos - ly * sin, y + lx * sin + ly * cos];
	});
}

/************************** Polygons **************************/

/** The most vertices of a polygon (the limit of the physics engine) */
export const MAX_POLYGON_POINTS = 12;

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/**
* The convex hull of some points of the picture of a tile (a polygon of the
* walls is convex: the physics engine takes no other), turning clockwise on the
* screen; [] when the points make no surface.
*/
export function convex_hull(points) {
	const sorted = [...new Map(points.map((p) => [p.join(), p])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	if (sorted.length < 3) return [];
	const half = (list) => {
		const hull = [];
		for (const p of list) {
			while (hull.length >= 2 && cross(hull.at(-2), hull.at(-1), p) <= 0) hull.pop();
			hull.push(p);
		}
		hull.pop();
		return hull;
	};
	const hull = [...half(sorted), ...half([...sorted].reverse())];
	return hull.length >= 3 ? hull : [];
}

/** Is a point of the picture in the polygon ({ points }, convex) ? */
export function polygon_contains({ points }, x, y) {
	const turns = points.map((p, i) => cross(p, points[(i + 1) % points.length], [x, y]));
	return turns.every((t) => t >= 0) || turns.every((t) => t <= 0);
}
