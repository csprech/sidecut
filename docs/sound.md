# Sound

[Front page](../README.md) · [Manual](manual.md) · [Mountains](mountains.md) · [Graphics](graphics.md) · **Sound** · [Development](development.md) · [Credits](credits.md) · [Your own server](../server/README.md)

The sound is worked out while you ride, from the same numbers that move the board. There is no music and no loop.

- **Snow.** Edge angle, load, slip, speed, hardness and depth set how loud and how bright it is. On a groomed run the base makes a steady swish. Crossing the ribs adds a soft vibration that follows your speed across the slope. A held edge hisses, a skid roars, ice scrapes and chatters, and powder rushes softly. The board goes quiet in the air. Crust hisses while it holds and breaks in plates. Spring snow is low and wet, stones scratch through a thin cover, and water sprays and splashes.
- **Contacts.** Board, rails, body and helmet are things that ring. The faster you come down, the heavier the landing. Hard snow answers with a sharp slap. Powder gives way more slowly, with a low thump and a rush of displaced snow.
- **Rails.** A steel rail has the notes of its length, its legs and its wall. Which of them answer depends on where you are on it, how hard you press and how much of the board lies on it: flat it is dull, across it or on one end it rings. A big pipe booms, a box is dull, a log knocks. The rail rings on behind you, where you left it.
- **Air.** Wind grows about 13 dB each time the airspeed doubles and is duller under a hood or a helmet. The ear that faces it hears least, the one in the lee hears more and lower. It is weaker behind a ridge, between trees and when you crouch, and drops away at the top of a big jump.
- **Two ears.** Nose and tail, your clothes, the rail, the snowmobile, the helicopter, the lift, people, waves on the shore and avalanches all sound from where they are, with the delay between the ears, the shadow of the head and the colour of the outer ear. Air takes the highs from far sounds, more or less by temperature and humidity. Behind a ridge or a house a sound comes over the edge, and duller.
- **The mountain answers.** Rays over the terrain find the walls around you. A cliff across the valley gives a landing back after the right time and from its side, pipes and couloirs flutter, fresh snow and forests swallow, and an open bowl gives nothing back.
- **Places.** The wind hisses in the needles from where the forest stands, trunks rush past and throw the sound of your board back from their side, birds call in calm weather, chairs rattle over lift towers, and people at the finish cheer a landing and gasp at a fall. An avalanche is as loud as it is big, near and fast, and dies away as it comes to rest. A storm swallows whatever is far away. Boots squeak when the snow is colder than about 5 degrees below zero.
- **Mix.** Blows, steel and falls are heard first: wind and snow give way to them for a moment. Nothing else is turned up or down, and the peaks stay under -1 dB.
- **Replays** play the ride again from where the camera is, with distance, delay and pitch.

Settings > Sound has a choice between headphones and speakers, a volume for everything and one each for the board, the wind, the surroundings and the interface. Low graphics use a simpler sound with one place for the whole board.

`src/audio/dsp.js` makes the sound and knows nothing about the game, `src/audio/place.js` brings each sound to the two ears, `src/audio/echoes.js` finds the walls, what lies behind a ridge and the shore, `src/audio/forest.js` finds the trees, `src/audio/listen.js` reads the game, and `src/audio.js` joins them in an audio thread. `tools/sound/pack.py` builds `assets/sound` from field recordings, all CC0 and listed in `assets/sound/README.txt`.
