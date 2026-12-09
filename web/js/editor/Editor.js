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
import { tile_boxes, tile_polygons } from "../PhysicsEngine.js";
import { ZONE_TYPES } from "../Zones.js";
import { checkpoint_direction, checkpoint_middle } from "../Checkpoints.js";
import { MAX_SPAWNS, spawn_direction } from "../Spawns.js";
import { box_from_corners, box_from_wall } from "../Boxes.js";

/** Where the car starts, in pixels of the map (see Car.js) */
const START = [300, 300];
const GRID_MIN_ZOOM = 0.4;
const PALETTE_TILE = 40;
/** The size on the screen of the tile in which the zones are drawn */
const ZONE_CANVAS = 200;
const NO_TAG = "(no tag)";
/** How the zones are shown: the fill and the outline */
const ZONE_COLORS = {
	water: ["rgba(40, 110, 255, 0.40)", "#6af"],
	oil: ["rgba(20, 0, 30, 0.55)", "#c6f"],
	mud: ["rgba(140, 85, 30, 0.55)", "#d96"],
	spring: ["rgba(255, 220, 40, 0.45)", "#fe3"]
};
/** Suggested when a tag is typed. Tags only sort the tiles in the palette: the effects come from the zones of the tiles. */
const KNOWN_TAGS = ["grass", "pavement", "water", "road", "tree", "arrows"];
/** What the tools hide of the canvas: the bar on top, the palette on the left (see style.css) */
const COVERED = { left: 214, top: 42, right: 236 };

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
		/** Inspecting: a click on a cell shows its tile in the panel on the right, and paints nothing (I, or Alt+click) */
		this._inspecting = false;
		this._inspected = null;
		/** The zones of the tiles are shown on the map (Z) */
		this._show_zones = true;
		/** The rectangle being drawn on the tile in the hand: { from, to } in pixels of its picture */
		this._zone_drag = null;
		/** What is edited on the tile in the hand: "zones" or "boxes" (the collision boxes) */
		this._edit_mode = "zones";
		/** The tool for the boxes: "rect", "wall" (a segment and a thickness: any direction) or "erase" */
		this._box_tool = "polygon";
		this._thickness = 4;
		/** The points of the polygon being drawn, and where the mouse is: { points, cursor } or null */
		this._polygon = null;
		this._point = null;
		/** The checkpoints tool (K): the gates are drawn and moved on the map, not the tiles */
		this._gate_mode = false;
		/** The gate which is selected (its place in the course), or null */
		this._gate = null;
		/** The starts tool (S): where the cars start, and which way they look; the game draws who starts where by chance */
		this._spawn_mode = false;
		/** The start place which is selected (its place in the list), or null */
		this._spawn = null;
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
			this._zones_button = button("▦ Zones", "Z: show the zones of water, oil, mud and spring", () => { this._show_zones = !this._show_zones; }),
			button("↻ Rotate", "R", () => this._rotate()),
			this._inspect_button = button("🔍 Inspect", "I: click a cell to see its tile (Alt+click does it too)", () => this._set_inspecting(!this._inspecting)),
			button("Boxes", "B: show the collision boxes", () => { this._show_boxes = !this._show_boxes; }),
			this._gate_button = button("🏁 Checkpoints", "K: draw the gates of the course (drag on the map); the first one is the start line", () => this._set_gate_mode(!this._gate_mode)),
			this._gate_tools = element("span", { className: "gate-tools" },
				this._gate_label = element("strong", { textContent: "" }),
				button("◀ Earlier", "Move the selected gate one place earlier in the course (the numbers follow). Keys: , [ PageUp; or a digit 1-9 for a place. Undo takes it back.", () => this._move_gate(-1)),
				button("Later ▶", "Move the selected gate one place later in the course (the numbers follow). Keys: . ] PageDown. Undo takes it back.", () => this._move_gate(1)),
				button("🗑 Delete", "Remove the selected gate (Delete key). Undo takes it back.", () => this._remove_gate())),
			this._spawn_button = button("🚥 Starts", "S: place the starting places of the cars (drag on the map: the way you drag is the way the car looks). The game draws by chance who starts where.", () => this._set_spawn_mode(!this._spawn_mode)),
			this._spawn_tools = element("span", { className: "gate-tools" },
				this._spawn_label = element("strong", { textContent: "" }),
				button("🗑 Delete", "Remove the selected starting place (Delete key). Undo takes it back.", () => this._remove_spawn())),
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
		this._zone_canvas = element("canvas", { width: ZONE_CANVAS, height: ZONE_CANVAS });
		this._edit_title = element("strong");
		this._zone_types = element("div", { className: "types" }, ...[...ZONE_TYPES, null].map((type) => {
			const choice = element("button", { type: "button", className: "zone " + (type ?? "erase"), textContent: type ?? "erase",
				title: type ? "Draw " + type + ": drag a rectangle on the tile" : "Click a zone of the tile to remove it (Shift does it too)",
				onclick: () => { this.model.zone_type = type; this._refresh(); } });
			choice.dataset.type = type ?? "";
			return choice;
		}));
		this._thickness_input = element("input", { type: "number", min: 1, max: 50, value: this._thickness, title: "Thickness of a wall, in pixels",
			oninput: () => { this._thickness = Math.max(1, Math.min(50, Number(this._thickness_input.value) || 1)); } });
		this._box_tools = element("div", { className: "types" },
			...[["polygon", "polygon", "Click the corners of a wall; double-click, or click the first corner, to close it. For a triangle of wall, like the grey side of tile 40"],
				["wall", "wall", "Drag from one end of a wall to the other: it can go any way, with a thickness"],
				["rect", "rectangle", "Drag between two corners: a box which is not turned"],
				["erase", "erase", "Click a box to remove it (Shift does it too)"]].map(([tool, label, title]) => {
				const choice = element("button", { type: "button", className: "zone box-" + tool, textContent: label, title, onclick: () => { this._box_tool = tool; this._polygon = null; this._refresh(); } });
				choice.dataset.tool = tool;
				return choice;
			}),
			element("label", { className: "thickness" }, "thickness (px) ", this._thickness_input));
		this._edit_tabs = element("div", { className: "tabs" }, ...[["zones", "Zones"], ["boxes", "Collisions"]].map(([mode, label]) => {
			const tab = element("button", { type: "button", textContent: label, onclick: () => { this._edit_mode = mode; this._zone_drag = null; this._polygon = null; this._refresh(); } });
			tab.dataset.mode = mode;
			return tab;
		}));
		this._edit_help = element("p");
		this._zone_choices = element("div", { id: "editor-zones" }, this._edit_tabs, this._zone_types, this._box_tools, this._zone_canvas, this._edit_help);
		this._connect_zone_canvas();
		// Two panels: the palette on the left chooses the tile, the one on the right edits it
		this._palette = element("div", { id: "editor-palette" }, this._tag_filter, this._tiles);
		this._inspector = element("div", { id: "editor-inspector" }, this._edit_title, this._props, this._zone_choices);
		this._root = element("div", { id: "editor" }, bar, this._palette, this._inspector);
		document.body.append(this._root);

		this._fill_tag_lists();
		this._fill_palette();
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
				onclick: () => { this.model.tile = index; this._inspected = null; this._refresh(); }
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
		this._zones_button.classList.toggle("on", this._show_zones);
		this._inspect_button.classList.toggle("on", this._inspecting);
		this._gate_button.classList.toggle("on", this._gate_mode);
		this._gate_tools.style.display = this._gate_mode && this._gate !== null ? "" : "none";
		this._spawn_button.classList.toggle("on", this._spawn_mode);
		this._spawn_tools.style.display = this._spawn_mode && this._spawn !== null ? "" : "none";
		if (this._spawn !== null) this._spawn_label.textContent = " Start " + (this._spawn + 1) + " of " + model.level.spawns.length + ": ";
		if (this._gate !== null) this._gate_label.textContent = " Gate " + (this._gate + 1) + " of " + model.level.checkpoints.length + ": ";
		this._refresh_inspector();
		const [col, row] = this._hover ?? [];
		const cell = this._hover ? model.level.get_cell(col, row) : null;
		let rect = this._drag?.kind === "rect"
			? (Math.abs(this._drag.to[0] - this._drag.from[0]) + 1) + " x " + (Math.abs(this._drag.to[1] - this._drag.from[1]) + 1) + " cells"
			: "";
		const zone = this._point && this._show_zones ? model.level.zone_at(...this._point) : null;
		if (zone) rect = (rect ? rect + " · " : "") + zone.type;
		this._status.textContent = [
			this._gate_mode ? "Checkpoints: " + model.level.checkpoints.length + (this._gate !== null ? " · gate " + (this._gate + 1) + " selected: , or . moves it earlier or later, a digit 1-9 puts it at that place, Delete removes it" : " · drag to draw a gate, click one to select it") : null,
			this._spawn_mode ? "Starts: " + model.level.spawns.length + "/" + MAX_SPAWNS + (this._spawn !== null ? " · start " + (this._spawn + 1) + " selected: drag it to turn it, Delete removes it" : " · drag to place a start (the way you drag is the way the car looks), click one to select it") : null,
			this._gate_mode || this._spawn_mode ? null : rect || (this._hover ? col + "," + row + (cell ? " (" + model.level.tiles[cell[0]].id + ", " + cell[1] + "°)" : " (empty)") : ""),
			Math.round(model.zoom * 100) + "%",
			model.modified ? "● not saved" : "",
			this._message
		].filter(Boolean).join(" · ");
		this._save_button.classList.toggle("modified", model.modified);
	}

	/** The panel on the right: the tile in the hand, big, and what is edited on it */
	_refresh_inspector() {
		const { model } = this;
		const none = model.tile === null;
		this._inspector.classList.toggle("empty", none);
		this._edit_title.textContent = none ? "Eraser: no tile to edit" : "Tile " + model.level.tiles[model.tile].id + (this._inspected ? " (at " + this._inspected.join(",") + ")" : "");
		this._zone_choices.style.display = none ? "none" : "";
		if (none) return;
		const boxes = this._edit_mode === "boxes";
		for (const tab of this._edit_tabs.children) tab.classList.toggle("selected", tab.dataset.mode === this._edit_mode);
		this._zone_types.style.display = boxes ? "none" : "";
		this._box_tools.style.display = boxes ? "" : "none";
		for (const choice of this._zone_types.children) choice.classList.toggle("selected", choice.dataset.type === String(model.zone_type ?? ""));
		for (const choice of this._box_tools.querySelectorAll("button")) choice.classList.toggle("selected", choice.dataset.tool === this._box_tool);
		this._thickness_input.parentElement.style.display = this._box_tool === "wall" ? "" : "none";
		if (!boxes) this._polygon = null;
		this._edit_help.textContent = boxes
			? {
				polygon: "Click the corners of a wall, then double-click (or click the first corner) to close it. Best for a corner or a triangle. The shape is always convex.",
				wall: "Drag from one end of a thin wall to the other. The thickness is how wide the wall is, in pixels (4 for a kerb): the line you drag is its middle.",
				rect: "Drag between two corners: a box which is not turned.",
				erase: "Click a wall to remove it."
			}[this._box_tool] + " They turn with the tile on the map (B shows them)."
			: "Where the tile is water, oil, mud or a spring: drag a rectangle on it. The last one drawn wins; zones turn with the tile (Z shows them).";
		this._draw_zone_canvas();
	}

	_set_inspecting(on) {
		this._inspecting = on;
		if (!on) this._inspected = null;
		this._refresh();
	}

	/** Show the tile of a cell in the panel on the right, and where it is in the palette */
	_inspect(col, row) {
		this.model.pick(col, row);
		this._inspected = this.model.tile === null ? null : [col, row];
		// A filter which hides the tile is taken off, so that the tile can be seen in the palette
		const tile = this.model.tile === null ? null : this.model.level.tiles[this.model.tile];
		if (tile && this._tag_filter.value && !(this._tag_filter.value === NO_TAG ? !tile.tags?.length : tile.tags?.includes(this._tag_filter.value))) {
			this._tag_filter.value = "";
			this._fill_palette();
		}
		this._refresh();
		this._tiles.querySelector(".tile.selected")?.scrollIntoView({ block: "nearest" });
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
		this._tag_title.textContent = "Tags";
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
			} else if (e.button === 0 && this._gate_mode) {
				this._start_gate_drag(x, y);
			} else if (e.button === 0 && this._spawn_mode) {
				this._start_spawn_drag(x, y);
			} else if (e.button === 0 && (e.altKey || this._inspecting)) {
				if (cell) this._inspect(...cell);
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
			} else if (this._drag?.kind === "gate") {
				this._drag.to = this.model.snap_checkpoint_point(...this.model.map_point(x, y));
				this._refresh();
			} else if (this._drag?.kind === "spawn") {
				this._drag.to = this.model.map_point(x, y);
				this._refresh();
			} else if (this._drag?.kind === "rect") {
				// Outside of the map, the rectangle ends at its edge
				this._drag.to = this.model.cell_clamped(x, y);
				this._refresh();
			}
			this._point = this.model.cell_at(x, y) ? this.model.map_point(x, y) : null;
			if (cell?.join() !== this._hover?.join()) {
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
			if (this._drag?.kind === "gate" && e.type === "pointerup") this._end_gate_drag();
			if (this._drag?.kind === "spawn" && e.type === "pointerup") this._end_spawn_drag();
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
			else if (key === "escape" && (this._drag || this._polygon)) this._act(e, () => { this._drag = null; this._polygon = null; this._refresh(); });
			else if (this._spawn_mode && this._spawn !== null && (key === "delete" || key === "backspace")) this._act(e, () => this._remove_spawn());
			else if (this._spawn_mode && this._spawn !== null && key === "escape") this._act(e, () => { this._spawn = null; this._refresh(); });
			else if (key === "s") this._act(e, () => this._set_spawn_mode(!this._spawn_mode));
			else if (this._gate_mode && this._gate !== null && (key === "delete" || key === "backspace")) this._act(e, () => this._remove_gate());
			else if (this._gate_mode && this._gate !== null && ["[", ",", "pageup"].includes(key)) this._act(e, () => this._move_gate(-1));
			else if (this._gate_mode && this._gate !== null && ["]", ".", "pagedown"].includes(key)) this._act(e, () => this._move_gate(1));
			// The number of the place, on any keyboard (the digit row of a French one needs Shift: the code of the key is read)
			else if (this._gate_mode && this._gate !== null && /^(Digit|Numpad)[1-9]$/.test(e.code)) this._act(e, () => this._move_gate_to(Number(e.code.at(-1)) - 1));
			else if (this._gate_mode && this._gate !== null && key === "escape") this._act(e, () => { this._gate = null; this._refresh(); });
			else if (key === "k") this._act(e, () => this._set_gate_mode(!this._gate_mode));
			else if (key === "enter" && this._polygon) this._act(e, () => this._close_polygon());
			else if (key === "z") this._act(e, () => { this._show_zones = !this._show_zones; });
			else if (key === "r") this._act(e, () => this._rotate(e.shiftKey ? -90 : 90));
			else if (key === "b") this._act(e, () => { this._show_boxes = !this._show_boxes; });
			else if (key === "g") this._act(e, () => { this._show_grid = !this._show_grid; });
			else if (key === "i") this._act(e, () => this._set_inspecting(!this._inspecting));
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

		if (this._show_zones) this._draw_zones(gc, first_col, first_row, end_col, end_row, screen);
		if (this._show_grid && zoom >= GRID_MIN_ZOOM) this._draw_grid(gc, first_col, first_row, end_col, end_row, screen);
		if (this._show_boxes) this._draw_boxes(gc, first_col, first_row, end_col, end_row);
		this._draw_start(gc);
		this._draw_gates(gc);
		this._draw_spawns(gc);
		if (this._drag?.kind === "rect") this._draw_rect(gc, screen, first_col, first_row, end_col, end_row);
		else if (!this._gate_mode && !this._spawn_mode) this._draw_hover(gc, screen);
	}

	/************************** Checkpoints **************************/

	_set_gate_mode(on) {
		this._gate_mode = on;
		if (on) this._spawn_mode = false;
		this._spawn = null;
		this._gate = null;
		this._drag = null;
		this._refresh();
	}

	/** A point of the map, in pixels, as a point of the screen */
	_screen_point([x, y]) {
		const { zoom, scroll_x, scroll_y } = this.model;
		return [(x - scroll_x) * zoom, (y - scroll_y) * zoom];
	}

	/** What is under a point of the screen: an end of a gate, the middle part of a gate, or nothing; the last gates are on top */
	_gate_at(x, y) {
		const near = (p) => Math.hypot(p[0] - x, p[1] - y) <= 9;
		const gates = this.model.level.checkpoints;
		for (let i = gates.length - 1; i >= 0; --i) {
			const [a, b] = [this._screen_point(gates[i].a), this._screen_point(gates[i].b)];
			if (near(a)) return { index: i, end: "a" };
			if (near(b)) return { index: i, end: "b" };
		}
		for (let i = gates.length - 1; i >= 0; --i) {
			const [a, b] = [this._screen_point(gates[i].a), this._screen_point(gates[i].b)];
			const length2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
			const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / length2));
			if (Math.hypot(a[0] + t * (b[0] - a[0]) - x, a[1] + t * (b[1] - a[1]) - y) <= 10) return { index: i, end: null };
		}
		return null;
	}

	_start_gate_drag(x, y) {
		const found = this._gate_at(x, y);
		const point = this.model.snap_checkpoint_point(...this.model.map_point(x, y));
		if (found) {
			this._gate = found.index;
			const { a, b } = this.model.level.checkpoints[found.index];
			// An end is moved by itself; the middle moves the whole gate
			this._drag = { kind: "gate", index: found.index, end: found.end, a: [...a], b: [...b], start: point, to: point };
		} else {
			this._gate = null;
			this._drag = { kind: "gate", index: null, start: point, to: point };
		}
		this._refresh();
	}

	/** The gate being dragged, as it would be if the button was released now: { a, b } */
	_dragged_gate() {
		const { index, end, a, b, start, to } = this._drag;
		if (index === null) return { a: start, b: to };
		const [dx, dy] = [to[0] - start[0], to[1] - start[1]];
		const moved = (p) => [p[0] + dx, p[1] + dy];
		if (end === "a") return { a: moved(a), b };
		if (end === "b") return { a, b: moved(b) };
		return { a: moved(a), b: moved(b) };
	}

	_end_gate_drag() {
		const { index } = this._drag;
		const { a, b } = this._dragged_gate();
		if (index === null) {
			if (this.model.add_checkpoint(a, b)) this._gate = this.model.level.checkpoints.length - 1;
		} else {
			// A whole gate moved off the map, or an end moved onto the other: nothing changes (the model refuses)
			this.model.move_checkpoint(index, a, b);
		}
	}

	_remove_gate() {
		if (this._gate !== null && this.model.remove_checkpoint(this._gate)) this._gate = null;
		this._refresh();
	}

	/** The selected gate goes to a place of the course (0 is the first); the others move up or down */
	_move_gate_to(place) {
		if (this._gate !== null && this.model.reorder_checkpoint(this._gate, place)) this._gate = place;
		this._refresh();
	}

	_move_gate(step) {
		if (this._gate !== null && this.model.reorder_checkpoint(this._gate, this._gate + step)) this._gate += step;
		this._refresh();
	}

	/** The gates of the course: numbered, with an arrow which shows the way (the first is the start line) */
	_draw_gates(gc) {
		const gates = this.model.level.checkpoints.map((gate, i) => (this._drag?.kind === "gate" && this._drag.index === i) ? this._dragged_gate() : gate);
		const preview = this._drag?.kind === "gate" && this._drag.index === null ? [this._dragged_gate()] : [];
		gc.save();
		gc.lineCap = "round";
		[...gates, ...preview].forEach((gate, i) => {
			const is_preview = i >= gates.length;
			const selected = this._gate_mode && i === this._gate;
			const [a, b] = [this._screen_point(gate.a), this._screen_point(gate.b)];
			const colour = is_preview ? "#fff" : i === 0 ? "#3f6" : selected ? "#fe3" : "#4df";
			gc.globalAlpha = this._gate_mode ? 1 : 0.7;
			gc.strokeStyle = "rgba(0, 0, 0, 0.6)";
			gc.lineWidth = 6;
			gc.beginPath(); gc.moveTo(...a); gc.lineTo(...b); gc.stroke();
			gc.strokeStyle = colour;
			gc.lineWidth = selected ? 4 : 3;
			gc.setLineDash(is_preview ? [6, 4] : []);
			gc.beginPath(); gc.moveTo(...a); gc.lineTo(...b); gc.stroke();
			gc.setLineDash([]);
			// The way of the course: an arrow from the middle
			const [mx, my] = this._screen_point(checkpoint_middle(gate));
			const [dx, dy] = checkpoint_direction(gate);
			const tip = [mx + dx * 22, my + dy * 22];
			gc.strokeStyle = colour;
			gc.lineWidth = 3;
			gc.beginPath();
			gc.moveTo(mx, my); gc.lineTo(...tip);
			gc.moveTo(tip[0] - dx * 8 - dy * 6, tip[1] - dy * 8 + dx * 6); gc.lineTo(...tip); gc.lineTo(tip[0] - dx * 8 + dy * 6, tip[1] - dy * 8 - dx * 6);
			gc.stroke();
			if (this._gate_mode) {
				gc.fillStyle = colour;
				for (const end of [a, b]) { gc.beginPath(); gc.arc(end[0], end[1], 5, 0, 2 * Math.PI); gc.fill(); }
			}
			if (!is_preview) {
				gc.font = "bold 14px sans-serif";
				gc.textAlign = "center";
				gc.textBaseline = "middle";
				gc.fillStyle = "rgba(0, 0, 0, 0.7)";
				gc.beginPath(); gc.arc(mx - dx * 14, my - dy * 14, 10, 0, 2 * Math.PI); gc.fill();
				gc.fillStyle = colour;
				gc.fillText(String(i + 1), mx - dx * 14, my - dy * 14 + 1);
			}
		});
		gc.restore();
	}

	/** The zones of the tiles, over them, turned as the tiles are */
	_draw_zones(gc, first_col, first_row, end_col, end_row, screen) {
		const { level, zoom } = this.model;
		for (let col = first_col; col < end_col; ++col) {
			for (let row = first_row; row < end_row; ++row) {
				const [top] = level.get_map_tile(col, row);
				if (!top?.tile.zones.length) continue;
				const [x0, y0, x1, y1] = screen(col, row);
				gc.save();
				gc.translate((x0 + x1) / 2, (y0 + y1) / 2);
				gc.rotate(top.rotation * Math.PI / 180);
				gc.scale(zoom, zoom);
				gc.translate(-level.tiles_width / 2, -level.tiles_height / 2);
				this._fill_zones(gc, top.tile.zones, 0.6, 1 / zoom);
				gc.restore();
			}
		}
	}

	/** Rectangles of zones, in the coordinates of the context */
	_fill_zones(gc, zones, alpha, line_width) {
		gc.globalAlpha = alpha;
		for (const { type, x, y, width, height } of zones) {
			const [fill, outline] = ZONE_COLORS[type];
			gc.fillStyle = fill;
			gc.fillRect(x, y, width, height);
			gc.strokeStyle = outline;
			gc.lineWidth = line_width;
			gc.strokeRect(x + line_width / 2, y + line_width / 2, width - line_width, height - line_width);
		}
		gc.globalAlpha = 1;
	}

	/************************** Zones of the tile in the hand **************************/

	/** The tile in the hand, big, with its zones and its boxes, and what is being drawn */
	_draw_zone_canvas() {
		const { model } = this;
		if (model.tile === null) return;
		const tile = model.level.tiles[model.tile];
		const boxes = this._edit_mode === "boxes";
		const gc = this._zone_canvas.getContext("2d");
		const scale = ZONE_CANVAS / model.level.tiles_width;
		const line = 1 / scale * 2;
		gc.clearRect(0, 0, ZONE_CANVAS, ZONE_CANVAS);
		gc.imageSmoothingEnabled = false;
		gc.drawImage(tile.sprite.image, 0, 0, ZONE_CANVAS, ZONE_CANVAS);
		gc.save();
		gc.scale(scale, scale);
		this._fill_zones(gc, tile.zones, boxes ? 0.45 : 1, line);
		this._stroke_boxes(gc, tile.collision_boxes, boxes ? 1 : 0.5, line, boxes);
		this._stroke_polygons(gc, tile.collision_polygons.map(({ points }) => points), boxes ? 1 : 0.5, line, boxes);
		if (this._polygon) this._draw_polygon_in_progress(gc, line);
		if (this._zone_drag) {
			const { from, to } = this._zone_drag;
			gc.setLineDash([3, 2]);
			if (boxes) {
				this._stroke_boxes(gc, [this._box_between(from, to)], 1, line, true);
			} else if (model.zone_type) {
				this._fill_zones(gc, [{ type: model.zone_type, x: Math.min(from[0], to[0]), y: Math.min(from[1], to[1]),
					width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1]) }], 1, line);
			}
		}
		gc.restore();
	}

	/** The box which the tool in the hand would make between two points of the picture */
	_box_between(from, to) {
		return this._box_tool === "rect" ? box_from_corners(from, to) : box_from_wall(from, to, this._thickness);
	}

	/** Polygons (lists of points) in the coordinates of the context */
	_stroke_polygons(gc, polygons, alpha, line_width, filled) {
		gc.globalAlpha = alpha;
		gc.strokeStyle = "#4af";
		gc.fillStyle = "rgba(60, 160, 255, 0.35)";
		gc.lineWidth = line_width;
		for (const points of polygons) {
			gc.beginPath();
			points.forEach(([x, y], i) => i ? gc.lineTo(x, y) : gc.moveTo(x, y));
			gc.closePath();
			if (filled) gc.fill();
			gc.stroke();
		}
		gc.globalAlpha = 1;
	}

	/** The corners clicked so far, joined, and a line to the mouse */
	_draw_polygon_in_progress(gc, line) {
		const { points, cursor } = this._polygon;
		gc.strokeStyle = "#fc0";
		gc.fillStyle = "#fc0";
		gc.lineWidth = line;
		gc.setLineDash([3, 2]);
		gc.beginPath();
		points.forEach(([x, y], i) => i ? gc.lineTo(x, y) : gc.moveTo(x, y));
		if (cursor) gc.lineTo(...cursor);
		gc.stroke();
		gc.setLineDash([]);
		for (const [x, y] of points) {
			gc.beginPath();
			gc.arc(x, y, line * 1.5, 0, 2 * Math.PI);
			gc.fill();
		}
	}

	/** The polygon being drawn is finished (or given up when it makes no surface) */
	_close_polygon() {
		if (this._polygon) this.model.add_polygon(this._polygon.points);
		this._polygon = null;
		this._refresh();
	}

	/** Boxes in the coordinates of the context: the rectangle, turned around its centre */
	_stroke_boxes(gc, boxes, alpha, line_width, filled) {
		gc.globalAlpha = alpha;
		gc.strokeStyle = "#4af";
		gc.fillStyle = "rgba(60, 160, 255, 0.35)";
		gc.lineWidth = line_width;
		for (const { x, y, width, height, angle = 0 } of boxes) {
			gc.save();
			gc.translate(x, y);
			gc.rotate(angle * Math.PI / 180);
			if (filled) gc.fillRect(-width / 2, -height / 2, width, height);
			gc.strokeRect(-width / 2, -height / 2, width, height);
			gc.restore();
		}
		gc.globalAlpha = 1;
	}

	_connect_zone_canvas() {
		const canvas = this._zone_canvas;
		const point = (e) => {
			const box = canvas.getBoundingClientRect();
			const scale = this.model.level.tiles_width / box.width;
			return [(e.clientX - box.left) * scale, (e.clientY - box.top) * scale];
		};
		const snap = (e) => this._edit_mode === "boxes" ? this.model.snap_box_point(...point(e)) : this.model.snap_tile_point(...point(e));
		canvas.addEventListener("pointerdown", (e) => {
			if (e.button !== 0 || this.model.tile === null) return;
			canvas.setPointerCapture(e.pointerId);
			if (this._edit_mode === "boxes") {
				if (e.shiftKey || this._box_tool === "erase") {
					this.model.remove_box_at(...point(e));
				} else if (this._box_tool === "polygon") {
					const clicked = snap(e);
					const points = this._polygon?.points ?? [];
					// Clicking the first corner again closes the polygon
					if (points.length >= 3 && Math.hypot(clicked[0] - points[0][0], clicked[1] - points[0][1]) < 3) this._close_polygon();
					else this._polygon = { points: [...points, clicked], cursor: clicked };
				} else {
					this._zone_drag = { from: snap(e), to: snap(e) };
				}
			} else if (e.shiftKey || this.model.zone_type === null) {
				this.model.remove_zone_at(...point(e));
			} else {
				this._zone_drag = { from: snap(e), to: snap(e) };
			}
			this._refresh();
		});
		canvas.addEventListener("dblclick", () => this._close_polygon());
		canvas.addEventListener("pointermove", (e) => {
			if (this._polygon) {
				this._polygon.cursor = snap(e);
				this._refresh();
			}
			if (!this._zone_drag) return;
			this._zone_drag.to = snap(e);
			this._refresh();
		});
		const release = (e) => {
			if (this._zone_drag && e.type === "pointerup") {
				const { from, to } = this._zone_drag;
				if (this._edit_mode === "boxes") {
					if (this._box_tool === "rect") this.model.add_box_rect(from, to);
					else this.model.add_box_wall(from, to, this._thickness);
				} else {
					this.model.add_zone(from, to);
				}
			}
			this._zone_drag = null;
			this._refresh();
		};
		canvas.addEventListener("pointerup", release);
		canvas.addEventListener("pointercancel", release);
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
					for (const points of tile_polygons(tile, rotation, col, row, level.tiles_width, level.tiles_height)) {
						gc.beginPath();
						points.forEach(({ x, y }, i) => {
							const screen = [(x * 10 - scroll_x) * zoom, (-y * 10 - scroll_y) * zoom];
							if (i) gc.lineTo(...screen); else gc.moveTo(...screen);
						});
						gc.closePath();
						gc.stroke();
					}
				}
			}
		}
	}

	/************************** Starting places **************************/

	_set_spawn_mode(on) {
		this._spawn_mode = on;
		if (on) this._gate_mode = false;
		this._gate = null;
		this._spawn = null;
		this._drag = null;
		this._refresh();
	}

	/** The way a new start looks when it is only clicked: the way of the start line, or to the right */
	_default_spawn_angle() {
		const [first] = this.model.level.checkpoints;
		if (!first) return 0;
		const [dx, dy] = checkpoint_direction(first);
		return Math.round(Math.atan2(dy, dx) * 180 / Math.PI);
	}

	_spawn_at(x, y) {
		const spawns = this.model.level.spawns;
		for (let i = spawns.length - 1; i >= 0; --i) {
			const [sx, sy] = this._screen_point([spawns[i].x, spawns[i].y]);
			if (Math.hypot(sx - x, sy - y) <= 16) return i;
		}
		return null;
	}

	_start_spawn_drag(x, y) {
		const found = this._spawn_at(x, y);
		const at = this.model.map_point(x, y);
		this._spawn = found;
		this._drag = { kind: "spawn", index: found, from: found === null ? at : [this.model.level.spawns[found].x, this.model.level.spawns[found].y], to: at, screen: [x, y] };
		this._refresh();
	}

	/** The start being dragged, as it would be if the button was released now */
	_dragged_spawn() {
		const { index, from, to } = this._drag;
		const current = index === null ? null : this.model.level.spawns[index];
		const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
		// A click without a drag keeps the way (or takes the way of the start line, for a new one)
		const degrees = Math.hypot(dx, dy) * this.model.zoom < 12 ? (current ? current.angle : this._default_spawn_angle()) : Math.atan2(dy, dx) * 180 / Math.PI;
		return this.model.snap_spawn(from[0], from[1], degrees);
	}

	_end_spawn_drag() {
		const { index } = this._drag;
		const spawn = this._dragged_spawn();
		if (index === null) {
			if (this.model.add_spawn(spawn)) this._spawn = this.model.level.spawns.length - 1;
		} else this.model.move_spawn(index, spawn);
	}

	_remove_spawn() {
		if (this._spawn !== null && this.model.remove_spawn(this._spawn)) this._spawn = null;
		this._refresh();
	}

	/** The starting places: an arrow where a car starts, pointing where it looks, with its number */
	_draw_spawns(gc) {
		const { zoom } = this.model;
		const dragging = this._drag?.kind === "spawn";
		const spawns = this.model.level.spawns.map((spawn, i) => dragging && this._drag.index === i ? this._dragged_spawn() : spawn);
		if (dragging && this._drag.index === null) spawns.push(this._dragged_spawn());
		gc.save();
		spawns.forEach((spawn, i) => {
			const is_preview = i >= this.model.level.spawns.length;
			const selected = this._spawn_mode && i === this._spawn;
			const [x, y] = this._screen_point([spawn.x, spawn.y]);
			const [dx, dy] = spawn_direction(spawn);
			const size = Math.max(12, 18 * zoom);
			gc.globalAlpha = this._spawn_mode ? 1 : 0.7;
			gc.save();
			gc.translate(x, y);
			gc.rotate(Math.atan2(dy, dx));
			gc.fillStyle = is_preview ? "rgba(255, 255, 255, 0.8)" : selected ? "#fe3" : "#f93";
			gc.strokeStyle = "black";
			gc.lineWidth = 2;
			gc.beginPath();
			gc.moveTo(size, 0); gc.lineTo(-size * 0.6, -size * 0.7); gc.lineTo(-size * 0.3, 0); gc.lineTo(-size * 0.6, size * 0.7);
			gc.closePath();
			gc.fill();
			gc.stroke();
			gc.restore();
			if (!is_preview) {
				gc.font = "bold 13px sans-serif";
				gc.textAlign = "center";
				gc.textBaseline = "middle";
				gc.fillStyle = "black";
				gc.fillText(String(i + 1), x - dx * size * 0.1, y - dy * size * 0.1 + 1);
			}
		});
		gc.restore();
	}

	/** An arrow where the car starts, pointing where it looks */
	_draw_start(gc) {
		// With starting places of the level, the old fixed start is not used
		if (this.model.level.spawns.length) return;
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
		if (this._inspected) {
			// The cell which was clicked: its tile is the one in the panel on the right
			const [x0, y0, x1, y1] = screen(...this._inspected);
			gc.strokeStyle = "#4df";
			gc.lineWidth = 3;
			gc.strokeRect(x0 + 1.5, y0 + 1.5, x1 - x0 - 3, y1 - y0 - 3);
		}
		if (!this._hover || this._drag?.kind === "pan") return;
		const [col, row] = this._hover;
		const [x0, y0, x1, y1] = screen(col, row);
		const { tile } = this.model;
		if (this._inspecting) {
			gc.strokeStyle = "#4df";
			gc.lineWidth = 1;
			gc.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
			return;
		}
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
