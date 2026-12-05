// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : TouchControls.js
//  Description : The touch screen : two sticks, as on the transmitter of a
//                radio controlled car, one to steer and one for the throttle.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

/** Part of the travel of a stick, around the centre, which does nothing */
const DEAD_ZONE = 0.08;

/** Pushed by one finger, comes back to the centre when released */
export class TouchStick {

	constructor(on_change = () => {}) {
		this._on_change = on_change;
		this._finger = null;
		this.value = 0;
	}

	/** position : from -1 to 1, the two ends of the way, and beyond */
	down(id, position) {
		if (this._finger !== null) return;
		this._finger = id;
		this.move(id, position);
	}

	move(id, position) {
		if (id !== this._finger) return;
		const pushed = Math.min(1, Math.abs(position));
		const value = pushed <= DEAD_ZONE ? 0 : Math.sign(position) * (pushed - DEAD_ZONE) / (1 - DEAD_ZONE);
		this._set(value);
	}

	up(id) {
		if (id !== this._finger) return;
		this.release();
	}

	release() {
		this._finger = null;
		this._set(0);
	}

	_set(value) {
		this.value = value;
		this._on_change(value);
	}
}

/**
* Connect a stick of the page : an element which holds a .knob. Its value grows
* to the right, or upwards for a vertical stick.
*/
export function connect_touch_stick(stick, element, { vertical = false } = {}) {
	const knob = element.querySelector(".knob");
	/** How far the centre of the knob goes from the centre of the stick */
	const travel = () => vertical
		? (element.clientHeight - knob.offsetHeight) / 2
		: (element.clientWidth - knob.offsetWidth) / 2;
	const position = (e) => {
		const box = element.getBoundingClientRect();
		const offset = vertical
			? box.top + box.height / 2 - e.clientY
			: e.clientX - box.left - box.width / 2;
		return offset / travel();
	};
	const show = () => {
		const push = stick.value * travel();
		if (vertical) knob.style.setProperty("--push-y", -push + "px");
		else knob.style.setProperty("--push-x", push + "px");
	};

	element.addEventListener("pointerdown", (e) => {
		e.preventDefault();
		stick.down(e.pointerId, position(e));
		show();
	});
	window.addEventListener("pointermove", (e) => {
		stick.move(e.pointerId, position(e));
		show();
	});
	for (const type of ["pointerup", "pointercancel"]) {
		window.addEventListener(type, (e) => {
			stick.up(e.pointerId);
			show();
		});
	}
	window.addEventListener("blur", () => {
		stick.release();
		show();
	});
	// A long press must not open a menu
	element.addEventListener("contextmenu", (e) => e.preventDefault());
}
