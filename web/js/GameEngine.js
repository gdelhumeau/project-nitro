// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : GameEngine.js
//  Description : Game Engine
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { CL_System, CL_Sprite, load_image, CL_KEY_F7, CL_KEY_P, CL_KEY_F11, CL_KEY_F } from "./clanlib.js";
import { KeyboardKey } from "./KeyboardKey.js";
import { PadMenu } from "./PadMenu.js";
import { Window } from "./Window.js";
import { WorldDisplay } from "./WorldDisplay.js";
import { PhysicsEngine, PIXELS_PER_METRE, TIME_STEP } from "./PhysicsEngine.js";
import { CarResources } from "./CarResources.js";
import { Car } from "./Car.js";
import { Level } from "./Level.js";
import { Editor } from "./editor/Editor.js";
import { Race, facing_angle } from "./Race.js";
import { draw_spawns, spawn_placement } from "./Spawns.js";
import { Navigation } from "./Navigation.js";
import { Driver, SKILLS } from "./Driver.js";
import { play_bark, play_moo, play_boing, play_explosion, play_rocket, play_splash } from "./Sound.js";
import { draw_navigation_grid, draw_way } from "./NavigationView.js";
import { Effects } from "./Effects.js";
import { LeaderTracker, pick_car } from "./Leader.js";
import { ROCKET_RELOAD, Rockets } from "./Rockets.js";
import { COW, Dogs } from "./Dogs.js";
import { Crates, WEAPONS, weapon_label } from "./Crates.js";
import { Weapons } from "./Weapons.js";
import { respawn_place } from "./Respawn.js";

const RESOURCES = "../resources/";

/** Longest time a frame can last, when the tab was hidden for instance */
const MAX_DELTA_TIME = 100;

/** Seconds without a fall after one: a level which puts the start in the water gives a splash a second, not 80 */
const FALL_PAUSE = 1;

/** A car of the AI which has not gone on by this much (progress, in gates) in this many seconds is put back on the road, as the player can with R */
const STALL_TIME = 6;
const STALL_PROGRESS = 0.04;

/** The time between the cars on the grid and the start (s), and how long GO! stays on the screen */
/** How far above the middle of a car its label is, in pixels */
/** A dog is heard up to this far from the car on the screen (m) */
const DOG_HEARING = 70;
/** The red arrow over the player's car stays this long after GO (s): none, it is only for the countdown */
const ARROW_AFTER_GO = 0;
const LABEL_HEIGHT = 40;

/** A car which is put back blows up, is out for this long (s), then comes back, a little transparent for a while (s) */
const WRECK_TIME = 1.0;
const GHOST_TIME = 1.0;

const COUNTDOWN = 3;
const GO_TIME = 0.8;

/**
* The cars of the AI, in the order they come: their name, the file of the car, and (for a level which has no starting
* places) the place on the old grid, in metres (the player is at 30, -30, and they all face the right of the screen).
* A level with starting places gives a place to each car, by chance.
*/
const RIVALS = [
	{ name: "Red", file: "RedF1", character: "hothead", start: { x: 30, y: -37 } },
	{ name: "Blue", file: "BlueF1", character: "racer", start: { x: 20, y: -30 } },
	{ name: "Green", file: "GreenF1", character: "careful", start: { x: 20, y: -37 } },
	{ name: "Purple", file: "PurpleF1", character: "cornerking" },
	{ name: "Pink", file: "PinkF1", character: "bully" },
	{ name: "Orange", file: "OrangeF1", character: "latebraker" },
	{ name: "Light blue", file: "LightBlueF1", character: "drafter" },
	{ name: "Black", file: "BlackF1", character: "drifter" },
	{ name: "Grey", file: "GreyF1", character: "wanderer" }
];

/** How long the rings of a splash last, in seconds */
const SPLASH_DURATION = 0.9;

export class GameEngine {

	constructor() {
		this._window = new Window();
		this._physics_engine = new PhysicsEngine();
		this._world_display = new WorldDisplay();
		this._show_physics = false;
		// F7 as in the C++ game, and letters, handier on a Mac
		this._key_physics = new KeyboardKey([CL_KEY_F7, CL_KEY_P]);
		/** N: show what the drivers know: the grid of navigation (red: walls and water, orange: edges and rough ground) and the way each car sees ahead */
		this._key_navigation = new KeyboardKey(["KeyN"]);
		this._show_navigation = false;
		this._key_fullscreen = new KeyboardKey([CL_KEY_F11, CL_KEY_F]);
		this._key_editor = new KeyboardKey(["KeyE"]);
		/** R: the car goes back to the last gate it crossed */
		this._key_back = new KeyboardKey(["KeyR"]);
		/** A: the cars driven by an AI leave the grid, or come back (the race begins again); D changes how good they are */
		this._key_auto = new KeyboardKey(["KeyA"]);
		this._key_skill = new KeyboardKey(["KeyD"]);
		/** Shift+A: the AI drives the player's car (a Driver), until Shift+A again */
		this._pilot = null;
		this._navigation = null;
		/** S: spectator mode: only cars of the AI, the screen glides from one to another. 1-4: follow that car; L: follow the leader; C: next car */
		this._key_spectator = new KeyboardKey(["KeyS"]);
		this._key_leader = new KeyboardKey(["KeyL"]);
		this._key_next = new KeyboardKey(["KeyC"]);
		this._key_choose = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => new KeyboardKey(["Digit" + n, "Numpad" + n]));
		this._spectator = false;
		/** What the spectator follows: "leader", or the index in _entries() (0 is the yellow car) */
		this._follow = "leader";
		/** The car the screen follows: null when it is the player's */
		this._followed = null;
		/** The leader as the screen sees it: it changes at once when another car goes ahead (Leader.js) */
		this._leader = 0;
		this._leaders = new LeaderTracker();
		/** The cars of the AI which are in the race: { name, car, race, driver, px, fall_pause } */
		this._rivals = [];
		/** Space: the player fires a rocket; the rockets in the air, and the time each car has to wait before firing again (s) */
		this._key_fire = new KeyboardKey(["Space"]);
		this._fire_wanted = false;
		/** X: the player uses the weapon from a crate. What each car holds (a weapon id), the crates and the weapons in the air. */
		this._key_use = new KeyboardKey(["KeyX"]);
		this._use_wanted = false;
		this._held = new Map();
		this._crates = new Crates();
		this._weapons = null;
		this._dogs = new Dogs();
		this._cows = new Dogs([], COW);
		this._rockets = new Rockets();
		this._reload = new Map();
		/** The explosions and the returns of the cars, and the cars which are out: { car, time, to, ghost, on_back } */
		this._effects = new Effects();
		this._wrecks = [];
		/** Seconds before the start (the cars hold still), and then since the start while GO! shows */
		this._countdown = 0;
		this._go = 0;
		/** How long the red arrow over the player's car stays after GO (s) */
		this._arrow = 0;
		/** Their cars, made once, by name */
		this._rival_cars = new Map();
		this._skill = "normal";
		/** The splashes of the car which fell in the water: where (pixels of the map) and for how long */
		this._splashes = [];
		/** Seconds before the car can fall again */
		this._fall_pause = 0;
		this._editor = null;
		this._pending_time = 0;
		this._framerate = 0;
		this._frames = 0;
	}

	async init(canvas, level_name) {
		this._window.manage(canvas);
		this._pad_menu = new PadMenu(this._window.get_ic());
		// A click on a car (or on its label) in the spectator mode: the screen follows it
		canvas.addEventListener("pointerdown", (e) => this._click(...this._window.view_point(e.clientX, e.clientY)));

		const car_resources = new CarResources();
		await car_resources.load_resources(RESOURCES + "cars/YellowF1.cres");
		this._car = new Car();
		this._car.init(new CL_Sprite(await load_image(RESOURCES + "trace.png")));
		this._car.set_resources(car_resources);
		this._car.init_physics(this._physics_engine);
		// The tracks are kept as long as the screen shows them: it follows `_followed`, or the player's car
		this._car.set_viewpoint(() => (this._followed ?? this._car).get_position());
		this._trace_sprite = new CL_Sprite(await load_image(RESOURCES + "trace.png"));
		this._rival_resources = new Map();
		for (const { file } of RIVALS) {
			const resources = new CarResources();
			await resources.load_resources(RESOURCES + "cars/" + file + ".cres");
			this._rival_resources.set(file, resources);
		}

		const level = new Level();
		await level.load_level_json(RESOURCES + "levels", level_name);
		this._physics_engine.init_level(level);
		this._physics_engine.set_car(this._car);

		this._world_display.set_level(level);
		this._world_display.set_main_car(this._car);

		this._level = level;
		this._dogs = new Dogs(level.dogs);
		this._crates = new Crates(level.crates);
		this._weapons = new Weapons(this._physics_engine);
		this._cows = new Dogs(level.cows, COW);
		this._place_player();
		this._start_race();
		this._set_rivals(RIVALS.length);
		this._editor = new Editor({ level, name: level_name, window: this._window, on_play: () => this.play() });
	}

	/** Try the level which is being edited : its boxes are built again and the car starts again */
	play() {
		if (!this._editor.active) return;
		this._editor.hide();
		this._physics_engine.init_level(this._level);
		this._place_player();
		this._start_race();
		// The walls and the gates may have changed: the drivers learn the level again when it is asked for
		this._spectator = false;
		this._followed = null;
		this._world_display.set_smooth(false);
		this._set_rivals(0);
		this._pilot = null;
		this._navigation = null;
		this._set_rivals(RIVALS.length);
		this._splashes = [];
		this._clear_wrecks();
		this._fall_pause = 0;
		this._pending_time = 0;
	}

	/** The course of the level (its checkpoints) begins again, with the car at the start */
	_start_race() {
		this._race = new Race(this._level.checkpoints);
		this._car_px = this._car_point();
		// The pilot follows the race of the car: the new one
		if (this._pilot) this._pilot = this._new_driver(this._race, this._car);
	}

	/** A driver for a car: it keeps away from all the other cars of the race, the player's included */
	_new_driver(race, car, character = "balanced") {
		const driver = new Driver(this._get_navigation(), race, SKILLS[this._skill], Math.random, character);
		driver.set_others(() => this._entries().map((entry) => entry.car).filter((other) => other !== car));
		return driver;
	}

	/** Every car of the race, the player's (yellow) one first: { name, car, race } */
	_entries() {
		return [{ name: "Yellow", car: this._car, race: this._race }, ...this._rivals];
	}

	/** Tell the display which car the screen follows and which others it draws */
	_show_cars() {
		const main = this._followed ?? this._car;
		this._world_display.set_main_car(main);
		this._world_display.set_other_cars(this._entries().map((entry) => entry.car).filter((car) => car !== main));
	}

	/** S: the spectator watches four cars of the AI (the player's too); S again gives the car back */
	_toggle_spectator() {
		if (this._spectator) {
			this._spectator = false;
			this._pilot = null;
			this._followed = null;
			this._world_display.set_smooth(false);
			this._set_rivals(0);
			this._show_cars();
			return;
		}
		this._set_rivals(RIVALS.length);
		if (!this._rivals.length) return;
		this._pilot = this._new_driver(this._race, this._car);
		this._spectator = true;
		this._follow = "leader";
		this._leaders.reset();
		this._leader = 0;
		this._world_display.set_smooth(true);
		this._update_followed();
	}

	/** A click on the screen: in the spectator mode, the car under it is followed from now on */
	_click(x, y) {
		if (!this._spectator || this._editor.active) return;
		const { scroll_x, scroll_y } = this._world_display;
		const cars = this._entries().map(({ car }) => car.hidden ? null : { x: car.get_position().x * PIXELS_PER_METRE, y: -car.get_position().y * PIXELS_PER_METRE });
		const index = pick_car(cars, x + scroll_x, y + scroll_y, { label_height: LABEL_HEIGHT });
		if (index >= 0) this._follow = index;
	}

	/** The index of the car which leads, as the screen sees it (see Leader.js) */
	_update_leader() {
		const progress = this._entries().map(({ car, race }) => race.progress(this._point_of(car)));
		this._leader = this._leaders.update(progress, performance.now() / 1000);
	}

	/** The car of the screen is chosen again (a leader, or the one asked for) */
	_update_followed() {
		if (this._follow === "leader") this._update_leader();
		const index = this._follow === "leader" ? this._leader : this._follow;
		const entry = this._entries()[index] ?? this._entries()[0];
		this._followed = entry.car === this._car ? null : entry.car;
		this._show_cars();
	}

	/** What the drivers know of the level (a field for each gate: this takes a moment, once) */
	_get_navigation() {
		if (!this._navigation) {
			this._navigation = new Navigation(this._physics_engine, this._level);
			for (let i = 0; i < this._level.checkpoints.length; ++i) this._navigation.field(i);
		}
		return this._navigation;
	}

	/** The AI drives the car of the player, from where it is (Shift+A again to take it back) */
	_toggle_pilot() {
		if (this._pilot) this._pilot = null;
		else if (this._race.active) this._pilot = this._new_driver(this._race, this._car);
	}

	/** The grid of navigation over the map, and for each car of the race the way it sees ahead to its next gate */
	_draw_navigation(gc) {
		const { scroll_x, scroll_y } = this._world_display;
		const navigation = this._get_navigation();
		draw_navigation_grid(gc, navigation, scroll_x, scroll_y, this._window.width, this._window.height);
		for (const { car, race } of this._entries()) {
			if (!race.active) continue;
			const field = navigation.field(race.next);
			if (!field) continue;
			const { x, y } = car.get_position();
			// The colour of each car is the one of its paint, roughly: the player's is white
			const colour = car === this._car ? "#fff" : "hsl(" + (this._rivals.findIndex((rival) => rival.car === car) * 40) + ", 100%, 60%)";
			draw_way(gc, { x, y }, navigation.way(field, x, y, 3, 16), colour, scroll_x, scroll_y);
		}
	}

	/** Where the car is on the map, in pixels (y going down) */
	_car_point() {
		const { x, y } = this._car.get_position();
		return [x * PIXELS_PER_METRE, -y * PIXELS_PER_METRE];
	}

	/** Where a car is on the map, in pixels (y going down) */
	_point_of(car) {
		const { x, y } = car.get_position();
		return [x * PIXELS_PER_METRE, -y * PIXELS_PER_METRE];
	}

	/**
	* Who starts where. With the starting places of the level: they are drawn by chance, one for the player and one for
	* each car of the AI (there are as many cars as places, at most `count` of the AI); each car looks the way of its place.
	* Without: the old grid beside the start of the player. Gives { player: {position, angle} or null, rivals: [{ name, file, position, angle }] }.
	*/
	_grid(count) {
		const spawns = this._level.spawns;
		if (!spawns.length) {
			const old = RIVALS.filter(({ start }) => start).slice(0, count);
			return { player: null, rivals: old.map((rival) => ({ ...rival, position: rival.start, angle: -Math.PI / 2 })) };
		}
		const places = draw_spawns(spawns).map((spawn) => spawn_placement(spawn, PIXELS_PER_METRE));
		const rivals = RIVALS.slice(0, Math.min(count, places.length - 1));
		return { player: places[0], rivals: rivals.map((rival, i) => ({ ...rival, ...places[i + 1] })) };
	}

	/** The car of the player goes to its place of the start (which is drawn by chance when the level has places) */
	_place_player() {
		const { player } = this._grid(0);
		if (player) this._car.reset(player.position, player.angle);
		else this._car.reset();
	}

	/**
	* The first `count` cars of the AI are in the race, with the player, on the places of the start: every race begins
	* again. They know the level (this takes a moment: a field for each gate). Without gates there is no course.
	*/
	_set_rivals(count) {
		this._clear_wrecks();
		for (const { car } of this._rivals) {
			this._physics_engine.remove_car(car);
			car.set_active(false);
		}
		this._rivals = [];
		this._show_cars();
		if (count === 0 || !new Race(this._level.checkpoints).active) return;
		const grid = this._grid(count);
		if (grid.player) this._car.reset(grid.player.position, grid.player.angle);
		else this._car.reset();
		this._start_race();
		this._fall_pause = 0;
		this._countdown = COUNTDOWN;
		for (const { name, file, position, angle, character } of grid.rivals) {
			if (!this._rival_cars.has(name)) {
				const car = new Car();
				car.init(this._trace_sprite);
				// The tracks are kept as long as the screen shows them
				car.set_viewpoint(() => (this._followed ?? this._car).get_position());
				car.set_resources(this._rival_resources.get(file));
				car.init_physics(this._physics_engine, { position, angle });
				this._rival_cars.set(name, car);
			}
			const car = this._rival_cars.get(name);
			car.set_active(true);
			car.reset(position, angle);
			car.clear_tracks();
			this._physics_engine.add_car(car);
			const race = new Race(this._level.checkpoints);
			this._rivals.push({ name, car, race, driver: this._new_driver(race, car, character), px: this._point_of(car), fall_pause: 0, stall: { time: 0, progress: race.progress(this._point_of(car)) } });
		}
		this._show_cars();
	}

	/** Each car of the AI chooses its controls for the next step */
	_rivals_controls() {
		for (const { car, driver } of this._rivals) if (!this._is_out(car)) car.drive(driver.controls(car, TIME_STEP));
	}

	/** After a step: the gates they crossed are counted, and they fall in the water too */
	_rivals_after_step() {
		for (const rival of this._rivals) {
			const { car, race } = rival;
			if (this._is_out(car)) continue;
			rival.fall_pause = Math.max(0, rival.fall_pause - TIME_STEP);
			car.take_bounce();
			const here = this._point_of(car);
			race.update(rival.px, here);
			rival.px = here;
			// Not going on for a while (a jam, a dead end): back on the road, still, facing the way of the course
			rival.stall.time += TIME_STEP;
			if (this._countdown > 0) rival.stall.time = 0;
			if (rival.stall.time >= STALL_TIME) {
				const progress = race.progress(here);
				if (progress - rival.stall.progress < STALL_PROGRESS && race.active) {
					this._wreck_car(car);
				}
				rival.stall = { time: 0, progress: race.progress(rival.px) };
			}
			if (car.is_in_water() && rival.fall_pause === 0) {
				const at = car.recover();
				rival.fall_pause = FALL_PAUSE;
				this._splashes.push({ x: at.x * PIXELS_PER_METRE, y: -at.y * PIXELS_PER_METRE, age: 0 });
				rival.px = this._point_of(car);
			}
		}
	}

	/** The car goes back to the last gate it crossed, still, facing the way of the course */
	put_back() {
		if (this._countdown > 0) return;
		this._wreck_car(this._car);
	}

	/** Is this car out (it has blown up and has not come back yet)? */
	_is_out(car) {
		return this._wrecks.some((wreck) => wreck.car === car && !wreck.ghost);
	}

	/**
	* The car blows up where it is, and comes back after a moment, set back on the way of the course (or at the middle of the last
	* gate it crossed when there is no way from here). on_back() is called when it is back. Nothing happens if it is out already.
	*/
	_wreck(car, race, on_back) {
		if (this._is_out(car)) return;
		const { x, y } = car.get_position();
		const place = respawn_place(this._get_navigation(), race, x, y);
		let to = place;
		if (!to) {
			const { x: gx, y: gy, direction } = race.recovery();
			to = { position: { x: gx / PIXELS_PER_METRE, y: -gy / PIXELS_PER_METRE }, angle: facing_angle(direction) };
		}
		this._effects.explode(x * PIXELS_PER_METRE, -y * PIXELS_PER_METRE);
		play_explosion();
		car.set_active(false);
		car.set_hidden(true);
		this._wrecks = this._wrecks.filter((wreck) => wreck.car !== car);
		this._wrecks.push({ car, time: 0, to, ghost: false, on_back });
	}

	/** A car fires a rocket straight ahead, if it is ready (and in the race) */
	_fire(car) {
		if (this._is_out(car) || car.hidden || this._countdown > 0 || (this._reload.get(car) ?? 0) > 0) return;
		this._rockets.fire(car);
		this._reload.set(car, ROCKET_RELOAD);
		play_rocket();
	}

	/** Who fires now: the player when Space was pressed, the drivers of the AI when they have a car in front of them */
	_fire_rockets() {
		if (this._fire_wanted) this._fire(this._car);
		this._fire_wanted = false;
		if (this._pilot && this._pilot.should_fire(this._car, TIME_STEP)) this._fire(this._car);
		for (const { car, driver } of this._rivals) if (!this._is_out(car) && driver.should_fire(car, TIME_STEP)) this._fire(car);
	}

	/** A car uses the weapon it holds (not before the start, not when it is out) */
	_use(car) {
		const weapon = this._held.get(car);
		if (!weapon || !this._weapons || this._is_out(car) || car.hidden || this._countdown > 0) return;
		const cars = this._entries().map((entry) => entry.car).filter((other) => !this._is_out(other) && !other.hidden);
		if (!this._weapons.use(weapon, car, { cars, herds: [this._dogs, this._cows], rockets: this._rockets })) return;
		this._held.delete(car);
		if (weapon === "shockwave") play_explosion();
		else play_rocket();
	}

	/** Who uses a weapon now: the player when X was pressed, the AI when it has a good moment (its character counts) */
	_use_weapons() {
		if (this._use_wanted) this._use(this._car);
		this._use_wanted = false;
		if (this._pilot && this._pilot.item_wanted(this._car, this._held.get(this._car), TIME_STEP)) this._use(this._car);
		for (const { car, driver } of this._rivals) if (!this._is_out(car) && driver.item_wanted(car, this._held.get(car), TIME_STEP)) this._use(car);
	}

	/** The crates: a car which drives into one takes a weapon, if it holds none; the mines and the others go on */
	_weapons_step(dt) {
		if (!this._weapons) return;
		const cars = this._entries().map((entry) => entry.car).filter((car) => !this._is_out(car) && !car.hidden);
		this._crates.update(dt);
		for (const { car, weapon } of this._crates.take(cars.map((car) => ({ car, free: !this._held.has(car) })))) {
			this._held.set(car, weapon);
			if (car === this._car) play_boing();
		}
		for (const event of this._weapons.update(dt, cars)) {
			if (event.type === "mine") {
				this._effects.explode(event.x * PIXELS_PER_METRE, -event.y * PIXELS_PER_METRE, 0.9);
				play_explosion();
				this._wreck_car(event.car);
			}
		}
	}

	/** The dogs trot; a car which touches one (the middle, the nose or the tail) is thrown away as by a spring */
	_dogs_step(dt) {
		// A dog which sets off barks, and one which is hit yelps; the nearer to the car on the screen, the louder
		const loud = (at) => { const c = (this._followed ?? this._car).get_position(); return Math.max(0, 1 - Math.hypot(at.x - c.x, at.y - c.y) / DOG_HEARING); };
		// The cows moo, the same way
		const cry = (herd, volume, kind) => (herd === this._cows ? play_moo(volume) : play_bark(volume, kind));
		for (const herd of [this._dogs, this._cows]) for (const at of herd.update(dt)) cry(herd, loud(at));
		const bodies = this._entries().map((entry) => entry.car).filter((car) => !this._is_out(car) && !car.hidden).map((car) => {
			const { x, y } = car.get_position();
			const heading = { x: -Math.sin(car.get_angle()), y: Math.cos(car.get_angle()) };
			return { car, points: [-1.6, 0, 1.6].map((d) => ({ x: x + heading.x * d, y: y + heading.y * d })) };
		});
		for (const herd of [this._dogs, this._cows]) {
			for (const { car, x, y } of herd.hits(bodies)) {
				car.throw_from(x, y);
				cry(herd, Math.max(0.5, loud({ x, y })), "yelp");
			}
		}
	}

	/** The rockets fly: one which hits a car makes it blow up (as R does), one which hits a wall makes a small explosion */
	_rockets_step(dt) {
		for (const [car, time] of this._reload) this._reload.set(car, Math.max(0, time - dt));
		const cars = this._entries().map((entry) => entry.car).filter((car) => !this._is_out(car) && !car.hidden);
		const events = this._rockets.update(dt, cars, (from, to) => this._physics_engine.wall_between(from, to), [...this._dogs.targets(), ...this._cows.targets()]);
		for (const event of events) {
			if (event.type === "car") this._wreck_car(event.car);
			else if (event.type === "target") {
				// A dog or a cow: it blows up, and comes back later
				const cow = this._cows.dogs.includes(event.ref);
				(cow ? this._cows : this._dogs).blow_up(event.ref);
				this._effects.explode(event.x * PIXELS_PER_METRE, -event.y * PIXELS_PER_METRE, cow ? 1 : 0.6);
				if (cow) play_moo(0.9); else play_bark(0.8, "yelp");
			}
			else this._effects.explode(event.x * PIXELS_PER_METRE, -event.y * PIXELS_PER_METRE, 0.45);
		}
	}

	/** A car blows up and comes back set back, whoever it is (the player's or one of the AI) */
	_wreck_car(car) {
		if (car === this._car) {
			if (this._race.active) this._wreck(car, this._race, () => { this._car_px = this._car_point(); });
			return;
		}
		const rival = this._rivals.find((other) => other.car === car);
		if (rival && rival.race.active) {
			this._wreck(car, rival.race, () => {
				rival.px = this._point_of(car);
				rival.stall = { time: 0, progress: rival.race.progress(rival.px) };
			});
		}
	}

	/** The cars which are out come back, and the ones which came back stop being transparent */
	_wrecks_step(dt) {
		for (const wreck of this._wrecks) {
			wreck.time += dt;
			const { car } = wreck;
			if (!wreck.ghost && wreck.time >= WRECK_TIME) {
				car.reset(wreck.to.position, wreck.to.angle);
				car.clear_tracks();
				car.set_hidden(false);
				car.set_active(true);
				wreck.ghost = true;
				wreck.time = 0;
				this._effects.materialize(wreck.to.position.x * PIXELS_PER_METRE, -wreck.to.position.y * PIXELS_PER_METRE);
				wreck.on_back();
			}
			if (wreck.ghost) car.set_alpha(wreck.time >= GHOST_TIME ? 1 : 0.35 + 0.3 * (1 + Math.sin(wreck.time * 28)) / 2 + 0.35 * wreck.time / GHOST_TIME);
		}
		for (const wreck of this._wrecks) if (wreck.ghost && wreck.time >= GHOST_TIME) wreck.car.set_alpha(1);
		this._wrecks = this._wrecks.filter((wreck) => !wreck.ghost || wreck.time < GHOST_TIME);
	}

	_clear_wrecks() {
		for (const { car } of this._wrecks) { car.set_hidden(false); car.set_alpha(1); car.set_active(true); }
		this._wrecks = [];
		this._effects.list = [];
		this._rockets = new Rockets();
		this._reload.clear();
		this._held.clear();
		this._physics_engine.clear_zones();
		if (this._weapons) this._weapons = new Weapons(this._physics_engine);
		for (const crate of this._crates.crates) crate.back = 0;
		// Without a countdown (no course): the same wait from the start
		this._reload.set(this._car, ROCKET_RELOAD);
	}

	/** The car is in the water: plouf, and it goes back where it was a moment ago */
	_fall() {
		const at = this._car.recover();
		this._fall_pause = FALL_PAUSE;
		this._splashes.push({ x: at.x * PIXELS_PER_METRE, y: -at.y * PIXELS_PER_METRE, age: 0 });
		// It was moved: this is not a walk through the gates
		this._car_px = this._car_point();
		play_splash();
	}

	edit() {
		if (this._editor.active) return;
		this._editor.show();
	}

	run() {
		this._last_time = CL_System.get_time();
		this._next_second = this._last_time + 1000;
		const loop = () => {
			this._frame();
			requestAnimationFrame(loop);
		};
		requestAnimationFrame(loop);
	}

	_frame() {
		const now = CL_System.get_time();
		const elapsed = Math.min(now - this._last_time, MAX_DELTA_TIME);
		this._last_time = now;
		this._count_frame(now);

		const ic = this._window.get_ic();
		ic.update_pad();
		if (this._key_editor.get(ic)) {
			if (this._editor.active) this.play();
			else this.edit();
		}
		if (this._editor.active) {
			this._window.end_frame();
			this._pending_time = 0;
			this._draw();
			return;
		}
		if (this._key_spectator.get(ic)) this._toggle_spectator();
		if (this._spectator) {
			// The numbers choose a car, L the leader, C the next car
			const entries = this._entries();
			this._key_choose.forEach((key, i) => { if (key.get(ic) && i < entries.length) this._follow = i; });
			if (this._key_leader.get(ic)) this._follow = "leader";
			if (this._key_next.get(ic)) this._follow = ((this._follow === "leader" ? this._leader : this._follow) + 1) % entries.length;
			this._update_followed();
		} else if (this._key_auto.get(ic)) {
			if (this._window.shift) this._toggle_pilot();
			// A puts all the cars of the AI on the grid (the race begins again), or takes them away
			else this._set_rivals(this._rivals.length ? 0 : RIVALS.length);
		}
		if (this._key_skill.get(ic)) {
			const names = Object.keys(SKILLS);
			this._skill = names[(names.indexOf(this._skill) + 1) % names.length];
			for (const { driver } of this._rivals) driver.skill = SKILLS[this._skill];
			if (this._pilot) this._pilot.skill = SKILLS[this._skill];
		}
		if (!this._pilot) this._car.events(ic);
		if (this._key_back.get(ic)) this.put_back();
		if (this._key_fire.get(ic) && !this._pilot) this._fire_wanted = true;
		if (this._key_use.get(ic) && !this._pilot) this._use_wanted = true;
		if (this._key_physics.get(ic)) this._show_physics = !this._show_physics;
		if (this._key_navigation.get(ic)) this._show_navigation = !this._show_navigation;
		if (this._key_fullscreen.get(ic)) this._window.toggle_fullscreen();
		this._window.end_frame();

		// The physics always advances by steps of the same length
		for (const splash of this._splashes) splash.age += elapsed / 1000;
		this._splashes = this._splashes.filter(({ age }) => age < SPLASH_DURATION);
		this._pending_time += elapsed / 1000;
		while (this._pending_time >= TIME_STEP) {
			if (this._countdown > 0) {
				// On the grid: every car holds still until the start (no brake: at rest it would back the car up)
				for (const { car } of this._entries()) car.drive({ gas: 0, brake: 0, steering: 0 });
				this._countdown -= TIME_STEP;
				if (this._countdown <= 0) {
					this._go = GO_TIME;
					this._arrow = ARROW_AFTER_GO;
					// No rocket in the first seconds of the race: every car has to load it first
					for (const { car } of this._entries()) this._reload.set(car, ROCKET_RELOAD);
				}
			} else {
				this._go = Math.max(0, this._go - TIME_STEP);
				this._arrow = Math.max(0, this._arrow - TIME_STEP);
				if (this._pilot && !this._is_out(this._car)) this._car.drive(this._pilot.controls(this._car, TIME_STEP));
				this._rivals_controls();
				this._fire_rockets();
				this._use_weapons();
			}
			this._physics_engine.step();
			this._rockets_step(TIME_STEP);
			this._weapons_step(TIME_STEP);
			this._dogs_step(TIME_STEP);
			this._wrecks_step(TIME_STEP);
			this._effects.update(TIME_STEP);
			this._rivals_after_step();
			this._fall_pause = Math.max(0, this._fall_pause - TIME_STEP);
			// A pause between two falls: a car put in the water by a level which starts in it must not splash 80 times a second
			if (this._is_out(this._car)) { this._pending_time -= TIME_STEP; continue; }
			if (this._car.is_in_water() && this._fall_pause === 0) this._fall();
			if (this._car.take_bounce()) play_boing();
			const here = this._car_point();
			this._race.update(this._car_px, here);
			this._car_px = here;
			this._pending_time -= TIME_STEP;
		}

		this._draw();
	}

	/** The place, the name and the character of each car of the AI, small and pale, on the car (the player's one too when the AI drives it) */
	_draw_names(gc) {
		const { scroll_x, scroll_y } = this._world_display;
		const named = this._pilot ? this._entries() : this._rivals;
		// The place of each car in the race, by how far it has gone
		const progress = new Map(this._entries().map(({ car, race }) => [car, race.progress(this._point_of(car))]));
		const place = (car) => 1 + [...progress.values()].filter((other) => other > progress.get(car)).length;
		gc.save();
		gc.font = "11px Verdana, sans-serif";
		gc.textAlign = "center";
		gc.textBaseline = "middle";
		gc.lineJoin = "round";
		gc.lineWidth = 3;
		gc.globalAlpha = 0.6;
		for (const { name, car, driver: own } of named) {
			if (car.hidden) continue;
			// The player's car has a driver only when the AI drives it
			const driver = own ?? (car === this._car ? this._pilot : null);
			const { x, y } = car.get_position();
			// Above the car: the place, the name and the character
			const [sx, sy] = [x * PIXELS_PER_METRE - scroll_x, -y * PIXELS_PER_METRE - scroll_y - LABEL_HEIGHT];
			const text = (this._race.active ? place(car) + " · " : "") + (driver ? name + " (" + driver.personality.label + ")" : name);
			gc.strokeStyle = "rgba(0, 0, 0, 0.8)";
			gc.strokeText(text, sx, sy);
			gc.fillStyle = "#fff";
			gc.fillText(text, sx, sy);
		}
		gc.restore();
	}

	/** Rings which spread and fade where the car fell */
	_draw_splashes(gc) {
		const { scroll_x, scroll_y } = this._world_display;
		for (const { x, y, age } of this._splashes) {
			const fade = Math.max(0, 1 - age / SPLASH_DURATION);
			gc.lineWidth = 3;
			gc.fillStyle = "rgba(190, 225, 255, " + 0.5 * fade * fade + ")";
			gc.beginPath();
			gc.arc(x - scroll_x, y - scroll_y, 14 + age * 90, 0, 2 * Math.PI);
			gc.fill();
			for (const [delay, speed] of [[0, 160], [0.12, 130], [0.25, 100]]) {
				const t = age - delay;
				if (t < 0) continue;
				gc.strokeStyle = "rgba(235, 248, 255, " + fade + ")";
				gc.beginPath();
				gc.arc(x - scroll_x, y - scroll_y, 8 + t * speed, 0, 2 * Math.PI);
				gc.stroke();
			}
		}
	}

	_count_frame(now) {
		++this._frames;
		if (now > this._next_second) {
			this._framerate = this._frames;
			this._frames = 0;
			this._next_second = now + 1000;
		}
	}

	/** The flame of the turbo behind a car */
	_draw_turbos(gc) {
		const { scroll_x, scroll_y } = this._world_display;
		for (const { car } of this._entries()) {
			if (!car.boosting || car.hidden) continue;
			const { x, y } = car.get_position();
			gc.save();
			gc.translate(x * PIXELS_PER_METRE - scroll_x, -y * PIXELS_PER_METRE - scroll_y);
			gc.rotate(-car.get_angle());
			const flicker = 6 * Math.random();
			for (const side of [-1, 1]) {
				gc.fillStyle = "#ff8a1c";
				gc.beginPath();
				gc.moveTo(side * 8 - 4, 25); gc.lineTo(side * 8 + 4, 25); gc.lineTo(side * 8, 42 + flicker);
				gc.closePath();
				gc.fill();
				gc.fillStyle = "#ffe46a";
				gc.beginPath();
				gc.moveTo(side * 8 - 2, 25); gc.lineTo(side * 8 + 2, 25); gc.lineTo(side * 8, 33 + flicker / 2);
				gc.closePath();
				gc.fill();
			}
			gc.restore();
		}
	}

	/** A red arrow over the player's car at the start, bobbing, to say which one it is */
	_draw_arrow(gc) {
		const { x, y } = this._car.get_position();
		const { scroll_x, scroll_y } = this._world_display;
		const bob = Math.sin(performance.now() / 120) * 5;
		const fade = this._countdown > 0 ? 1 : Math.min(1, this._arrow / 0.5);
		gc.save();
		gc.globalAlpha = fade;
		gc.translate(x * PIXELS_PER_METRE - scroll_x, -y * PIXELS_PER_METRE - scroll_y - 52 + bob);
		gc.fillStyle = "#e01818";
		gc.strokeStyle = "#fff";
		gc.lineWidth = 3;
		gc.lineJoin = "round";
		gc.beginPath();
		gc.moveTo(0, 22);
		gc.lineTo(-17, 0);
		gc.lineTo(-7, 0);
		gc.lineTo(-7, -20);
		gc.lineTo(7, -20);
		gc.lineTo(7, 0);
		gc.lineTo(17, 0);
		gc.closePath();
		gc.stroke();
		gc.fill();
		gc.restore();
	}

	/** What stays on the screen: the place, the speed and the framerate, small, and whether the rocket is ready */
	_draw_hud(gc) {
		const parts = [];
		if (this._race.active && this._rivals.length) {
			// Where the player is among all the cars, by how far each has gone
			const mine = this._race.progress(this._car_point());
			parts.push((1 + this._rivals.filter(({ car, race }) => race.progress(this._point_of(car)) > mine).length) + "/" + (this._rivals.length + 1));
		}
		parts.push((this._followed ?? this._car).get_speed().toFixed(1) + " m/s", this._framerate + " fps");
		gc.save();
		gc.font = "16px Verdana, sans-serif";
		gc.textBaseline = "top";
		gc.textAlign = "left";
		gc.lineWidth = 3;
		gc.lineJoin = "round";
		gc.globalAlpha = 0.8;
		const text = parts.filter(Boolean).join("   ");
		gc.strokeStyle = "rgba(0, 0, 0, 0.7)";
		gc.strokeText(text, 10, 10);
		gc.fillStyle = "#fff";
		gc.fillText(text, 10, 10);
		// The rocket: a small bar which fills while it loads, and is green when it is ready
		if (!this._pilot && !this._spectator) {
			const loaded = 1 - Math.min(1, (this._reload.get(this._car) ?? 0) / ROCKET_RELOAD);
			const ready = loaded >= 1;
			gc.font = "11px Verdana, sans-serif";
			gc.fillStyle = ready ? "#7f7" : "#bbb";
			gc.strokeText("rocket", 10, 33);
			gc.fillText("rocket", 10, 33);
			gc.fillStyle = "rgba(0, 0, 0, 0.55)";
			gc.fillRect(54, 34, 60, 8);
			gc.fillStyle = ready ? "#7f7" : "#e8b84a";
			gc.fillRect(55, 35, 58 * loaded, 6);
			// The weapon from a crate
			const held = this._held.get(this._car);
			gc.font = "12px Verdana, sans-serif";
			const colour = WEAPONS.find((weapon) => weapon.id === held)?.colour;
			gc.fillStyle = held ? colour : "#999";
			const text_held = held ? "X: " + weapon_label(held) : "X: nothing (take a crate)";
			gc.strokeText(text_held, 10, 49);
			gc.fillText(text_held, 10, 49);
		}
		gc.restore();
	}

	_draw() {
		this._window.prepare();
		const gc = this._window.get_gc();
		if (this._editor.active) {
			this._editor.draw(gc, this._window.width, this._window.height);
			this._window.display();
			return;
		}
		this._world_display.draw(gc, this._window.width, this._window.height);
		this._draw_splashes(gc);
		this._crates.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y, performance.now() / 1000);
		this._weapons?.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y, performance.now() / 1000);
		this._draw_turbos(gc);
		for (const herd of [this._dogs, this._cows]) herd.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y, performance.now() / 1000);
		this._rockets.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y);
		this._effects.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y);
		this._draw_names(gc);
		if (this._countdown > 0 || this._arrow > 0) this._draw_arrow(gc);
		if (this._show_physics) {
			this._physics_engine.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y);
		}
		if (this._show_navigation) this._draw_navigation(gc);
		this._draw_hud(gc);
		if (this._countdown > 0 || this._go > 0) {
			gc.font = "bold 120px Verdana, sans-serif";
			gc.textAlign = "center";
			gc.textBaseline = "middle";
			gc.lineWidth = 8;
			gc.strokeStyle = "black";
			const text = this._countdown > 0 ? String(Math.ceil(this._countdown)) : "GO!";
			gc.strokeText(text, this._window.width / 2, this._window.height / 3);
			gc.fillStyle = this._countdown > 0 ? "#fe3" : "#3f6";
			gc.fillText(text, this._window.width / 2, this._window.height / 3);
			gc.textAlign = "start";
		}
		this._window.display();
	}
}
