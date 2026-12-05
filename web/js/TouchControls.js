// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : TouchControls.js
//  Description : Buttons on a touch screen. They press the same keys as the
//                keyboard, so the car doesn't know the difference.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

/** Follows the fingers : several at once, and a thumb may slide between buttons */
export class TouchControls {

	constructor(keyboard) {
		this._keyboard = keyboard;
		/** For each finger which started on a button, the key under it or null */
		this._fingers = new Map();
	}

	down(id, key) {
		if (!key) return;
		this._fingers.set(id, null);
		this.move(id, key);
	}

	/** key : the key under the finger, null outside the buttons */
	move(id, key) {
		if (!this._fingers.has(id)) return;
		const previous = this._fingers.get(id);
		if (previous === key) return;
		this._fingers.set(id, key);
		this._release_if_free(previous);
		if (key) this._keyboard.press(key);
	}

	up(id) {
		const key = this._fingers.get(id);
		this._fingers.delete(id);
		this._release_if_free(key);
	}

	release_all() {
		for (const id of [...this._fingers.keys()]) this.up(id);
	}

	is_held(key) { return [...this._fingers.values()].includes(key); }

	_release_if_free(key) {
		if (key && !this.is_held(key)) this._keyboard.release(key);
	}
}

/** Connect the buttons of the page, the elements which have a data-key */
export function connect_touch_buttons(controls, container) {
	const key_at = (e) =>
		document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-key]")?.dataset.key ?? null;
	const buttons = [...container.querySelectorAll("[data-key]")];
	const show_state = () => {
		for (const button of buttons) button.classList.toggle("held", controls.is_held(button.dataset.key));
	};

	container.addEventListener("pointerdown", (e) => {
		e.preventDefault();
		controls.down(e.pointerId, e.target.closest("[data-key]")?.dataset.key ?? null);
		show_state();
	});
	window.addEventListener("pointermove", (e) => {
		controls.move(e.pointerId, key_at(e));
		show_state();
	});
	for (const type of ["pointerup", "pointercancel"]) {
		window.addEventListener(type, (e) => {
			controls.up(e.pointerId);
			show_state();
		});
	}
	window.addEventListener("blur", () => {
		controls.release_all();
		show_state();
	});
	// A long press must not open a menu
	container.addEventListener("contextmenu", (e) => e.preventDefault());
}
