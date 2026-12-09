import test from "node:test";
import assert from "node:assert/strict";
import { CL_InputContext, CL_KEY_DOWN, CL_KEY_LEFT, CL_KEY_RIGHT, CL_KEY_UP } from "../js/clanlib.js";
import { DEFAULT_BINDINGS, PAD_ACTIONS, binding_label, binding_ok, binding_value, detect_binding, load_bindings, pad_baseline, read_pad, save_bindings } from "../js/Gamepad.js";

const pad = ({ axes = [0, 0], pressed = [] } = {}) => ({ id: "test pad", axes, buttons: Array.from({ length: 8 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });
const store = (initial) => { const data = new Map(initial ? [["nitro.gamepad", initial]] : []); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }; };

test("by default: stick left and right steer, button 1 accelerates, 2 brakes, 3 fires (4 uses the crate weapon)", () => {
	const actions = (state) => read_pad(DEFAULT_BINDINGS, state);
	assert.equal(actions(pad({ axes: [-1, 0] })).left, 1);
	assert.equal(actions(pad({ axes: [-1, 0] })).right, 0);
	assert.equal(actions(pad({ axes: [1, 0] })).right, 1);
	assert.equal(actions(pad({ pressed: [0] })).gas, 1);
	assert.equal(actions(pad({ pressed: [1] })).brake, 1);
	assert.equal(actions(pad({ pressed: [2] })).fire, 1);
	assert.equal(actions(pad({ pressed: [3] })).item, 1);
	assert.deepEqual(Object.values(actions(pad())), [0, 0, 0, 0, 0, 0], "nothing pushed, nothing asked");
});

test("a stick which does not come back exactly to 0 does not steer; pushed half way it steers about half", () => {
	assert.equal(binding_value(DEFAULT_BINDINGS.right, pad({ axes: [0.1, 0] })), 0);
	const half = binding_value(DEFAULT_BINDINGS.right, pad({ axes: [0.5, 0] }));
	assert.ok(half > 0.35 && half < 0.5, "half: " + half);
});

test("a trigger which rests at -1 is not pushed at rest, and is at full when pulled", () => {
	const trigger = { axis: 4, dir: 1, rest: -1 };
	assert.equal(binding_value(trigger, pad({ axes: [0, 0, 0, 0, -1] })), 0);
	assert.equal(binding_value(trigger, pad({ axes: [0, 0, 0, 0, 1] })), 1);
});

test("choosing: the first button pressed after the start, or the first stick pushed far enough", () => {
	const baseline = pad_baseline(pad({ pressed: [5] }));
	assert.equal(detect_binding(pad({ pressed: [5] }), baseline), null, "a button which was already down does not count");
	assert.deepEqual(detect_binding(pad({ pressed: [5, 6] }), baseline), { button: 6 });
	assert.equal(detect_binding(pad({ axes: [0.3, 0] }), pad_baseline(pad())), null, "a little push is not a choice");
	assert.deepEqual(detect_binding(pad({ axes: [0, -0.9] }), pad_baseline(pad())), { axis: 1, dir: -1, rest: 0 });
	const rest = pad_baseline(pad({ axes: [0, 0, 0, 0, -1] }));
	assert.deepEqual(detect_binding(pad({ axes: [0, 0, 0, 0, 0.8] }), rest), { axis: 4, dir: 1, rest: -1 }, "a trigger keeps its rest value");
});

test("the choices are kept, and a saved choice which is wrong gives back the default one", () => {
	const storage = store();
	const bindings = { ...load_bindings(storage), fire: { button: 7 } };
	save_bindings(bindings, storage);
	assert.deepEqual(load_bindings(storage).fire, { button: 7 });
	assert.deepEqual(load_bindings(storage).gas, DEFAULT_BINDINGS.gas);
	const broken = load_bindings(store(JSON.stringify({ gas: { button: "a" }, brake: { axis: 3, dir: 2 }, fire: { button: 9 } })));
	assert.deepEqual(broken.gas, DEFAULT_BINDINGS.gas);
	assert.deepEqual(broken.brake, DEFAULT_BINDINGS.brake);
	assert.deepEqual(broken.fire, { button: 9 });
	assert.deepEqual(load_bindings(store("not json")), DEFAULT_BINDINGS);
	assert.deepEqual(Object.keys(load_bindings(store())), PAD_ACTIONS.map(({ id }) => id));
	assert.ok(binding_ok({ button: 0 }) && !binding_ok({ button: -1 }) && !binding_ok(null));
	assert.equal(binding_label({ button: 2 }), "Button 3");
	assert.equal(binding_label({ axis: 0, dir: -1 }), "Axis 1 −");
});

test("the game sees the gamepad as keys: the same ones as the keyboard, and the stick as a steering", () => {
	let state = pad({ pressed: [0] });
	const ic = new CL_InputContext(() => [state]);
	ic.update_pad();
	const keyboard = ic.get_keyboard();
	assert.ok(keyboard.get_keycode(CL_KEY_UP));
	assert.ok(!keyboard.get_keycode(CL_KEY_DOWN) && !keyboard.get_keycode("Space"));
	state = pad({ pressed: [1, 2, 3], axes: [-1, 0] });
	ic.update_pad();
	assert.ok(!keyboard.get_keycode(CL_KEY_UP), "released");
	assert.ok(keyboard.get_keycode(CL_KEY_DOWN) && keyboard.get_keycode("Space") && keyboard.get_keycode("KeyX"));
	assert.ok(ic.get_stick() < -0.9, "the stick: " + ic.get_stick());
	assert.ok(!keyboard.get_keycode(CL_KEY_LEFT), "an axis steers by degrees, not by key");
});

test("with buttons for left and right, they steer fully; and while the menu is open the gamepad does not drive", () => {
	const ic = new CL_InputContext(() => [pad({ pressed: [4, 0] })]);
	ic.bindings = { ...ic.bindings, left: { button: 4 }, right: { button: 5 } };
	ic.update_pad();
	assert.ok(ic.get_keyboard().get_keycode(CL_KEY_LEFT) && !ic.get_keyboard().get_keycode(CL_KEY_RIGHT));
	assert.ok(ic.get_keyboard().get_keycode(CL_KEY_UP));
	ic.pad_enabled = false;
	ic.update_pad();
	assert.ok(!ic.get_keyboard().get_keycode(CL_KEY_LEFT) && !ic.get_keyboard().get_keycode(CL_KEY_UP));
	assert.equal(ic.pad_actions.gas, 1, "but the menu still sees what is pushed");
});
