// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : EditorModel.js
//  Description : What the level editor knows, without any screen : the
//                view (zoom and scrolling), the tile in the hand, and the
//                history of the changes to undo and redo them.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

const same_cell = (a, b) => (a === null || b === null) ? a === b : a[0] === b[0] && a[1] === b[1];

export class EditorModel {

	constructor(level) {
		this.level = level;
		this.zoom = 1;
		/** The point of the map, in pixels of the map, which is at the top left of the screen */
		this.scroll_x = 0;
		this.scroll_y = 0;
		/** The tile in the hand : its number, or null to erase */
		this.tile = 0;
		this.rotation = 0;
		this._undo = [];
		this._redo = [];
		this._stroke = null;
		this._revision = 0;
		this._saved_revision = 0;
	}

	/************************** View **************************/

	/** The point of the map under a point of the screen */
	map_point(screen_x, screen_y) {
		return [screen_x / this.zoom + this.scroll_x, screen_y / this.zoom + this.scroll_y];
	}

	/** The cell under a point of the screen, or null outside of the map */
	cell_at(screen_x, screen_y) {
		const [x, y] = this.map_point(screen_x, screen_y);
		const col = Math.floor(x / this.level.tiles_width);
		const row = Math.floor(y / this.level.tiles_height);
		return col >= 0 && col < this.level.nb_cols && row >= 0 && row < this.level.nb_rows ? [col, row] : null;
	}

	/** Like cell_at, but a point outside of the map gives the nearest cell of the map */
	cell_clamped(screen_x, screen_y) {
		const [x, y] = this.map_point(screen_x, screen_y);
		const { nb_cols, nb_rows, tiles_width, tiles_height } = this.level;
		return [Math.max(0, Math.min(nb_cols - 1, Math.floor(x / tiles_width))),
			Math.max(0, Math.min(nb_rows - 1, Math.floor(y / tiles_height)))];
	}

	/** Zoom by a factor, the point under the cursor staying where it is */
	zoom_at(screen_x, screen_y, factor) {
		const [x, y] = this.map_point(screen_x, screen_y);
		this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom * factor));
		this.scroll_x = x - screen_x / this.zoom;
		this.scroll_y = y - screen_y / this.zoom;
	}

	/** Move the map by a number of pixels of the screen */
	pan(dx, dy) {
		this.scroll_x -= dx / this.zoom;
		this.scroll_y -= dy / this.zoom;
	}

	/**
	* Show the whole map in the middle of a screen, except for the bands of the
	* screen covered by the tools (left and top, in pixels of the screen)
	*/
	fit(screen_width, screen_height, { left = 0, top = 0 } = {}) {
		const map_width = this.level.get_map_width();
		const map_height = this.level.get_map_height();
		const free_width = screen_width - left;
		const free_height = screen_height - top;
		this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, free_width / map_width, free_height / map_height));
		this.scroll_x = map_width / 2 - (left + free_width / 2) / this.zoom;
		this.scroll_y = map_height / 2 - (top + free_height / 2) / this.zoom;
	}

	/** Centre the screen on a point of the map */
	centre_on(x, y, screen_width, screen_height) {
		this.scroll_x = x - screen_width / this.zoom / 2;
		this.scroll_y = y - screen_height / this.zoom / 2;
	}

	/************************** Tile in the hand **************************/

	rotate(degrees = 90) {
		this.rotation = (this.rotation + degrees + 360) % 360;
	}

	/** Take what is in a cell in the hand, as a pipette */
	pick(col, row) {
		const cell = this.level.get_cell(col, row);
		this.tile = cell ? cell[0] : null;
		this.rotation = cell ? cell[1] : 0;
	}

	/************************** Changes **************************/

	/** A stroke is what is done between pressing and releasing the mouse: one undo takes it all back */
	begin_stroke() {
		this._stroke = new Map();
	}

	/** Put the tile in the hand in a cell (or nothing, when it is null, or with erase) */
	paint(col, row, erase = false) {
		this._change(col, row, erase || this.tile === null ? null : [this.tile, this.rotation]);
	}

	/** Paint every cell of the rectangle between two cells, the corners included, whichever way they are given */
	paint_rect(col0, row0, col1, row1, erase = false) {
		for (let row = Math.min(row0, row1); row <= Math.max(row0, row1); ++row) {
			for (let col = Math.min(col0, col1); col <= Math.max(col0, col1); ++col) this.paint(col, row, erase);
		}
	}

	_change(col, row, cell) {
		if (!this._stroke) throw new Error("No stroke has begun");
		const before = this.level.get_cell(col, row);
		if (same_cell(before, cell)) return;
		const key = col + "," + row;
		if (!this._stroke.has(key)) this._stroke.set(key, { col, row, before });
		this._stroke.get(key).after = cell;
		this.level.set_cell(col, row, cell);
	}

	/** Returns how many cells really changed */
	end_stroke() {
		const changes = [...this._stroke.values()].filter(({ before, after }) => !same_cell(before, after));
		this._stroke = null;
		if (changes.length) {
			this._undo.push(changes);
			this._redo = [];
			++this._revision;
		}
		return changes.length;
	}

	can_undo() { return this._undo.length > 0; }

	can_redo() { return this._redo.length > 0; }

	undo() {
		const changes = this._undo.pop();
		if (!changes) return false;
		for (const { col, row, before } of changes) this.level.set_cell(col, row, before);
		this._redo.push(changes);
		--this._revision;
		return true;
	}

	redo() {
		const changes = this._redo.pop();
		if (!changes) return false;
		for (const { col, row, after } of changes) this.level.set_cell(col, row, after);
		this._undo.push(changes);
		++this._revision;
		return true;
	}

	/** True when the level is not the one which was saved last */
	get modified() { return this._revision !== this._saved_revision; }

	mark_saved() { this._saved_revision = this._revision; }
}
