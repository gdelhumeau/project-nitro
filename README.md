# Project Nitro

A car game seen from above, written in 2009-2010 in C++ with ClanLib and Box2D,
now playable in a web browser.

## ▶ [Play Project Nitro online](https://gdelhumeau.github.io/project-nitro/)

In the browser of a computer or of a phone, with a keyboard, a gamepad or the
buttons on the screen.

![A yellow car drifting at a crossroads between four squares of grass](doc/screenshot.jpg)

> [!IMPORTANT]
> **The web version was ported by an LLM** (large language model): it wrote the
> JavaScript code in `web/`, its tests, its documentation and this page
> (December 2026), at the request of Guillaume Delhumeau.
>
> The original game is human work: its code, its design and its graphics.

## Authors

* **Guillaume DELHUMEAU**: code
* **Raphaël DELHUMEAU**: graphics

## Run it on your computer

```bash
web/start_server.sh
```

Then open <http://localhost:8080/web/>. Drive with the arrow keys. See
[web/README.md](web/README.md) for the other keys, the gamepad, the tests and
what differs from the original game.

## What is where

| Folder       | Content                                      |
|--------------|----------------------------------------------|
| `web/`       | the game, in JavaScript                      |
| `resources/` | the levels, the car and the pictures         |
| `src/`       | the original C++ sources                     |
| `doc/`       | notes on car physics, and the screenshot     |

## Branches

* `main`: the web version.
* `old-school-cpp`: the original C++ game, as it was in January 2010.

## License

The code is under the [GNU General Public License 3](license.html). The copy of
planck.js in `web/vendor/` is under the [MIT license](web/vendor/planck-LICENSE.txt).
