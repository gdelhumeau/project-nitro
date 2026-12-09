// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : clanlib.js
//  Description : The small part of ClanLib 2.1 the game uses, rebuilt on
//                top of the browser. Taken from the web version of
//                OpenAlchemist (GPL 2 or higher) and adapted: archives are
//                read as zip files, sprites rotate, and there is a joystick.
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

export const CL_System = {
	get_time() {
		return Math.floor(performance.now());
	}
};

export function load_image(url) {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error("Can't load image " + url));
		image.src = url;
	});
}

/** Decode a PNG held in memory */
export async function image_from_bytes(bytes) {
	const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
	try {
		return await load_image(url);
	} finally {
		URL.revokeObjectURL(url);
	}
}

export function parse_xml(text) {
	const doc = new DOMParser().parseFromString(text, "application/xml");
	if (doc.getElementsByTagName("parsererror").length) {
		throw new Error("Invalid XML");
	}
	return doc.documentElement;
}

export function child_elements(element, tag_name) {
	return [...element.children].filter((child) => !tag_name || child.tagName === tag_name);
}

/************************************************************************/
/* Virtual file system : a zip archive loaded in memory                 */
/************************************************************************/
const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;

async function inflate(bytes) {
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class CL_VirtualFileSystem {

	/** buffer : the whole archive, as an ArrayBuffer or a Uint8Array */
	constructor(buffer) {
		this._bytes = new Uint8Array(buffer);
		this._view = new DataView(this._bytes.buffer, this._bytes.byteOffset, this._bytes.byteLength);
		this._entries = new Map();
		this._read_directory();
	}

	static async from_url(url) {
		const response = await fetch(url);
		if (!response.ok) throw new Error("Can't load " + url);
		return new CL_VirtualFileSystem(await response.arrayBuffer());
	}

	_read_directory() {
		const view = this._view;
		let end = this._bytes.length - 22;
		while (end >= 0 && view.getUint32(end, true) !== END_OF_DIRECTORY) --end;
		if (end < 0) throw new Error("Not a zip archive");

		const count = view.getUint16(end + 10, true);
		let offset = view.getUint32(end + 16, true);
		const decoder = new TextDecoder();
		for (let i = 0; i < count; ++i) {
			if (view.getUint32(offset, true) !== DIRECTORY_ENTRY) throw new Error("Damaged zip archive");
			const name_length = view.getUint16(offset + 28, true);
			const name = decoder.decode(this._bytes.subarray(offset + 46, offset + 46 + name_length));
			this._entries.set(name, {
				method: view.getUint16(offset + 10, true),
				size: view.getUint32(offset + 20, true),
				header: view.getUint32(offset + 42, true)
			});
			offset += 46 + name_length + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
		}
	}

	has_file(name) { return this._entries.has(name); }

	async read_file(name) {
		const entry = this._entries.get(name);
		if (!entry) throw new Error("Missing file in archive: " + name);
		const start = entry.header + 30
			+ this._view.getUint16(entry.header + 26, true)
			+ this._view.getUint16(entry.header + 28, true);
		const data = this._bytes.subarray(start, start + entry.size);
		if (entry.method === 0) return data;
		if (entry.method === 8) return inflate(data);
		throw new Error("Unknown compression in archive: " + name);
	}

	async read_text(name) {
		return new TextDecoder().decode(await this.read_file(name));
	}
}

/************************************************************************/
/* Resource manager : reads a ClanLib resources XML file                */
/************************************************************************/
export class CL_ResourceManager {

	constructor(root_element) {
		this.root = root_element;
	}

	/** Find an element from a path such as "sprites/body" */
	find(resource_name) {
		let element = this.root;
		for (const name of resource_name.split("/")) {
			element = child_elements(element).find((child) => child.getAttribute("name") === name);
			if (!element) throw new Error("Resource " + resource_name + " not found");
		}
		return element;
	}

	get_integer_resource(resource_name, default_value) {
		const value = parseInt(this.find(resource_name).getAttribute("value"), 10);
		return Number.isNaN(value) ? default_value : value;
	}

	get_image_file(resource_name) {
		return child_elements(this.find(resource_name), "image")[0].getAttribute("file");
	}
}

/************************************************************************/
/* Sprite                                                               */
/************************************************************************/
export class CL_Sprite {

	constructor(image) {
		this.image = image;
		this.alpha = 1;
		this.angle = 0;
		this.origin_x = 0;
		this.origin_y = 0;
	}

	/** The point of the picture which is drawn at the asked position */
	set_alignment(origin_x, origin_y) {
		this.origin_x = origin_x;
		this.origin_y = origin_y;
	}

	/** In radians, clockwise on the screen, around the centre of the picture */
	set_angle(angle) { this.angle = angle; }

	set_alpha(alpha) { this.alpha = alpha; }

	get_width() { return this.image.width; }

	get_height() { return this.image.height; }

	draw(gc, x, y) {
		const half_width = this.image.width / 2;
		const half_height = this.image.height / 2;
		gc.save();
		gc.globalAlpha = Math.max(0, Math.min(1, this.alpha));
		gc.translate(x - this.origin_x + half_width, y - this.origin_y + half_height);
		if (this.angle) gc.rotate(this.angle);
		gc.drawImage(this.image, -half_width, -half_height);
		gc.restore();
	}
}

/************************************************************************/
/* Keyboard and joystick                                                */
/************************************************************************/
import { load_bindings, read_pad } from "./Gamepad.js";

export const CL_KEY_UP = "ArrowUp";
export const CL_KEY_DOWN = "ArrowDown";
export const CL_KEY_LEFT = "ArrowLeft";
export const CL_KEY_RIGHT = "ArrowRight";
export const CL_KEY_F7 = "F7";
export const CL_KEY_F11 = "F11";
export const CL_KEY_F = "KeyF";
export const CL_KEY_P = "KeyP";

/**
* Keys are polled once per frame, as with ClanLib. A key pressed and
* released between two frames is still seen as pressed during one frame.
*/
export class CL_InputDevice {

	constructor() {
		this.down = new Set();
		this.pressed = new Set();
		/** The keys which the gamepad is pushing (see CL_InputContext.update_pad) */
		this.pad = new Set();
	}

	press(key) { this.down.add(key); this.pressed.add(key); }
	release(key) { this.down.delete(key); }
	release_all() { this.down.clear(); this.pressed.clear(); }
	end_frame() { this.pressed.clear(); }
	get_keycode(key) { return this.down.has(key) || this.pressed.has(key) || this.pad.has(key); }
}

export class CL_InputContext {

	constructor(read_gamepads = () => globalThis.navigator?.getGamepads?.() ?? []) {
		this.keyboard = new CL_InputDevice();
		this._read_gamepads = read_gamepads;
		this._stick = 0;
		this._throttle = 0;
		/** What each action of the gamepad is (see Gamepad.js), and whether it counts (not while it is being set) */
		this.bindings = load_bindings();
		this.pad_enabled = true;
		this._pad_stick = 0;
		/** The actions the gamepad asks just now, from 0 to 1 (for the menu) */
		this.pad_actions = null;
	}

	/**
	* Reads the first gamepad: what it asks becomes keys (the keyboard of the game does not know the difference) and the steering
	* stick. To call once per frame.
	*/
	update_pad() {
		const keys = this.keyboard.pad;
		keys.clear();
		this._pad_stick = 0;
		const pad = this._gamepads()[0];
		this.pad_actions = pad ? read_pad(this.bindings, pad) : null;
		if (!pad || !this.pad_enabled) return;
		const { left, right, gas, brake, fire, item } = this.pad_actions;
		// A stick steers as far as it is pushed, a button fully (the car turns to the left when the stick is negative)
		const steer = right - left;
		const analog = (id) => this.bindings[id].axis !== undefined;
		if (analog("left") && analog("right")) this._pad_stick = steer;
		else {
			if (left > 0) keys.add(CL_KEY_LEFT);
			if (right > 0) keys.add(CL_KEY_RIGHT);
		}
		if (gas > 0) keys.add(CL_KEY_UP);
		if (brake > 0) keys.add(CL_KEY_DOWN);
		if (fire > 0) keys.add("Space");
		if (item > 0) keys.add("KeyX");
	}

	/** The steering stick of a touch screen, from -1 (left) to 1 (right) */
	set_stick(value) { this._stick = value; }

	/** The steering stick of the touch screen, or else the steering of a gamepad */
	get_stick() { return this._stick || this._pad_stick; }

	/** The other stick, from -1 (full reverse) to 1 (full throttle) */
	set_throttle(value) { this._throttle = value; }

	get_throttle() { return this._throttle; }

	get_keyboard() { return this.keyboard; }

	_gamepads() { return [...this._read_gamepads()].filter(Boolean); }

	get_joystick_count() { return this._gamepads().length; }

	/** The gamepad which drives, as the browser gives it (or undefined) */
	get_pad() { return this._gamepads()[0]; }
}
