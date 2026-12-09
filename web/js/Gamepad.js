// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Gamepad.js
//  Description : The buttons of a USB gamepad: which button (or which way of a stick) does what.
//                No page here, only the rules (see PadMenu.js for the menu).
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

/** What a gamepad can do, in the order of the menu */
export const PAD_ACTIONS = [
	{ id: "left", label: "Steer left" },
	{ id: "right", label: "Steer right" },
	{ id: "gas", label: "Accelerate" },
	{ id: "brake", label: "Brake / reverse" },
	{ id: "fire", label: "Fire a rocket" },
	{ id: "item", label: "Use the crate weapon" }
];

/**
* A binding is a button: { button: 2 }, or a way of an axis: { axis: 0, dir: -1, rest: 0 } (dir is the way which counts,
* rest the value of the axis when nothing is pushed: -1 for the triggers of some gamepads).
*/
export const DEFAULT_BINDINGS = {
	left: { axis: 0, dir: -1, rest: 0 },
	right: { axis: 0, dir: 1, rest: 0 },
	gas: { button: 0 },
	brake: { button: 1 },
	fire: { button: 2 },
	item: { button: 3 }
};

/** A stick pushed less than this is not pushed (it never comes back to exactly 0) */
export const DEAD_ZONE = 0.15;
/** A button or a stick moved more than this, to choose it in the menu, or to count as pressed */
export const CHOOSE_ZONE = 0.6;
export const PRESSED_ZONE = 0.5;

const STORAGE_KEY = "nitro.gamepad";

/** How much a binding is pushed, from 0 to 1 */
export function binding_value(binding, pad) {
	if (!binding || !pad) return 0;
	if (binding.button !== undefined) {
		const button = pad.buttons?.[binding.button];
		return button && (button.pressed || (button.value ?? 0) > PRESSED_ZONE) ? 1 : 0;
	}
	const rest = binding.rest ?? 0;
	const range = binding.dir > 0 ? 1 - rest : rest + 1;
	const moved = ((pad.axes?.[binding.axis] ?? rest) - rest) * binding.dir / Math.max(0.5, range);
	if (moved <= DEAD_ZONE) return 0;
	return Math.min(1, (moved - DEAD_ZONE) / (1 - DEAD_ZONE));
}

/** What the gamepad asks, from 0 to 1 for each action */
export function read_pad(bindings, pad) {
	return Object.fromEntries(PAD_ACTIONS.map(({ id }) => [id, binding_value(bindings[id], pad)]));
}

/** The value of every button and axis of a pad when nothing is pushed, to see what moves afterwards */
export function pad_baseline(pad) {
	return { axes: [...(pad?.axes ?? [])], buttons: (pad?.buttons ?? []).map((button) => !!button?.pressed) };
}

/** The binding the person is choosing: the first button pressed since the baseline, or the first axis pushed far enough */
export function detect_binding(pad, baseline) {
	if (!pad) return null;
	const buttons = pad.buttons ?? [];
	for (let i = 0; i < buttons.length; ++i) if (buttons[i]?.pressed && !baseline.buttons[i]) return { button: i };
	const axes = pad.axes ?? [];
	for (let i = 0; i < axes.length; ++i) {
		const rest = baseline.axes[i] ?? 0;
		if (Math.abs(axes[i] - rest) > CHOOSE_ZONE) return { axis: i, dir: Math.sign(axes[i] - rest), rest: +rest.toFixed(2) };
	}
	return null;
}

export function binding_label(binding) {
	if (!binding) return "—";
	if (binding.button !== undefined) return "Button " + (binding.button + 1);
	return "Axis " + (binding.axis + 1) + (binding.dir < 0 ? " −" : " +");
}

/** Is it a binding we can use? (what was saved may have been changed by hand) */
export function binding_ok(binding) {
	if (!binding || typeof binding !== "object") return false;
	if (binding.button !== undefined) return Number.isInteger(binding.button) && binding.button >= 0 && binding.button < 64;
	return Number.isInteger(binding.axis) && binding.axis >= 0 && binding.axis < 16 && (binding.dir === 1 || binding.dir === -1)
		&& typeof (binding.rest ?? 0) === "number" && Math.abs(binding.rest ?? 0) <= 1;
}

/** The bindings saved by the person; for everything which is missing or wrong, the default one */
export function load_bindings(storage = globalThis.localStorage) {
	let saved = {};
	try { saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "{}") ?? {}; } catch { saved = {}; }
	return Object.fromEntries(PAD_ACTIONS.map(({ id }) => [id, binding_ok(saved[id]) ? saved[id] : { ...DEFAULT_BINDINGS[id] }]));
}

export function save_bindings(bindings, storage = globalThis.localStorage) {
	try { storage?.setItem(STORAGE_KEY, JSON.stringify(bindings)); } catch { /* private mode: it is not kept */ }
}
