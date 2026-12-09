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
		/** A: a red car driven by an AI joins the race, beside the player (and again to send it away); D changes how good it is */
		this._key_auto = new KeyboardKey(["KeyA"]);
		this._key_skill = new KeyboardKey(["KeyD"]);
		/** Shift+A: the AI drives the player's car (a Driver), until Shift+A again */
		this._pilot = null;
		this._navigation = null;
		/** The opponent: { car, race, driver, px } while it is in the race, or null */
		this._ai = null;
		this._ai_car = null;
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
		this._trace_sprite = new CL_Sprite(await load_image(RESOURCES + "trace.png"));
		this._red_resources = new CarResources();
		await this._red_resources.load_resources(RESOURCES + "cars/RedF1.cres");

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
		// The walls and the gates may have changed: the drivers learn the level again when it is asked for
		this._stop_ai();
		this._pilot = null;
		this._navigation = null;
		this._splashes = [];
		this._fall_pause = 0;
		this._pending_time = 0;
	}

	/** The course of the level (its checkpoints) begins again, with the car at the start */
	_start_race() {
		this._race = new Race(this._level.checkpoints);
		this._car_px = this._car_point();
		// The pilot follows the race of the car: the new one
		if (this._pilot) this._pilot = new Driver(this._get_navigation(), this._race, SKILLS[this._skill]);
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
		else if (this._race.active) this._pilot = new Driver(this._get_navigation(), this._race, SKILLS[this._skill]);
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
	* The red car joins the race, beside the player: both are on the grid at the start line, the races begin
	* again. It knows the level (this takes a moment: a field for each gate). Without gates there is no course.
	*/
	_start_ai() {
		if (!new Race(this._level.checkpoints).active) return;
		if (!this._ai_car) {
			this._ai_car = new Car();
			this._ai_car.init(this._trace_sprite);
			this._ai_car.set_resources(this._red_resources);
			// Beside the player, on the grid: one car width and a half to the right of the way
			this._ai_car.init_physics(this._physics_engine, { position: { x: 30, y: -37 }, angle: -Math.PI / 2 });
		}
		const car = this._ai_car;
		car.set_active(true);
		car.reset();
		this._car.reset();
		this._start_race();
		this._fall_pause = 0;
		this._physics_engine.add_car(car);
		const race = new Race(this._level.checkpoints);
		this._ai = { car, race, driver: new Driver(this._get_navigation(), race, SKILLS[this._skill]), px: this._point_of(car), fall_pause: 0 };
		this._world_display.set_other_cars([car]);
	}

	/** The red car leaves the race: it is not in the world any more */
	_stop_ai() {
		if (!this._ai) return;
		this._physics_engine.remove_car(this._ai.car);
		this._ai.car.set_active(false);
		this._ai = null;
		this._world_display.set_other_cars([]);
	}

	/** One step of the red car: its driver chooses the controls, the gates it crosses are counted, and it falls in the water too */
	_ai_controls() {
		this._ai.car.drive(this._ai.driver.controls(this._ai.car, TIME_STEP));
	}

	_ai_after_step() {
		const ai = this._ai;
		ai.fall_pause = Math.max(0, ai.fall_pause - TIME_STEP);
		ai.car.take_bounce();
		const here = this._point_of(ai.car);
		ai.race.update(ai.px, here);
		ai.px = here;
		if (ai.car.is_in_water() && ai.fall_pause === 0) {
			const at = ai.car.recover();
			ai.fall_pause = FALL_PAUSE;
			this._splashes.push({ x: at.x * PIXELS_PER_METRE, y: -at.y * PIXELS_PER_METRE, age: 0 });
			ai.px = this._point_of(ai.car);
		}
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
		if (this._key_auto.get(ic)) {
			if (this._window.shift) this._toggle_pilot();
			else if (this._ai) this._stop_ai();
			else this._start_ai();
		}
		if (this._key_skill.get(ic)) {
			const names = Object.keys(SKILLS);
			this._skill = names[(names.indexOf(this._skill) + 1) % names.length];
			if (this._ai) this._ai.driver.skill = SKILLS[this._skill];
			if (this._pilot) this._pilot.skill = SKILLS[this._skill];
		}
		if (!this._pilot) this._car.events(ic);
		if (this._key_back.get(ic)) this.put_back();
		if (this._key_physics.get(ic)) this._show_physics = !this._show_physics;
		if (this._key_fullscreen.get(ic)) this._window.toggle_fullscreen();
		this._window.end_frame();

		// The physics always advances by steps of the same length
		for (const splash of this._splashes) splash.age += elapsed / 1000;
		this._splashes = this._splashes.filter(({ age }) => age < SPLASH_DURATION);
		this._pending_time += elapsed / 1000;
		while (this._pending_time >= TIME_STEP) {
			if (this._pilot) this._car.drive(this._pilot.controls(this._car, TIME_STEP));
			if (this._ai) this._ai_controls();
			this._physics_engine.step();
			if (this._ai) this._ai_after_step();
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
		if (this._pilot) gc.fillText("AUTO (" + this._skill + "): Shift+A to drive yourself", 10, 150);
		if (this._ai) {
			const { race, car } = this._ai;
			const ahead = this._race.progress(this._car_point()) - race.progress(this._point_of(car));
			gc.fillText("Red (" + this._skill + "): lap " + (race.lap + 1) + " · gate " + (race.next + 1) + " · " + (ahead >= 0 ? "you lead" : "red leads"), 10, 120);
		}
		this._window.display();
	}
}
