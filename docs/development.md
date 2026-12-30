# Development

[Front page](../README.md) · [Manual](manual.md) · [Mountains](mountains.md) · [Graphics](graphics.md) · [Sound](sound.md) · **Development** · [Credits](credits.md) · [Your own server](../server/README.md)

Tests, films, reference pictures and how the rider was made. Run the commands in the top folder of the repository.

- [Tests](#tests)
- [Recording a run](#recording-a-run)
- [Matching real riders](#matching-real-riders)
- [Rebuilding the rider](#rebuilding-the-rider)

## Tests

- `node test/sound.mjs`: measures the sound: loudness, brightness, decay, delay and pitch at a distance, level and delay between the ears, echoes by distance, the side a forest is on, the notes of rails by length, peaks, clicks and processor time
- `npm test`: physics, features and full runs on every mountain, how each kind of snow holds, brakes and glides, that nothing in the air changes your spin, how hard you can land, the follow camera and the replay cameras, stick curves and timing, what the vibration tells you with closed eyes, trick names and scores, the advice after a try, how the rider's body moves and crashes, that the hand is on the board in every grab, that rails neither pull nor spin you, that the whole mountain round a field fits it and is the same from wherever you unpack it, that marks in the snow stay where they were made, that the wind speeds up over ridges, shelters behind them and in woods, travels in gusts and lifts snow off crests and laden trees, that loose cloth flutters, floats and drops without going through the body, and sound
- `node test/wire.mjs` and `node test/server.mjs` (part of `npm test`): what riders send each other, over good and bad lines, and the server with sixteen made-up riders and everything a stranger might try. `node test/together.mjs` (part of `npm run test:play`): three real pages in one room. The server's one library has to be there: `npm ci --prefix server`
- `npm run test:assets` loads every file under `assets/` through the multiplayer server, decodes the images, fonts and JSON, and renders every mountain, park light setting and editor template. Set `CAPTURE=1` to save each view in `shots/`.
- `npm run test:play`: plays the game in headless Chrome with a simulated controller, keyboard and mouse. `test/off.mjs` and `test/pad.mjs` cover walking, shovelling, the map and the snowmobile, `test/settings.mjs` the control settings, the panel after a try and the replay
- `npm run test:courses`: rides every contest jump at natural speed, then every backcountry run and halfpipe
- `npm run test:line`: rides every jump at the speed riders naturally reach

`node tools/playtest.mjs` rides every place with an imperfect rider that reacts late and misjudges, then counts falls per minute and what caused them. `WHY=1` prints the advice after each fall `CAM=1` checks that the camera keeps the rider and the landing in view, and `BODY=1` reports moments where a hand, knee or the head moves faster than a person could. `node tools/attempts.mjs` counts how often each trick is landed at a given skill. `node tools/steady.mjs` repeats each throw with the timing errors a person makes and counts how often the same trick comes out. `node tools/fuzz.mjs` mashes every control at random and looks for states that should never happen, `node test/sides.mjs` rides at every feature from every side, `node tools/monkey.mjs` presses every button at random through menus, map, shovel and snowmobile, and `node tools/hitch.mjs` measures the longest frames in real time from a cold start.

## Recording a run

`node tools/plan.mjs` searches for a clean Livigno slopestyle run and saves its stick inputs. `node tools/video.mjs <path to ffmpeg> out.mp4` plays them back in the game and writes a 1080p, 60 fps video with sound.

## Matching real riders

`node tools/angles.mjs` prints the rider's joint angles in plain riding, to compare with angles measured from footage. `node tools/feet.mjs out.png slash` takes close pictures of the boots and bindings during a move. `node tools/grabs.mjs out.png` puts every grab on one sheet, seen from the toe side and the heel side. `node tools/rail.mjs shots/s slide` takes close pictures of a rail ride (`5050`, `slide`, `pop90`, `onto`). `node tools/close.mjs <ffmpeg> out.jpg nose` lays one move out frame by frame (`ollie`, `nollie`, `nose`, `tail`, `butterL`, `nosepress`, `tailslide`, `side`, `end`, and off a jump `indy`, `method`, `backflip`, `frontflip`, `cork9`, `spin5` and more), to hold against reference video.
 `node tools/reel.mjs <ffmpeg> out.mp4` films the same moves with sound, captions and the sticks. `node tools/wear.mjs <ffmpeg> out.jpg 0,4` takes pictures of the outfits. `node tools/feel.mjs` prints turning, landing and ollie numbers. `node tools/figures.mjs` puts the riding next to real figures (glide, turns, braking, pops, spins, wind, landings, halfpipe) on every kind of snow; the sources are at the end of the file. `node tools/hands.mjs out.svg tip` draws what the motors in the pad do next to what the rider does (`steel`, `box`, `kink`, `log`, `tip`, `snow`, `jump`). `node tools/perf.mjs` times frames for each place, weather and quality.

`node tools/looks.mjs shots/a all` takes the same pictures of the snow each time (carving, skidding, a jump, a halfpipe, powder, falls, and close-ups), to judge a change to the graphics. `node tools/snow.mjs out.png all` shows every kind of snow alone from 1, 5, 20 and 100 m. `node tools/ride.mjs <ffmpeg> out.mp4` films plain riding through the follow camera.

### Comparing mountain scenes

Use the same camera, time of day and weather for each comparison. These photographs guided the shapes and lighting in the game.

- At Whistler, look across the valley from the chairlift, then ride down past the trees. Look for an uneven cloud top between the ridges like the [view from Verbier](https://a.storyblok.com/f/298856/1920x1080/ed0faef8c9/snowy-mountain-bluebird.jpg) and the way distant trees lose contrast in [Gary Lawrence’s Whistler photograph](https://www.espaces.ca/var/upload/redactor/1646856766Ski%20Whistler%20nuage%20c%20Gary%20Lawrence.jpg).
- Run `node tools/snow.mjs shots/surface.png wild,powder,storm high 1,5,20 512 330`. Compare the curved lips and sheltered troughs to [wind-shaped snow](https://avalanchetrail.bz.it/src/aufstieg/gefahren/ganglen.jpg). At 5 and 20 m, check the sunlit crest of the powder field for a regular grid of dark dots from contact shadows.
- At Mammoth, check the hut entrance from downhill and look for gaps under the steps. Compare the [Brian Head patrol hut](https://www.dcski.com/articles/1749) and the [padding on a lift tower at Orcières](https://shop.tyyny.fr/matelas-de-protection/57-matelas-pour-pylone-en-u.html).

## Adding a mountain

`python tools/dem/find.py` helps to look for one. A place starts as `tools/dem/places/<id>.json`: the middle and the direction of the first field, which surveys to read (the list is in `tools/dem/dem.py`), and under `land` the box of the whole mountain in whole squares of 1024 m. Then, one after the other:

1. `python tools/dem/bake.py <id>`: the first field, 1 x 2 km at 1 m, with the snow of the winter on it, and the country round it.
2. `python tools/dem/ring.py <id>`: the ground from there to the horizon.
3. `python tools/dem/land.py <id>`: the whole mountain in squares, with its woods, lifts, runs, roads and houses. It takes 5 to 15 minutes and up to 4 GB of memory. `src/land.js` unpacks it around the rider.
4. `node tools/dem/lines.mjs <id> out.png x,z ...` rides a drop of water down from each spot and draws the slopes, to find the lines. They go into `src/places/<id>.js`.
5. `node test/land.mjs <id>`, `node test/runs.mjs <id>` and, with a park, `node test/venues.mjs <id>`. `node tools/facts.mjs <id>` measures the lines for the menu, `node tools/cards.mjs <id>` takes its picture.

## Rebuilding the rider

The game loads `assets/rider/rider.png`, a data file stored as a picture: bones, body, boots, and the clothes draped in several sizes and poses. The scripts in `tools/human` make it in Blender 5.3: `body.py` reduces the body model to the bones the game moves, `cut.py` holds the cutting patterns, `gear.py` makes boots and bindings, `drape.sh` runs `drape.py` for every size and pose (with a GPU Vertex Block Descent alternative in `drape_warp.py`), `parts.py` makes helmet, goggles, gloves and pack, `pack.py` writes one file and `topng.py` turns it into the picture. `look.py` renders a check. You only need them to change the cut of the clothes. How cloth moves in the game is in `src/render/cloth.js`, how it looks in `src/render/clothes.js`, stuck snow in `src/render/stuck.js`, the board and bindings in `src/render/boardMesh.js`. Offline NVIDIA Warp/Newton physics calibrations (powder MPM, terrain wind FEM, weak-layer slab MPM + `wp.Tape`, 3D board elasticity FEM, and CUDA DEM kernels) are documented in [Powder & offline physics](powder.md).
