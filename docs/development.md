# Development

[Front page](../README.md) · [Manual](manual.md) · [Mountains](mountains.md) · [Graphics](graphics.md) · [Sound](sound.md) · **Development** · [Credits](credits.md) · [Your own server](../server/README.md)

Tests, films, reference pictures and how the rider was made. Run the commands in the top folder of the repository.

- [Tests](#tests)
- [Recording a run](#recording-a-run)
- [Matching real riders](#matching-real-riders)
- [Rebuilding the rider](#rebuilding-the-rider)
- [Scanned surfaces](#scanned-surfaces)

## Tests

- `node test/sound.mjs`: measures the sound: loudness, brightness, decay, delay and pitch at a distance, level and delay between the ears, echoes by distance, the side a forest is on, the notes of rails by length, peaks, clicks and processor time
- `npm test`: physics, features and full runs on every mountain, that every kind of rail can be ridden to its end, gaps cleared and banked turns held, and that no two parks have the same set of rails, how each kind of snow holds, brakes and glides, that nothing in the air changes your spin, how hard you can land, the follow camera and the replay cameras, stick curves and timing, what the vibration tells you with closed eyes, trick names and scores, the advice after a try, how the rider's body moves and crashes, that the hand is on the board in every grab, that rails neither pull nor spin you, that the whole mountain round a field fits it and is the same from wherever you unpack it, that marks in the snow stay where they were made, that the wind speeds up over ridges, shelters behind them and in woods, travels in gusts and lifts snow off crests and laden trees, that a tree drops its snow on whoever runs into it, that loose cloth flutters, floats and drops without going through the body, and sound
- `node test/wire.mjs` and `node test/server.mjs` (part of `npm test`): what riders send each other, over good and bad lines, and the server with sixteen made-up riders and everything a stranger might try. `node test/together.mjs` (part of `npm run test:play`): three real pages in one room. The server's one library has to be there: `npm ci --prefix server`. `node test/join.mjs` (part of the same) comes into a room where a jam or a race is set up already, by the link and by the code.
- `npm run test:assets` loads every file under `assets/` through the multiplayer server, decodes the images, fonts and JSON, and renders every mountain, park light setting and editor template. Set `CAPTURE=1` to save each view in `shots/`.
- `npm run test:play`: plays the game in headless Chrome with a simulated controller, keyboard and mouse. `test/off.mjs` and `test/pad.mjs` cover walking, shovelling, the map and the snowmobile, `test/far.mjs` shovelling kilometres from the start (`node test/far.mjs aspen` for another place), `test/menus.mjs` the menus with a controller (one clear mark, always in sight), `test/settings.mjs` the control settings, the panel after a try and the replay, `test/signs.mjs` that signs and big screens hide the wall or pole behind them from 30 to 250 m away (`node test/signs.mjs aspen,mammoth` looks at other places)
- `node test/matter.mjs` (part of `npm test`): the packed scans: every page is there and unpacks to what the index says, which squares of the ground are snow alone, what goes when the cache is full. `node test/scans.mjs` (part of `npm run test:play`): the same on the graphics card: that it unpacks a page as the processor does, that what one looks at is fetched, that what is left out because it is hidden cannot be seen, and that the game goes on when the files are missing.
- `npm run test:courses`: rides every contest jump at natural speed, then every backcountry run and halfpipe
- `npm run test:line`: rides every jump at the speed riders naturally reach

`node tools/playtest.mjs` rides every place with an imperfect rider that reacts late and misjudges, then counts falls per minute and what caused them. `WHY=1` prints the advice after each fall `CAM=1` checks that the camera keeps the rider and the landing in view, and `BODY=1` reports moments where a hand, knee or the head moves faster than a person could. `node tools/attempts.mjs` counts how often each trick is landed at a given skill. `node tools/steady.mjs` repeats each throw with the timing errors a person makes and counts how often the same trick comes out. `node tools/fuzz.mjs` mashes every control at random and looks for states that should never happen, `node test/sides.mjs` rides at every feature from every side, `node tools/monkey.mjs` presses every button at random through menus, map, shovel and snowmobile, and `node tools/hitch.mjs` measures the longest frames in real time from a cold start.

## Recording a run

`node tools/plan.mjs` searches for a clean Livigno slopestyle run and saves its stick inputs. `node tools/video.mjs <path to ffmpeg> out.mp4` plays them back in the game and writes a 1080p, 60 fps video with sound.

## Matching real riders

`node tools/angles.mjs` prints the rider's joint angles in plain riding, to compare with angles measured from footage. `node tools/feet.mjs out.png slash` takes close pictures of the boots and bindings during a move. `node tools/grabs.mjs out.png` puts every grab on one sheet, seen from the toe side and the heel side. `node tools/rail.mjs shots/s slide` takes close pictures of a rail ride (`5050`, `slide`, `pop90`, `onto`). `node tools/close.mjs <ffmpeg> out.jpg nose` lays one move out frame by frame (`ollie`, `nollie`, `nose`, `tail`, `butterL`, `nosepress`, `tailslide`, `side`, `end`, and off a jump `indy`, `method`, `backflip`, `frontflip`, `cork9`, `spin5` and more), to hold against reference video.
 `node tools/reel.mjs <ffmpeg> out.mp4` films the same moves with sound, captions and the sticks. `node tools/wear.mjs <ffmpeg> out.jpg 0,4` takes pictures of the outfits. `node tools/feel.mjs` prints turning, landing and ollie numbers. `node tools/figures.mjs` puts the riding next to real figures (glide, top speed, turns and what they cost, braking, pops, jumps, spins, wind, landings, halfpipe, rails, snowmobile) on every kind of snow; the sources are at the end of the file. A word after it prints only the parts with that word in the heading, `ROOT=<folder>` measures another copy of the game, and `MD=<file>` writes the table as Markdown. `node tools/hands.mjs out.svg tip` draws what the motors in the pad do next to what the rider does (`steel`, `box`, `kink`, `log`, `tip`, `snow`, `jump`). `node tools/perf.mjs` times frames for each place, weather and quality. `node tools/versus.mjs <folder of another copy> high 2` rides the benchmark with both copies by turns and prints pictures a second, the slowest hundredth, the time of the card and the main thread, and the memory side by side (`git worktree add ../before <commit>` makes the other copy; `FREE=1` lets both run as fast as they can). `ROOT=<other copy> node tools/passes.mjs mammoth high` shows where the time of the card goes.

`node tools/walk.mjs out.png walk,run,up,turn side,front 8` films the rider on foot, one row per way of walking and one column per part of a stride (`cam` is the camera of the game, `WEAR='{body:1,outfit:2}'` dresses somebody else). `node tools/stride.mjs 4.2` prints the angles of hips, knees and ankles through one stride at that speed, to compare with measured ones. `test/gait.mjs` holds the step rates, the time in the air and a minute of wild stick input on rough ground.

`node tools/looks.mjs shots/a all` takes the same pictures of the snow each time (carving, skidding, a jump, a halfpipe, powder, falls, and close-ups), to judge a change to the graphics. `node tools/snow.mjs out.png all` shows every kind of snow alone from 1, 5, 20 and 100 m. `node tools/spray.mjs out.png all` makes the same sharp turn on every kind of snow and prints how high the spray flies and what it is made of (`plume`: parcels of haze, `jets`: 32 grains each). `CALM` in [src/spray.js](../src/spray.js) sets how much spray there is overall: speed, density, loose grains and pieces, and how fast it clears. `FROST` next to it sets how fine the mist off dry snow is. `node tools/marks.mjs out.png high 60,25,12` rides the same turns, slides and butters at several numbers of pictures a second, one column each: the tracks have to look the same in all of them (`TOP=1` from straight above, `BACK=1` along the trail). `node tools/ride.mjs <ffmpeg> out.mp4` films plain riding through the follow camera.

`node tools/light.mjs shots/a sunset,dusk,toro high` takes the same views in different light (every hour, fog, storm, overcast, moonlight and the street spots at night), to judge a change to sun, sky, fog or lamps. Leave out the names for all of them. `ANGLE=swiftshader` draws without a graphics card; that takes minutes per picture.

### Moves next to photographs

`node tools/things.mjs shots/a gondola,village,hotel high` takes the same pictures of the lifts, houses and machines each time, with the draw calls and triangles of each. `MS=1` adds how long a picture takes and `ROOT=<other copy>` draws a second copy of the game, to compare before and after.

`node tools/studio.mjs out.jpg hard,powhard three 9 25 9 4` draws the rider alone on a plain slope, frame after frame, one or more moves to a sheet. It uses the game's own physics, pose and clothes but no mountain, so a sheet takes a few seconds even without a graphics card. The arguments are the moves (`tools/studioMoves.mjs` lists them), the side to look from (`three`, `toe`, `heel`, `front`, `back` or degrees), how many frames apart, how many to skip, columns and rows. `ROOT=<another checkout>` draws that one for comparison. The right arm is blue and the left one red; the nose is green and the tail yellow. `node test/style.mjs` checks the same things in numbers, regular and goofy.

What to look for, and where it was seen:

- Groomed snow, hard turns: tall and light while the edge changes, then low. On the toe edge the whole body lies out over the snow, the leading hand reaching down inside the turn and the other arm up behind. On the heel edge the hips sit down behind the board. [A carver on hard snow](https://en.wikipedia.org/wiki/File:Snowboarder_during_carving_on_hard_slope.webm), [how to carve](https://snowboardaddiction.com/blogs/training-education/11018837-how-to-carve-on-a-snowboard).
- Powder: weight over the back foot, front leg long, arms spread wide like a surfer's, slower and rounder, less up and down. [Riders in Japan](https://whitelines.com/?p=104876), [Taro Tamai](https://www.gearpatrol.com/outdoors/a289467/profile-taro-tamai), [the picture at the top of Snowboarding](https://en.wikipedia.org/wiki/Snowboarding).
- Rails: arms up to get on, then lower and still, below the head. The shoulders turn against the board and the eyes stay on the end. [Backside boardslide](https://whitelines.com/snowboarding-advice/trick-tips/rails-jibbing/snowboarding.html), [backside lipslide](https://whitelines.com/snowboarding-advice/trick-tips/rails-jibbing/how-to-backside-lipslide.html), [50-50 to frontside boardslide](https://whitelines.com/snowboarding-advice/trick-tips/rails-jibbing/50-50-to-frontside-boardslide-with-sam-turnbull.html).
- Method: knees pulled up under, the board brought up behind to the front hand, the free arm long and high behind. [Method, step by step](https://whitelines.com/snowboarding-advice/trick-tips/kicker/how-to-do-a-method.html).
- Spins and other grabs: arms thrown up at the lip, a tight middle, the board coming up to the hand, the free arm level, legs reaching for the landing. [Frontside 540 indy](https://whitelines.com/snowboarding-advice/trick-tips/kicker/how-to-frontside-540-indy.html), [tail grab](https://whitelines.com/snowboarding-advice/trick-tips/kicker/how-to-tail-grab.html), [backside rodeo](https://whitelines.com/snowboarding-advice/trick-tips/kicker/how-to-backside-rodeo-540-melon.html), [tweaks and bones](https://snowboardaddiction.com/blogs/training-education/how-to-tweak-bone-your-tricks).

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

The game loads `assets/rider/rider.png`, a data file stored as a picture: bones, body, boots, and the clothes draped in several sizes and poses. The scripts in `tools/human` make it in Blender 5.3: `body.py` reduces the body model to the bones the game moves, `cut.py` holds the cutting patterns, `gear.py` makes boots and bindings, `drape.sh` runs `drape.py` for every size and pose (with a GPU Vertex Block Descent alternative in `drape_warp.py`), `parts.py` makes helmet, goggles, gloves and pack, `pack.py` writes one file and `topng.py` turns it into the picture. `look.py` renders a check. You only need them to change the cut of the clothes. How cloth moves in the game is in `src/render/cloth.js`, how it looks in `src/render/clothes.js`, stuck snow in `src/render/stuck.js`, the board and bindings in `src/render/boardMesh.js`. Accessories and hardware are built in code when a rider is dressed: `src/render/forms.js` has the solids, `src/render/extras.js` what the rider wears and `src/render/hardware.js` what is fixed to the board. They join the meshes that were already there, so they add no draw calls. Run `node test/extras.mjs` after changing one. Offline NVIDIA Warp/Newton physics calibrations (powder MPM, terrain wind FEM, weak-layer slab MPM + `wp.Tape`, 3D board elasticity FEM, and CUDA DEM kernels) are documented in [Powder & offline physics](powder.md).

## Scanned surfaces

The game loads `assets/matter`: an index, one file with the networks and the small versions of all materials, and a file for each group of pages. They are made in Python with PyTorch, on a graphics card:

1. `python -I tools/matter/fetch.py` fetches the scans named in `tools/matter/materials.json` into `tools/cache/matter` (1.3 GB, not in git). `metres` is how wide the scan is in the world.
2. `python -I tools/matter/train.py` makes the maps even and seamless (`maps.py`), trains the grids and the network of each, and prints how far the result is from the scan.
3. `python -I tools/matter/pack.py` cuts them into pages and writes `assets/matter`. `node test/matter.mjs` checks them; `tools/matter/decode.mjs` unpacks a page without a graphics card.
