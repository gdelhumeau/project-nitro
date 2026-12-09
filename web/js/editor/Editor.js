// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Editor.js
//  Description : The level editor, on the page of the game : the canvas shows
//                the map with a zoom, a palette holds the tiles, the mouse
//                paints. The logic is in EditorModel.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { EditorModel, normalize_tag } from "./EditorModel.js";
import { level_text, tileset_text } from "../../tools/json_format.mjs";
import { tile_boxes } from "../PhysicsEngine.js";
import { ZONE_TYPES } from "../Zones.js";

/** Where the car starts, in pixels of the map (see Car.js) */
const START = [300, 300];
const GRID_MIN_ZOOM = 0.4;
const PALETTE_TILE = 40;
const NO_TAG = "(no tag)";
/** How the zones are shown: the fill and the outline */
const ZONE_COLORS = {
	water: ["rgba(40, 110, 255, 0.40)", "#6af"],
	oil: ["rgba(20, 0, 30, 0.55)", "#c6f"],
	mud: ["rgba(140, 85, 30, 0.55)", "#d96"]
};
/** Suggested when a tag is typed. Tags only sort the tiles in the palette: the effects come from the zones. */
const KNOWN_TAGS = ["grass", "pavement", "water", "road", "tree", "arrows"];
/** What the tools hide of the canvas: the bar on top, the palette on the left (see style.css) */
const COVERED = { left: 214, top: 42 };

const element = (tag, properties = {}, ...children) => {
	const result = Object.assign(document.createElement(tag), properties);
	result.append(...children);
	return result;
};

export class Editor {

	/**
	* level, name : the level and the name of its file; window : the Window of
	* the game; on_play : called when the user wants to try the level
	*/
	constructor({ level, name, window, on_play }) {
		this._name = name;
		this._window = window;
		this._on_play = on_play;
		this.model = new EditorModel(level);
		this._active = false;
		this._hover = null;
		this._drag = null;
		this._space = false;
		this._show_boxes = false;
		this._show_grid = true;
		/** "tiles": the mouse paints tiles; "zones": it draws the zones of water, oil and mud */
		this._mode = "tiles";
		this._point = null;
		this._message = "";
		this._build_page();
		this._connect();
		window.get_canvas().addEventListener("contextmenu", (e) => e.preventDefault());
	}

	get active() { return this._active; }

	show() {
		this._active = true;
		document.body.classList.add("editing");
		const { width, height } = this._window;
		if (!this._started) {
			this.model.fit(width, height, COVERED);
			this._started = true;
		}
		this._refresh();
	}

	hide() {
		this._active = false;
		document.body.classList.remove("editing");
	}

	/************************** Page **************************/

	_build_page() {
		const model = this.model;
		const button = (label, title, action) => element("button", { textContent: label, title, onclick: action, type: "button" });
		this._undo_button = button("↶ Undo", "Ctrl+Z", () => this._undo());
		this._redo_button = button("↷ Redo", "Ctrl+Shift+Z", () => this._redo());
		this._save_button = button("💾 Save", "Ctrl+S", () => this.save());
		this._status = element("span", { className: "status" });
		const bar = element("div", { id: "editor-bar" },
			button("▶ Play", "E: try the level", () => this._on_play()),
			this._undo_button, this._redo_button,
			button("Fit", "0: show the whole map", () => this._fit()),
			this._mode_button = button("▦ Zones", "Z: draw the zones of water, oil and mud", () => this._set_mode(this._mode === "tiles" ? "zones" : "tiles")),
			button("↻ Rotate", "R", () => this._rotate()),
			button("Boxes", "B: show the collision boxes", () => { this._show_boxes = !this._show_boxes; }),
			this._save_button, this._status);

		this._tag_filter = element("select", { title: "Show only the tiles with this tag", onchange: () => this._fill_palette() });
		this._tiles = element("div", { className: "tiles" });
		this._tag_title = element("strong");
		this._tag_list = element("div", { className: "tags" });
		this._tag_input = element("input", { type: "text", placeholder: "new tag", maxLength: 30 });
		this._tag_input.setAttribute("list", "editor-known-tags");
		this._tag_input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				e.preventDefault();
				this._add_tag();
			}
		});
		this._known_tags = element("datalist", { id: "editor-known-tags" });
		this._props = element("div", { id: "editor-props" }, this._tag_title, this._tag_list,
			element("div", { className: "add" }, this._tag_input, button("Add", "Enter", () => this._add_tag())), this._known_tags);
		this._zone_choices = element("div", { id: "editor-zones" }, element("strong", { textContent: "Zones" }),
			...[...ZONE_TYPES, null].map((type) => {
				const choice = element("button", { type: "button", className: "zone " + (type ?? "erase"), textContent: type ?? "erase",
					title: type ? "Draw " + type + ": drag a rectangle" : "Click a zone to remove it (Shift does it too)",
					onclick: () => { this.model.zone_type = type; this._refresh(); } });
				choice.dataset.type = type ?? "";
				return choice;
			}),
			element("p", { textContent: "Drag a rectangle on the map. Zones go over tiles and over each other, the last one wins. Z goes back to the tiles." }));
		this._palette = element("div", { id: "editor-palette" }, this._tag_filter, this._tiles, this._props, this._zone_choices);
		this._root = element("div", { id: "editor" }, bar, this._palette);
		document.body.append(this._root);

		this._fill_tag_lists();
		this._fill_palette();
	}

	_set_mode(mode) {
		this._mode = mode;
		this._drag = null;
		this._refresh();
	}

	/** The list to filter the palette, and the tags suggested when one is typed: the tags in use, and the known types */
	_fill_tag_lists() {
		const in_use = new Set();
		for (const tile of this.model.level.tiles) for (const tag of tile.tags ?? []) in_use.add(tag);
		const chosen = this._tag_filter.value;
		this._tag_filter.replaceChildren(element("option", { value: "", textContent: "All the tiles" }),
			...[...in_use].sort().map((tag) => element("option", { value: tag, textContent: tag })),
			element("option", { value: NO_TAG, textContent: NO_TAG }));
		// The list of a tag which is not used any more is gone: back to all the tiles
		this._tag_filter.value = [...this._tag_filter.options].some((o) => o.value === chosen) ? chosen : "";
		this._known_tags.replaceChildren(...[...new Set([...KNOWN_TAGS, ...in_use])].sort().map((tag) => element("option", { value: tag })));
	}

	/** The pictures of the palette are the pictures of the tiles, rotated as in the hand */
	_fill_palette() {
		const filter = this._tag_filter.value;
		this._tiles.replaceChildren();
		const entries = [{ index: null, tile: null }, ...this.model.level.tiles.map((tile, index) => ({ index, tile }))];
		for (const { index, tile } of entries) {
			const tags = tile?.tags ?? [];
			if (tile && filter && !(filter === NO_TAG ? tags.length === 0 : tags.includes(filter))) continue;
			const canvas = element("canvas", { width: PALETTE_TILE, height: PALETTE_TILE });
			const gc = canvas.getContext("2d");
			if (tile) {
				gc.imageSmoothingEnabled = false;
				gc.drawImage(tile.sprite.image, 0, 0, PALETTE_TILE, PALETTE_TILE);
			} else {
				gc.strokeStyle = "#e55";
				gc.lineWidth = 3;
				gc.beginPath();
				gc.moveTo(6, 6);
				gc.lineTo(PALETTE_TILE - 6, PALETTE_TILE - 6);
				gc.moveTo(PALETTE_TILE - 6, 6);
				gc.lineTo(6, PALETTE_TILE - 6);
				gc.stroke();
			}
			const choice = element("button", {
				type: "button", className: "tile",
				title: tile ? "Tile " + index + (tags.length ? ": " + tags.join(", ") : "") : "Eraser",
				onclick: () => { this.model.tile = index; this._refresh(); }
			}, canvas);
			choice.dataset.index = index ?? "";
			this._tiles.append(choice);
		}
		this._refresh();
	}

	/** The buttons and the text which follow the state of the model */
	_refresh() {
		const { model } = this;
		this._undo_button.disabled = !model.can_undo();
		this._redo_button.disabled = !model.can_redo();
		for (const choice of this._tiles.children) {
			const selected = choice.dataset.index === String(model.tile ?? "");
			choice.classList.toggle("selected", selected);
			// The tile in the hand is shown turned, as it will be put
			choice.firstChild.style.transform = selected && model.tile !== null ? "rotate(" + model.rotation + "deg)" : "";
		}
		this._refresh_props();
		this._palette.classList.toggle("zones", this._mode === "zones");
		this._mode_button.classList.toggle("on", this._mode === "zones");
		for (const choice of this._zone_choices.querySelectorAll("button")) {
			choice.classList.toggle("selected", choice.dataset.type === String(model.zone_type ?? ""));
		}
		const [col, row] = this._hover ?? [];
		const cell = this._hover ? model.level.get_cell(col, row) : null;
		let rect = this._drag?.kind === "rect"
			? (Math.abs(this._drag.to[0] - this._drag.from[0]) + 1) + " x " + (Math.abs(this._drag.to[1] - this._drag.from[1]) + 1) + " cells"
			: "";
		if (this._drag?.kind === "zone") {
			rect = Math.abs(this._drag.to[0] - this._drag.from[0]) + " x " + Math.abs(this._drag.to[1] - this._drag.from[1]) + " px";
		} else if (this._mode === "zones" && this._point) {
			const zone = model.level.zone_at(...this._point);
			rect = "zone: " + (zone ? zone.type : "none");
		}
		this._status.textContent = [
			rect || (this._hover ? col + "," + row + (cell ? " (tile " + cell[0] + ", " + cell[1] + "°)" : " (empty)") : ""),
			Math.round(model.zoom * 100) + "%",
			model.modified ? "● not saved" : "",
			this._message
		].filter(Boolean).join(" · ");
		this._save_button.classList.toggle("modified", model.modified);
	}

	/** The tags of the tile in the hand: they are rebuilt only when the tile or its tags change */
	_refresh_props() {
		const index = this.model.tile;
		const tags = index === null ? [] : this.model.level.tiles[index].tags ?? [];
		const key = index + ":" + tags.join();
		if (key === this._props_key) return;
		this._props_key = key;
		this._props.style.display = index === null ? "none" : "";
		if (index === null) return;
		this._tag_title.textContent = "Tile " + index + ": tags";
		this._tag_list.replaceChildren(...(tags.length ? tags.map((tag) => element("span", { className: "tag" }, tag,
			element("button", { type: "button", textContent: "×", title: "Remove " + tag, onclick: () => this._set_tags(index, tags.filter((t) => t !== tag)) })))
			: [element("span", { className: "none", textContent: "none" })]));
	}

	_add_tag() {
		const index = this.model.tile;
		if (index === null) return;
		const tag = normalize_tag(this._tag_input.value);
		if (tag === null) {
			this._set_message("A tag is made of letters, digits, - and _", 5000);
			return;
		}
		this._tag_input.value = "";
		this._set_tags(index, [...(this.model.level.tiles[index].tags ?? []), tag]);
	}

	_set_tags(index, tags) {
		if (this.model.set_tags(index, tags)) this._tags_changed();
	}

	/** The tags of a tile changed (or were undone): the lists and the tooltips of the palette follow */
	_tags_changed() {
		this._fill_tag_lists();
		this._fill_palette();
	}

	/************************** Actions **************************/

	_undo() {
		if (this.model.undo() === "tags") this._tags_changed();
		this._refresh();
	}

	_redo() {
		if (this.model.redo() === "tags") this._tags_changed();
		this._refresh();
	}

	_rotate(degrees = 90) {
		this.model.rotate(degrees);
		this._refresh();
	}

	_fit() {
		this.model.fit(this._window.width, this._window.height, COVERED);
		this._refresh();
	}

	_zoom(factor, point = [this._window.width / 2, this._window.height / 2]) {
		this.model.zoom_at(...point, factor);
		this._refresh();
	}

	/**
	* On the server of the game the level, and the tile set when its tags changed,
	* are written in the repository; elsewhere they are downloaded
	*/
	async save() {
		const { model } = this;
		const { level } = model;
		const files = [];
		if (model.tileset_modified) {
			files.push({ path: "tilesets/" + level.tileset_name + "/tileset.json", data: level.to_tileset_json(), text: tileset_text,
				done: () => model.mark_tileset_saved() });
		}
		files.push({ path: "levels/" + this._name + ".json", data: level.to_json(), text: level_text, done: () => model.mark_saved() });

		this._set_message("Saving…");
		const saved = [];
		for (const file of files) {
			const result = await this._put(file);
			if (result === "refused") return;
			if (result === "unavailable") {
				this._download(files.filter((f) => !saved.includes(f)));
				return;
			}
			file.done();
			saved.push(file);
		}
		this._set_message("Saved: " + saved.map((f) => f.path).join(", "), 4000);
	}

	/** "ok", "refused" (the server of the game says why, and nothing is downloaded), or "unavailable" (no such server) */
	async _put({ path, data }) {
		try {
			const response = await fetch("/save/" + path, {
				method: "PUT", body: JSON.stringify(data),
				headers: { "Content-Type": "application/json", "X-Nitro-Save": "1" }
			});
			if (response.ok) return "ok";
			if ([400, 403, 413].includes(response.status)) {
				this._set_message("Refused: " + ((await response.json().catch(() => ({}))).error ?? response.status), 8000);
				return "refused";
			}
		} catch { /* no server to save */ }
		return "unavailable";
	}

	_download(files) {
		for (const { path, data, text, done } of files) {
			const link = element("a", {
				href: URL.createObjectURL(new Blob([text(data)], { type: "application/json" })),
				download: path.split("/").at(-1)
			});
			link.click();
			URL.revokeObjectURL(link.href);
			done();
		}
		this._set_message("Downloaded " + files.map((f) => f.path.split("/").at(-1)).join(", ") + ": put them in resources/", 8000);
	}

	_set_message(message, duration = 0) {
		this._message = message;
		clearTimeout(this._message_timer);
		if (duration) this._message_timer = setTimeout(() => { this._message = ""; this._refresh(); }, duration);
		this._refresh();
	}

	/************************** Mouse and keyboard **************************/

	_connect() {
		const canvas = this._window.get_canvas();
		const point = (e) => this._window.view_point(e.clientX, e.clientY);

		canvas.addEventListener("pointerdown", (e) => {
			if (!this._active) return;
			canvas.setPointerCapture(e.pointerId);
			const [x, y] = point(e);
			const cell = this.model.cell_at(x, y);
			if (e.button === 1 || e.button === 2 || this._space) {
				this._drag = { kind: "pan", x, y };
			} else if (e.button === 0 && this._mode === "zones") {
				const point = this.model.snap_point(x, y);
				if (e.shiftKey || this.model.zone_type === null) {
					// The eraser takes the zone which is seen under the mouse, not a snapped point
					this.model.remove_zone_at(...this.model.map_point(x, y));
				} else {
					this._drag = { kind: "zone", from: point, to: point };
				}
				this._refresh();
			} else if (e.button === 0 && e.altKey) {
				if (cell) this.model.pick(...cell);
				this._refresh();
			} else if (e.button === 0 && cell) {
				// A rectangle from this cell to the one where the button is released
				this._drag = { kind: "rect", erase: e.shiftKey, from: cell, to: cell };
				this._refresh();
			}
		});

		canvas.addEventListener("pointermove", (e) => {
			if (!this._active) return;
			const [x, y] = point(e);
			const cell = this.model.cell_at(x, y);
			if (this._drag?.kind === "pan") {
				this.model.pan(x - this._drag.x, y - this._drag.y);
				Object.assign(this._drag, { x, y });
			} else if (this._drag?.kind === "zone") {
				this._drag.to = this.model.snap_point(x, y);
				this._refresh();
			} else if (this._drag?.kind === "rect") {
				// Outside of the map, the rectangle ends at its edge
				this._drag.to = this.model.cell_clamped(x, y);
				this._refresh();
			}
			this._point = this.model.cell_at(x, y) ? this.model.map_point(x, y) : null;
			if (cell?.join() !== this._hover?.join() || this._mode === "zones") {
				this._hover = cell;
				this._refresh();
			}
		});

		const release = (e) => {
			if (this._drag?.kind === "rect" && e.type === "pointerup") {
				const { from, to, erase } = this._drag;
				this.model.begin_stroke();
				this.model.paint_rect(...from, ...to, erase);
				this.model.end_stroke();
			}
			if (this._drag?.kind === "zone" && e.type === "pointerup") this.model.add_zone(this._drag.from, this._drag.to);
			this._drag = null;
			this._refresh();
		};
		canvas.addEventListener("pointerup", release);
		canvas.addEventListener("pointercancel", release);
		canvas.addEventListener("pointerleave", () => {
			this._hover = null;
			this._refresh();
		});

		canvas.addEventListener("wheel", (e) => {
			if (!this._active) return;
			e.preventDefault();
			// A pinch on a trackpad arrives as a wheel with Ctrl, with small steps
			this._zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), point(e));
		}, { passive: false });

		window.addEventListener("keydown", (e) => {
			if (!this._active || (e.target instanceof Element && e.target.closest("input, textarea"))) return;
			const command = e.metaKey || e.ctrlKey;
			const key = e.key.toLowerCase();
			if (command && key === "z") this._act(e, e.shiftKey ? () => this._redo() : () => this._undo());
			else if (command && key === "y") this._act(e, () => this._redo());
			else if (command && key === "s") this._act(e, () => this.save());
			else if (command || e.altKey) return;
			else if (key === "escape" && this._drag) this._act(e, () => { this._drag = null; this._refresh(); });
			else if (key === "z") this._act(e, () => this._set_mode(this._mode === "tiles" ? "zones" : "tiles"));
			else if (key === "r") this._act(e, () => this._rotate(e.shiftKey ? -90 : 90));
			else if (key === "b") this._act(e, () => { this._show_boxes = !this._show_boxes; });
			else if (key === "g") this._act(e, () => { this._show_grid = !this._show_grid; });
			else if (key === "0") this._act(e, () => this._fit());
			else if (key === "+" || key === "=") this._act(e, () => this._zoom(1.25));
			else if (key === "-") this._act(e, () => this._zoom(0.8));
			else if (key === " ") this._act(e, () => { this._space = true; });
			else if (key.startsWith("arrow")) {
				const step = e.shiftKey ? 200 : 60;
				const [dx, dy] = { arrowleft: [step, 0], arrowright: [-step, 0], arrowup: [0, step], arrowdown: [0, -step] }[key];
				this._act(e, () => this.model.pan(dx, dy));
			}
		});
		window.addEventListener("keyup", (e) => {
			if (e.key === " ") this._space = false;
		});
		window.addEventListener("beforeunload", (e) => {
			if (this.model.modified) e.preventDefault();
		});
	}

	_act(event, action) {
		event.preventDefault();
		action();
	}

	/************************** Drawing **************************/

	draw(gc, width, height) {
		const { level, zoom, scroll_x, scroll_y } = this.model;
		const { tiles_width: tw, tiles_height: th } = level;
		gc.imageSmoothingEnabled = false;
		// What is not in the map stays black; an empty cell is a dark grey
		const screen = (col, row) => [
			Math.round((col * tw - scroll_x) * zoom), Math.round((row * th - scroll_y) * zoom),
			Math.round(((col + 1) * tw - scroll_x) * zoom), Math.round(((row + 1) * th - scroll_y) * zoom)
		];
		const [left, top] = screen(0, 0);
		const [, , right, bottom] = screen(level.nb_cols - 1, level.nb_rows - 1);
		gc.fillStyle = "#262626";
		gc.fillRect(left, top, right - left, bottom - top);

		const first_col = Math.max(0, Math.floor(scroll_x / tw));
		const first_row = Math.max(0, Math.floor(scroll_y / th));
		const end_col = Math.min(level.nb_cols, Math.ceil((scroll_x + width / zoom) / tw));
		const end_row = Math.min(level.nb_rows, Math.ceil((scroll_y + height / zoom) / th));
		for (let col = first_col; col < end_col; ++col) {
			for (let row = first_row; row < end_row; ++row) {
				const [x0, y0, x1, y1] = screen(col, row);
				for (const { tile, rotation } of level.get_map_tile(col, row)) this._draw_tile(gc, tile, rotation, x0, y0, x1 - x0, y1 - y0);
			}
		}

		this._draw_zones(gc);
		if (this._show_grid && zoom >= GRID_MIN_ZOOM) this._draw_grid(gc, first_col, first_row, end_col, end_row, screen);
		if (this._show_boxes) this._draw_boxes(gc, first_col, first_row, end_col, end_row);
		this._draw_start(gc);
		if (this._drag?.kind === "zone") this._draw_zone_drag(gc);
		else if (this._mode === "zones") this._draw_zone_cursor(gc);
		else if (this._drag?.kind === "rect") this._draw_rect(gc, screen, first_col, first_row, end_col, end_row);
		else this._draw_hover(gc, screen);
	}

	/** The zones, over the tiles: strong when they are being drawn, light otherwise */
	_draw_zones(gc) {
		const { level, zoom, scroll_x, scroll_y } = this.model;
		const editing = this._mode === "zones";
		for (const { type, x, y, width, height } of level.zones) {
			const [fill, outline] = ZONE_COLORS[type];
			const rect = [(x - scroll_x) * zoom, (y - scroll_y) * zoom, width * zoom, height * zoom];
			gc.globalAlpha = editing ? 1 : 0.55;
			gc.fillStyle = fill;
			gc.fillRect(...rect);
			gc.strokeStyle = outline;
			gc.lineWidth = editing ? 2 : 1;
			gc.strokeRect(rect[0] + 0.5, rect[1] + 0.5, rect[2] - 1, rect[3] - 1);
			gc.globalAlpha = 1;
			if (editing && rect[2] > 50 && rect[3] > 18) {
				gc.fillStyle = "white";
				gc.font = "12px Verdana, sans-serif";
				gc.textBaseline = "top";
				gc.fillText(type, rect[0] + 4, rect[1] + 3);
			}
		}
	}

	/** The rectangle of the zone being drawn, on the grid of the zones */
	_draw_zone_drag(gc) {
		const { zoom, scroll_x, scroll_y, zone_type } = this.model;
		const { from, to } = this._drag;
		const rect = [(Math.min(from[0], to[0]) - scroll_x) * zoom, (Math.min(from[1], to[1]) - scroll_y) * zoom,
			Math.abs(to[0] - from[0]) * zoom, Math.abs(to[1] - from[1]) * zoom];
		const [fill, outline] = ZONE_COLORS[zone_type];
		gc.fillStyle = fill;
		gc.fillRect(...rect);
		gc.strokeStyle = outline;
		gc.lineWidth = 2;
		gc.setLineDash([6, 4]);
		gc.strokeRect(rect[0] + 1, rect[1] + 1, rect[2] - 2, rect[3] - 2);
		gc.setLineDash([]);
	}

	/** A cross where the zone starts, or the zone which would be erased */
	_draw_zone_cursor(gc) {
		if (!this._point || this._drag?.kind === "pan") return;
		const { zoom, scroll_x, scroll_y, zone_type } = this.model;
		const erasing = zone_type === null;
		const zone = erasing ? this.model.level.zone_at(...this._point) : null;
		if (zone) {
			gc.strokeStyle = "#f55";
			gc.lineWidth = 3;
			gc.strokeRect((zone.x - scroll_x) * zoom, (zone.y - scroll_y) * zoom, zone.width * zoom, zone.height * zoom);
		}
		if (erasing) return;
		const [x, y] = this.model.snap_point(...this._window_point_of(this._point));
		gc.strokeStyle = ZONE_COLORS[zone_type][1];
		gc.lineWidth = 1;
		gc.beginPath();
		gc.moveTo((x - scroll_x) * zoom - 8, (y - scroll_y) * zoom);
		gc.lineTo((x - scroll_x) * zoom + 8, (y - scroll_y) * zoom);
		gc.moveTo((x - scroll_x) * zoom, (y - scroll_y) * zoom - 8);
		gc.lineTo((x - scroll_x) * zoom, (y - scroll_y) * zoom + 8);
		gc.stroke();
	}

	/** The point of the screen of a point of the map */
	_window_point_of([x, y]) {
		const { zoom, scroll_x, scroll_y } = this.model;
		return [(x - scroll_x) * zoom, (y - scroll_y) * zoom];
	}

	_draw_tile(gc, tile, rotation, x, y, width, height) {
		if (!rotation) {
			gc.drawImage(tile.sprite.image, x, y, width, height);
			return;
		}
		gc.save();
		gc.translate(x + width / 2, y + height / 2);
		gc.rotate(rotation * Math.PI / 180);
		gc.drawImage(tile.sprite.image, -width / 2, -height / 2, width, height);
		gc.restore();
	}

	_draw_grid(gc, first_col, first_row, end_col, end_row, screen) {
		gc.strokeStyle = "rgba(255, 255, 255, 0.18)";
		gc.lineWidth = 1;
		gc.beginPath();
		const [left, top] = screen(first_col, first_row);
		const right = screen(end_col, 0)[0];
		const bottom = screen(0, end_row)[1];
		for (let col = first_col; col <= end_col; ++col) {
			const x = screen(col, 0)[0] + 0.5;
			gc.moveTo(x, top);
			gc.lineTo(x, bottom);
		}
		for (let row = first_row; row <= end_row; ++row) {
			const y = screen(0, row)[1] + 0.5;
			gc.moveTo(left, y);
			gc.lineTo(right, y);
		}
		gc.stroke();
	}

	_draw_boxes(gc, first_col, first_row, end_col, end_row) {
		const { level, zoom, scroll_x, scroll_y } = this.model;
		gc.strokeStyle = "#4af";
		gc.lineWidth = 2;
		for (let col = first_col; col < end_col; ++col) {
			for (let row = first_row; row < end_row; ++row) {
				for (const { tile, rotation } of level.get_map_tile(col, row)) {
					for (const box of tile_boxes(tile, rotation, col, row, level.tiles_width, level.tiles_height)) {
						// The physics world is in metres, with y going up
						gc.save();
						gc.translate((box.x * 10 - scroll_x) * zoom, (-box.y * 10 - scroll_y) * zoom);
						gc.rotate(-box.angle);
						gc.strokeRect(-box.half_width * 10 * zoom, -box.half_height * 10 * zoom, box.half_width * 20 * zoom, box.half_height * 20 * zoom);
						gc.restore();
					}
				}
			}
		}
	}

	/** An arrow where the car starts, pointing where it looks */
	_draw_start(gc) {
		const { zoom, scroll_x, scroll_y } = this.model;
		const x = (START[0] - scroll_x) * zoom;
		const y = (START[1] - scroll_y) * zoom;
		const size = 25 * zoom;
		gc.save();
		gc.translate(x, y);
		gc.fillStyle = "rgba(255, 220, 0, 0.9)";
		gc.strokeStyle = "black";
		gc.lineWidth = 2;
		gc.beginPath();
		gc.moveTo(size, 0);
		gc.lineTo(-size * 0.6, -size * 0.7);
		gc.lineTo(-size * 0.3, 0);
		gc.lineTo(-size * 0.6, size * 0.7);
		gc.closePath();
		gc.fill();
		gc.stroke();
		gc.restore();
	}

	/** The rectangle being dragged, with the tile in the hand in every cell, as it will be put */
	_draw_rect(gc, screen, first_col, first_row, end_col, end_row) {
		const { from, to, erase } = this._drag;
		const [col0, row0] = [Math.min(from[0], to[0]), Math.min(from[1], to[1])];
		const [col1, row1] = [Math.max(from[0], to[0]), Math.max(from[1], to[1])];
		const { tile } = this.model;
		const erasing = erase || tile === null;
		if (!erasing) {
			gc.globalAlpha = 0.6;
			// Only the cells which are on the screen: the rectangle may be the whole map
			for (let col = Math.max(col0, first_col); col <= Math.min(col1, end_col - 1); ++col) {
				for (let row = Math.max(row0, first_row); row <= Math.min(row1, end_row - 1); ++row) {
					const [x0, y0, x1, y1] = screen(col, row);
					this._draw_tile(gc, this.model.level.tiles[tile], this.model.rotation, x0, y0, x1 - x0, y1 - y0);
				}
			}
			gc.globalAlpha = 1;
		}
		const [x0, y0] = screen(col0, row0);
		const [, , x1, y1] = screen(col1, row1);
		gc.fillStyle = erasing ? "rgba(255, 80, 80, 0.3)" : "rgba(255, 204, 0, 0.12)";
		gc.fillRect(x0, y0, x1 - x0, y1 - y0);
		gc.strokeStyle = erasing ? "#f55" : "#fc0";
		gc.lineWidth = 2;
		gc.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2);
	}

	/** The cell under the mouse, with the tile in the hand as it will be put */
	_draw_hover(gc, screen) {
		if (!this._hover || this._drag?.kind === "pan") return;
		const [col, row] = this._hover;
		const [x0, y0, x1, y1] = screen(col, row);
		const { tile } = this.model;
		if (tile !== null && !this._drag?.erase) {
			gc.globalAlpha = 0.6;
			this._draw_tile(gc, this.model.level.tiles[tile], this.model.rotation, x0, y0, x1 - x0, y1 - y0);
			gc.globalAlpha = 1;
		}
		gc.strokeStyle = this._drag?.erase || tile === null ? "#f55" : "#fc0";
		gc.lineWidth = 2;
		gc.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2);
	}
}
