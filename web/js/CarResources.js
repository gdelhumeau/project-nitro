// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : CarResources.js
//  Description : Car resources
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { CL_VirtualFileSystem, CL_ResourceManager, CL_Sprite, parse_xml, image_from_bytes } from "./clanlib.js";

export class CarResources {

	/** Load resources from a CRES file */
	async load_resources(url) {
		const vfs = await CL_VirtualFileSystem.from_url(url);
		const resources = new CL_ResourceManager(parse_xml(await vfs.read_text("car_resources.xml")));
		const sprite = async (name) =>
			new CL_Sprite(await image_from_bytes(await vfs.read_file(resources.get_image_file(name))));

		this.body = await sprite("sprites/body");
		this.wheel = await sprite("sprites/wheel");
		const center_x = resources.get_integer_resource("informations/center-x", 0);
		const center_z = resources.get_integer_resource("informations/center-z", 0);
		this.body.set_alignment(center_x, center_z);
		this.wheel.set_alignment(Math.trunc(this.wheel.get_width() / 2), Math.trunc(this.wheel.get_height() / 2));
	}
}
