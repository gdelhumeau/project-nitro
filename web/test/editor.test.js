import test from "node:test";
import assert from "node:assert/strict";
import { SmallLevel as Level } from "./helpers.js";
import { EditorModel, MAX_ZOOM, MIN_ZOOM, normalize_tag } from "../js/editor/EditorModel.js";

const TILESET = {
	version: 1, tile_width: 50, tile_height: 50,
	tiles: [{ image: "a.png", tags: ["grass"] }, { image: "b.png", collision_boxes: [{ x: 1, y: 2, width: 3, height: 4, angle: 0.5 }] }, { image: "c.png" }]
};

/** A map of 4 x 3 cells with the tile 0 everywhere, except an empty cell at 3,2 */
function model() {
	const level = new Level();
	const cells = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => [0, 0]));
	cells[2][3] = null;
	level.load_json({ version: 1, tileset: "default", cols: 4, rows: 3, cells }, TILESET);
	return new EditorModel(level);
}

const stroke = (m, ...cells) => {
	m.begin_stroke();
	for (const [col, row] of cells) m.paint(col, row);
	return m.end_stroke();
};

test("a level gives back what it was given, once its cells have been changed", () => {
	const { level } = model();
	assert.deepEqual(level.to_json().cells[2], [["T0", 0], ["T0", 0], ["T0", 0], null], "the file says the id of the tile");
	level.set_cell(3, 2, [2, 270]);
	level.set_cell(0, 0, null);
	assert.deepEqual(level.to_json(), {
		version: 2, tileset: "default", cols: 4, rows: 3,
		cells: [[null, ["T0", 0], ["T0", 0], ["T0", 0]], [["T0", 0], ["T0", 0], ["T0", 0], ["T0", 0]], [["T0", 0], ["T0", 0], ["T0", 0], ["T2", 270]]]
	});
	assert.throws(() => level.set_cell(4, 0, null), /No cell/);
	assert.throws(() => level.set_cell(0, 0, [9, 0]), /No tile/);
});

test("the cell under the cursor follows the zoom and the scrolling", () => {
	const m = model();
	assert.deepEqual(m.cell_at(0, 0), [0, 0]);
	assert.deepEqual(m.cell_at(120, 60), [2, 1]);
	assert.equal(m.cell_at(-1, 10), null);
	assert.equal(m.cell_at(200, 10), null, "4 cells of 50 pixels end at 200");
	m.zoom = 2;
	m.scroll_x = 100;
	assert.deepEqual(m.cell_at(0, 0), [2, 0]);
	assert.deepEqual(m.cell_at(99, 100), [2, 1]);
	assert.deepEqual(m.cell_at(100, 50), [3, 0]);
});

test("zooming keeps the point under the cursor where it is, within limits", () => {
	const m = model();
	m.scroll_x = 30;
	const before = m.map_point(70, 40);
	m.zoom_at(70, 40, 1.5);
	assert.equal(m.zoom, 1.5);
	assert.deepEqual(m.map_point(70, 40).map((n) => Math.round(n * 1e6) / 1e6), before);
	m.zoom_at(0, 0, 1000);
	assert.equal(m.zoom, MAX_ZOOM);
	m.zoom_at(0, 0, 1e-6);
	assert.equal(m.zoom, MIN_ZOOM);
});

test("panning moves the map by pixels of the screen, whatever the zoom", () => {
	const m = model();
	m.zoom = 2;
	m.pan(40, -20);
	assert.deepEqual([m.scroll_x, m.scroll_y], [-20, 10]);
	assert.deepEqual(m.cell_at(40, 0), [0, 0], "what was at the screen corner has moved 40 pixels to the right");
});

test("fit shows the whole map, in the middle", () => {
	const m = model();
	m.fit(800, 600);
	assert.equal(m.zoom, 4, "a map of 200 x 150 pixels is shown as big as can be");
	const bigger = new EditorModel(Object.assign(new Level(), m.level, { nb_cols: 40, nb_rows: 40 }));
	bigger.fit(1000, 500);
	assert.equal(bigger.zoom, 0.25);
	assert.deepEqual(bigger.map_point(500, 250), [1000, 1000], "the middle of the screen is the middle of the map");
});

test("fit keeps the map out of the bands covered by the tools", () => {
	const m = model();
	m.level.nb_cols = 40;
	m.level.nb_rows = 40;
	m.fit(1000, 600, { left: 200, top: 100 });
	assert.equal(m.zoom, 0.25, "the free area is 800 x 500 pixels, the map 2000 x 2000");
	assert.deepEqual(m.map_point(600, 350), [1000, 1000], "the middle of the free area is the middle of the map");
	assert.equal(m.map_point(200, 100)[1], 0, "the map, which is the limit here, starts at the top of the free area");
	assert.ok(m.map_point(200, 100)[0] < 0, "and it is centred in the width, where it has room");
});

test("painting puts the tile in the hand, with its rotation, and erasing empties the cell", () => {
	const m = model();
	m.tile = 2;
	m.rotate();
	assert.equal(stroke(m, [1, 1], [3, 2]), 2);
	assert.deepEqual(m.level.get_cell(1, 1), [2, 90]);
	assert.deepEqual(m.level.get_cell(3, 2), [2, 90]);
	m.begin_stroke();
	m.paint(1, 1, true);
	m.end_stroke();
	assert.equal(m.level.get_cell(1, 1), null);
	m.tile = null;
	stroke(m, [0, 0]);
	assert.equal(m.level.get_cell(0, 0), null, "no tile in the hand erases");
});

test("one undo takes back a whole stroke, and redo does it again", () => {
	const m = model();
	m.tile = 1;
	stroke(m, [0, 0], [1, 0], [2, 0]);
	stroke(m, [0, 0]);
	assert.equal(stroke(m, [0, 0]), 0, "the same tile again changes nothing");
	assert.equal(m.can_undo(), true);
	m.undo();
	m.undo();
	assert.deepEqual([0, 1, 2].map((col) => m.level.get_cell(col, 0)), [[0, 0], [0, 0], [0, 0]]);
	assert.equal(m.can_undo(), false);
	m.redo();
	assert.deepEqual([0, 1, 2].map((col) => m.level.get_cell(col, 0)), [[1, 0], [1, 0], [1, 0]]);
	m.redo();
	assert.equal(m.can_redo(), false);
});

test("a cell painted twice in a stroke goes back to what it was before the stroke", () => {
	const m = model();
	m.tile = 1;
	m.begin_stroke();
	m.paint(0, 0);
	m.tile = 2;
	m.paint(0, 0);
	m.end_stroke();
	assert.deepEqual(m.level.get_cell(0, 0), [2, 0]);
	m.undo();
	assert.deepEqual(m.level.get_cell(0, 0), [0, 0]);
});

test("a new change forgets what could be redone", () => {
	const m = model();
	m.tile = 1;
	stroke(m, [0, 0]);
	m.undo();
	assert.equal(m.can_redo(), true);
	stroke(m, [1, 1]);
	assert.equal(m.can_redo(), false);
});

test("the level is modified from the first change until it is saved, or the changes are undone", () => {
	const m = model();
	assert.equal(m.modified, false);
	m.tile = 1;
	stroke(m, [0, 0]);
	assert.equal(m.modified, true);
	m.undo();
	assert.equal(m.modified, false);
	m.redo();
	m.mark_saved();
	assert.equal(m.modified, false);
	m.undo();
	assert.equal(m.modified, true, "the saved level is not the one on the screen any more");
});

test("the pipette takes the tile and the rotation of a cell, or the eraser of an empty one", () => {
	const m = model();
	m.level.set_cell(2, 1, [2, 180]);
	m.pick(2, 1);
	assert.deepEqual([m.tile, m.rotation], [2, 180]);
	m.pick(3, 2);
	assert.deepEqual([m.tile, m.rotation], [null, 0]);
});

test("a rotation goes round by quarter turns", () => {
	const m = model();
	m.rotate();
	m.rotate();
	m.rotate();
	assert.equal(m.rotation, 270);
	m.rotate();
	assert.equal(m.rotation, 0);
	m.rotate(-90);
	assert.equal(m.rotation, 270);
});

test("a stroke must have begun to paint", () => {
	assert.throws(() => model().paint(0, 0), /No stroke/);
});

test("a rectangle is painted between two corners, whichever way they are given, in one stroke", () => {
	const m = model();
	m.tile = 2;
	m.begin_stroke();
	m.paint_rect(2, 2, 1, 0);
	assert.equal(m.end_stroke(), 6, "2 columns by 3 rows");
	const painted = [];
	for (let row = 0; row < 3; ++row) for (let col = 0; col < 4; ++col) if (m.level.get_cell(col, row)?.[0] === 2) painted.push([col, row]);
	assert.deepEqual(painted, [[1, 0], [2, 0], [1, 1], [2, 1], [1, 2], [2, 2]]);
	m.undo();
	assert.equal(m.level.get_cell(1, 0)[0], 0);
	assert.equal(m.level.get_cell(2, 2)[0], 0);
});

test("a rectangle of one cell is a click, and shift erases the whole rectangle", () => {
	const m = model();
	m.tile = 1;
	m.begin_stroke();
	m.paint_rect(3, 1, 3, 1);
	assert.equal(m.end_stroke(), 1);
	m.begin_stroke();
	m.paint_rect(0, 0, 1, 1, true);
	assert.equal(m.end_stroke(), 4);
	assert.deepEqual([m.level.get_cell(0, 0), m.level.get_cell(1, 1), m.level.get_cell(2, 0)], [null, null, [0, 0]]);
});

test("the cell under a point outside of the map is the nearest cell of the map", () => {
	const m = model();
	assert.deepEqual(m.cell_clamped(-500, -500), [0, 0]);
	assert.deepEqual(m.cell_clamped(5000, 70), [3, 1]);
	assert.deepEqual(m.cell_clamped(120, 9999), [2, 2]);
	assert.deepEqual(m.cell_clamped(120, 60), [2, 1], "inside, it is the cell under the point");
});

test("the tags of a tile change, in the history of the cells", () => {
	const m = model();
	m.tile = 1;
	stroke(m, [0, 0]);
	assert.equal(m.set_tags(0, ["grass", "mud"]), true);
	assert.deepEqual(m.level.tiles[0].tags, ["grass", "mud"]);
	assert.equal(m.set_tags(0, ["grass", "mud", "mud"]), false, "the same tags change nothing");
	m.undo();
	assert.deepEqual(m.level.tiles[0].tags, ["grass"]);
	assert.deepEqual(m.level.get_cell(0, 0), [1, 0], "the cells were painted before the tags: they stay");
	m.undo();
	assert.deepEqual(m.level.get_cell(0, 0), [0, 0]);
	m.redo();
	m.redo();
	assert.deepEqual(m.level.tiles[0].tags, ["grass", "mud"]);
	assert.deepEqual(m.level.get_cell(0, 0), [1, 0]);
});

test("the tags and the map are saved apart", () => {
	const m = model();
	m.tile = 1;
	stroke(m, [0, 0]);
	m.set_tags(2, ["water"]);
	assert.deepEqual([m.level_modified, m.tileset_modified, m.modified], [true, true, true]);
	m.mark_saved();
	assert.deepEqual([m.level_modified, m.tileset_modified, m.modified], [false, true, true]);
	m.mark_tileset_saved();
	assert.equal(m.modified, false);
	m.undo();
	assert.deepEqual([m.level_modified, m.tileset_modified], [false, true], "the undo of the tags: the tile set is not the saved one");
});

test("the tile set is written back whole, with the new tags and without the empty ones", () => {
	const { level } = model();
	level.set_tags(0, []);
	level.set_tags(1, ["oil"]);
	const written = level.to_tileset_json();
	assert.deepEqual(written.tiles[0], { id: "T0", image: "a.png" });
	assert.deepEqual(written.tiles[1], { id: "T1", image: "b.png", tags: ["oil"], collision_boxes: [{ x: 1, y: 2, width: 3, height: 4, angle: 0.5 }] });
	assert.deepEqual(TILESET.tiles[0].tags, ["grass"], "what was given to the level is not changed");
	assert.throws(() => level.set_tags(9, []), /No tile/);
});

test("a tag is lower case letters, digits, - and _", () => {
	assert.equal(normalize_tag("  Water "), "water");
	assert.equal(normalize_tag("mud_2-b"), "mud_2-b");
	for (const wrong of ["", "  ", "two words", "a/b", "é", "<b>"]) assert.equal(normalize_tag(wrong), null, JSON.stringify(wrong));
});

test("a point of a tile is put on the grid of the zones, inside the tile", () => {
	const m = model();
	assert.deepEqual(m.snap_tile_point(12, 13), [10, 15]);
	assert.deepEqual(m.snap_tile_point(-40, 9999), [0, 50], "the tile is 50 x 50 pixels");
	assert.deepEqual(m.snap_tile_point(5000, 7), [50, 5]);
});

test("a zone is drawn on the tile in the hand between two points, whichever way, with the type in the hand, and undone", () => {
	const m = model();
	m.zone_type = "oil";
	assert.equal(m.add_zone([45, 40], [10, 5]), true);
	assert.deepEqual(m.level.tiles[0].zones, [{ type: "oil", x: 10, y: 5, width: 35, height: 35 }]);
	assert.equal(m.add_zone([10, 10], [10, 40]), false, "no width: no zone");
	m.zone_type = null;
	assert.equal(m.add_zone([0, 0], [50, 50]), false, "the eraser draws nothing");
	m.zone_type = "mud";
	m.tile = null;
	assert.equal(m.add_zone([0, 0], [50, 50]), false, "the eraser of tiles has no zone");
	assert.equal(m.undo(), "zones");
	assert.deepEqual(m.level.tiles[0].zones, []);
	assert.equal(m.redo(), "zones");
	assert.equal(m.level.tiles[0].zones.length, 1);
});

test("erasing takes the zone which is seen, and an undo puts it back at its place", () => {
	const m = model();
	m.zone_type = "water";
	m.add_zone([0, 0], [30, 30]);
	m.zone_type = "mud";
	m.add_zone([15, 15], [45, 45]);
	m.zone_type = "oil";
	m.add_zone([0, 0], [10, 10]);
	assert.equal(m.remove_zone_at(20, 20), true, "the mud is over the water here");
	assert.deepEqual(m.level.tiles[0].zones.map((z) => z.type), ["water", "oil"]);
	assert.equal(m.remove_zone_at(48, 2), false, "nothing there");
	m.undo();
	assert.deepEqual(m.level.tiles[0].zones.map((z) => z.type), ["water", "mud", "oil"]);
	m.redo();
	m.undo();
	m.undo();
	assert.deepEqual(m.level.tiles[0].zones.map((z) => z.type), ["water", "mud"], "the oil, drawn last, goes first");
});

test("the zones of the tile set are saved with it, not with the level, and each tile has its own", () => {
	const m = model();
	m.zone_type = "water";
	m.add_zone([0, 0], [50, 50]);
	assert.deepEqual([m.level_modified, m.tileset_modified], [false, true]);
	m.tile = 1;
	m.add_zone([0, 0], [10, 10]);
	assert.deepEqual([m.level.tiles[0].zones.length, m.level.tiles[1].zones.length], [1, 1]);
	m.mark_tileset_saved();
	assert.equal(m.modified, false);
	m.undo();
	assert.equal(m.tileset_modified, true);
	assert.equal(m.level.tiles[1].zones.length, 0, "the undo takes the zone back from the tile where it was drawn");
	m.redo();
	assert.equal(m.tileset_modified, false, "back to the saved tile set");
});

test("a collision box is drawn on the tile in the hand as a rectangle or as a wall, and undone", () => {
	const m = model();
	m.tile = 2;
	assert.deepEqual(m.snap_box_point(12.4, 60), [12, 50]);
	assert.equal(m.add_box_rect([10, 10], [40, 20]), true);
	assert.equal(m.add_box_wall([0, 0], [50, 50], 6), true);
	assert.equal(m.add_box_rect([5, 5], [5, 30]), false, "no width: no box");
	assert.deepEqual(m.level.tiles[2].collision_boxes[0], { x: 25, y: 15, width: 30, height: 10, angle: 0 });
	assert.equal(m.level.tiles[2].collision_boxes[1].angle, 45);
	assert.deepEqual(m.level.to_tileset_json().tiles[2].collision_boxes.map((b) => b.angle), [0, 45]);
	assert.equal(m.tileset_modified, true);
	assert.equal(m.undo(), "boxes");
	assert.equal(m.level.tiles[2].collision_boxes.length, 1);
	assert.equal(m.redo(), "boxes");
	m.tile = null;
	assert.equal(m.add_box_rect([0, 0], [9, 9]), false, "the eraser of tiles has no box");
});

test("erasing a box takes the one on top under the point, turned as it is, and an undo puts it back", () => {
	const m = model();
	m.tile = 2;
	m.add_box_rect([0, 20], [50, 30]);
	m.add_box_wall([0, 0], [50, 50], 4);
	assert.equal(m.remove_box_at(40, 10), false, "the diagonal is not there");
	assert.equal(m.remove_box_at(25, 25), true, "the wall, drawn last");
	assert.equal(m.level.tiles[2].collision_boxes.length, 1);
	m.undo();
	assert.equal(m.level.tiles[2].collision_boxes[1].angle, 45, "back at its place");
	m.mark_tileset_saved();
	assert.equal(m.modified, false);
});

test("a polygon of walls is the hull of the points clicked, and is undone and erased like a box", () => {
	const m = model();
	m.tile = 2;
	assert.equal(m.add_polygon([[0, 0], [30, 0]]), false, "two points are no surface");
	assert.equal(m.add_polygon([[0, 0], [40, 0], [0, 40]]), true);
	assert.equal(m.level.tiles[2].collision_polygons.length, 1);
	assert.equal(m.level.to_tileset_json().tiles[2].collision_polygons[0].points.length, 3);
	assert.equal(m.tileset_modified, true);
	assert.equal(m.undo(), "boxes");
	assert.equal(m.level.tiles[2].collision_polygons.length, 0);
	assert.equal("collision_polygons" in m.level.to_tileset_json().tiles[2], false, "no polygon, no key");
	m.redo();
	assert.equal(m.remove_box_at(35, 35), false, "outside of the triangle");
	assert.equal(m.remove_box_at(10, 10), true);
	assert.equal(m.level.tiles[2].collision_polygons.length, 0);
	m.undo();
	assert.equal(m.level.tiles[2].collision_polygons.length, 1, "back");
});
