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
import { Window } from "./Window.js";
import { WorldDisplay } from "./WorldDisplay.js";
import { PhysicsEngine, PIXELS_PER_METRE, TIME_STEP } from "./PhysicsEngine.js";
import { CarResources } from "./CarResources.js";
import { Car } from "./Car.js";
import { Level } from "./Level.js";
import { Editor } from "./editor/Editor.js";
import { Race, facing_angle } from "./Race.js";
import { Navigation } from "./Navigation.js";
import { Driver, SKILLS } from "./Driver.js";
import { play_boing, play_splash } from "./Sound.js";

const RESOURCES = "../resources/";

/** Longest time a frame can last, when the tab was hidden for instance */
const MAX_DELTA_TIME = 100;

/** Seconds without a fall after one: a level which puts the start in the water gives a splash a second, not 80 */
const FALL_PAUSE = 1;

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
		this._key_fullscreen = new KeyboardKey([CL_KEY_F11, CL_KEY_F]);
		this._key_editor = new KeyboardKey(["KeyE"]);
		/** R: the car goes back to the last gate it crossed */
		this._key_back = new KeyboardKey(["KeyR"]);
		/** A: a driver which is not a person drives the car (and again to take it back); D changes how good it is */
		this._key_auto = new KeyboardKey(["KeyA"]);
		this._key_skill = new KeyboardKey(["KeyD"]);
		this._driver = null;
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

		const car_resources = new CarResources();
		await car_resources.load_resources(RESOURCES + "cars/YellowF1.cres");
		this._car = new Car();
		this._car.init(new CL_Sprite(await load_image(RESOURCES + "trace.png")));
		this._car.set_resources(car_resources);
		this._car.init_physics(this._physics_engine);

		const level = new Level();
		await level.load_level_json(RESOURCES + "levels", level_name);
		this._physics_engine.init_level(level);
		this._physics_engine.set_car(this._car);

		this._world_display.set_level(level);
		this._world_display.set_main_car(this._car);

		this._level = level;
		this._start_race();
		this._editor = new Editor({ level, name: level_name, window: this._window, on_play: () => this.play() });
	}

	/** Try the level which is being edited : its boxes are built again and the car starts again */
	play() {
		if (!this._editor.active) return;
		this._editor.hide();
		this._physics_engine.init_level(this._level);
		this._car.reset();
		this._start_race();
		// The walls and the gates may have changed: the driver learns the level again when it is asked for
		this._driver = null;
		this._splashes = [];
		this._fall_pause = 0;
		this._pending_time = 0;
	}

	/** The course of the level (its checkpoints) begins again, with the car at the start */
	_start_race() {
		this._race = new Race(this._level.checkpoints);
		this._car_px = this._car_point();
	}

	/** Where the car is on the map, in pixels (y going down) */
	_car_point() {
		const { x, y } = this._car.get_position();
		return [x * PIXELS_PER_METRE, -y * PIXELS_PER_METRE];
	}

	/** A driver for the car, which knows the level (this takes a moment: a field for each gate). Without gates there is no way to go. */
	_make_driver() {
		if (!this._race.active) return null;
		const navigation = new Navigation(this._physics_engine, this._level);
		for (let i = 0; i < this._level.checkpoints.length; ++i) navigation.field(i);
		return new Driver(navigation, this._race, SKILLS[this._skill]);
	}

	/** The car goes back to the last gate it crossed, still, facing the way of the course */
	put_back() {
		if (!this._race.active) return;
		const { x, y, direction } = this._race.recovery();
		this._car.reset({ x: x / PIXELS_PER_METRE, y: -y / PIXELS_PER_METRE }, facing_angle(direction));
		this._car_px = this._car_point();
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
		if (this._key_auto.get(ic)) this._driver = this._driver ? null : this._make_driver();
		if (this._key_skill.get(ic)) {
			const names = Object.keys(SKILLS);
			this._skill = names[(names.indexOf(this._skill) + 1) % names.length];
			if (this._driver) this._driver.skill = SKILLS[this._skill];
		}
		if (!this._driver) this._car.events(ic);
		if (this._key_back.get(ic)) this.put_back();
		if (this._key_physics.get(ic)) this._show_physics = !this._show_physics;
		if (this._key_fullscreen.get(ic)) this._window.toggle_fullscreen();
		this._window.end_frame();

		// The physics always advances by steps of the same length
		for (const splash of this._splashes) splash.age += elapsed / 1000;
		this._splashes = this._splashes.filter(({ age }) => age < SPLASH_DURATION);
		this._pending_time += elapsed / 1000;
		while (this._pending_time >= TIME_STEP) {
			if (this._driver) this._car.drive(this._driver.controls(this._car, TIME_STEP));
			this._physics_engine.step();
			this._fall_pause = Math.max(0, this._fall_pause - TIME_STEP);
			// A pause between two falls: a car put in the water by a level which starts in it must not splash 80 times a second
			if (this._car.is_in_water() && this._fall_pause === 0) this._fall();
			if (this._car.take_bounce()) play_boing();
			const here = this._car_point();
			this._race.update(this._car_px, here);
			this._car_px = here;
			this._pending_time -= TIME_STEP;
		}

		this._draw();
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
		if (this._show_physics) {
			this._physics_engine.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y);
		}
		// Debug information : framerate and speed
		gc.font = "20px Verdana, sans-serif";
		gc.fillStyle = "red";
		gc.textBaseline = "top";
		gc.fillText(String(this._framerate), 10, 30);
		gc.fillText(this._car.get_speed().toFixed(2), 10, 60);
		if (this._race.active) {
			const { lap, next, gates } = this._race;
			gc.fillText("Lap " + (lap + 1) + " · next gate " + (next + 1) + "/" + gates.length, 10, 90);
		}
		if (this._driver) gc.fillText("AUTO (" + this._skill + ", D to change, A to drive)", 10, 120);
		this._window.display();
	}
}
