# Manual

[Front page](../README.md) · **Manual** · [Mountains](mountains.md) · [Graphics](graphics.md) · [Sound](sound.md) · [Development](development.md) · [Credits](credits.md) · [Your own server](../server/README.md)

A freestyle snowboarding sandbox that runs in the browser. The left stick is your feet and the board, the right stick is your shoulders. How far and which way you throw your shoulders at the lip decides the trick, and the physics carry it out.

How to play: every control, how the rider and the board behave, building, riding together.

- [Run it](#run-it)
- [Controls](#controls)
- [Weight](#weight)
- [Lessons](#lessons)
- [Difficulty](#difficulty)
- [Cameras and replay](#cameras-and-replay)
- [Off the board](#off-the-board)
- [Building](#building)
- [Rider and clothes](#rider-and-clothes)
- [Riding together](#riding-together)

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
| D-pad down / up | | | T / M | Save a spawn point / open the map | |
| Left face button | X | □ | X | Step off the board | |
| D-pad left / right | | | C | Change camera | |
| View | View | Create | V | Replay | |
| Menu | Menu | Options | Esc | Pause | |

**In the menus** the thing you are on is orange. The D-pad or the left stick moves, A picks, B goes back, LB and RB go through the sections of a page, and the right stick scrolls. On the keyboard: arrows, Enter, Esc, Q and E. The line at the foot of each page says the same with the names on your controller.

**Settings > Controls** shows both sticks live beside their curves. Each stick has its own sensitivity and curve. You can move every button and key, swap the sticks or the whole pad for left-handed use, press once for a grab instead of holding it, measure a worn stick or trigger, and set how strong the vibration is. Button names follow the controller you hold.

**Vibration** is for your balance. The heavy motor is the tail of the board and the light one the nose, so on a rail you feel where your weight sits. You feel each joint in the steel go by, quicker the faster you ride, and a box, wood and a log each have their own grain. When you tip, pulses come on the side you are falling to, and they come quicker the less time is left. Two even beats before the end of a rail count you in, the third would be the moment to pop. In the air there is nothing, so that the landing counts. Xbox pads in Chrome and Edge also use the motors in the triggers for the two sides.

**After a try**, a small panel under the trick name shows what your sticks did beside a clean version: when you threw and how far, when you let go of the trigger, and how you came down. The one thing to change is marked. Settings > Riding turns it off or shows it only when something went wrong. The lessons measure what they teach in the same way.

**Tricks** are named by how you threw them, not only by how they turned: a diagonal throw backward is a rodeo, forward a misty, and more turns than that a cork. The score has height, difficulty, style (how long you held the grab, and how far you tweaked it) and landing. The text says why a landing was not clean. In a contest run, a repeated trick counts for less.

## Weight

The rider weighs 76 kg, and the board only does what that weight makes it do.

- **Turning.** Hold the left stick all the way over and the board comes round hard: 90 degrees takes 1.2 s at 29 km/h, 1.5 s at 43 km/h and 2.3 s at 79 km/h. A hard turn costs speed. Ease off and the edge bites again within half a second. Half stick is a long carve that keeps most of it, but it costs more the faster you go: above about 31 km/h the sidecut is too short for a clean turn and the edge scrapes. While the edge holds, nudge the left stick forward to tighten the arc or back to open it up. This works riding switch too. Push farther and you start a press. The body has to tip into the turn before the edge can pull, so changing edges takes about a third of a second. The turn presses you into your knees, and when you let it go the board springs back and you are light for a moment: that is the time to change edges or pop. On the keyboard, tap or briefly hold A or D to carve, and keep holding for a hard turn.
- **Legs.** The deeper you crouch, the higher you go: 43 cm on the flat from a full crouch, 11 cm from half of one. Over rollers, stay low on the crests and stand up through the dips: six of them well timed are worth 2 to 3 km/h. The wrong way round costs you speed.
- **Rails.** You have to jump onto them. Ride into the end of one and it stops the board, not you. The knees take the hit, the board bends over the steel, and you hear and feel the contact. You ride on from where you land: under the middle of the board or under the nose, straight, across or anything between. The balance is yours. On steel your weight slowly tips to one side, and the left stick pushes it back. It is a push and not a place, so let go before you are over the middle. Up or down presses the nose or tail, and the harder you press, the less you have left to balance with. The right stick is your shoulders: held all the way over they bring the board round under you, slowly, to open a slide or close it. A wind-up and throw as you pop spins you off, as far as you threw. To land across the rail, turn with your shoulders before you get there, or hold the left stick over while you are above it. The orange ring inside the left-stick circle shows where your weight is.
- **Other park pieces.** Ride straight up the ramp at a barrel, stump, cable drum or gas tank and the board hits it and throws you up: a bonk, with the nose or the tail if that is what touches. With a full pop you clear it. An S-rail swings one way and then the other, and your weight has to go with it. A gap jump has nothing between the lip and the landing, so check your speed. Banked turns carry you round if you ride up on the bank.
- **Spins and flips.** The game looks at the whole throw: where the stick started, where it went and how fast. From the middle out is a small throw, from edge to edge is a full one. Only the throw at the lip counts. The wind-up before it does nothing on its own, and neither does the stick springing back. It may come a little early or late. Direction sets the axis: sideways spins, up or down flips, diagonal corks. Off a 14 m jump at 37 km/h, letting go of a full wind-up is a 180, a throw from the middle is a 360 and a full throw is a 720. On Chill and Standard the rider then does what a rider does, tucking or opening up a little so that it comes round by the landing. If there is not enough air for a flip, they do not go for it, and the game says so. On Simulation what you throw is what you get.
- **Powder tracks.** On any mountain, find loose snow off the groomed run. Pull the left stick back slightly to float, or push it forward to dig in. Repeat your line to glide faster through packed snow with less spray. Cross the bank at the edge of the track to feel the extra drag. Snowfall and restarts soften the tracks. [How powder works](powder.md) explains the limits in tours and online rooms.
- **Snow.** What is under you matters. Groomed snow holds best. On ice the edge lets go early and braking takes more than twice as far. Hard snow chatters when you ask too much of it. In deep powder the board sinks until it is going fast enough to float, so keep your weight off the nose: press back a little, never forward. A crust carries you while you are light on it and breaks when you press. Slush brakes and gives way. The colder or warmer the day, the harder or wetter the groomed runs.
- **In the air.** Nothing pushes you round up there. The spin you leave the lip with is the spin you have. Tucking makes it faster and opening up makes it slower, and the air holds you back more the bigger you make yourself. Wind from the side carries you off the line, a headwind makes you come up short.
- **Landings.** Come down on the steep part of the landing with the board pointing the way you travel. A little off and the board skids round under you. Come down across the line and it depends on the edge: on the uphill edge you slide it out, on the downhill edge you get thrown. The knees can only take so much. Past that you end up on your seat or on a hand and lose speed, and past that you fall. Soft snow takes some of it for you, and landing with your legs already bent takes some away. Lean counts too. Over the nose costs speed and then throws you, in the back seat you sit down in the snow, and on one edge you are pulled round to that side before you can straighten up. Landed short or past it, hold LS over: on round is a revert, back the way you came a rewind, and the name goes on the trick.
- **Halfpipe.** Ride at each wall halfway between straight down and straight across. Stay low over the flat and stand up as the wall bends: that pump is where the height comes from. Keep the left stick in the middle in the air and you drop back in.
- **Falls.** After a fall, the game says what went wrong and by how much, for example how many degrees short you were. You get up at a spot with a clear way down.

## Lessons

Start with **Learn to ride**. The sixteen lessons go from edging to corks and the halfpipe at Genting, and end on a volcano in Kamchatka with three for steep ground: sideslip and stop, the jump turn, and a cliff with the snow you set loose coming after you.

## Difficulty

Settings > Riding has three assist levels. Chill forgives bad angles, hard landings and rough timing, and aims your jump at the rail. Standard is the default: it helps a little less, and you can slide off the side of a rail. Simulation corrects almost nothing for you. On a rail Chill keeps you up unless you push yourself off, on Standard you tip off in about a second and a half if you do nothing, and in Simulation sooner. **Spins and flips** and **Rails** can each be set to another level than the rest.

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

**Shovelling.** The four tools are Kicker, Side hit, Pile snow and Dig down. An outline shows what you are about to build. For a kicker, the panel shows the best run-in, how far you will fly and how hard the landing is. A 1.2 m kicker takes about ten seconds. Your digging stays on that mountain until you pick **Clear my digging** in the pause menu, and it carries over if you open the mountain in the editor. Kickers and side hits can be built anywhere on the whole mountain. Snow you pile, dig or pack far from the start lasts only until you ride on, and the editor takes only what stands on the first field.

**Mountain map.** The camera pulls out in steps to the whole run. Move the crosshair, zoom, and start anywhere, on your board, on foot or on a snowmobile. The black dots are jumps and rails: pick one to start above it. Save as many spawn points as you like.

**Snowmobile.** RT drives, LT brakes and reverses, LS steers and tips the nose in the air. Trees and heavy landings throw you off.

## Building

**Build a mountain** starts from a blank slope, a template or one of the real places. You can:

- place jumps, hips, rollers, pipes, spines, rails, boxes, logs, rocks and trees, and change their dimensions
- set down a ready-made line in one go: a row of rails, mixed jumps, stairs and bonks, a wood line, banked turns and more
- raise, lower, smooth, flatten and roughen the snow, and paint powder, ice and groomed runs
- plant or clear trees, reshape the mountain, and change the time of day and weather

Each jump shows the speed it needs, the speed riders arrive with, and how hard the landing is. **Ride into this** drops you in above it. Mountains are saved in the browser. **Copy code** gives you text that someone else can paste into their game.

## Rider and clothes

The rider is a rigged human model, and the jacket, trousers and hood were cut and draped over that body with a cloth simulation. The game blends between the draped shapes as the rider bends, so folds land where they would. Loose cloth also moves on its own: it flutters in the wind you make, floats at the top of a jump and drops on the landing. Ripstop, plain shell, denim and fleece each look like themselves, and snow sticks where you touched it, on boots and shins in powder, on your back after a fall, and shakes off as you ride.

**Rider and board** in the main menu has eleven outfits. **Cut** picks regular, baggy or extra baggy, and four sliders set jacket fit, jacket length, trouser fit and trouser length to anything in between. Then change any part: shell, anorak or hoodie with bibs; plain, check, camo or two-tone; helmet, beanie or hood; mitts or gloves; neck warmer up or down; a backpack or none; and the colours and board graphic. In a contest the rider always wears a helmet and leaves the pack at the start. Clothes do not change how the board rides.

### Accessories and hardware

**Accessories** come with the outfit, so choosing another outfit takes them off. Rows that cannot be used are hidden: there is no helmet row while you wear a beanie.

| Row | Choices |
| --- | --- |
| Helmet | Classic, Visor, Full face |
| Beanie | Cuffed, Pom-pom, Earflaps with braids that swing |
| Goggles | Framed, Frameless |
| Lens | Mirror, Smoke, Prism |
| Music | Headphones, over a beanie or round the neck |
| Action camera | On the head or on the chest. Under a hood it always goes on the chest |
| On the jacket | Lift pass, Radio with a shoulder microphone, Race bib with a number from 0 to 99 |
| Waist | Hip pack, Pocket chain. With a backpack on, the hip pack moves to the front |
| On the backpack | Shovel and probe, Rope and ice axe |

**Hardware** belongs to the board and stays when you change outfits.

| Row | Choices |
| --- | --- |
| Bindings | Two-strap, Step-in |
| Highback | Solid, Skeletal, Winged |
| Metal finish | Steel, Black, Gold, Oil slick |
| Boot closure | Dual dial, Laces |
| Stomp pad | Studs, Chevrons, Dots, Paw, None |
| Nose mount | None, Camera |
| Leash | None, Coiled |

Accessories, hip pack, race bib, sidewall and stomp pad have their own colours under **Gear colors**. Other riders in a room see all of it. In a contest the headphones, waist and backpack items stay at the start. None of it changes how the board rides, and the cameras do not record.

Use the buttons above the list for close-ups. The boot view lifts the cuffs so you can see the cable dials or laces.

### Board studio

Open **Rider and board → Board studio**. Start with the sample or pick **New** for a blank board. Click **Top** or **Base** and choose a PNG, JPEG or WebP file up to 16 MB. You can also drop an image onto either face. For a full bleed design, try a 384 × 1971 px portrait canvas with the nose at the top. Keep text away from the edges. **Show bindings** previews the footprint of your current stance on the top without printing it.

Drag the image to position it. **Fit** shows the entire image rectangle, **Fill** covers the face, and **Rotate 90°** turns the image and recentres it. The board outline trims the print. Transparent areas show the background colour. Use **Copy to base** or **Copy to top** to replace the other side with the current one.

**Save and equip** updates the design in this browser and puts it on your board. **Save a copy** creates a separate design and equips it. Pick a stock graphic under **Board** to take custom art off. Other players in a room see your stock graphic. Your computer keeps the artwork in browser storage, so export a backup before clearing site data or changing computers.

**Export** downloads an editable `.sidecut-board` file. It includes both full images, even outside the crop. Share only artwork you have permission to share. A friend can pick **Import board**, edit their own copy and choose **Save and equip**. Version 1 holds a name and two raster images with placement and background settings. There are no scripts, external resources or changes to the ride.

## Riding together

At [playsidecut.com](https://playsidecut.com) friends can ride the same mountain with you, and so they can on a small server of your own: [server/README.md](../server/README.md) says how, step by step. On a page from such a server the menu has one more entry, **Ride together**; everywhere else the game stays as it is and asks nobody for anything.

One of you opens a room and sends the link, or reads out its code of eight characters. Whoever opens the link lands on the same mountain, in the same weather, at the same hour. The host chooses the mountain, and everybody comes along. When the host leaves, the next one takes over. Jumps you shovel are there for the others, also for those who come later.

You see your friends as they are: their clothes and board, their tracks, their falls, on foot, with the shovel or on the snowmobile, and you hear them from where they are. A name stands over each head, and an arrow at the edge of the picture points to whoever you cannot see. Nobody bumps into anybody. In the list of riders you can ride to a friend, watch them through their own camera, mute them or hide them. While you ride, the keys 1 to 4, or the left stick pressed and then a direction on the d-pad, say NICE, WAIT, FOLLOW ME and DROPPING.

The host can start a **jam**, where everybody rides the same line for some minutes or runs and the best score counts, or a **race** with one start and gaps on the way. A pause never stops the others: your own rider comes to a stand while your menu is open.
