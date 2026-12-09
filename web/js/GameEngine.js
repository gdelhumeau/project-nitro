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
import { PhysicsEngine, TIME_STEP } from "./PhysicsEngine.js";
import { CarResources } from "./CarResources.js";
import { Car } from "./Car.js";
import { Level } from "./Level.js";
import { Editor } from "./editor/Editor.js";

const RESOURCES = "../resources/";

/** Longest time a frame can last, when the tab was hidden for instance */
const MAX_DELTA_TIME = 100;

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
		this._editor = new Editor({ level, name: level_name, window: this._window, on_play: () => this.play() });
	}

	/** Try the level which is being edited : its boxes are built again and the car starts again */
	play() {
		if (!this._editor.active) return;
		this._editor.hide();
		this._physics_engine.init_level(this._level);
		this._car.reset();
		this._pending_time = 0;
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
		this._car.events(ic);
		if (this._key_physics.get(ic)) this._show_physics = !this._show_physics;
		if (this._key_fullscreen.get(ic)) this._window.toggle_fullscreen();
		this._window.end_frame();

		// The physics always advances by steps of the same length
		this._pending_time += elapsed / 1000;
		while (this._pending_time >= TIME_STEP) {
			this._physics_engine.step();
			this._pending_time -= TIME_STEP;
		}

		this._draw();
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
		if (this._show_physics) {
			this._physics_engine.draw(gc, this._world_display.scroll_x, this._world_display.scroll_y);
		}
		// Debug information : framerate and speed
		gc.font = "20px Verdana, sans-serif";
		gc.fillStyle = "red";
		gc.textBaseline = "top";
		gc.fillText(String(this._framerate), 10, 30);
		gc.fillText(this._car.get_speed().toFixed(2), 10, 60);
		this._window.display();
	}
}
