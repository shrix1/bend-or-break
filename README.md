# Bend or Break

A camera game for one or two people, in the browser. The game cuts you out of your room and puts you into a testing hall. Obstacles come at
you, a countdown runs, and whoever is in the way at zero pays for it. Bend, or break.

- **Steel:** two machines hold up gates of black and yellow steel. Duck, lean, squeeze through. Nine levels, each with its own trick; every
  third shape is picked for you by your rival.
- **Cubes:** small steel cubes fly in and stand in your way at zero. Up high: duck. In the middle: lie down on the floor. On the floor: jump at the
  last moment.
- **Sabers:** the machines swing blades of light to the beat of a song. The line in the air shows where the next cut goes.
- **Mix:** one round of each.

Alone you play against a dummy. The camera pictures stay on this computer: nothing is recorded or sent anywhere. The photos at the end are only
kept if you press "Save the photos".

## Play

1. Allow the camera when the browser asks.
2. Choose the mode, one or two players, and the full match or a single round.
3. **Raise both hands** (or press START). Step into your outline and follow the words until it says HAND UP. Raise a hand: the match begins.
4. White on your body means: that part is in the way. **Nothing white, no hit.** The first match starts with a short tryout of exactly that.
5. Come up again after every obstacle: whoever just stays down gets nothing for it, and beside the lane is out.

| | |
|---|---|
| Clear | +10 points |
| Hit | -20 points, and your bent outline goes up on the wall |
| Double | everything counts twice |
| Knock-out | from the last part of a round on, a bar at 0 ends the round |
| Match | easy and medium count one, hard counts two; a draw goes to sudden death |

| With your hands | |
|---|---|
| Start | raise both hands |
| "Pick for your rival" | raise the hand on the side of the shape you want |
| Rematch | both hands up when the photos are on the screen |
| "Any steel shape" | one hand moves the yellow frame, both hands take the shape |

| Keys | |
|---|---|
| A D / S / W | left dummy: to the sides / down / hands up or jump |
| Arrows | the same for the right dummy (with two players) |
| F | full screen |
| M | sound on and off |
| Esc | back to the menu |

The keys move the dummies, so the game can also be tried without a camera.

## Room and light

- **Distance:** about 2.5 m from the camera for one person, about 3 m for two. Head and feet both have to be in the picture.
- **Laptop:** on a table, screen tilted until the game stops asking for it.
- **Floor:** you will crouch, lie down and jump. Clear the space, no socks on a smooth floor, and an arm's length between the two of you.
- **Light:** from the front or from above, not a bright window behind you. More light makes the cut-out cleaner.
- **Others:** nobody else in the picture, if possible.
- **Safari:** switch off Reactions, Portrait and Studio Light in the camera menu of the Mac. Chrome is what the game is tested with.

## Run it on this Mac

Double-click **`play.command`**. It builds the game if something has changed, starts it and opens it in Chrome. No internet, no password.
Close the window to stop it. (Only the very first start on a new Mac needs the internet, and Node.js 22.18 or newer.)

The game must be opened as `http://localhost:...`; the browser then remembers that the camera is allowed.

For working on it:

```bash
npm install
npm run dev          # builds and serves on a free port, prints the address
```

Add `?nocam` to the address for dummies only, `?nocam&screen=play&mode=cubes&round=2` to land in the middle of something.

## Test it

```bash
npm run typecheck
npm test             # rules, shapes, camera sums, and the password door of the online version
```

`tools/look.mjs` takes pictures of the running game without opening a window; how is written in `docs/MODES.md`.

## Put it online

It lives at https://bend.shrix1.com, on the Cloudflare account shrix1, behind one password. Any user name will do.

```bash
npx wrangler login   # once per Mac
tools/deploy.sh      # checks the account, tests, builds, deploys, and tries the door
```

**The password** is a secret on Cloudflare and stands in no file. Set it or change it with this line; it asks for the password and works at once:

```bash
npx wrangler secret put PASSWORD -c server/wrangler.jsonc
```

Before it is set for the first time the page is closed for everybody. A new password also throws out everyone who was let in with the old one.
Otherwise a browser stays let in for 30 days. Wrong tries are slowed down (about 20 per address, then a wait of up to 10 minutes), but not stopped for good: a longer password is a safer one.

To let the deploy script also check that the new version is really there, give it the password for this one run (it is not shown or saved):

```bash
read -rs BOB_PASSWORD && export BOB_PASSWORD && tools/deploy.sh; unset BOB_PASSWORD
```

## Where things are

| Folder | What |
|---|---|
| `src/game.ts` | the hall, the clock, points, photos, results: everything the modes share |
| `src/modes/` | steel, cubes, sabers |
| `src/camera/` | finds the people in the camera picture and cuts them out |
| `src/hud.ts`, `src/sound.ts` | what you read and what you hear |
| `server/` | the password door online (Cloudflare Worker) and the security headers |
| `tools/` | build, local server, pictures, deploy |
| `tests/` | what `npm test` runs |
| `docs/` | `MODES.md`: how to write a mode. `NOTES.md`: what was measured and why things are as they are. `plan.html`: the plan |
