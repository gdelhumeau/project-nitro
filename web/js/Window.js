// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Window.js
//  Description : The canvas, which fills the page, and the keyboard. Taken
//                from the web version of OpenAlchemist.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { CL_InputContext } from "./clanlib.js";

/** Keys whose usual action in the browser has to be cancelled */
const GAME_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "F7", "F11"];

/** Letters follow the keyboard layout (AZERTY...), other keys their position */
function key_of(e) {
	return /^[a-z]$/i.test(e.key) ? "Key" + e.key.toUpperCase() : e.code;
}

export class Window {

	constructor() {
		this._ic = new CL_InputContext();
		this.width = 0;
		this.height = 0;
	}

	manage(canvas) {
		this._canvas = canvas;
		this._gc = canvas.getContext("2d");
		const keyboard = this._ic.get_keyboard();
		window.addEventListener("keydown", (e) => {
			// Leave the shortcuts of the browser alone
			if (e.metaKey || e.ctrlKey) return;
			if (GAME_KEYS.includes(e.code)) e.preventDefault();
			if (!e.repeat) keyboard.press(key_of(e));
		});
		window.addEventListener("keyup", (e) => {
			// macOS doesn't send the release of the keys held with Command
			if (e.key === "Meta") keyboard.release_all();
			else keyboard.release(key_of(e));
		});
		window.addEventListener("blur", () => keyboard.release_all());
		canvas.focus();
	}

	/** Follow the size of the page, one pixel of the game for one CSS pixel */
	prepare() {
		const canvas = this._canvas;
		const ratio = window.devicePixelRatio || 1;
		this.width = canvas.clientWidth;
		this.height = canvas.clientHeight;
		const width = Math.round(this.width * ratio);
		const height = Math.round(this.height * ratio);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
		}
		const gc = this._gc;
		gc.setTransform(ratio, 0, 0, ratio, 0, 0);
		gc.imageSmoothingEnabled = false;
		gc.fillStyle = "black";
		gc.fillRect(0, 0, this.width, this.height);
	}

	toggle_fullscreen() {
		if (document.fullscreenElement) document.exitFullscreen();
		else this._canvas.requestFullscreen?.().catch(() => {});
	}

	end_frame() { this._ic.get_keyboard().end_frame(); }

	get_gc() { return this._gc; }

	get_ic() { return this._ic; }
}
