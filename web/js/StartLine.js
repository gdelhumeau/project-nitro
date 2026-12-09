// **********************************************************************
//
//  Project Nitro (web port)
//  File        : StartLine.js
//  Description : The first gate of the course, drawn on the map as a start
//                and finish line: a chequered strip with a flag at each end
//  License     : GNU General Public License 3
//
// **********************************************************************

/** The squares of the strip, in pixels, and how many rows it has */
const SQUARE = 6;
const ROWS = 2;
const FLAG_SIZE = 14;

/** The black and white squares of the strip: [{ column, row, white }], with `columns` along the line */
export function chequers(length) {
	const columns = Math.max(1, Math.round(length / SQUARE));
	const squares = [];
	for (let column = 0; column < columns; ++column) {
		for (let row = 0; row < ROWS; ++row) squares.push({ column, row, white: (column + row) % 2 === 0 });
	}
	return { columns, squares };
}

/** The line of the map (pixels, y going down) in the coordinates of the screen, turned to be along the gate */
function along(gc, gate, scroll_x, scroll_y) {
	const [ax, ay] = [gate.a[0] - scroll_x, gate.a[1] - scroll_y];
	const length = Math.hypot(gate.b[0] - gate.a[0], gate.b[1] - gate.a[1]);
	gc.translate(ax, ay);
	gc.rotate(Math.atan2(gate.b[1] - gate.a[1], gate.b[0] - gate.a[0]));
	return length;
}

/** The chequered strip on the ground (under the cars and their tracks) */
export function draw_start_line(gc, gate, scroll_x, scroll_y) {
	gc.save();
	const length = along(gc, gate, scroll_x, scroll_y);
	const { columns, squares } = chequers(length);
	const width = length / columns;
	const height = SQUARE;
	for (const { column, row, white } of squares) {
		gc.fillStyle = white ? "#fff" : "#111";
		gc.fillRect(column * width, (row - ROWS / 2) * height, width + 0.5, height + 0.5);
	}
	gc.strokeStyle = "rgba(0, 0, 0, 0.5)";
	gc.lineWidth = 1;
	gc.strokeRect(0, -ROWS * height / 2, length, ROWS * height);
	gc.restore();
}

/**
* A flag at each end of the line, over the cars: a pole and a chequered flag which waves (time in seconds), on the
* outside of the line.
*/
export function draw_start_flags(gc, gate, scroll_x, scroll_y, time = 0) {
	gc.save();
	const length = along(gc, gate, scroll_x, scroll_y);
	for (const [end, side] of [[0, -1], [length, 1]]) {
		// The pole, then the flag going outwards, rippling
		const base = end + side * 4;
		gc.fillStyle = "#333";
		gc.beginPath();
		gc.arc(base, 0, 3, 0, 2 * Math.PI);
		gc.fill();
		const columns = 4;
		const rows = 3;
		const square = FLAG_SIZE / columns;
		for (let column = 0; column < columns; ++column) {
			const wave = Math.sin(time * 6 + column * 0.9 + (side > 0 ? 0 : 2)) * (1 + column * 0.6);
			for (let row = 0; row < rows; ++row) {
				gc.fillStyle = (column + row) % 2 === 0 ? "#fff" : "#111";
				gc.fillRect(base + side * (3 + column * square) - (side < 0 ? square : 0), (row - rows / 2) * square + wave, square + 0.4, square + 0.4);
			}
		}
	}
	gc.restore();
}
