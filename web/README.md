# Project Nitro, web version

> [!IMPORTANT]
> **This web version was ported by an LLM** (large language model): it wrote the
> JavaScript code, its tests and its documentation (December 2026), at the
> request of Guillaume Delhumeau.
>
> The original game is human work: the C++ code and the design by Guillaume
> DELHUMEAU, the graphics by Raphaël DELHUMEAU. The `Author` line at the top of
> the JavaScript files names the author of the original game, not who typed the
> port.

A port of the C++ / ClanLib 2.1 / Box2D game to plain JavaScript, without build
step. It reads the levels and the car of the original game in `../resources`.
The C++ sources are on the `old-school-cpp` branch.

## Play

```bash
./start_server.sh
```

Then open <http://localhost:8080/web/>. A server is needed: browsers don't load
modules from `file://`. After a change, force the reload (Cmd+Shift+R) if the
browser keeps an old file. `?level=kazu` chooses another level of
`resources/levels`.

| Action       | Keys     | Gamepad          |
|--------------|----------|------------------|
| Accelerate   | Up       | Button 1         |
| Reverse      | Down     | Button 0         |
| Turn         | Left, Right | Left stick    |
| Physics view | P, F7    |                  |
| Full screen  | F, F11   |                  |

On a touch screen, there are two sticks, as on the transmitter of a radio
controlled car. The left thumb steers: the further from the centre, the more the
front wheels turn. The right thumb pushes up to accelerate and pulls down to
brake and reverse, as strongly as the stick is pushed. Both come back to the
centre when released. The map is drawn smaller, to see farther.

The two numbers in red are the framerate and the speed of the car.

## Publish on GitHub Pages

In the repository settings on GitHub: *Pages*, *Deploy from a branch*, choose
`main` and the root folder. The whole branch is served, because the game reads
`../resources`; `index.html` at the root leads to `web/`, and `.nojekyll` asks
GitHub to serve the files as they are.

## Tests

```bash
node --test
```

They cover the reading of the levels, the position of the collision boxes, the
car, the sticks and the scrolling. The display has to be checked by looking at it.

## Where it differs from the C++ game

* The physics is [planck.js](https://github.com/piqnt/planck.js) 1.5.1 (MIT,
  copied in `vendor/`), a JavaScript rewrite of a later Box2D than the one of
  the game. The feel may not be exactly the same.
* The front wheels turn up to 22 degrees instead of 20: with the original value
  the car didn't turn enough. At full lock and full throttle, the radius of the
  turn goes from about 155 to 130 pixels. 25 degrees was tried too. The other
  constants are those of the C++ game. The value is `WHEEL_MAX_ROTATION` in `js/Car.js`.
* The front wheels are centred on the car, at -1.65 and 1.65. In the C++ game
  they were at -1.7 and 1.6, and the car turned more to the right than to the
  left: with a progressive stick, a small push to the right turned three times
  more than to the left.
* Touch controls, which the C++ game didn't have.
* No physics thread: it advances by steps of 1/80 s in the main loop.
* The boxes of the whole map are built at once, without streaming.
* `clanlib.js`, `KeyboardKey.js` and `Window.js` come from the web version of
  [OpenAlchemist](https://github.com/gdelhumeau/openalchemist).

## Levels

Only the levels which carry their own tiles are read (`.lvl` files written up to
version 0.3 of the editor), not those which use a separate tile set (`.ts`).
`collision-line` is ignored, as in the C++ game.
