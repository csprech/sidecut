# Graphics

[Front page](../README.md) · [Manual](manual.md) · [Mountains](mountains.md) · **Graphics** · [Sound](sound.md) · [Development](development.md) · [Credits](credits.md) · [Your own server](../server/README.md)

Quality levels, upscaling, and how the snow is made.

The first start measures the graphics card and processor separately behind the loading screen and picks **Auto** (Low, Medium, High, Ultra, or Lowest for weak integrated graphics), stepping up or down at a loading screen if a ride shows too little or plenty of room. **Adaptive quality** finds whether the graphics card or the processor sets the pace and only trims what helps (resolution only when the card is the limit, never when the processor or a frame cap is). **Run benchmark** flies and rides the same route on three mountains with fixed inputs and reports per-pass times and which level fits; `node tools/bench.mjs` runs and compares it from the command line, and `node tools/limits.mjs` checks behaviour under CPU, GPU and frame-rate limits. Settings > Graphics also has each option on its own and a frame rate limit.

**Upscaling** draws fewer pixels and rebuilds the full picture from the frames before it: Ultra quality draws 77% of the width and height, Quality 67%, Balanced 58%, Performance 50%. Native draws all of them and only calms the edges, and Off shows each frame as it is. **Resolution** is the size of the finished picture, whatever the upscaling. High and Ultra start at Native, Medium at Ultra quality. Low starts without, at 70% resolution: at that cost it keeps more of the snow's texture.

Pause a replay and hold the view still, and the game takes a photograph: in about four seconds it adds up 256 frames with real lens blur and soft shadows.

Menus are set in one typeface, all capitals, on a twelve-column grid: black on white for pages, white on black over the mountain. Orange is only ever you: your place on the run, your weight on the board, and in the menus the thing you have picked with a controller or the keys. The rules are at the top of `src/style.css`, and how a picked thing looks is in `src/focus.css`.

The lifts and houses of a whole mountain are built in code from the map: gondolas, cable cars, drag lifts and chairlifts each have their own stations, towers and cabins (`src/render/ropeway.js`), and houses follow the part of the world they stand in, from chalets with shutters in the Alps to painted boards in Norway (`src/render/homes.js`). Everything has a plain version for far away, and detailed houses are built one at a time while you ride, so that a village never costs a frame.

The snow is generated, not photographed. The game makes nine height tiles at load time for grain, chunks, old tracks, skied-out piste, hard snow combed by a rake or a blade, wind-carved snow, powder, sun crust and loose snow that has slid downhill. Where each one lies follows the mountain. The run looks as it does when the lifts open: 2.5 cm corduroy in 5.4 m passes with only a few old tracks in it, and ice where the base shows. The ribs follow the way the groomer drove: every run, course and road has its own comb, also round the bends, and where two meet, one comb lies over the other. The ribs keep their width at every distance. Further off, where one is too fine for the pixels to show it cleanly, they melt into an even tone. From Medium up, the faintest irregular streaks are left in it, because a comb never presses evenly. Jumps are cut by a machine, with straight sides, rounded shoulders and corduroy up to the lip. Only the ones you dig yourself and the ones in the street parks look shovelled. Halfpipes are cut by a machine too. Its curved arm leaves the walls smooth, with long faint lines along them. The flat, the decks and the banks outside are pressed into corduroy, and the edge at the top is painted blue. Ridges and windward slopes are blown hard, sunny slopes have a crust, and hollows stay soft. Small ripples fade into sheltered pockets between broader swells of powder. Deep tracks catch blue light reflected from their walls. Light goes through thin edges and gets lost in thick banks, and crystals flash when they happen to mirror the sun.

Every mark is kept for the whole session. Three maps show the marks around the rider: 20 m wide at 1 cm per pixel (2 cm on Low and Medium), 82 m and 328 m. Ride away and back, and your line is still there. After a restart the old lines are softer, and falling snow fills them in. A flat board presses a shallow lane, an edge cuts a clean groove, a skid scrapes a combed lane and piles snow on its outside, and a landing leaves a crater. The way of the board between two pictures is filled in ([src/trail.js](../src/trail.js)), so a slow computer leaves the same tracks as a fast one. Falls, boots and the snowmobile leave marks too.

Spray leaves the board the way the board pushes it, and flies by its own weight: pieces keep going and roll, fine snow stops and drifts. Dry snow comes off the edge as a frosty mist: a glowing haze of the finest snow, and in it tens of thousands of tiny grains, each on a way of its own and flashing as it turns over. Few pieces are large enough to stand out, except in wet snow. How high a sharp turn throws it depends on the snow: ice gives a puff at the ankles, a groomed run reaches the shins, wet spring snow throws heavy lumps to the knees, and deep powder comes up to the chest and hangs for a moment. A clean carve leaves almost nothing on a groomed run. The cloud shades itself and throws a shadow on the slope, except on Low. On steep powder, small slides of loose snow run beside you. Wind carries snow along the ground and off the ridges. Close by you see the grains it is made of, hopping along in the same strands: 6,000 on Low, 90,000 on Ultra. Run into a laden tree and its snow comes down on you, more of it the harder you hit.

At Whistler and Verbier you can see cloud fill the valleys below the ridges. Its upper surface drifts with the wind and catches light on the folds facing the sun. At Whistler the lower part of the run takes you into the mist. Nearby trees stay visible as the ridges behind them disappear.

When the sun has left the snow, the clouds still see it. They are lit from their own height, so they keep their light after the slope lies in shade and turn from white to gold to red, last of all on their undersides. At dusk the brightest stars come out first.

At night the street spots are lit by work lights on tripods, small lamps on the drop-ins and the street lamps round the place. The work lights are aimed, and each throws real shadows: the rider's shadow turns and splits as you pass from one lamp to the next. Frost and snow in the air light up in the beams, and a lamp that shines into the lens spreads a glare around itself. Low refreshes one lamp's shadows in every picture, Medium two, High and Ultra four, and the others take turns.

The bounced light is a real-time approximation. It is not ray tracing.

## Scanned surfaces

Rock, bark, timber, painted boards, house walls, paving, asphalt, sheet metal and the steel of the lifts are real surfaces: nineteen scans of 4,096 dots a side, the two cliffs 8,192, each with its colour, relief, roughness and the light that reaches into its hollows. Snow stays as it is described above, worked out and not photographed, and everything that is made of it or lies under it is too. **Settings > Graphics > Scanned surfaces** sets how much of this there is. Off, or when the files cannot be loaded, the surfaces are worked out instead.

![The same rock in Jackson before and after the scans](media/scans-jackson.jpg)

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Memory for unpacked pieces, at most | 32 MB | 64 MB | 128 MB | 192 MB |
| Relief with depth, out to | - | 12 m | 26 m | 36 m |
| Hollows lie in the shade of their own edges | - | - | yes | yes |

How it works, in the order in which a picture is made:

- **Packed by small neural networks.** The eight numbers of every dot of all scans would be 4.5 GB. Each material has three small networks of 5,500 numbers, one for its finest size, one for the middle ones and one for the rest, that turn two small grids into those eight numbers again. Networks and grids together are 145 MB, 2.1 bits for each dot. Any piece can be unpacked alone. That happens on the graphics card (`tools/matter` packs them, [src/render/matterGlsl.js](../src/render/matterGlsl.js) unpacks).
- **Only what is seen is there.** Seven or eight times a second the game draws the scene very small and writes down which piece of which surface at which size each dot needs. Those pieces are fetched, unpacked and kept; what was not looked at the longest makes room. Until a piece is there, its coarser one is shown ([src/render/matter.js](../src/render/matter.js)). WebGL 2 has no sparse textures, so the page table is the game's own.
- **No repeats.** A surface is laid in six-sided patches, each cut from another part of the scan and fading into the next. Rock is laid on from three sides, so that nothing is stretched on a steep face. Which patch, direction, size and place a dot reads is drawn by lot in each picture, and the pictures before it add up to the average: one reading instead of many. Without upscaling there is no such memory, and the patches are blended in every picture.
- **Depth.** The eye's way is followed into the relief and, from High up, the sun's way out of it again. Small hollows are darker by what the scan knows of them, for direct light too.
- **Waiting for nothing.** The small picture is read back by a worker with its own graphics context, because reading it on the main thread would hold the game for several ms.

Two more things spare the card work. Squares of the mountain on which only snow can lie are drawn with a shader that knows only snow. Mixed squares are drawn with it first and the long shader fills in the rest ([src/render/ground.js](../src/render/ground.js)). And the card works out which squares, houses, trees and cliffs are behind a ridge, from the depth of a picture a moment ago, so they are not drawn at all ([src/render/hidden.js](../src/render/hidden.js)).
