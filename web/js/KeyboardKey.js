// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : KeyboardKey.js
//  Description : A key which can be repeated when held
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************
import { CL_System } from "./clanlib.js";

export class KeyboardKey {

	/** keys : one key code, or a list of equivalent key codes */
	constructor(keys, repeat = false) {
		this._keys = [].concat(keys);
		this._should_repeat = repeat;
		this._is_key_active = true;
		this._next_time = 0;
	}

	get(ic) {
		const keyboard = ic.get_keyboard();
		if (this._keys.some((key) => keyboard.get_keycode(key))) {
			if (!this._is_key_active || (this._should_repeat && CL_System.get_time() > this._next_time)) {
				this._is_key_active = true;
				this._next_time = CL_System.get_time() + 380;
				return true;
			}
		} else {
			this._is_key_active = false;
		}
		return false;
	}
}
