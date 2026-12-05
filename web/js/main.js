// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : main.js
//  Description : Entry point
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

import { GameEngine } from "./GameEngine.js";

const asked = new URLSearchParams(location.search).get("level");
const level_name = /^[\w-]+$/.test(asked ?? "") ? asked : "kazu-keph";

const game = new GameEngine();
game.init(document.getElementById("game"), level_name)
	.then(() => game.run())
	.catch((error) => {
		console.error(error);
		document.body.insertAdjacentHTML("afterbegin",
			'<p id="error">Project Nitro can\'t start: see the console.</p>');
	});
