# Roadmap: checkpoints, AI, several cars

Specs for what comes next, written before the code (December 2026). They say
what is decided and why; when a decision changes, change it here in the same
commit as the code.

Order of work, each step tested and committed on its own:

1. Checkpoints in the editor and in the level file
2. Race tracking (laps, progress, putting a car back on the road)
3. An AI driver
4. Several cars at once (player against AI)
5. Human players on the same screen, then online (later)

The goal is a game in the spirit of Micro Machines (and of the original Nitro):
top-down, one screen, cars which hit each other.

## 1. Checkpoints (done)

The direction convention is fixed: the course goes to the left of the walk from
`a` to `b`, y going down (`checkpoint_direction` in `js/Checkpoints.js`, with its
test). Gates are whole pixels inside the map, on a grid of 5 in the editor.

**Decisions**
- A checkpoint is a **gate**: a segment between two points of the map, numbered.
  Gate 1 is the start and finish line. A segment follows the width of a road
  better than a circle does.
- A gate is crossed only **in the right direction** (the way of the course), so
  a U-turn or a shortcut counts for nothing.
- Checkpoints belong to the **level**, not to the tiles: they are a route, not
  a décor. (Zones and collisions belong to tiles; this is the other way.)
- The drawn route is the game designer's: nobody draws the gates for them, the
  AI and the rules read them.

**File** (level, version 2, optional field; old levels have none and play as
before):

```json
"checkpoints": [ { "a": [x, y], "b": [x, y] }, ... ]
```

Pixels of the map, in the order of the course. `a` to `b` is the segment; the
direction of the course is to the left of `a` to `b` (to be fixed in the code
and in a test, with the same convention as the editor draws the arrow).
The server refuses: not an array, more than 100 gates, a point which is not two
finite numbers, a gate shorter than 1 pixel.

**Editor**
- A tool *Checkpoints* (key `K` shows them): drag to draw a gate, drag its ends
  to move it, a click selects it, Delete removes it, a way to change the order
  (the numbers follow). Each gate is drawn with its number and an arrow in the
  direction of the course.
- Part of the history (undo/redo), like cells, tags, zones and boxes.
- Nothing is painted on the map by this tool, and a level without gates is fine.

**Tests**: the file is validated (good and bad ones); the level keeps the gates
through a save and a load; the editor can add, move, remove and reorder them and
undo each.

## 2. Race tracking (done)

Done in `js/Race.js` and `GameEngine`. What was decided while writing it:
the car starts before or on the start line, and the first gate it has to
cross is gate 2 (crossing gate 1 first counts for nothing); the car is put back
**facing the way of the last gate**, not towards the next one, which can be round a
corner and point through a wall; R does it by hand for now. A move of the car by
the game (a fall in the water, R) is not a walk through the gates.

For each car: the lap, the next gate, and a **progress** = (lap, gate, distance
to the next gate). Comparing progress gives who leads.

- A gate counts when the car crosses its segment the right way **and** it is the
  next one (no skipping). Crossing gate 1 after the last one makes a lap.
- **A car which leaves the screen is put back on the road, not eliminated**
  (as in Nitro): it goes back to the last gate it crossed, turned towards the
  next one, still. The car of the player after a fall in the water goes back
  where it was 2 seconds earlier (`SafePlaces`); that stays as it is for the
  water. Which of the two applies to a car off the screen is to be decided when
  there are several cars.
- A small display: lap and gate (to be seen at once whether it works).

**Tests**: crossing in the right way, in the wrong way, out of order, laps,
ranking of two cars, the car put back at the gate and turned towards the next.

## 3. An AI driver (done)

Done in `js/Navigation.js` (the way) and `js/Driver.js` (the controls). What was
decided while writing it:
- **The way is found with Dijkstra, from the gate, over a grid of 1 m**: it is A*
  without the guess of the distance, and run backwards from the gate, so that one
  pass gives the way from *any* point of the map (the car is not always where it
  is expected to be). It takes about 0.1 s for a gate on `kazu` (450 x 450 m).
- The grid is made from the walls of the physics world (every fixture is
  sampled), the water and the springs (solid), the edge of the map. Nearer than
  2.6 m to a wall the car can't be; up to 8 m the edge costs more than the middle of the
  road; mud costs 3 times and oil 5 times what a road does. The field aims 4 m
  beyond the gate, so that it is crossed the right way.
- The car **turns with a radius of about 10 m whatever its speed** (the steering is
  at its end; measured: 8.7 m at 8 m/s, 12.6 m at 45 m/s), accelerates in
  0.9 s up to 40 m/s and brakes at about 70 m/s²: the driver slows for a bend because
  it can't take it, not because the tires would let go.
- The driver steers towards a point of the way 7 m plus a third of its speed
  ahead, brakes so as to be at the speed that every bend of the 45 m ahead allows,
  and backs up when it has not moved for 1.2 s. Its mistakes (a wandering aim) come
  from a random function which can be given, to make it the same every time.
- Three levels (`SKILLS`): easy, normal, hard (top speed 22, 29, 37 m/s; the car itself tops out at 40 m/s, 144 km/h, as the original looks on screen: it was 82 m/s before).
- Not done: it does not know about the other cars (step 4), nor does it go round
  the oil or the mud other than through their cost.
- A gate which can only be crossed into a dead end (as gate 3 of `kazu`, which sends
  the car into a mud corridor closed by a wall) makes the AI lose time: it goes in,
  then must back up and come out. That is the course, not the driver.

**Decisions**
- The AI drives with **the same controls as the player** (throttle, brake, left,
  right), so it follows the same physics: no cheating by force or by position.
- It aims at the **middle of the next gate**; the width of the gate is its
  margin. It is as good as the gates are close: on a winding road the designer
  puts more of them.
- It slows down before a tight turn, avoids the water, goes round the mud and
  does not drive into the oil when it can help it; it backs up when it has not
  moved for a moment (stuck against a wall).
- Its level is a few numbers: the speed it aims at, how far ahead it looks, how
  much it steers wrongly.

**Tests**: on a small level with gates, the AI goes through all of them and does
a lap in a reasonable time; it does not fall in the water on a level where a
road goes round it; it gets out when it is stuck; two levels of difficulty give
two different times.

## 4. Several cars (begun)

Done: nine cars driven by the AI (red, blue, green, purple, pink, orange, light blue, black, grey: `RedF1.cres`…) start with the player.
The level says where in `spawns` (editor tool S): each start is drawn by chance and gives the way the car looks;
without `spawns` the old grid is used (player + 3). A takes them off the grid or brings them back; the first gate is drawn as a chequered start line with flags; both are in the same
physics world and hit each other; each has its own race, its own tracks, and falls
in the water by itself; the screen says the place of the player among the cars (by `Race.progress`) and the lap and gate of each. The AI cars look at each other (`Driver.set_others`): they steer round a car in front, follow a slower one at a gap, and back up for a different time each when stuck against each other, so that two of them do not block each other for ever. They still touch, in the corners. Each colour has its own character (Driver.js PERSONALITIES: hothead, racer, careful, corner king, bully, steady, drafter, late braker, wanderer). Ideas not done: revenge after a hit, catching up when far behind (and slowing when far ahead), a start reaction, bad luck on mud or oil. Each AI car keeps its own lane (a fixed offset from the line, so that they do not all aim at the same point), and one which has not gone on for 6 s is put back on the road, as the player can with R. A 3-2-1-GO! countdown holds every car on the grid at each start. S is the spectator mode: four AI cars, a camera which glides (`WorldDisplay.set_smooth`) to the car chosen or to the leader. The
camera still follows the player. `Car.init_physics` takes a start (position and
angle), `PhysicsEngine` has `add_car` and `remove_car`, `Car.set_active` takes a car out of the
world. Not done: the camera for a group, the rules of a race (laps to win, what
a car which is far behind does), a second human player.

- `Car` and `GameEngine` now suppose one car: tracks, zones, sounds, camera,
  reset. Each car gets its own instance, its own controls (a player's keys, or
  the AI) and its own tracks.
- The camera follows the group (the leader first); the cars hit each other in
  the same physics world.
- Rules: a race of N laps, the first at the finish line wins. A car off the
  screen is put back on the road (see 2).

## 5. Human players

- **Same screen**: keys by player (arrows, WASD), gamepads.
- **Online**: the host runs the physics (cars hit each other, so there is only
  one simulation which counts); the others send their controls and receive the
  state about 20 to 30 times a second, smoothed when drawn. The transport is
  WebRTC peer to peer (no game server, works on GitHub Pages), or a WebSocket
  through `server.mjs`.
- **Not** the same simulation on every browser with only the keys exchanged: the
  floating point maths can differ from a browser to another.
- The guests feel the delay on their own car: acceptable for friends, to be
  seen in practice.
