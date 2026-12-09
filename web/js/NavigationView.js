// **********************************************************************
//
//  Project Nitro (web port)
//  File        : NavigationView.js
//  Description : Draws what the drivers know of the level: the grid of
//                navigation (walls, rough ground, edges) and the way each
//                car sees ahead. For the N key of the game.
//  License     : GNU General Public License 3
//
// **********************************************************************

import { CELL } from "./Navigation.js";
import { PIXELS_PER_METRE } from "./PhysicsEngine.js";

/** The colour of a cell for its cost: null for a free road (nothing is drawn) */
export function cell_colour(cost) {
	if (cost === 0) return "rgba(255, 0, 0, 0.45)";
	if (cost <= 1.01) return null;
	// The edges (a little more) and the rough ground (much more): from yellow to orange as it costs
	const heat = Math.min(1, (cost - 1) / 7);
	return "rgba(255, " + Math.round(220 - 140 * heat) + ", 0, " + (0.2 + 0.4 * heat).toFixed(2) + ")";
}

/**
* The grid on the screen: the cells which can be seen, coloured by their cost (red: nobody goes there; yellow to
* orange: the edges and the mud or the oil, which the drivers avoid), with the lines of the cells.
*/
export function draw_navigation_grid(gc, navigation, scroll_x, scroll_y, width, height) {
	const size = CELL * PIXELS_PER_METRE;
	const first_col = Math.max(0, Math.floor(scroll_x / size));
	const first_row = Math.max(0, Math.floor(scroll_y / size));
	const end_col = Math.min(navigation.cols, Math.ceil((scroll_x + width) / size));
	const end_row = Math.min(navigation.rows, Math.ceil((scroll_y + height) / size));
	for (let row = first_row; row < end_row; ++row) {
		for (let col = first_col; col < end_col; ++col) {
			const colour = cell_colour(navigation.cost[row * navigation.cols + col]);
			if (!colour) continue;
			gc.fillStyle = colour;
			gc.fillRect(col * size - scroll_x, row * size - scroll_y, size, size);
		}
	}
	gc.strokeStyle = "rgba(255, 255, 255, 0.12)";
	gc.lineWidth = 1;
	gc.beginPath();
	for (let col = first_col; col <= end_col; ++col) {
		gc.moveTo(col * size - scroll_x, first_row * size - scroll_y);
		gc.lineTo(col * size - scroll_x, end_row * size - scroll_y);
	}
	for (let row = first_row; row <= end_row; ++row) {
		gc.moveTo(first_col * size - scroll_x, row * size - scroll_y);
		gc.lineTo(end_col * size - scroll_x, row * size - scroll_y);
	}
	gc.stroke();
}

/** The way a car sees ahead (points of the physics world, in metres): a line from the car, with a dot at each point */
export function draw_way(gc, car_position, way, colour, scroll_x, scroll_y) {
	const screen = ({ x, y }) => [x * PIXELS_PER_METRE - scroll_x, -y * PIXELS_PER_METRE - scroll_y];
	gc.strokeStyle = colour;
	gc.fillStyle = colour;
	gc.lineWidth = 2;
	gc.beginPath();
	gc.moveTo(...screen(car_position));
	for (const point of way) gc.lineTo(...screen(point));
	gc.stroke();
	for (const point of way) {
		gc.beginPath();
		gc.arc(...screen(point), 2.5, 0, 2 * Math.PI);
		gc.fill();
	}
}
