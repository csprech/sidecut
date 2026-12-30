# Graphics

[Front page](../README.md) · [Manual](manual.md) · [Mountains](mountains.md) · **Graphics** · [Sound](sound.md) · [Development](development.md) · [Credits](credits.md) · [Your own server](../server/README.md)

Quality levels, upscaling, and how the snow is made.

The first start measures the graphics card and processor separately behind the loading screen and picks **Auto** (Low, Medium, High, Ultra, or Lowest for weak integrated graphics), stepping up or down at a loading screen if a ride shows too little or plenty of room. **Adaptive quality** finds whether the graphics card or the processor sets the pace and only trims what helps (resolution only when the card is the limit, never when the processor or a frame cap is). **Run benchmark** flies and rides the same route on three mountains with fixed inputs and reports per-pass times and which level fits; `node tools/bench.mjs` runs and compares it from the command line, and `node tools/limits.mjs` checks behaviour under CPU, GPU and frame-rate limits. Settings > Graphics also has each option on its own and a frame rate limit.

**Upscaling** draws fewer pixels and rebuilds the full picture from the frames before it: Ultra quality draws 77% of the width and height, Quality 67%, Balanced 58%, Performance 50%. Native draws all of them and only calms the edges, and Off shows each frame as it is. **Resolution** is the size of the finished picture, whatever the upscaling. High and Ultra start at Native, Medium at Ultra quality. Low starts without, at 70% resolution: at that cost it keeps more of the snow's texture.

Pause a replay and hold the view still, and the game takes a photograph: in about four seconds it adds up 256 frames with real lens blur and soft shadows.

Menus are set in one typeface, all capitals, on a twelve-column grid: black on white for pages, white on black over the mountain. Orange is only ever you: your place on the run, your weight on the board, and in the menus the thing you have picked with a controller or the keys. The rules are at the top of `src/style.css`, and how a picked thing looks is in `src/focus.css`.

The snow is generated, not photographed. The game makes nine height tiles at load time for grain, chunks, old tracks, skied-out piste, hard snow combed by a rake or a blade, wind-carved snow, powder, sun crust and loose snow that has slid downhill. Where each one lies follows the mountain. The run has 2.5 cm corduroy in 5.4 m passes, worn away where people ride and down to ice where the base shows. Ridges and windward slopes are blown hard, sunny slopes have a crust, and hollows stay soft. Small ripples fade into sheltered pockets between broader swells of powder. Deep tracks catch blue light reflected from their walls. Light goes through thin edges and gets lost in thick banks, and crystals flash when they happen to mirror the sun.

Every mark is kept for the whole session. Three maps show the marks around the rider: 20 m wide at 1 cm per pixel (2 cm on Low and Medium), 82 m and 328 m. Ride away and back, and your line is still there. After a restart the old lines are softer, and falling snow fills them in. A flat board presses a shallow lane, an edge cuts a clean groove, a skid scrapes a combed lane and piles snow on its outside, and a landing leaves a crater. Falls, boots and the snowmobile leave marks too.

Spray leaves the board the way the board pushes it, and flies by its own weight: pieces keep going and roll, fine snow stops and drifts. It is made of grains: tens of thousands are in the air in a sharp turn, each on a way of its own and flashing as it turns over, with a thin haze of the finest snow between them. How high a sharp turn throws it depends on the snow: ice gives a puff at the ankles, a groomed run reaches the shins, wet spring snow throws heavy lumps to the knees, and deep powder comes up to the chest and hangs for a moment. A clean carve leaves almost nothing on a groomed run. The cloud shades itself and throws a shadow on the slope, except on Low. On steep powder, small slides of loose snow run beside you. Wind carries snow along the ground and off the ridges.

At Whistler and Verbier you can see cloud fill the valleys below the ridges. Its upper surface drifts with the wind and catches light on the folds facing the sun. At Whistler the lower part of the run takes you into the mist. Nearby trees stay visible as the ridges behind them disappear.

When the sun has left the snow, the clouds still see it. They are lit from their own height, so they keep their light after the slope lies in shade and turn from white to gold to red, last of all on their undersides. At dusk the brightest stars come out first.

At night the street spots are lit by work lights on tripods, small lamps on the drop-ins and the street lamps round the place. The work lights are aimed, and each throws real shadows: the rider's shadow turns and splits as you pass from one lamp to the next. Frost and snow in the air light up in the beams, and a lamp that shines into the lens spreads a glare around itself. Low refreshes one lamp's shadows in every picture, Medium two, High and Ultra four, and the others take turns.

The bounced light is a real-time approximation. It is not ray tracing.
