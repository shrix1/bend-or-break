# Bend or Break: notes for whoever works on it

State on 2026-12-26: built after the approved plan (`docs/plan.html`), with three modes (Steel, Cubes, Sabers) and Mix. Online at https://bend.shrix1.com behind one password.

## Finding people in the picture
- MediaPipe tasks-vision 1.5.0, PoseLandmarker "full", `numPoses: 1`, masks on. **One module worker per player, on the processor (CPU delegate)**, each looking at its own half of the picture (7 % overlap). Measured on the M2 Pro beside the full 3D hall at a system load of 60: 18 results a second, 40 ms of work, 48 ms from camera to game, 3D at 60 a second. On the graphics card: 14 a second and up to half a minute until the first result while the hall is being built. `?track=gpu` switches over, for trying.
- One tracker with `numPoses: 2` drops people who stand close together.
- Send the raw `VideoFrame` to the worker and crop there. Resized `ImageBitmap`s were about ten times slower.
- In a module worker the library loses its loader after the first use ("ModuleFactory not set"): the worker sets `self.ModuleFactory` itself.
- The library tries to send usage statistics to odml.pa.googleapis.com. The header `connect-src 'self'` stops that, online and on this Mac. Cloudflare's own analytics script is kept out by `no-transform` and the same policy.
- Things on the wall behind a head stick to the mask: a spot counts only near the skeleton (`nearBody` in the worker).
- Order at the start: `prepare()` asks for the camera and fetches the big files first thing; the hall is built; only then `begin()` unpacks the trackers. Unpacking beside the building took up to half a minute on a busy Mac.
- Each tracker sees a little of the other half and follows only one person. When it has caught the neighbour, the neighbour is painted over for 14 pictures (`cover`), else the second player is never found.
- Measured on the calm M2 Pro at 1512x860, sharpness 1.5, hard rounds with two filmed people: 60 pictures a second in all modes, tracking 23 to 27 a second, 42 to 46 ms behind.

## The very first start in a browser
- The graphics driver keeps finished shader programs per browser. Your own tests always find them there; a new visitor has none and waits for about 330 of them. To measure that case, multiply every number in the shader code by a hair (wrap `GPUDevice.prototype.createShaderModule`): then nothing is found in any cache. The floor paint may turn black in such a run, that is only the test.
- It took 15 to 19 s, 12 of them for the mirror in the floor: it draws the hall with programs of its own, and the browser made them one after the other. `Gfx.build` now makes them side by side before the main picture, and `Gfx.first` does the same for the effects. Now 6 to 9 s on a busy Mac, with the tape on the loading screen showing how far it is; later starts take about 2 s.
- New materials cost everybody that time once. Share materials where possible.

## The referee for people (`src/camera/measure.ts`, `person.ts`)
- Everything is in body heights. The measure (height, middle, floor) follows whoever stands upright between obstacles and holds still during a count.
- A verdict waits for the camera pictures around zero (-45 to +90 ms, for a jump -90 to +210 ms) and takes the best one: doubt goes to the player. A picture is taken as 28 ms old when the browser hands it over.
- Jump: 0.055 body heights above the player's own standing height (hips, shoulders, feet). With both feet seen on the floor, stretching does not count.
- **Lying down:** most cameras do not see the floor. Whoever was on the way down in the own lane when the tracker lost them counts as lying there, for up to 12 s (`wentDown`), and is shown lying on the floor.
- Legs below the picture: a steel barrier covers what the camera does not see.
- Standing hips are seen at 0.48 to 0.535 of the height, depending on person and camera: never use a fixed number, use `Fit.rest`.
- A mode must empty the lanes after a verdict (`g.show(p, null)`): people are measured only while nothing is in their lane.
- At zero the person on the screen stands still too, and then shows the very picture the verdict comes from.
- Staying down from one obstacle to the next pays nothing (`stands`: shoulders at four fifths), beside the lane is OUT (`outside`). Before that, one low pose got through nearly everything.
- Hand up = fingers above the nose with an upright forearm. "Wrist above the head" is what people think they do, and mostly do not.

## Rules that live in code
- `src/course.ts` steel shapes, `src/modes/cubes/patterns.ts` cubes, `src/modes/sabers/moves.ts` slashes, `src/rules.ts` numbers, `src/judge.ts` and `src/ways.ts` referee and solver. Tests prove that standing still always fails, every way out has room, nothing sends two players together, and no single pose is good for much. `node tools/check.ts` prints the steel shapes with the room each one leaves.
- The bar is full at 200, the number goes on.
- Mix with one difficulty plays all three modes at that difficulty. Lamps count rounds, not difficulties; the third round counts two.
- `src/pace.ts` decides how sharp the picture may be.
- Everything that has to be read in the game: letters at least 8 % of the picture height (font-size 11.6 u in `hud.css`).

## Trying it without people
- `node tools/match.mjs <url> <steel|cubes|sabers|mix> [matches] [solo]` plays whole matches with dummies in seconds, tries sudden death and leaving at bad moments, and looks for things left behind.
- `node tools/look.mjs`, `tools/cam.mjs`, `tools/camtest.mjs`: pictures of the game, the game with a film as its camera, and a scripted film that steps in, raises its hands and is judged. How to call them stands on top of each file.
- Still to be tried by real people in a real room: how fair the hard rounds feel, the jump right after lying down in "Two waves", the tunes and the voice on the laptop speakers.

## Sound
- Chrome lets a page make sound without a click while the camera is on: `sound.wake()` runs when the camera is ready, and at every click and key. "CLICK ONCE FOR SOUND" shows only while the sound card is really held back.
- The announcer uses only voices that live on the computer. Tests need `--mute-audio` and `--disable-speech-api`, or the Mac talks.

## Online
- Worker + static files, account shrix1, `tools/deploy.sh`. The password is the Worker secret `PASSWORD` and stands in no file.
- shrix1.com has a wildcard that sends every unused name to Vercel: a free address answers 404 with `x-vercel-error: DEPLOYMENT_NOT_FOUND`. That looks taken and is not.
- The first visit loads about 15 MB (tracker and model); after that the browser keeps them (`track-<version>-<mark>/`).
