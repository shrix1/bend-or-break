# Writing a mode

A mode brings obstacles and their timing. The game (`src/game.ts`) does everything else: who plays, the clock, verdicts, points, photos, the wall of steel, rounds, knock-outs, results.
`src/modes/steel.ts` is the finished example. Interfaces: `src/types.ts`.

## The world
- Metres. x to the right of the picture, y up from the floor, z towards the camera. Players stand in the plane z = 0. The scene's camera is at z = 5.75, y = 1.3, 32 to 35 degrees high; it sees about 5.4 m x 3.2 m at z = 0. The hall reaches back to z = -14.5.
- Two sides in `g.sides`: left (i 0, s -1, red 0xe23a22) and right (i 1, s 1, blue 0x1f5fe0). `p.x` is the middle of the lane (-1.4 / 1.4), `p.tall` metres per body height (1.8 / 1.72).
- Obstacles are written in BODY HEIGHTS relative to the lane: x -0.6 .. 0.6, y 0 (floor) .. 1.3. World = `p.x + bx * p.tall`, `by * p.tall`. One and the same task for tall and short people.
- What must not be touched is a `Zone`: `{ bars: Bar[], jump?: true }`. A `Bar` is a round stick `{x1,y1,x2,y2,w}`; a stick of length 0 is a disc of diameter w. At most 24 bars per lane.
- Write shapes for the RIGHT lane (way out to the right, away from the other player) and use `flip(bars)` for the left lane. Never send players towards each other.

## Life of a mode
`init()` once (build all meshes and hide them; no meshes or materials may be created later, new materials stutter). Hidden meshes are not compiled behind the loading screen: leave them visible for the first drawn pictures and hide them then, as Sabers does with `onAfterRender` on its last mesh. `enter()` when it takes over, `leave()` when it hands the hall back: nothing of the mode may stay visible, and `g.show(p, null)`, `p.rig = 'gate'`, `p.gate.root.visible = true` must be restored.
`round(r)` plays round 0 easy, 1 medium, 2 hard and returns; return the `Outcome` at once when `ko` is true. `sudden()` is one single hard strike.
Every `await g.wait(s)` throws `Left` when the player leaves the screen. Let it pass; clean up in `finally`.

## What the game offers (g)
- Time: `wait(s)`, `tween(s, f, ease?)`, `frame(f)` (every picture, returns a stop function), `aside(async () => ...)`, `clock`.
- `show(p, zone)` every frame for what the lane has to dodge now; `g.outline = 1` draws thin yellow outlines in the air, `g.warn = 1` paints the part of the body that is inside solid white. This is the promise of the game: nothing white, no hit. Both follow the zone given to `show`.
- `dodge(p, zone, seconds)` lets a dummy react; call it once per obstacle and side; does nothing for people. `relax()` puts dummies back into a stance.
- `strike({ zones, worth, freeze, last, then })` exactly at zero: judges both, gives points, calls, sounds, photos and plates. `worth` 1 = +10/-20, 2 = double, 0.5 = +5/-10. `freeze` seconds of standing picture (0.36; 0 for a mode that keeps running). `last: true` allows a knock-out; use it only in the last third of a round. People are judged from camera pictures, so the promise resolves 0.15 to 0.35 s after zero. Two strikes need at least 0.6 s between them. After the calls have been read (about 1 s): `g.quiet()`.
- A zone with `jump: true` may contain only things on the floor (top at 0.16 or lower). The body then has to be in the air at zero; the moment is judged generously.
- Hall: `g.mood` 0..2 (day shift, furnace, blackout), `g.dark` 0..1, `g.shake`, `g.push`, `g.slow`; rounds set `g.mood = r` themselves.
- Display (`g.hud`): `level(n, word)`, `tick(n | '')` the big countdown figure, `banner(big, small, 'level')`, `double(on)`, `say(text)` as html for `extra()`. `g.levelTitle(n, r, name, short)` shows a title for 2 s and speaks it.
- Machines: `p.arm.hold(point, turn?)` moves the big arm (reach about 4.8 m from its shoulder at (p.s * 3.3, 1.24, -3.1)); `p.arm.hand` is the group at its end, hang tools there. Set `p.rig = 'free'` first and `p.gate.root.visible = false`, else the game holds the gate with it.
- Sound: `g.sound.play(name, k, pan)`, `g.sound.music(song)` returns `{ t0, bpm }` on the clock `g.sound.time()`, `g.sound.say(text)`.
  Effects: shape, count (k 0..2), wind, strike, clear, hit, plate, pick, title, ko, win, dark; new: `cube` (one cube clicks into place), `rush` (a wave of cubes flies in), `shatter`, `ignite` (blade on), `swing` (blade through the air), `zap` (blade touches somebody), `charge` (something is about to come from the floor).
  Clock: `time()` is `performance.now() / 1000` minus the time in the background, the same with sound on or off. Beat n of a song is heard at `t0 + n * 60 / bpm`. Loudest moments: wind 0.30 s (over at 0.385), rush 0.9 s, swing 0.15 s, shape locks at 0.44 s, charge rises for 1 s and stops short. `cube` k 0..10 climbs a scale, `swing` k 0..2 is higher and faster, `pick` k 1 = confirmed.
  Songs: `cubes`, `sabers-1` 104 bpm, `sabers-2` 120 bpm, `sabers-3` 136 bpm, `null` = silence. They loop.
- `ways(bars)` in `src/ways.ts` lists the poses that get a body through, easiest first; `catchesStanding(bars)` must be true for every obstacle.

## Rules of design
- Readable from 3 metres on a 14-inch laptop: big shapes, strong contrast, words at least 11.6 u high (see `hud.css`), at most about 20 letters.
- From one second before zero the obstacle must not change its final place any more (exception: a level whose trick is announced in its title).
- Every obstacle: standing is hit, at least one way out with a gap of 0.02 or more, checked by a test. Use the same way out at most twice in a row. At least 3 s between two deep crouches or floor drops, 2 s after `flat` before anything else strikes.
- Never two players towards each other, never a jump combined with something above.
- Nothing flashes more than three times a second.
- Look: industrial testing hall, real materials, black and yellow, red player, blue player. No purple neon.
- Speed: the whole picture has 8 ms at 1512x900 on an M2 Pro now; a mode may add at most 2 ms. Use InstancedMesh for many equal things.
- TypeScript is strict; shader code goes through `T` from `src/gfx.ts`. The code style is compact, comments say why. No new dependencies, nothing is loaded from the internet.

## Seeing it
```bash
S=<your own scratch folder>
node tools/build.mjs --serve --out $S/out --url $S/url &     # note the PID, stop it by PID when you are done
SHOTS=$S/shots node tools/look.mjs "$(cat $S/url)" name "nocam&screen=play&mode=cubes&round=0" 3 5 7
npx tsc --noEmit ; node --test tests/*.test.ts
```
Query: `nocam` dummies only, `mode`, `round` 0..2, `solo`, `screen=play|start|result`, `dpr`. In the page `window.g` is the game. Rebuild by starting the build again.
