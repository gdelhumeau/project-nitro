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

What comes next (checkpoints, an AI, several cars) is specified in
[`ROADMAP.md`](ROADMAP.md).

## Play

```bash
./start_server.sh
```

Then open <http://localhost:8080/web/>. A server is needed: browsers don't load
modules from `file://`. After a change, force the reload (Cmd+Shift+R) if the
browser keeps an old file. The level is `riverside`; `?level=kazu` is the old one (named after Raphaël's nickname) and
`?level=kazu-keph` chooses another level of `resources/levels`.

| Action       | Keys     | Gamepad          |
|--------------|----------|------------------|
| Accelerate   | Up       | Button 1         |
| Reverse      | Down     | Button 0         |
| Turn         | Left, Right | Left stick    |
| Fire a rocket | Space   |                  |
| Gamepad menu | G | a USB gamepad drives as soon as a button is pushed (the browser only shows it then). Menu: click *Change* by an action, then push the button or the stick you want; a row lights up when the controller pushes it (test). Default: stick left/right steers (by degrees), button 1 accelerates, 2 brakes and reverses, 3 fires a rocket, 4 uses the crate weapon. Kept in the browser (`localStorage`); a button taken from another action swaps places with it. `js/Gamepad.js` (rules), `js/PadMenu.js` (menu) |  |
| Use the weapon of a crate | X | drive into a crate (`?`) to take one weapon at random (one at a time); X uses it. Shockwave: throws the cars within 14 m away, and dazes the dogs and cows. Mine: left behind, goes off on the first car (yours too) after 1 s. Mud bomb: lobbed 24 m ahead, a patch of mud for 14 s. Turbo: 2 s, the engine pushes 2.6 times harder. Harpoon: hooks the nearest car ahead (6 to 45 m, in line) and pulls you to it for 1.8 s; with nobody to hook you keep it. Frag rocket: breaks up into three after 0.8 s. The crate is back after 12 s. The AI uses them at their moment (`Driver.item_wanted`), as often as its character likes (`js/Crates.js`, `js/Weapons.js`) |  |
| Physics view | P, F7    |                  |
| Full screen  | F, F11   |                  |
| Rocket | Space | goes straight ahead from the nose, faster than the car (`js/Rockets.js`), 110 m at most; a wall stops it (small explosion), a car which it hits blows up and comes back as with R. One every 5 s for each car (the same for all: it is the rule of the game), and none in the first 5 s of the race. The AI fires at a car in front of it, in line, as often as its character says (`fire`: the Bully and the Hothead the most, the Careful hardly ever) |
| Blow up and come back set back | R | the car explodes, is out for a second, and comes back 10 to 17 m behind, on the way back to the last gate it crossed, facing forward, transparent for a moment. The cars of the AI do it when they have not gone on for 6 s |
| Spectator: ten cars of the AI (yours too), the screen glides from one to another | S (again to leave); 1-9 and 0 choose a car (yellow, then the colours in the order of the grid), L follows the leader, C the next car; a click on a car (or on its label) follows it | the leader changes at once when another car goes ahead; the camera glides to it (`js/Leader.js` has optional waits) |
| Show what the drivers know | N: the grid of navigation (1 m cells: red for walls, water and springs; yellow to orange for the edges, the mud and the oil, which they avoid) and the way each car sees ahead to its next gate | |
| Nine cars driven by an AI start with you | A: they leave the grid, or come back (the race begins again). D: easy, normal, hard | needs checkpoints; see ROADMAP.md. The screen keeps your place, your speed and the framerate (top left, small), and the shortcuts along the bottom |
| The AI drives your car | Shift+A (again to take it back) | from where the car is; the red car is not needed |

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
* Slowly the wheels turn more (up to 1.9 times the lock when still, nothing
  more from 22 m/s: `steering_lock` in `js/Car.js`), so the turning circle is
  smaller at low speed, which the C++ game did not do: measured 5.2 m at 6 m/s,
  8.1 m at 15 m/s, 12 m at 36 m/s (it was 8.3, 9.6 and 12.2 m). The AI asks for
  less steering by the same factor, so that it drives as it was tuned.
* The front wheels are centred on the car, at -1.65 and 1.65. In the C++ game
  they were at -1.7 and 1.6, and the car turned more to the right than to the
  left: with a progressive stick, a small push to the right turned three times
  more than to the left.
* Touch controls, which the C++ game didn't have.
* No physics thread: it advances by steps of 1/80 s in the main loop.
* The boxes of the whole map are built at once, without streaming.
* `clanlib.js`, `KeyboardKey.js` and `Window.js` come from the web version of
  [OpenAlchemist](https://github.com/gdelhumeau/openalchemist).

## Levels and tile sets

The tiles are kept once, in a tile set; a level only holds its map and names
the tile set it uses.

* `resources/tilesets/<name>/tileset.json` and `tiles/TID_000.png`…: the tiles.
* `resources/levels/<name>.json`: the map. The game reads `?level=<name>`.

```json
{
	"version": 2, "tile_width": 50, "tile_height": 50,
	"tiles": [
		{"id": "TID_075", "image": "tiles/TID_075.png", "tags": ["pavement"],
		 "collision_boxes": [{"x": 25, "y": 3, "width": 50, "height": 5, "angle": 0}]}
	]
}
```
```json
{
	"version": 2, "tileset": "default", "cols": 100, "rows": 100,
	"cells": [ [["TID_075", 90], null, ["TID_000", 0]], ... ]
}
```

* A tile is named by its `id` (letters, digits, `-` and `_`, used once): the
  levels say the id, never the place of the tile in the list, so a tile can be
  removed or moved without losing the order of the others. The id of the
  original tiles is the name of their picture; it is never changed. The tags are free words
  (`grass`, `water`…): the game will read some of them to give an effect to a
  tile. The collision boxes belong to the tile, so every level has them.
* `cells`: one array per row of the map, from top to bottom. A cell is
  `[tile id, rotation in degrees]`, or `null` when empty. The rotation is
  0, 90, 180 or 270.
* `checkpoints` (optional): the gates of the course, in order, each on a line:
  `{"a": [x, y], "b": [x, y]}`, whole pixels of the map. A gate is a segment;
  the first one is the start and finish line; the way of the course is to the
  left of the walk from `a` to `b` (y going down). At most 100. They belong to
  the level, not to the tiles. The game follows them (`js/Race.js`): the screen
  says the lap and the next gate, and R makes the car blow up and come back set back, 10 to 17 m behind (`js/Respawn.js`, `js/Effects.js`), still, facing the way of the course (at the middle of the last gate it crossed when it is too near that gate). The first gate is drawn on the
  map as a chequered start line with a flag at each end (`js/StartLine.js`).
  See [`ROADMAP.md`](ROADMAP.md).
* `spawns` (optional): where the cars start, each on a line:
  `{"x": 430, "y": 45, "angle": 0}`: whole pixels of the map, and the way the car
  looks in whole degrees (0 to 359; 0 is the right of the map, 90 the bottom).
  At most 30. At each start the game draws them by chance (`js/Spawns.js`): one
  for the player, one for each car of the AI (as many cars as places, at most ten).
  Put them behind the start line, looking the way of the first gate. Without
  `spawns`, the old grid is used (the player and three cars).
* `dogs` (optional): dogs which cross the road, to and fro, each on a line:
  `{"a": [x, y], "b": [x, y]}`, the two ends of its way in whole pixels of the map.
  A dog trots at 5 m/s, waits 1.5 s at each end, and starts at another moment of its
  way than the others. A car which touches one (middle, nose or tail) is thrown away
  from it as by a spring (`Car.throw_from`), and the dog is dazed for 1.2 s
  (`js/Dogs.js`). A rocket (Space) which hits a dog blows it up: it is gone for 8 s, then starts again from its first end. A dog barks when it sets off across the road and yelps when it is hit (`play_bark`, louder the nearer it is to the car on the screen). At most 30. There is no tool for them in the editor yet: write them in the file.
* `crates` (optional): `{"x": 1525, "y": 1220}`, whole pixels of the map, one per line, at most 60. A crate holds a weapon at random (see the table of the keys).
* `cows` (optional): the same format as `dogs`, for cows: big (a car touches one from 2.1 m), slow
  (1.4 m/s, so about 27 s to cross the road), and they wait 4 s at each end. A car which hits one
  is thrown away like with a dog; a rocket blows it up (8 s). It moos (`play_moo`) when it sets off.

* A tile can have `zones` (optional), like its collision boxes: rectangles of
  its picture, in pixels (`x`, `y`, `width`, `height`, from the top left), with
  a type: `water`, `oil`, `mud` or `spring`. They are what changes how the car behaves,
  whatever the colours say (a shore tile is half water: `TID_193` has its
  left 32 pixels). They turn with the tile, and where they overlap the last
  one wins. A level has no zone of its own. See "Zones" below.
* A collision box is `{x, y, width, height, angle}`: `x`, `y` is its centre in
  the picture (pixels from the top left), `width` and `height` its sides before
  it is turned, and `angle` its turn in degrees, clockwise on the screen, as the
  rotation of a tile. A wall in biais, like a diagonal, is a thin
  box with an angle. The angle turns with the tile on the map. (The C++ game
  ignored the angle; none of the original tiles had one.)
* A tile can also have `collision_polygons`: `{"points": [[x, y], ...]}` in
  pixels of the picture, from 3 to 12 corners, convex (the editor keeps the
  convex hull of the corners clicked). For a wall which is a triangle, like the
  grey side of the diagonal tile `TID_040`, which a rectangle cannot cover. They turn
  with the tile.
* Not read by the game: `collision_lines` (ignored, as in the C++ game). They
  are kept so that nothing is lost.

These files were made once from the tile set `default.ts` and the levels
`kazu.lvl` and `kazu-keph.lvl` of the Java editor (`.lvl`: a zip with an XML,
where each level carried a copy of its tiles), by `tools/migrate_to_tileset.mjs`
(files of version 1, where a tile was its place in the list). A picture has the
same tags and boxes in every level: `kazu`, which had no collision box, got the
walls of its tiles. The migration turns the rotation 260, which the Java editor
wrote when it meant 270, into 270. Then `tools/migrate_to_ids.mjs` gave every
tile its id (version 2). The `.lvl` files are still in `resources/levels/`, but
the JSON files have been edited since, so nothing compares them any more.

### Tiles which are only another tile turned

A cell has a rotation, so a tile which is another one turned by a quarter turn
(or the same picture twice) is useless. `node web/tools/dedupe_tiles.mjs` finds
them by their pixels and says what it would do; `--apply` does it: the cells
which used the copy now use the original with the rotation added, the copy and
its picture go, and what the copy had which the original had not (tags, zones,
collision shapes, turned back) goes to the original. When both have zones or
collision shapes which differ, the copy is kept and the script says so, so
that nothing is lost: 30 of the 217 tiles were removed on the first run, 4 were
kept. It does not look at mirrored tiles.

## Zones

Zones belong to the tiles (in `tileset.json`, so every level has them, like the
collision boxes) and are drawn in the editor. They are not shown in the game:
the pictures of the tiles show the water, the oil and the mud; the zones say
what they do. Each wheel looks at the zone under it. A level which has its own
`zones` was written for an earlier version of the editor: it is refused.

| Zone  | Effect                                                                     | Where it is set |
|-------|----------------------------------------------------------------------------|-----------------|
| water | the middle of the car is in it: *plouf*, rings on the water, and the car goes back where it was about 2 seconds earlier, still. A pause of a second between two falls. | `SafePlaces.js`, `Car.recover` |
| oil   | the car really slides: a wheel on it keeps 99.95 % of its sideways speed, and with every wheel on it the car coasts (almost no damping), the engine and the brakes bite at 30 %, and the turning is not slowed. As in the original game, a car which comes in faster than 10 m/s is set spinning (the way it steers, a full kick at 40 m/s): a 360° and more while it slides; a slow car just slides. No tracks | `OIL_*` in `js/Car.js` |
| spring | a pad: the car which touches it with any wheel is thrown away from its middle at 45 m/s (or 1.2 times its speed) and spins; *boing*. A pause of 0.4 s before it can throw again | `SPRING_*` in `js/Car.js` |
| mud   | a wheel in it is pulled back by 9 N for each m/s of its speed: the car is slow (a third of its top speed) but moves. Each wheel leaves brown tracks, and keeps the mud: it goes on leaving fainter brown tracks, one every half metre, for about 18 m of road | `MUD_DRAG`, `MUD_CARRY_DISTANCE` in `js/Car.js` |

The values were chosen with the tests, not on the track: they are to be tuned by
driving. The sound of the splash is made with the Web Audio API (`js/Sound.js`).
The tags of the tiles play no part here.

The skid tracks are not wiped any more while they can be seen: a track is
forgotten only when it is more than 150 m from the car the screen follows
(`js/TireTrack.js`): the tracks of the cars of the AI are kept as long as the
player can see them, not as long as the car which made them is near.

## Tiles of oil, mud and spring

Tiles 213 to 217 of the tile set `default` (mud, mud with puddles, oil, a stain
of oil on asphalt, a spring pad) are **not** by Raphaël DELHUMEAU: they are drawn by a script
written by Claude in 2026 (`node web/tools/make_surface_tiles.mjs`, which uses
the small PNG codec `web/tools/png.mjs`). The pictures are made of seeded noise,
so running it again gives the same files, and the colours are numbers to change
in the script. The other tiles, water included, are the original graphics,
untouched. The tags `oil`, `mud` and `spring` only sort these tiles in the editor: what
the car does comes from the zones.

## The characters of the AI

Each colour is driven with its own character (`PERSONALITIES` in `js/Driver.js`), on top of the level of D
(easy, normal, hard); the screen shows it after the name. Each character is a few numbers
(top speed, braking in bends, braking distance, wandering, distance from the line, keeping away from cars, gap behind a car, wish to hit, and to drift).

| Car | Character | What it does |
|---|---|---|
| Red | Hothead | quick, wanders, hardly moves away from cars, bumps the ones next to it |
| Blue | Racer | the fastest: brave in bends, brakes late, clean line |
| Green | Careful | slow, brakes early, keeps a long gap and moves away from everybody |
| Purple | Corner king | not so fast on the straight, very fast in the bends |
| Pink | Bully | does not move away and does not slow behind a car: it goes into it |
| Orange | Late braker | fast, brakes very late (and lets the tail slide now and then) |
| Light blue | Drafter | sticks to the car in front, almost on its bumper |
| Black | Drifter | throws the car sideways in every bend, the rear wheels sliding (the `drift` trait, 0 to 1), and steers into the slide: up to 60 degrees of slip, as fast as the others. The Hothead, the Corner king, the Late braker and the Racer do it a little. `Steady` is no longer on the grid, but still a character (no mistakes) |
| Grey | Wanderer | its aim wanders, far from the line: unpredictable |

## The coloured cars

`resources/cars/RedF1.cres`, `BlueF1.cres`, `GreenF1.cres`, `PurpleF1`, `PinkF1`, `OrangeF1`, `LightBlueF1`, `BlackF1` and `GreyF1` (and their folders) are
**not** by Raphaël DELHUMEAU: they are his yellow car painted again by a script written
by Claude in 2026 (`node web/tools/make_coloured_cars.mjs`). The yellow of the body
changes its hue; the shape, the greys and the wheels are those of the original, pixel for pixel,
and so are the blue stripes, except on the blue cars where they are yellow (blue on blue is not seen). The pink and the light blue are paler, the black and the grey have no colour left.
They are the cars of the AI (A in the game). The original yellow car is untouched.

## The level editor



The editor has two vertical panels: the palette on the left chooses the tile, the
panel on the right edits the tile in the hand (tags, zones, collisions).

Press **E** to leave the game and edit the level on the same page; **E** or *Play*
goes back to the game, which then builds
the boxes of the edited level and puts the car back at its start. The level is
tried as it is on the screen, saved or not.

| Do                                  | With                                              |
|-------------------------------------|---------------------------------------------------|
| Pick a tile, or the eraser (✕)      | the palette on the left; the list above it shows the tiles with one tag |
| See the tile of a cell              | I (or *Inspect*), then click the cell: the palette goes to its tile and the panel on the right edits it, with its id; Alt+click does it too without the tool. Nothing is painted while inspecting |
| Fill a rectangle                    | left click and drag: from the cell where you press to the one where you release; a click is one cell; Esc cancels |
| Erase a rectangle                   | Shift + drag, or the eraser in the hand           |
| Take the tile of a cell (pipette)   | Alt + click                                       |
| Turn the tile in the hand           | R (Shift+R the other way)                         |
| Zoom                                | the wheel (a pinch on a trackpad), + and −        |
| Move the map                        | right or middle button and drag, Space and drag, arrows |
| Show the whole map                  | 0, or *Fit*                                       |
| Give or take away a tag of a tile   | right panel, for the tile in the hand: type a tag and Enter, × to remove it |
| Draw the zones of a tile            | right panel, *Zones*, for the tile in the hand: choose water, oil, mud or spring, then drag a rectangle on the big tile; *erase*, or Shift, removes the zone under the mouse |
| Draw the collision boxes of a tile  | right panel, *Collisions*: *wall* (drag from one end to the other, with a thickness: any direction), *rectangle*, *polygon* (click the corners, double-click or click the first one to close) or *erase* (or Shift) |
| Place the starts of the cars        | S, or *Starts*, then drag on the map: the car looks the way you drag (a click alone takes the way of the start line). Click a start to select it, drag it to turn it, Delete removes it. To move one, delete it and place it again. The game draws by chance who starts where |
| Draw the checkpoints (gates)        | K, or *Checkpoints*, then drag on the map: a gate is drawn from one end to the other; drag an end to move it, the middle to move it whole, click one to select it, then Delete removes it, `,` and `.` (or `[` `]`, PageUp, PageDown, or the buttons ◀ ▶) change its place in the course by one, and a digit 1-9 puts it at that place (the numbers of the others follow); Escape unselects. The first gate, in green, is the start line; the arrow shows the way. The gates are shown (faintly) when the tool is off |
| Show the zones on the map           | Z, or *Zones*                                     |
| Undo, redo                          | Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y           |
| Show the collision boxes, the grid  | B, G                                              |
| Save                                | Ctrl/Cmd+S, or *Save*                             |

The yellow arrow is where the car starts. A rectangle of tiles, or of a zone, is one step of the history.
*Save* sends the level to the local server below, which writes
`resources/levels/<name>.json`; with another server (GitHub Pages for instance)
the level is downloaded instead, to be put there by hand. The page asks before
it is closed with unsaved changes. The tags, the zones and the collision boxes belong to the tiles, so
they are written in `tileset.json`, and *Save* writes it too, when one has
changed. A
tag is lower case letters, digits, - and _; some are
suggested, but they only sort the tiles in the palette: the game doesn't read them, the effects come from the zones of the tiles. Undo and redo take tags and
zones back as well as cells. The mouse is the only way to edit for now, not the touch screen.

The logic (view, painting, history) is in `js/editor/EditorModel.js` and has its
tests; `js/editor/Editor.js` is the page around it.

## The local server

`./start_server.sh` runs `server.mjs` (Node, nothing to install). It serves the
repository, and it saves what the editor sends, in two places only:

* `PUT /save/levels/<name>.json`
* `PUT /save/tilesets/<name>/tileset.json`

The body is checked first (sizes, tile numbers, rotations, tags, pictures which
exist) and a wrong one is refused without touching the file. The file is written
beside the old one, then renamed, one tile or one row of the map per line. The
server listens on 127.0.0.1 only; a save must come from a page of the server
itself (Host and Origin) with the header `X-Nitro-Save: 1`, so another web
page open in the same browser can't write here. Nothing is backed up: Git is
the undo button. The port is `PORT=8081 ./start_server.sh`.

## The level `riverside`

`?level=riverside`: a level drawn by a script (`node web/tools/make_riverside.mjs`, which also
has the numbers to change; `test/riverside.test.js` checks that the file is what the script
draws). Roads 10 tiles (50 m) wide on a map of 100 x 80 tiles (the car tops out at 75 m/s), with the outer corner of each bend cut at 45 degrees; a
figure of eight with a crossroads in the middle (stop lines, brick corners); a river with two
bridges (ramps, walls on both sides); two woods; mud on the outer side of a bend and oil
on the way back; arrows (straight ones along the straights, one which turns before each
bend); fences along the roads so that the cars and the AI stay on them; six places on the start grid (five rivals); eight
gates; no dogs, a cow, 28 crates. The AI goes round it (tested, with no fall in the river).

Chaos on `riverside`: springs (the target tiles), oil, mud and ponds on the road, always on one side
or in the middle, never across the whole width. Oil is much slicker now: a car which comes in
over 4 m/s is kicked into a spin (12 rad/s, in full from 25 m/s), and the tires stay slick for
0.9 s after they leave it. A car is sometimes thrown into the water by a spring: the test
accepts a few falls.
