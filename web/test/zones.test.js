import test from "node:test";
import assert from "node:assert/strict";
import { Level } from "../js/Level.js";
import { ZONE_TYPES, zone_at, zone_error } from "../js/Zones.js";
import { level_text } from "../tools/json_format.mjs";

const TILESET = { version: 1, tile_width: 50, tile_height: 50, tiles: [{ image: "a.png" }] };
const level_data = (zones) => ({ version: 1, tileset: "default", cols: 4, rows: 2, ...(zones ? { zones } : {}), cells: [[null, null, null, null], [null, null, null, null]] });

test("the zones of a map are water, oil and mud", () => {
	assert.deepEqual(ZONE_TYPES, ["water", "oil", "mud"]);
});

test("a zone is checked against the size of the map", () => {
	const ok = { type: "water", x: 0, y: 0, width: 200, height: 100 };
	assert.equal(zone_error(ok, 200, 100), null);
	for (const [wrong, why] of [
		[{ ...ok, type: "lava" }, /unknown type/],
		[{ ...ok, x: 0.5 }, /not an integer/],
		[{ ...ok, width: 0 }, /has a size/],
		[{ ...ok, width: -5 }, /has a size/],
		[{ ...ok, x: -5 }, /in the map/],
		[{ ...ok, width: 201 }, /in the map/],
		[{ ...ok, y: 1 }, /in the map/],
		[{ ...ok, speed: 3 }, /unknown field/],
		[null, /object/],
		[[], /object/]
	]) assert.match(zone_error(wrong, 200, 100), why, JSON.stringify(wrong));
});

test("the zone at a point is the last one painted, and its right and bottom sides are outside", () => {
	const zones = [{ type: "water", x: 0, y: 0, width: 100, height: 100 }, { type: "mud", x: 50, y: 50, width: 100, height: 20 }];
	assert.equal(zone_at(zones, 10, 10).type, "water");
	assert.equal(zone_at(zones, 60, 60).type, "mud", "painted over the water");
	assert.equal(zone_at(zones, 60, 80).type, "water");
	assert.equal(zone_at(zones, 100, 10), null, "the right side is not in the zone");
	assert.equal(zone_at(zones, 120, 60).type, "mud");
	assert.equal(zone_at([], 0, 0), null);
});

test("a level reads its zones, and a level without zone has none", () => {
	const level = new Level();
	level.load_json(level_data([{ type: "oil", x: 20, y: 30, width: 40, height: 10 }]), TILESET);
	assert.deepEqual(level.zones, [{ type: "oil", x: 20, y: 30, width: 40, height: 10 }]);
	assert.equal(level.zone_at(25, 35).type, "oil");
	assert.equal(level.zone_at(25, 45), null);
	const without = new Level();
	without.load_json(level_data(), TILESET);
	assert.deepEqual(without.zones, []);
});

test("a level with a zone which is wrong is refused", () => {
	assert.throws(() => new Level().load_json(level_data([{ type: "oil", x: 190, y: 0, width: 40, height: 10 }]), TILESET), /Zone 0: a zone is in the map/);
});

test("zones are added, removed and put back, and written only when there are some", () => {
	const level = new Level();
	level.load_json(level_data(), TILESET);
	assert.equal("zones" in level.to_json(), false, "a level without zone is written as it was");
	const first = level.add_zone({ type: "water", x: 0, y: 0, width: 50, height: 50 });
	const second = level.add_zone({ type: "mud", x: 50, y: 0, width: 50, height: 50 });
	assert.deepEqual([first, second], [0, 1]);
	assert.deepEqual(level.to_json().zones.map((z) => z.type), ["water", "mud"]);
	const removed = level.remove_zone(0);
	assert.deepEqual(level.zones.map((z) => z.type), ["mud"]);
	level.insert_zone(0, removed);
	assert.deepEqual(level.zones.map((z) => z.type), ["water", "mud"], "back at its place");
	assert.throws(() => level.add_zone({ type: "water", x: 0, y: 0, width: 5000, height: 50 }), /in the map/);
	const written = level.to_json();
	written.zones[0].x = 99;
	assert.equal(level.zones[0].x, 0, "what is written is a copy");
});

test("the zones are written one per line, before the map", () => {
	const text = level_text({ version: 1, tileset: "default", cols: 1, rows: 1, zones: [{ type: "mud", x: 0, y: 0, width: 5, height: 5 }, { type: "oil", x: 5, y: 0, width: 5, height: 5 }], cells: [[null]] });
	assert.equal(text, `{
	"version": 1,
	"tileset": "default",
	"cols": 1,
	"rows": 1,
	"zones": [
		{"type":"mud","x":0,"y":0,"width":5,"height":5},
		{"type":"oil","x":5,"y":0,"width":5,"height":5}
	],
	"cells": [
		[null]
	]
}
`);
	assert.doesNotMatch(level_text({ version: 1, tileset: "d", cols: 1, rows: 1, zones: [], cells: [[null]] }), /zones/);
});
