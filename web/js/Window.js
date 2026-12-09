// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Window.js
//  Description : The canvas, which fills the page, the keyboard and the
//                touch screen. Taken from the web version of OpenAlchemist.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { CL_InputContext } from "./clanlib.js";
import { TouchStick, connect_touch_stick } from "./TouchControls.js";

/** Keys whose usual action in the browser has to be cancelled */
const GAME_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "F7", "F11"];

/** On a touch screen, the view shows at least this much of the game */
const TOUCH_VIEW_LONG_SIDE = 1000;
const TOUCH_VIEW_SHORT_SIDE = 600;

/** The size of one pixel of the game, in CSS pixels */
export function view_scale(width, height, touch) {
	if (!touch) return 1;
	const scale = Math.min(Math.max(width, height) / TOUCH_VIEW_LONG_SIDE,
		Math.min(width, height) / TOUCH_VIEW_SHORT_SIDE);
	return Math.max(0.5, Math.min(1, scale));
}

/** Letters follow the keyboard layout (AZERTY...), other keys their position */
function key_of(e) {
	return /^[a-z]$/i.test(e.key) ? "Key" + e.key.toUpperCase() : e.code;
}

export class Window {

	constructor() {
		this._ic = new CL_InputContext();
		/** Where a scaled view is drawn before being reduced */
		this._back_buffer = null;
		this._scale = 1;
		this.width = 0;
		this.height = 0;
	}

	manage(canvas) {
		this._canvas = canvas;
		this._gc = canvas.getContext("2d");
		const keyboard = this._ic.get_keyboard();
		window.addEventListener("keydown", (e) => {
			this.shift = e.shiftKey;
			// Leave the shortcuts of the browser alone, and the fields of the page
			if (e.metaKey || e.ctrlKey) return;
			if (e.target instanceof Element && e.target.closest("input, select, textarea, #pad")) return;
			if (GAME_KEYS.includes(e.code)) e.preventDefault();
			if (!e.repeat) keyboard.press(key_of(e));
		});
		window.addEventListener("keyup", (e) => {
			this.shift = e.shiftKey;
			// macOS doesn't send the release of the keys held with Command
			if (e.key === "Meta") keyboard.release_all();
			else keyboard.release(key_of(e));
		});
		window.addEventListener("blur", () => keyboard.release_all());
		this._connect_touch();
		canvas.focus();
	}

	/** The sticks are shown on phones, or at the first touch of the screen */
	_connect_touch() {
		const show = () => document.body.classList.add("touch");
		if (window.matchMedia("(pointer: coarse)").matches) show();
		window.addEventListener("pointerdown", (e) => {
			if (e.pointerType === "touch") show();
		});
		connect_touch_stick(new TouchStick((value) => this._ic.set_stick(value)),
			document.getElementById("stick"));
		connect_touch_stick(new TouchStick((value) => this._ic.set_throttle(value)),
			document.getElementById("throttle"), { vertical: true });
	}

	/**
	* Follow the size of the page : one pixel of the game for one CSS pixel,
	* smaller on a phone to see farther
	*/
	prepare() {
		const canvas = this._canvas;
		const ratio = window.devicePixelRatio || 1;
		const scale = view_scale(canvas.clientWidth, canvas.clientHeight,
			document.body.classList.contains("touch"));
		this.width = Math.ceil(canvas.clientWidth / scale);
		this.height = Math.ceil(canvas.clientHeight / scale);
		const width = Math.round(canvas.clientWidth * ratio);
		const height = Math.round(canvas.clientHeight * ratio);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
		}
		// Scaling the tiles one by one would leave seams between them : a scaled
		// view is drawn at its own size, then reduced as a whole
		this._scale = scale;
		if (scale !== 1) {
			this._back_buffer ??= document.createElement("canvas");
			if (this._back_buffer.width !== this.width || this._back_buffer.height !== this.height) {
				this._back_buffer.width = this.width;
				this._back_buffer.height = this.height;
			}
		}
		const gc = this.get_gc();
		if (scale === 1) gc.setTransform(ratio, 0, 0, ratio, 0, 0);
		gc.imageSmoothingEnabled = false;
		gc.fillStyle = "black";
		gc.fillRect(0, 0, this.width, this.height);
	}

	/** Show what has been drawn */
	display() {
		if (this._scale === 1) return;
		const ratio = (window.devicePixelRatio || 1) * this._scale;
		this._gc.setTransform(1, 0, 0, 1, 0, 0);
		this._gc.imageSmoothingEnabled = true;
		this._gc.drawImage(this._back_buffer, 0, 0, this.width * ratio, this.height * ratio);
	}

	toggle_fullscreen() {
		if (document.fullscreenElement) document.exitFullscreen();
		else this._canvas.requestFullscreen?.().catch(() => {});
	}

	get_canvas() { return this._canvas; }

	/** A point of the page, as a point of the view (they differ on a phone, where the view is reduced) */
	view_point(client_x, client_y) {
		const rect = this._canvas.getBoundingClientRect();
		return [(client_x - rect.left) / this._scale, (client_y - rect.top) / this._scale];
	}

	end_frame() { this._ic.get_keyboard().end_frame(); }

	get_gc() { return this._scale === 1 ? this._gc : this._back_buffer.getContext("2d"); }

	get_ic() { return this._ic; }
}
