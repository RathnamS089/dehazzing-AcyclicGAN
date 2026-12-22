# Thrennel Downs

An original, explorable country of windy chalk hills, built with Three.js and custom GLSL. Four medieval towns, eight ruins and landmarks, an errand to carry between them, and a few things to fight. All terrain, plants, buildings, figures, animals and sounds are made in code; there are no image, model or audio assets.

## Run

From the repository root (needs Node 18 or later, no install step):

```bash
node windmeadow/serve.mjs
```

Then open <http://localhost:5178>. Pass another port as an argument if that one is busy. The world takes several seconds to build before the title clears.

## Controls

| Input | Action |
| --- | --- |
| WASD or arrows | Walk |
| Shift | Run |
| Space | Jump; hold in the air to glide |
| Drag, Q / E, scroll | Look around, zoom |
| F | Do what the prompt says: accept, talk, ring |
| M | Map and list of errands (pauses the game) |
| Click or J | Light strike; again to follow through |
| Right-click or K | Heavy strike |
| L | Guard. Raised at the last moment, it turns the blow and staggers the attacker |
| C | Dodge |
| 1 to 9, 0 | Change character |
| H | Hide or show the panels |

Settings hold wind, grass density, time of day, weather, quality and sound. "Let time pass" runs a full day in 10 minutes. Progress is kept in the browser; "Begin the journey again" clears it. In the address, `?hour=18.5` starts at a fixed time without loading saved progress, `?as=ilka` picks a character, `?quality=low` picks a quality (`low`, `medium`, `high`, or `ultra` for Painted).

## Places

| Place | What is there |
| --- | --- |
| Tarrow | Weavers on chalk terraces; thatched cottages, dye vats, and the Tall Loom |
| Overwend | A street of timbered houses built across a bridge; three watermills and a weighing tower |
| Sedgeholt | Reed houses on stilts joined by boardwalks; a mast of thirty lamps |
| Tollen | Bell-founders among the arches of a broken aqueduct; kilns, and the great bell Old Patience |
| The Quiet Minster | A roofless minster on the moor, and its ringer |
| Morrow Brow | The overlook where you begin, just after seven in the morning |
| Sunken Averley | The bell-towers of a drowned town, standing in the lake |
| Whorl Hill | A hill carved with chalk spirals |
| The Long Carry | A colossal broken aqueduct across the valley |
| The Nine Askers | A leaning ring of giant stone harps |
| Crookgate, the Lanternless Tower | A fallen gatehouse; a tower with an outside stair |
| Fallow Green | The camp below the brow, where the errand starts |

Roads join them all. Nine wind-harps are scattered across the land.

## The journey

Old Patience was cast without a tongue. Carry its fittings from Fallow Green through all four towns and the Minster, then ring it. Three small errands start with Pell Arkwright and Nib Lather in Overwend and Ansa Corrie by the highest harp. The red line on the map leads to the next step.

## Cast

All names, designs and lines are original to this project.

| Playable | Look | Moves |
| --- | --- | --- |
| 1 Oda Fennick, wanderer | Felt hat, ochre cape, coral scarf | Balanced |
| 2 Ilka Rushmere, kite-maker | Hair puffs, skirt of kite panels | Glides farthest |
| 3 Brannoc Dunmoor, shepherd | Broad, red-bearded, fleece mantle and crook | Slow; climbs, wades and hits hardest |
| 4 Fitch Larkin, courier | Small, windswept pale hair, satchel | Fastest runner, sharp turns |
| 5 Sennet Vale, harp-tuner | Very tall, long plum brocade coat, tuning fork | High, floating jumps |
| 6 Wrenna Thistlewick, wizard | Slouched patched hat, spectacles, copper curls, green brocade robe with hanging sleeves, a strap of coloured phials, clasped girdle-book, scroll case, amber-headed staff | Heavy strike throws a bolt of amber light |
| 7 Odrik Stonewhistle, dwarf | Ribbed helm with a nose-guard, ringed and plaited beard, coat of gilt-edged scales over mail, fur collar, keys and tools at the belt, etched-steel war hammer | Slowest and strongest; climbs very steep ground |
| 8 Isaura of Averley, princess | Jewelled crown, ringed plaits, laced crimson brocade gown, ermine collar, long chain girdle, blue mantle, slim ring-hilted sword | Quick light strikes, long lunge |
| 9 Ser Caddoc Harrowmere, knight | Sculpted model (see Credits): polished plate over mail, open bascinet, studded belt, jointed gauntlets, longsword that hangs in a scabbard until drawn | Armour takes a third off every blow |
| 0 Osmund Vael, archwizard | Three robes under a mantle of gilt leaves, high collar, horned moon-crown, white beard in ringed plaits, turning star-rings behind the shoulders, crescent staff | Floats when falling; heavy strike throws starfire |

- **On the downs:** Ibb Tansy, carter; Dorrie Pellam, flower-gatherer; Midge and Tolly Crewe, children; Quince Haddow, chalk-cutter; Ansa Corrie, sky-watcher; Wick Ollander, lamp-keeper; Nan Burrel, tea-keeper; Perrin Sloe, angler; Hesk Marl, ford-warden.
- **In the towns:** eight people each. They sleep, gather in the square, go to work and come home by the clock. Those with a part in the journey stay in the square: Hale Wenderby (Tarrow), Osk Tamber (Overwend), Edda Quill (Sedgeholt), Tilda Vance (Tollen).
- **Foes:** the Unrung, wardens who wear bells over their heads, as polearm wardens and sickle-carrying gleaners; and the Last Ringer, who fights with a bell's clapper.
- **Animals:** deer, hounds, thrums (woolly long-eared grazers), reedstriders (tall plumed waders), geese, ravens and paperwings (kite-shaped birds).

## How it works

- `world.js` bakes a 3.3 km square of height, roads and ground cover. `shared.js` holds the wind, light, shadow, haze and colour functions every material uses.
- `grass.js` draws the blades and `sim.js` runs two small GPU simulations for them: sway (each patch is a damped spring that lags a gust and springs back) and trampling (which recovers slowly).
- `post.js` finishes the picture: bloom, sunbeams, a filmic curve, and colour grading that follows the hour, the weather and the place. Painted quality adds a brush-dab filter.
- `vista.js` raises the great landmarks and the far ranges.
- `body.js`, `head.js` and `figure.js` build and animate people; `cast.js` dresses them, `heroes.js` dresses characters 6 to 0, and `spell.js` draws the wizards' bolts. `beasts.js` does the same for four-legged animals.
- `build.js` is the masonry and carpentry kit, `towns.js` the settlements, `woods.js` trees and boulders, `weather.js` the skies.
- `collide.js` is what is solid, `nav.js` finds routes through towns, `life.js` runs townsfolk and wildlife (horses and riding are switched off by `HORSES` near the top of its horse section).
- `player.js`, `foes.js` and `journey.js` are movement and combat, enemies, and the errand, map and interface. `audio.js` makes the sound.

## Performance

High is the default. On an Apple M2 it showed 60 fps on screen at the opening overlook, in a 1280 × 800 view (300 frames: median 16.7 ms, slowest 5% above 18.4 ms). The machine was busy, and the game had lowered its resolution to 1024 × 640 to hold that rate. Full resolution at 60 fps on an idle M2 is likely but has not been measured for this version.

Frame costs could only be timed while the machine was busy (another process was indexing files, and the GPU was about 80% occupied). The figures below are milliseconds per frame, each waiting for the GPU to finish, under that load. The version before the lighting and landmark work took 15.0 on the meadow in the same conditions, and 11.2 in earlier, lighter ones, so treat these as pessimistic. 60 fps allows 16.7 ms.

| Quality | Pixels | Overlook | Meadow |
| --- | --- | --- | --- |
| Painted | 2560 × 1600 | 31.4 | |
| High, before its resolution was trimmed by a tenth | 1920 × 1200 | 22.0 | 18.9 |
| Medium | 1472 × 919 | 17.7 | |
| Low | 1088 × 680 | 13.0 | |

If the rate stays below 50 fps the game lowers its resolution. Painted is for faster machines or still pictures.

## Known gaps

- Painted quality does not hold 60 fps on an M2.
- Each new character takes about a tenth of a second to build the first time you pick them.
- No touch or gamepad controls, no swimming (deep water is waded), and houses cannot be entered.
- Conversations are one line at a time with no choices.
- Gust fronts are clear nearby but subtle on distant hills.
- Steep chalk faces look soft close up, and far northern rock is plain.
- Loose cloth can still pass through a leg or prop in strong wind.
- Reedstriders and birds are simpler models than the people and other animals.
- Shadows reach about 60 m from a point just ahead of the player.

Three.js 0.188.0 is included in `vendor/` under its MIT licence.

## Credits

Ser Caddoc's model in `models/caddoc/` is based on ["knight"](https://sketchfab.com/3d-models/knight-b05342642ee1475985c746a5b64332fc) by [sanyaork](https://sketchfab.com/sanyaork), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: hidden body parts removed, textures resized and recompressed, skin weights moved to this game's skeleton, scabbard added. The credit must stay with the model wherever the game is shared.

`src/model.js` loads such models and shades them with the game's own light. The figure, movement and combat code is shared with every other character.
