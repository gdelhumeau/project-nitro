// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : PadMenu.js
//  Description : The menu of the gamepad (key G): the controller which is plugged in, what each action is, and a button to
//                change it: click, then push the button (or the stick) you want. Kept in the browser.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { DEFAULT_BINDINGS, PAD_ACTIONS, binding_label, detect_binding, pad_baseline, save_bindings } from "./Gamepad.js";

export class PadMenu {

	/** ic: the input context of the game, whose bindings the menu changes */
	constructor(ic, root = document.getElementById("pad")) {
		this._ic = ic;
		this._root = root;
		this._choosing = null;
		this._baseline = null;
		this._rows = new Map();
		this._build();
		window.addEventListener("keydown", (e) => {
			if (e.metaKey || e.ctrlKey || e.target instanceof Element && e.target.closest("input, select, textarea")) return;
			if (e.code === "KeyG" && !e.repeat) this.toggle();
			else if (e.code === "Escape" && this.is_open()) { this._choosing ? this._stop_choosing() : this.close(); e.preventDefault(); }
		});
		window.addEventListener("gamepadconnected", () => this._refresh());
		window.addEventListener("gamepaddisconnected", () => this._refresh());
	}

	is_open() { return !this._root.hidden; }

	toggle() { this.is_open() ? this.close() : this.open(); }

	open() {
		this._root.hidden = false;
		// While the menu is open the gamepad does not drive: it is used to choose
		this._ic.pad_enabled = false;
		this._refresh();
		this._tick();
	}

	close() {
		this._stop_choosing();
		this._root.hidden = true;
		this._ic.pad_enabled = true;
		document.getElementById("game")?.focus();
	}

	_build() {
		const list = this._root.querySelector(".rows");
		for (const { id, label } of PAD_ACTIONS) {
			const row = document.createElement("div");
			row.className = "row";
			row.innerHTML = '<span class="name"></span><span class="value"></span><button type="button">Change</button>';
			row.querySelector(".name").textContent = label;
			row.querySelector("button").addEventListener("click", () => this._choose(id));
			list.append(row);
			this._rows.set(id, row);
		}
		this._root.querySelector(".defaults").addEventListener("click", () => {
			this._ic.bindings = Object.fromEntries(PAD_ACTIONS.map(({ id }) => [id, { ...DEFAULT_BINDINGS[id] }]));
			save_bindings(this._ic.bindings);
			this._stop_choosing();
			this._refresh();
		});
		this._root.querySelector(".close").addEventListener("click", () => this.close());
	}

	_refresh() {
		const pad = this._ic.get_pad();
		this._root.querySelector(".status").textContent = pad
			? "Controller: " + pad.id.slice(0, 60)
			: "No controller found. Plug one in and push a button on it.";
		for (const [id, row] of this._rows) {
			row.querySelector(".value").textContent = this._choosing === id ? "push a button or the stick…" : binding_label(this._ic.bindings[id]);
			row.classList.toggle("choosing", this._choosing === id);
		}
	}

	_choose(id) {
		const pad = this._ic.get_pad();
		if (!pad) { this._refresh(); return; }
		this._choosing = id;
		this._baseline = pad_baseline(pad);
		this._refresh();
	}

	_stop_choosing() {
		this._choosing = null;
		this._baseline = null;
		this._refresh();
	}

	/** While the menu is open: wait for the choice, and light the rows which the controller pushes (to test it) */
	_tick() {
		if (!this.is_open()) return;
		this._ic.update_pad();
		const pad = this._ic.get_pad();
		if (this._choosing && pad) {
			const binding = detect_binding(pad, this._baseline);
			if (binding) {
				// The same button can do only one thing: the action which had it loses it (it goes to the old one of this action)
				const old = this._ic.bindings[this._choosing];
				for (const { id } of PAD_ACTIONS) {
					if (id !== this._choosing && JSON.stringify(this._ic.bindings[id]) === JSON.stringify(binding)) this._ic.bindings[id] = old;
				}
				this._ic.bindings[this._choosing] = binding;
				save_bindings(this._ic.bindings);
				this._stop_choosing();
			}
		} else if (!this._choosing && this._ic.pad_actions) {
			for (const [id, row] of this._rows) row.classList.toggle("on", this._ic.pad_actions[id] > 0);
		}
		requestAnimationFrame(() => this._tick());
	}
}
