import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create_server } from "../server.mjs";

const TILESET = { version: 2, tile_width: 50, tile_height: 50, tiles: [{ id: "TID_000", image: "tiles/TID_000.png" }, { id: "TID_001", image: "tiles/TID_001.png", tags: ["water"] }] };
const LEVEL = { version: 2, tileset: "default", cols: 2, rows: 2, cells: [[["TID_000", 0], null], [["TID_001", 90], ["TID_000", 270]]] };

/** A small repository in a temporary folder, with the server listening on it */
async function with_server(run) {
	const root = mkdtempSync(join(tmpdir(), "nitro-server-"));
	mkdirSync(join(root, "web"));
	mkdirSync(join(root, "resources/levels"), { recursive: true });
	mkdirSync(join(root, "resources/tilesets/default/tiles"), { recursive: true });
	writeFileSync(join(root, "web/index.html"), "<p>game</p>");
	writeFileSync(join(root, "secret.txt"), "not in the repository folder");
	writeFileSync(join(root, "resources/tilesets/default/tileset.json"), JSON.stringify(TILESET));
	for (const name of ["TID_000", "TID_001"]) writeFileSync(join(root, "resources/tilesets/default/tiles", name + ".png"), "png");
	// The server is given a sub folder as root to see that nothing outside it is served
	const repository = join(root, "repository");
	mkdirSync(repository);
	for (const folder of ["web", "resources"]) {
		await import("node:fs/promises").then((fs) => fs.rename(join(root, folder), join(repository, folder)));
	}
	const server = create_server(repository);
	await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
	const base = "http://127.0.0.1:" + server.address().port;
	try {
		await run({ base, repository, put: (path, body, headers = {}) => fetch(base + path, {
			method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body),
			headers: { "Content-Type": "application/json", "X-Nitro-Save": "1", ...headers }
		}) });
	} finally {
		server.close();
		rmSync(root, { recursive: true, force: true });
	}
}

test("the files of the repository are served, and nothing outside it", () => with_server(async ({ base }) => {
	const page = await fetch(base + "/web/");
	assert.equal(page.status, 200);
	assert.match(await page.text(), /game/);
	assert.equal((await fetch(base + "/resources/tilesets/default/tileset.json")).headers.get("content-type"), "application/json; charset=utf-8");
	assert.equal((await fetch(base + "/nothing")).status, 404);
	// fetch() cleans "/../", so the address is sent as it is
	for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/web/..%2f..%2fsecret.txt", "/%zz"]) {
		const { status } = await new Promise((resolve, reject) => {
			import("node:http").then(({ request }) => request(base + path, { method: "GET" }, (r) => resolve({ status: r.statusCode })).on("error", reject).end());
		});
		assert.ok(status === 404 || status === 400, path + " gave " + status);
	}
}));

test("a level is saved, one row of the map per line", () => with_server(async ({ put, repository }) => {
	const response = await put("/save/levels/mine.json", LEVEL);
	assert.equal(response.status, 200);
	const written = readFileSync(join(repository, "resources/levels/mine.json"), "utf8");
	assert.deepEqual(JSON.parse(written), LEVEL);
	assert.match(written, /"cells": \[\n\t\t\[\["TID_000",0\],null\],\n\t\t\[\["TID_001",90\],\["TID_000",270\]\]\n\t\]/);
	assert.deepEqual(readdirSync(join(repository, "resources/levels")), ["mine.json"], "no temporary file is left");
}));

test("a tile set is saved with its tags", () => with_server(async ({ put, repository }) => {
	const tileset = { ...TILESET, tiles: [{ id: "TID_000", image: "tiles/TID_000.png", tags: ["mud"], collision_boxes: [{ x: 1, y: 2, width: 3, height: 4, angle: 0 }] }, TILESET.tiles[1]] };
	assert.equal((await put("/save/tilesets/default/tileset.json", tileset)).status, 200);
	assert.deepEqual(JSON.parse(readFileSync(join(repository, "resources/tilesets/default/tileset.json"), "utf8")), tileset);
}));

test("a level which is wrong is refused and the file is not touched", () => with_server(async ({ put, repository }) => {
	await put("/save/levels/mine.json", LEVEL);
	const file = join(repository, "resources/levels/mine.json");
	const before = readFileSync(file, "utf8");
	const wrong = [
		{ ...LEVEL, version: 1 },
		{ ...LEVEL, tileset: "../default" },
		{ ...LEVEL, tileset: "unknown" },
		{ ...LEVEL, rows: 3 },
		{ ...LEVEL, cells: [[["TID_000", 0]], [["TID_001", 90], ["TID_000", 270]]] },
		{ ...LEVEL, cells: [[["TID_999", 0], null], [null, null]] },
		{ ...LEVEL, cells: [[["TID_000", 45], null], [null, null]] },
		{ ...LEVEL, extra: true },
		{ ...LEVEL, cols: 2.5 }
	];
	for (const level of wrong) assert.equal((await put("/save/levels/mine.json", level)).status, 400, JSON.stringify(level).slice(0, 80));
	assert.equal((await put("/save/levels/mine.json", "{not json")).status, 400);
	assert.equal(readFileSync(file, "utf8"), before);
}));

test("a tile set which is wrong is refused", () => with_server(async ({ put }) => {
	const wrong = [
		{ ...TILESET, tiles: [{ id: "a", image: "tiles/TID_009.png" }] },
		{ ...TILESET, tiles: [{ id: "a", image: "../../secret.txt" }] },
		{ ...TILESET, tiles: [{ id: "a", image: "tiles/TID_000.png", tags: ["a b"] }] },
		{ ...TILESET, version: 1 },
		{ ...TILESET, tiles: [{ image: "tiles/TID_000.png" }] },
		{ ...TILESET, tiles: [{ id: "a b", image: "tiles/TID_000.png" }] },
		{ ...TILESET, tiles: [{ id: "a", image: "tiles/TID_000.png" }, { id: "a", image: "tiles/TID_001.png" }] },
		{ ...TILESET, tiles: [{ id: "a", image: "tiles/TID_000.png", collision_boxes: [{ x: "1" }] }] },
		{ ...TILESET, tiles: [{ id: "a", image: "tiles/TID_000.png", script: "x" }] }
	];
	for (const tileset of wrong) assert.equal((await put("/save/tilesets/default/tileset.json", tileset)).status, 400, JSON.stringify(tileset));
}));

test("only the two files of a save are writable, and only from our own pages", () => with_server(async ({ put, base, repository }) => {
	assert.equal((await put("/save/levels/../x.json", LEVEL)).status, 404);
	assert.equal((await put("/web/index.html", LEVEL)).status, 404);
	assert.equal((await put("/save/levels/mine.json", LEVEL, { "X-Nitro-Save": "0" })).status, 403);
	assert.equal((await put("/save/levels/mine.json", LEVEL, { Origin: "https://example.com" })).status, 403);
	assert.equal((await put("/save/levels/mine.json", LEVEL, { Origin: "null" })).status, 403);
	assert.equal((await put("/save/levels/mine.json", LEVEL, { "Content-Type": "text/plain" })).status, 415);
	// fetch() doesn't let a page choose its Host, so this one is sent with node:http
	const { request } = await import("node:http");
	const rebinding = await new Promise((resolve, reject) => {
		const url = new URL(base + "/save/levels/mine.json");
		request({ host: url.hostname, port: url.port, path: url.pathname, method: "PUT",
			headers: { Host: "evil.example", "Content-Type": "application/json", "X-Nitro-Save": "1" } }, (r) => resolve(r.statusCode))
			.on("error", reject).end(JSON.stringify(LEVEL));
	});
	assert.equal(rebinding, 403, "DNS rebinding");
	assert.equal((await fetch(base + "/save/levels/mine.json", { method: "POST", body: "{}" })).status, 405);
	assert.deepEqual(readdirSync(join(repository, "resources/levels")), []);
	assert.equal((await put("/save/levels/mine.json", LEVEL, { Origin: base })).status, 200);
}));

test("a body which is too big is refused", () => with_server(async ({ put }) => {
	assert.equal((await put("/save/levels/mine.json", JSON.stringify({ x: "a".repeat(9 * 1024 * 1024) }))).status, 413);
}));

test("the zones of a tile are saved on its line, and a zone which is wrong refuses the tile set", () => with_server(async ({ put, repository }) => {
	const zones = [{ type: "water", x: 0, y: 0, width: 50, height: 25 }, { type: "oil", x: 5, y: 5, width: 40, height: 40 }];
	const tileset = { ...TILESET, tiles: [{ id: "TID_000", image: "tiles/TID_000.png", zones }, TILESET.tiles[1]] };
	assert.equal((await put("/save/tilesets/default/tileset.json", tileset)).status, 200);
	const file = join(repository, "resources/tilesets/default/tileset.json");
	const written = readFileSync(file, "utf8");
	assert.deepEqual(JSON.parse(written), tileset);
	assert.match(written, /\{"id":"TID_000","image":"tiles\/TID_000.png","zones":\[\{"type":"water".*\},\{"type":"oil".*\}\]\}/);
	// The tiles are 50 x 50 pixels
	for (const wrong of [
		[{ type: "lava", x: 0, y: 0, width: 5, height: 5 }],
		[{ type: "water", x: 46, y: 0, width: 5, height: 5 }],
		[{ type: "water", x: 0, y: 0, width: 5, height: 5, extra: 1 }],
		[{ type: "water", x: 0.5, y: 0, width: 5, height: 5 }],
		{ type: "water" }
	]) {
		const bad = { ...tileset, tiles: [{ id: "TID_000", image: "tiles/TID_000.png", zones: wrong }, TILESET.tiles[1]] };
		assert.equal((await put("/save/tilesets/default/tileset.json", bad)).status, 400, JSON.stringify(wrong));
	}
	assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), tileset, "the refused ones changed nothing");
	assert.equal((await put("/save/levels/mine.json", { ...LEVEL, zones })).status, 400, "the level has no zones: they are in the tiles");
}));

test("the checkpoints of a level are saved when they are right, and refused when they are not", () => with_server(async ({ put, repository }) => {
	const gate = { a: [10, 0], b: [10, 100] };
	assert.equal((await put("/save/levels/race.json", { ...LEVEL, checkpoints: [gate, { a: [0, 50], b: [100, 50] }] })).status, 200);
	const text = readFileSync(join(repository, "resources/levels/race.json"), "utf8");
	assert.deepEqual(JSON.parse(text).checkpoints, [gate, { a: [0, 50], b: [100, 50] }]);
	assert.match(text, /\t\t\{"a":\[10,0\],"b":\[10,100\]\},\n/, "a gate takes a line");
	const refused = async (checkpoints) => (await put("/save/levels/bad.json", { ...LEVEL, checkpoints })).status === 400;
	assert.ok(await refused("no"), "not a list");
	assert.ok(await refused([{ a: [0, 0], b: [0, 0] }]), "no length");
	assert.ok(await refused([{ a: [0, 0], b: [101, 0] }]), "outside of the map (100 x 100 pixels)");
	assert.ok(await refused([{ a: [0.5, 0], b: [10, 0] }]), "not whole numbers");
	assert.ok(await refused([{ a: [0, 0], b: [10, 0], c: 1 }]), "unknown field");
	assert.ok(await refused(Array.from({ length: 101 }, () => gate)), "too many");
	// Without gates the file is the same as before
	assert.equal((await put("/save/levels/plain.json", { ...LEVEL, checkpoints: [] })).status, 200);
	assert.equal("checkpoints" in JSON.parse(readFileSync(join(repository, "resources/levels/plain.json"), "utf8")), false);
}));

test("the starts of a level are saved when they are right, and refused when they are not", () => with_server(async ({ put, repository }) => {
	const spawn = { x: 10, y: 20, angle: 90 };
	assert.equal((await put("/save/levels/race.json", { ...LEVEL, spawns: [spawn, { x: 0, y: 0, angle: 0 }] })).status, 200);
	const text = readFileSync(join(repository, "resources/levels/race.json"), "utf8");
	assert.deepEqual(JSON.parse(text).spawns, [spawn, { x: 0, y: 0, angle: 0 }]);
	assert.match(text, /\t\t\{"x":10,"y":20,"angle":90\},\n/, "a start takes a line");
	const refused = async (spawns) => (await put("/save/levels/bad.json", { ...LEVEL, spawns })).status === 400;
	assert.ok(await refused("no"));
	assert.ok(await refused([{ x: 101, y: 0, angle: 0 }]), "outside of the map");
	assert.ok(await refused([{ x: 1, y: 0, angle: 360 }]));
	assert.ok(await refused([{ x: 1, y: 0 }]), "no way");
	assert.ok(await refused(Array.from({ length: 31 }, () => spawn)), "too many");
}));
