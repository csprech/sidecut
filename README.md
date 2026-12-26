# Sidecut

A freestyle snowboarding sandbox that runs in the browser. The left stick is your feet and the board, the right stick is your shoulders. How far and which way you throw your shoulders at the lip decides the trick, and the physics carry it out.

## Run it

Double-click `play.cmd` on Windows, or run `npm start` and open http://localhost:5178. You need Node.js for the small local server. There is nothing to build.

Use Chrome or Edge with hardware acceleration on. Other browsers have not been tested. Plug in the controller, then press any button on it so the browser can see it.

## Controls

| | Xbox | PlayStation | Keyboard | On snow | In the air |
|---|---|---|---|---|---|
| Left stick: feet and board | LS | LS | WASD | Lean, carve, press the nose or tail. On a rail: push your weight to either side, press the nose or tail | Lean a spin or flip. Above a rail: land across it |
| Right stick: shoulders | RS | RS | Left, right arrows | Wind up, then throw the other way at the lip. On a rail: hold them over to bring the board round | Choose the grab. Once the hand is on the board: turn the board across. The way you picked the grab is its own tweak |
| Right stick, up and down | RS | RS | Up, down arrows | Up, then throw down: backflip. Down, then throw up: frontflip. Diagonal: off axis | Choose the grab. Once the hand is on the board: up is a nosebone, down is a tailbone |
| Right trigger | RT | R2 | Space | Compress, let go to ollie. Out of a nose press: nollie | Tuck to turn faster |
| Left trigger | LT | L2 | Shift | Slide sideways, brake | |
| Right bumper | RB | R1 | E | | Grab |
| Left bumper | LB | L1 | Q | | Second set of grabs |
| Top face button | Y | △ | R | Back to your spawn point | |
| D-pad up / down | | | T / M | Save a spawn point / open the map | |
| Left face button | X | □ | X | Step off the board | |
| D-pad left / right | | | C | Change camera | |
| View | View | Create | V | Replay | |
| Menu | Menu | Options | Esc | Pause | |

**Settings > Controls** shows both sticks live beside their curves. Each stick has its own sensitivity and curve. You can move every button and key, swap the sticks or the whole pad for left-handed use, press once for a grab instead of holding it, measure a worn stick or trigger, and set how strong the vibration is. Button names follow the controller you hold.

**Vibration** is for your balance. The heavy motor is the tail of the board and the light one the nose, so on a rail you feel where your weight sits. You feel each joint in the steel go by, quicker the faster you ride, and a box, wood and a log each have their own grain. When you tip, pulses come on the side you are falling to, and they come quicker the less time is left. Two even beats before the end of a rail count you in, the third would be the moment to pop. In the air there is nothing, so that the landing counts. Xbox pads in Chrome and Edge also use the motors in the triggers for the two sides.

**After a try**, a small panel under the trick name shows what your sticks did beside a clean version: when you threw and how far, when you let go of the trigger, and how you came down. The one thing to change is marked. Settings > Riding turns it off or shows it only when something went wrong. The lessons measure what they teach in the same way.

**Tricks** are named by how you threw them, not only by how they turned: a diagonal throw backward is a rodeo, forward a misty, and more turns than that a cork. The score has height, difficulty, style (how long you held the grab, and how far you tweaked it) and landing. The text says why a landing was not clean. In a contest run, a repeated trick counts for less.

## Cameras and replay

While you ride there are five cameras: Follow, Filmer (closer and lower), Wide, Helmet and Drone. Settings > Camera sets distance, height, shake, lean and field of view. Shake is how much a knock moves the picture: a landing pushes it down, a rail knocks it to the side it came from, an avalanche comes through the ground. At 0 nothing moves it. If your system is set to less motion, shake and lean start at 0. Before a jump or a rail the camera steps to the side, so that you can see where you are going.

The replay keeps the last twenty seconds and starts just before your last trick. It is filmed by cameras on tripods beside the run, one for each jump and rail, placed where the lip, the flight and the landing can all be seen. You can change to a camera that rides along, the drone, the helmet, or one you turn yourself. The time line shows where each trick is.

| In the replay | Xbox | PlayStation | Keyboard |
|---|---|---|---|
| Play and pause | A | ✕ | Enter |
| Move through time | LS | LS | WASD |
| One picture back or forward | D-pad left, right | D-pad left, right | , and . |
| Trick before, trick after | D-pad up, down | D-pad up, down | T, M |
| Slower, faster (down to a tenth) | LB, RB | L1, R1 | Q, E |
| Next camera | X | □ | X |
| Turn the camera yourself | RS | RS | Arrows |
| Zoom | LT, RT | L2, R2 | Shift, Space |

## Off the board

Press X to step off. If you are moving, the rider brakes first. Press X again to strap in.

| On foot | Xbox | PlayStation | Keyboard |
|---|---|---|---|
| Walk, run | LS, hold LT | LS, hold L2 | WASD, hold Shift |
| Take out the shovel, put it away | A | ✕ | F |
| Shovel | Hold RT | Hold R2 | Hold Space |
| Pack smooth | LT | L2 | Shift |
| Change the shape | Hold LB + RS | Hold L1 + RS | Hold Q + arrows |
| Next tool | RB | R1 | C |
| Call a snowmobile, get on it | LB | L1 | Q |

**Shovelling.** The four tools are Kicker, Side hit, Pile snow and Dig down. An outline shows what you are about to build. For a kicker, the panel shows the best run-in, how far you will fly and how hard the landing is. A 1.2 m kicker takes about ten seconds. Your digging stays on that mountain until you pick **Clear my digging** in the pause menu, and it carries over if you open the mountain in the editor.

**Mountain map.** The camera pulls out in steps to the whole run. Move the crosshair, zoom, and start anywhere, on your board, on foot or on a snowmobile. The black dots are jumps and rails: pick one to start above it. Save as many spawn points as you like.

**Snowmobile.** RT drives, LT brakes and reverses, LS steers and tips the nose in the air. Trees and heavy landings throw you off.

## The mountains

**Choose a mountain** opens a globe with every place on it, or an index you can sort by drop, steepness or level. Each place has a page with a contour map, its lines with length, drop and steepness, and its helicopter landings. Pick a line and you start at its top. Pick a landing and the helicopter puts you down there.

| Big mountain | What it is |
|---|---|
| Mt. Hood, Timberline, Oregon | The easy one: groomed runs under the Palmer and the Magic Mile, a park between two gullies, a superpipe, natural halfpipes down to the lodge |
| Haines, Takhinsha Mountains, Alaska | Ribs and gullies side by side, 900 m down to the glacier |
| Bec des Rosses, Verbier, Switzerland | The face of the freeride finals: 570 m at up to 60 degrees |
| Maniitsoq, West Greenland | 1,200 m from the gneiss towers to a fjord with ice in it |
| Aoraki, Liebig Range, New Zealand | Couloirs and flutes above a glacier lake |
| Mt. Hood Meadows, Oregon | Bowls, canyons and a park on the east side of the same volcano |
| Palisades Tahoe, California | KT-22: the Fingers, Chute 75 and McConkey's under the chair |
| Corbet's Couloir, Wyoming | From the tram dock over the cornice |
| Aiguille du Midi, Chamonix, France | A hanging glacier and couloirs below the cable car, 900 m |
| Lofoten, Norway | Gullies between granite walls, down to a fjord |
| Trollaskagi, Iceland | From the summits down to the sea |
| Vilyuchinsky, Kamchatka, Russia | A volcano above the Pacific |
| Rishiri, Hokkaido, Japan | A volcano that is an island |
| Portillo, Chile | The Super C and the walls above the lake |
| Toubkal, Morocco | Two valleys and a black wall in the High Atlas |
| Tharpu Chuli, Annapurna, Nepal | 1,000 m from 5,650 m up |
| Andvord Bay, Antarctic Peninsula | Glaciers down to the ice in the bay |
| Thompson Pass, Jackson Hole, Niseko | A steep Alaskan face, the tram side of the Tetons, and deep snow between birches |

The ground of most of these places comes from laser or satellite surveys with a height every one to five metres. Portillo, Toubkal and Annapurna only have 30 m data, so the finer shape there is ours. The mountains round them come from real elevation too. What looks like bare rock is rock: it is slow, it hurts and it wears the base. The names of the lines are ours unless a line has a well-known one.

**Helicopter.** It stands beside you with the rotor turning. Push the left stick forward or press A to drop in, or wait and watch it leave over the edge. Where no machine can stand it hovers, and you jump. At the bottom of a place without lifts it picks you up again. A skips the flight.

**Cliffs and steeps.** Look before you jump: the landing decides. Steep powder takes a lot out of a long fall, a flat landing takes nothing. On steep snow you slide on after a fall until something stops you. Hold LT to dig in.

**Snow slides.** Loose snow runs down beside your turns on steep faces, and it can take you along. In Simulation a wind slab can break as well, mostly on steep slopes the wind has loaded and after a hard landing or slash. Small cracks and a hollow thump are the warning. Ride off to the side. RB opens the airbag. **Settings > Riding > Snow slides** turns this off or up.

**Freeride.** These mountains have a line with this name: any way down you like. Look at the face first, mark what you want to hit, then ride it. You get one score out of 100 for line, control, fluidity, air and style, and technique, the way freeride judges do it.

**Falls** cost twenty points and more, but the run goes on: get up and ride, the rest still counts. There is no countdown; the run begins when you leave the gate. In the scouting view you can let your best run on this face ride along (off at first): it moves as you moved, in other clothes, and leaves no track.

**Freeride tour**, on the first page: six faces from Kamchatka to the Bec des Rosses, seven invented riders, two runs at each stop of which the better one counts, and the best four of six stops in the table. The others' marks are real: every run was ridden by the test rider in the game's own physics and marked by the same judges, and their lines can be looked at while scouting. The season is kept in your browser. When the riding, the judges or one of these faces change, ride them again with `node tools/rivals.mjs`.

## Contest courses

Eight of the places are contest venues. Pick one, then pick an event.

| Place | Events |
|---|---|
| Baldface, British Columbia (Red Bull Supernatural 2012) | One top-to-bottom run |
| Selector, Jackson Hole (Natural Selection Tour) | One top-to-bottom run |
| Montana Bowl, Revelstoke (Natural Selection Tour) | One top-to-bottom run |
| Buttermilk, Aspen (X Games) | Slopestyle, SuperPipe, Big Air, Knuckle Huck |
| Livigno (Milano Cortina 2026) | Slopestyle, halfpipe, big air |
| Genting (Beijing 2022) | Slopestyle, halfpipe |
| Phoenix Park (PyeongChang 2018) | Slopestyle, halfpipe |
| Rosa Khutor (Sochi 2014) | Slopestyle, halfpipe |

Cross the finish and your score is the average of your best tricks on that run, out of 100. In the pipe, Big Air and Knuckle Huck only airs count. The game keeps your best score for each event. Change events from the pause menu or from the map.

**What is real and what is ours.** The mountains come from survey elevation. Slopestyle length and drop match the published figures at Livigno, Phoenix Park and Rosa Khutor. The size of each jump, and which rail sits where, are our reading of course previews and reports, not copied from build plans. The slope under each course is graded, as it is in real life. The three backcountry runs are in the right area, but their exact lines are approximate and we placed every feature.

## Riding together

Put the game on a small server of your own and friends can ride the same mountain with you. `server/README.md` says how, step by step. On a page from such a server the menu has one more entry, **Ride together**; everywhere else the game stays as it is and asks nobody for anything.

One of you opens a room and sends the link, or reads out its code of eight characters. Whoever opens the link lands on the same mountain, in the same weather, at the same hour. The host chooses the mountain, and everybody comes along. When the host leaves, the next one takes over. Jumps you shovel are there for the others, also for those who come later.

You see your friends as they are: their clothes and board, their tracks, their falls, on foot, with the shovel or on the snowmobile, and you hear them from where they are. A name stands over each head, and an arrow at the edge of the picture points to whoever you cannot see. Nobody bumps into anybody. In the list of riders you can ride to a friend, watch him through his own camera, mute him or hide him. While you ride, the keys 1 to 4, or the left stick pressed and then a direction on the d-pad, say NICE, WAIT, FOLLOW ME and DROPPING.

The host can start a **jam**, where everybody rides the same line for some minutes or runs and the best score counts, or a **race** with one start and gaps on the way. A pause never stops the others: your own rider comes to a stand while your menu is open.

## Weight

The rider weighs 76 kg, and the board only does what that weight makes it do.

- **Turning.** Hold the left stick all the way over and the board comes round hard: 90 degrees takes 1.2 s at 29 km/h, 1.5 s at 43 km/h and 2.3 s at 79 km/h. A hard turn costs speed. Ease off and the edge bites again within half a second. Half stick is a long carve that keeps it. The body has to tip into the turn before the edge can pull, so changing edges takes about a third of a second. The turn presses you into your knees, and when you let it go the board springs back and you are light for a moment: that is the time to change edges or pop. On the keyboard, tap or briefly hold A or D to carve, and keep holding for a hard turn.
- **Legs.** The deeper you crouch, the higher you go: 43 cm on the flat from a full crouch, 11 cm from half of one. Over rollers, stay low on the crests and stand up through the dips: six of them well timed are worth 2 to 3 km/h. The wrong way round costs you speed.
- **Rails.** You have to jump onto them. Ride into the end of one and it stops the board, not you. The knees take the hit, the board bends over the steel, and you hear and feel the contact. You ride on from where you land: under the middle of the board or under the nose, straight, across or anything between. The balance is yours. On steel your weight slowly tips to one side, and the left stick pushes it back. It is a push and not a place, so let go before you are over the middle. Up or down presses the nose or tail, and the harder you press, the less you have left to balance with. The right stick is your shoulders: held all the way over they bring the board round under you, slowly, to open a slide or close it. A wind-up and throw as you pop spins you off, as far as you threw. To land across the rail, turn with your shoulders before you get there, or hold the left stick over while you are above it. The orange ring inside the left-stick circle shows where your weight is.
- **Spins and flips.** The game looks at the whole throw: where the stick started, where it went and how fast. From the middle out is a small throw, from edge to edge is a full one. Only the throw at the lip counts. The wind-up before it does nothing on its own, and neither does the stick springing back. It may come a little early or late. Direction sets the axis: sideways spins, up or down flips, diagonal corks. Off a 14 m jump at 37 km/h, letting go of a full wind-up is a 180, a throw from the middle is a 360 and a full throw is a 720. On Chill and Standard the rider then does what a rider does, tucking or opening up a little so that it comes round by the landing. If there is not enough air for a flip, they do not go for it, and the game says so. On Simulation what you throw is what you get.
- **Snow.** What is under you matters. Groomed snow holds best. On ice the edge lets go early and braking takes more than twice as far. Hard snow chatters when you ask too much of it. In deep powder the board sinks until it is going fast enough to float, so keep your weight off the nose: press back a little, never forward. A crust carries you while you are light on it and breaks when you press. Slush brakes and gives way. The colder or warmer the day, the harder or wetter the groomed runs.
- **In the air.** Nothing pushes you round up there. The spin you leave the lip with is the spin you have. Tucking makes it faster and opening up makes it slower, and the air holds you back more the bigger you make yourself. Wind from the side carries you off the line, a headwind makes you come up short.
- **Landings.** Come down on the steep part of the landing with the board pointing the way you travel. A little off and the board skids round under you. Come down across the line and it depends on the edge: on the uphill edge you slide it out, on the downhill edge you get thrown. The knees can only take so much. Past that you end up on your seat or on a hand and lose speed, and past that you fall. Soft snow takes some of it for you, and landing with your legs already bent takes some away. Lean counts too. Over the nose costs speed and then throws you, in the back seat you sit down in the snow, and on one edge you are pulled round to that side before you can straighten up. Landed short or past it, hold LS over: on round is a revert, back the way you came a rewind, and the name goes on the trick.
- **Halfpipe.** Ride at each wall halfway between straight down and straight across. Stay low over the flat and stand up as the wall bends: that pump is where the height comes from. Keep the left stick in the middle in the air and you drop back in.
- **Falls.** After a fall, the game says what went wrong and by how much, for example how many degrees short you were. You get up at a spot with a clear way down.

## Weather

Clouds, wind, fog and snowfall change while you ride. One wind field (`src/wind.js`) drives everything: faster over ridges and through notches, sheltered in lee sides and forests, weaker near the snow, with gusts that travel across the mountain and sway trees, flags, chairs and clothes in turn. Falling snow is real-sized, stops at roofs, trees and chairs, and settles on flat surfaces; in hard wind, snakes and sheets run along the snow, banners stream off high crests, and gusts shake powder from laden trees. New snow piles up, fills in old tracks, slows you a little and softens landings. **Settings > Riding > Weather**, or **Weather** in the pause menu, lets you keep what is typical for the place or hold one kind: clear, broken cloud, windy, overcast, fog, light snow or storm. Lessons keep the weather of the place.

## Water, ice and glaciers

The sea, the fjords and the lakes stand where the maps have them. Ride in with enough speed and the board planes; lose it and you sink, wade and climb out. The water shows the mountains, the ice and the sun, and the wind decides how rough it is.

- **Icebergs and drift ice.** Greenland and Antarctica have both. An iceberg is solid. The small pieces are not.
- **Frozen lakes.** Dark ice with cracks in it, and drifts of wind-packed snow on top. Where it looks bare it is bare: a flat board glides, and a turn takes about four times the room it takes on snow. No mountain in the game has one yet; one word in its file freezes the lake (`src/coast.js`).
- **Crevasses.** On the glaciers of Antarctica, Aoraki, Greenland and Chamonix the ice is torn open, up to 24 m deep. Jump them, go round, or use the snow bridges. A wide bridge carries. A narrow one carries only whoever does not stop on it. The numbered lines stay well clear of them; everything else is up to you. The map shows them.

## Rider and clothes

The rider is a rigged human model, and the jacket, trousers and hood were cut and draped over that body with a cloth simulation. The game blends between the draped shapes as the rider bends, so folds land where they would. Loose cloth also moves on its own: it flutters in the wind you make, floats at the top of a jump and drops on the landing. Ripstop, plain shell, denim and fleece each look like themselves, and snow sticks where you touched it, on boots and shins in powder, on your back after a fall, and shakes off as you ride.

**Rider and board** in the main menu has eleven outfits. **Cut** picks regular, baggy or extra baggy, and four sliders set jacket fit, jacket length, trouser fit and trouser length to anything in between. Then change any part: shell, anorak or hoodie with bibs; plain, check, camo or two-tone; helmet, beanie or hood; mitts or gloves; neck warmer up or down; a backpack or none; and the colours and board graphic. In a contest the rider always wears a helmet and leaves the pack at the start. Clothes do not change how the board rides.

## Lessons

Start with **Learn to ride**. The sixteen lessons go from edging to corks and the halfpipe at Genting, and end on a volcano in Kamchatka with three for steep ground: sideslip and stop, the jump turn, and a cliff with the snow you set loose coming after you.

## Difficulty

Settings > Riding has three assist levels. Chill forgives bad angles, hard landings and rough timing, and aims your jump at the rail. Standard is the default: it helps a little less, and you can slide off the side of a rail. Simulation corrects almost nothing for you. On a rail Chill keeps you up unless you push yourself off, on Standard you tip off in about a second and a half if you do nothing, and in Simulation sooner. **Spins and flips** and **Rails** can each be set to another level than the rest.

## Building

**Build a mountain** starts from a blank slope, a template or one of the real places. You can:

- place jumps, hips, rollers, pipes, spines, rails, boxes, logs, rocks and trees, and change their dimensions
- raise, lower, smooth, flatten and roughen the snow, and paint powder, ice and groomed runs
- plant or clear trees, reshape the mountain, and change the time of day and weather

Each jump shows the speed it needs, the speed riders arrive with, and how hard the landing is. **Ride into this** drops you in above it. Mountains are saved in the browser. **Copy code** gives you text that someone else can paste into their game.

## Graphics

The first start measures the graphics card and processor separately behind the loading screen and picks **Auto** (Low, Medium, High, Ultra, or Lowest for weak integrated graphics), stepping up or down at a loading screen if a ride shows too little or plenty of room. **Adaptive quality** finds whether the graphics card or the processor sets the pace and only trims what helps (resolution only when the card is the limit, never when the processor or a frame cap is). **Run benchmark** flies and rides the same route on three mountains with fixed inputs and reports per-pass times and which level fits; `node tools/bench.mjs` runs and compares it from the command line, and `node tools/limits.mjs` checks behaviour under CPU, GPU and frame-rate limits. Settings > Graphics also has each option on its own and a frame rate limit.

**Upscaling** draws fewer pixels and rebuilds the full picture from the frames before it: Ultra quality draws 77% of the width and height, Quality 67%, Balanced 58%, Performance 50%. Native draws all of them and only calms the edges, and Off shows each frame as it is. **Resolution** is the size of the finished picture, whatever the upscaling. High and Ultra start at Native, Medium at Ultra quality. Low starts without, at 70% resolution: at that cost it keeps more of the snow's texture.

Pause a replay and hold the view still, and the game takes a photograph: in about four seconds it adds up 256 frames with real lens blur and soft shadows.

Menus are set in one typeface, all capitals, on a twelve-column grid: black on white for pages, white on black over the mountain. Orange is only ever you: your place on the run and your weight on the board. The rules are at the top of `src/style.css`.

The snow is generated, not photographed. Seven height tiles are made when the game loads: grain, chunks, old tracks, skied-out piste, wind-carved snow, powder and sun crust. Where each one lies follows the mountain. The run has 2.5 cm corduroy in 5.4 m passes, worn away where people ride and down to ice where the base shows. Ridges and windward slopes are blown hard, sunny slopes have a crust, and hollows stay soft. Light goes through thin edges and gets lost in thick banks, and crystals flash when they happen to mirror the sun.

Every mark is kept for the whole session. Three maps show the marks around the rider: 20 m wide at 1 cm per pixel (2 cm on Low and Medium), 82 m and 328 m. Ride away and back, and your line is still there. After a restart the old lines are softer, and falling snow fills them in. A flat board presses a shallow lane, an edge cuts a clean groove, a skid scrapes a combed lane and piles snow on its outside, and a landing leaves a crater. Falls, boots and the snowmobile leave marks too.

Spray leaves the board the way the board pushes it, and flies by its own weight: pieces keep going and roll, fine snow stops and drifts. There is little of it on groomed runs. On steep powder, small slides of loose snow run beside you. Wind carries snow along the ground and off the ridges.

The bounced light is a real-time approximation. It is not ray tracing.

## Sound

The sound is worked out while you ride, from the same numbers that move the board. There is no music and no loop.

- **Snow.** Edge angle, load, slip, speed, hardness and depth set how loud and how bright it is. A clean carve hisses, a skid roars, ice scrapes and chatters, powder rushes softly, and in the air the board is silent. Fresh corduroy buzzes with your speed. Crust hisses while it holds and breaks in plates. Spring snow is low and wet, stones scratch through a thin cover, and water sprays and splashes.
- **Contacts.** Board, rails, body and helmet are things that ring. A landing is as heavy as the speed you come down with, sharp on hard snow and dull in powder.
- **Rails.** A steel rail has the notes of its length, its legs and its wall. Which of them answer depends on where you are on it, how hard you press and how much of the board lies on it: flat it is dull, across it or on one end it rings. A big pipe booms, a box is dull, a log knocks. The rail rings on behind you, where you left it.
- **Air.** Wind grows about 13 dB each time the airspeed doubles and is duller under a hood or a helmet. The ear that faces it hears least, the one in the lee hears more and lower. It is weaker behind a ridge, between trees and when you crouch, and drops away at the top of a big jump.
- **Two ears.** Nose and tail, your clothes, the rail, the snowmobile, the helicopter, the lift, people, waves on the shore and avalanches all sound from where they are, with the delay between the ears, the shadow of the head and the colour of the outer ear. Air takes the highs from far sounds, more or less by temperature and humidity. Behind a ridge or a house a sound comes over the edge, and duller.
- **The mountain answers.** Rays over the terrain find the walls around you. A cliff across the valley gives a landing back after the right time and from its side, pipes and couloirs flutter, fresh snow and forests swallow, and an open bowl gives nothing back.
- **Places.** The wind hisses in the needles from where the forest stands, trunks rush past and throw the sound of your board back from their side, birds call in calm weather, chairs rattle over lift towers, and people at the finish cheer a landing and gasp at a fall. An avalanche is as loud as it is big, near and fast, and dies away as it comes to rest. A storm swallows whatever is far away. Boots squeak when the snow is colder than about 5 degrees below zero.
- **Mix.** Blows, steel and falls are heard first: wind and snow give way to them for a moment. Nothing else is turned up or down, and the peaks stay under -1 dB.
- **Replays** play the ride again from where the camera is, with distance, delay and pitch.

Settings > Sound has a choice between headphones and speakers, a volume for everything and one each for the board, the wind, the surroundings and the interface. Low graphics use a simpler sound with one place for the whole board.

`src/audio/dsp.js` makes the sound and knows nothing about the game, `src/audio/place.js` brings each sound to the two ears, `src/audio/echoes.js` finds the walls, what lies behind a ridge and the shore, `src/audio/forest.js` finds the trees, `src/audio/listen.js` reads the game, and `src/audio.js` joins them in an audio thread. `tools/sound/pack.py` builds `assets/sound` from field recordings, all CC0 and listed in `assets/sound/README.txt`.

## Tests

- `node test/sound.mjs`: measures the sound: loudness, brightness, decay, delay and pitch at a distance, level and delay between the ears, echoes by distance, the side a forest is on, the notes of rails by length, peaks, clicks and processor time
- `npm test`: physics, features and full runs on every mountain, how each kind of snow holds, brakes and glides, that nothing in the air changes your spin, how hard you can land, the follow camera and the replay cameras, stick curves and timing, what the vibration tells you with closed eyes, trick names and scores, the advice after a try, how the rider's body moves and crashes, that the hand is on the board in every grab, that rails neither pull nor spin you, that marks in the snow stay where they were made, that the wind speeds up over ridges, shelters behind them and in woods, travels in gusts and lifts snow off crests and laden trees, that loose cloth flutters, floats and drops without going through the body, and sound
- `node test/wire.mjs` and `node test/server.mjs` (part of `npm test`): what riders send each other, over good and bad lines, and the server with sixteen made-up riders and everything a stranger might try. `node test/together.mjs` (part of `npm run test:play`): three real pages in one room. The server's one library has to be there: `npm ci --prefix server`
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

## Rebuilding the rider

The game loads `assets/rider/rider.png`, a data file stored as a picture: bones, body, boots, and the clothes draped in several sizes and poses. The scripts in `tools/human` make it in Blender 5.3: `body.py` reduces the body model to the bones the game moves, `cut.py` holds the cutting patterns, `gear.py` makes boots and bindings, `drape.sh` runs `drape.py` for every size and pose, `parts.py` makes helmet, goggles, gloves and pack, `pack.py` writes one file and `topng.py` turns it into the picture. `look.py` renders a check. You only need them to change the cut of the clothes. How cloth moves in the game is in `src/render/cloth.js`, how it looks in `src/render/clothes.js`, stuck snow in `src/render/stuck.js`, the board and bindings in `src/render/boardMesh.js`.

## Credits

Rider head and body from the Microsoft Rocketbox avatar library (MIT, see `assets/rider`). Elevation from Terrain Tiles on AWS (Mapzen), using USGS 3DEP, SRTM, NRCan CDEM, EU-DEM and others. The big mountains use finer surveys: USGS 3DEP (public domain), swissALTI3D (© swisstopo), HRDEM (© Government of Canada, Natural Resources Canada, Open Government Licence - Canada), LINZ (CC BY 4.0, Toitū Te Whenua Land Information New Zealand), IGN LiDAR HD and RGE ALTI (Licence Ouverte), Kartverket (CC BY 4.0), the Geospatial Information Authority of Japan, REMA and ArcticDEM (CC BY 4.0, Polar Geospatial Center, University of Minnesota) and Copernicus GLO-30 (© DLR and Airbus, provided under Copernicus by the European Union and ESA). Coasts on the globe from Natural Earth (public domain). Textures from Poly Haven (CC0). Sound textures and small noises from recordings on Freesound (CC0, see `assets/sound/README.txt`). Rendering with three.js (MIT). Typeface TeX Gyre Heros, a free Helvetica (GUST Font Licence, see `assets/heros-LICENSE-GUST.txt`). Positions of the Olympic runs and pipes partly from OpenStreetMap (ODbL). Place and event names only describe where a course was held. Not affiliated with Red Bull, X Games, the IOC, the Natural Selection Tour or any resort.
