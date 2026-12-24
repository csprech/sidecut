Sound files of Sidecut

tex.png    How recorded snow, steel and cloth flicker: 7 textures, 20 frequency bands each, 500 values a second.
           There is no recorded sound in it. The game puts fresh noise through these levels.
hits.png   Short one-off sounds, 8-bit mu-law, one byte per sample.
index.json Where each sound starts, how long it is, its sample rate and level.

The two pictures are ordinary 8-bit grey PNG files, so any web server can send them. tools/sound/pack.py makes all three.

Every recording below is from freesound.org and was released by its maker under Creative Commons Zero (CC0 1.0,
https://creativecommons.org/publicdomain/zero/1.0/). No credit is required. Here it is anyway. The address of each one is
https://freesound.org/s/<number>/

Textures
  667729  Snowboard_Sequence_Mono, Nox_Sound                    gliding, skidding
  567839  Alpine_ski_POV, Lydmakeren                            carving
  570990  ice scrapes, TRP                                      ice
  718116  plastic toy sled pulled, ilmari_freesound             soft snow
  828603  Metal_Pipe_Slide_Bright, LamaMakesMusic               sliding on steel
  386797  flag_flap_2, RichieMcMullen                           loose cloth in the wind

One-off sounds
  613849  Footsteps_Mountain_Boots_Snow, Nox_Sound              steps
  376186  Squeaky Snow, GordoH                                  steps in the cold
  773740  Footsteps Snow 2, Vrymaa                              steps in soft snow
  268056  metal shovel into icy snow, jobel0092                 shovel going in
  775012  Snow - Dig, Vrymaa                                    shovel lifting, patting down
  519453  Snowboard Binding Strap, andriiperevodchyk            straps
  573134  snowboard straps, fleurescence                        straps
  844843  workout breathing, TSP-Talk                           breath
  675102  S11-28 Outdoor crowd, craigsmith                      cheering
  455659  applause, kyles                                       clapping
  763875  crowd gasping, ShangusBurger                          gasps
  764102  crowd gasping, ShangusBurger                          gasps
  324898  Crowd shock, deleted_user_2104797                     gasps
  834339  Outdoors Walla, IENBA                                 far voices
  500645  skiers whoop, betchkal                                whoops
  519591  Common Raven, Nivatius                                raven
  703254  Black Capped Chickadee, nfrae                         chickadee
  519459  Passing Chairlift Tower, andriiperevodchyk            lift tower

Everything else (wind, landings, rails, falls, engine, echoes, start tone, menu clicks) is worked out while the game runs, in
src/audio/dsp.js.
