# Thrennel Downs

An original, explorable country of windy chalk hills under a painted sky, built with Three.js and custom GLSL. Six medieval towns, two adventurers' guilds, fifteen ruins and landmarks, camps and treasure to find, a party of companions to travel and fight beside, and one errand that runs from a quiet green to a lamp in the sea.

The land, grass, plants, houses, animals, sounds and most clothing are made in code. Several people and three great structures start from models by other artists, reshaped and shaded to match. See [Credits and licences](#credits-and-licences): **one part, the Sea Keep, is for non-commercial use only.**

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
| F | Do what the prompt says: talk, light or rest at a fire, open a chest, read a guild's board, help a companion up |
| M | Map, errand and contracts (pauses the game). Click a fire you have lit to travel there |
| Click or J | Light strike; again to follow through |
| Right-click or K | Heavy strike |
| L | Guard. Raised at the last moment, it turns the blow and staggers the attacker |
| C | Dodge |
| 1 to 9, 0 | Change to one of the first ten characters |
| [ and ] | Step through every character |
| H | Hide or show the panels |

Settings hold the full character list, wind, grass density, time of day, weather, quality and sound, and the credits. "Let time pass" runs a full day in 10 minutes. Progress is kept in the browser; "Begin the journey again" clears it. In the address, `?hour=18.5` starts at a fixed time without loading saved progress, `?as=ilka` picks a character, `?quality=low` picks a quality (`low`, `medium`, `high`, or `ultra` for Painted).

## Adventure

- **Rest fires.** Twenty-three wait to be lit. A lit fire heals you and your party, saves your progress, is where you wake if you fall, and joins the map as a place to travel to. Its sparks drift toward your next goal.
- **Party.** At a fire or a guild board, ask up to three of the other playable characters along. They keep out of your way, pick their own fights, guard, cast and quarrel. If one goes down, help them up. Change into a companion and the one you were takes their place.
- **Guilds.** The Guild of the Open Road in Harrowmarch and the Lamplit Company in Lastlight post five contracts each. Clearing camps and ruins earns renown and a better listing, from Unlisted to First Party.
- **Treasure.** Eleven chests hold more health, longer breath or a harder edge.
- **The ribbon.** Along the top of the view: compass points, the errand in red, contracts in gold, fires and nearby places.

## Places

| Place | What is there |
| --- | --- |
| Harrowmarch | The road-guild's town inside a ring of stakes: timbered houses under red tiles, the great guild hall, a practice yard, the First Party in stone |
| Lastlight | White houses under slate on the eastern shore; a striped lamp-tower, boats, and the second guild hall |
| Tarrow | Weavers on chalk terraces; thatched cottages, dye vats, and the Tall Loom |
| Overwend | A street of timbered houses built across a bridge; three watermills and a weighing tower |
| Sedgeholt | Reed houses on stilts joined by boardwalks; a mast of thirty lamps |
| Tollen | Bell-founders among the arches of a broken aqueduct; kilns, and the great bell Old Patience |
| Thornwatch | A fort that changed sides |
| The Kneeling King | A giant in stone, on one knee, with a court that will not leave |
| Barrow of Nine Doors | Eight of them are lies |
| Sallow Abbey | A roofless abbey and its choir |
| The Giant's Stair | It goes up |
| The Quiet Minster | A roofless minster on the moor, and its ringer |
| Morrow Brow, Fallow Green | The overlook where you begin, and the camp below it |
| Sunken Averley | The bell-towers of a drowned town, standing in the lake |
| Whorl Hill, The Long Carry, The Nine Askers | Chalk spirals; a colossal broken aqueduct; leaning stone harps |
| Crookgate, the Lanternless Tower | A fallen gatehouse; a tower with an outside stair |
| The Sea Keep | A lit window on a rock past the eastern shore. There is no way out to it, at first |

Six camps, nine wind-harps and a castle that crosses the sky on the back of a turtle are not in the table.

## The journey

Old Patience was cast without a tongue. Carry its fittings from Fallow Green through four towns and the Minster, then ring it, and see who was listening. Three small errands start with Pell Arkwright and Nib Lather in Overwend and Ansa Corrie by the highest harp. The red line on the map leads to the next step.

## Cast

| Playable | Role | Moves |
| --- | --- | --- |
| 1 Oda Fennick | Wanderer | Balanced |
| 2 Ilka Rushmere | Kite-maker | Glides farthest |
| 3 Brannoc Dunmoor | Shepherd | Slow; climbs, wades and hits hardest |
| 4 Fitch Larkin | Courier | Fastest runner, sharp turns |
| 5 Sennet Vale | Harp-tuner | High, floating jumps |
| 6 Wrenna Thistlewick | Mage | Heavy strike throws a bolt of red light |
| 7 Odrik Stonewhistle | Dwarf | Slowest and strongest; climbs very steep ground |
| 8 Isaura of Averley | Princess | Quick light strikes, long lunge |
| 9 Ser Caddoc Harrowmere | Forgotten Knight | Armour takes a third off every blow |
| Liriel Farrow | Elf ranger | Light and sure-footed; long jumps; heavy strike looses a bolt of green light |

The author's own copy has four more, whose models are not in this repository because the characters belong to other people. Without the files the game leaves them out and says nothing.

- **On the downs:** Ibb Tansy, carter; Dorrie Pellam, flower-gatherer; Midge and Tolly Crewe, children; Quince Haddow, chalk-cutter; Ansa Corrie, sky-watcher; Wick Ollander, lamp-keeper; Nan Burrel, tea-keeper; Perrin Sloe, angler; Hesk Marl, ford-warden; Elysavra, by the lake; the keeper of the tower.
- **In Harrowmarch:** Maud Ironwell, guildmaster; Bram Oxley, smith; Tansy Quillon, fencing-master; Hob Larder, innkeeper; Wat Farrier, saddler; Ysolde Marchbank, map-seller; Old Corporal Dace; Bix Oxley, a child.
- **In Lastlight:** Corin Shale, captain of the Lamplit Company; Marla and Tolliver Keel, boat-builders; Joan Tarrant, net-mender; Piers Gannet, fish-seller; Agnes Shoal, salt-wife; Gaffer Shoal; Minnow Tarrant, a child.
- **In the other four towns:** eight people each. Townsfolk sleep, gather in the square, go to work and come home by the clock. Those with a part in the journey stay in the square: Hale Wenderby (Tarrow), Osk Tamber (Overwend), Edda Quill (Sedgeholt), Tilda Vance (Tollen).
- **At the end of the road:** Maren Dusk, the last watcher.
- **Foes:** the Unrung, who wear bells over their heads, as polearm wardens, sickle-carrying gleaners and their captains; and the Last Ringer, who fights with a bell's clapper.
- **Animals:** deer, hounds, thrums (woolly long-eared grazers), reedstriders (tall plumed waders), geese, ravens and paperwings (kite-shaped birds).

## How it works

- `world.js` bakes a 3.3 km square of height, roads and ground cover. `shared.js` holds the wind, light, shadow, haze and colour functions every material uses.
- `grass.js` draws single blades and seed heads, and `tufts.js` the painted clumps that give the meadows their ragged outline: dark roots, straw mixed through green, tips that catch the sun. `sim.js` runs two small GPU simulations for them: sway (each patch is a damped spring that lags a gust and springs back) and trampling.
- `post.js` finishes the picture: bloom, sunbeams, a filmic curve, and colour grading that follows the hour, the weather and the place.
- `vista.js` raises the great landmarks and the far ranges; `sky.js` flies the castle; `keep.js` holds the Sea Keep, its road and its room.
- `body.js`, `face.js`, `head.js` and `figure.js` build and animate people; `cast.js`, `heroes.js` and `guests.js` dress them; `model.js` fits other artists' models to the same skeleton and light; `sculpt.js` loads the large structures. `beasts.js` makes the animals.
- `build.js` is the masonry and carpentry kit, `towns.js` the first four settlements, `wilds.js` the two guild towns, ruins, camps, fires and chests, `woods.js` trees and boulders, `weather.js` the skies.
- `collide.js` is what is solid, `nav.js` finds routes through towns, `life.js` runs townsfolk and wildlife.
- `player.js`, `foes.js`, `spell.js` and `party.js` are movement, enemies, magic and companions; `guild.js` is contracts, rest, treasure and the ribbon; `journey.js` the errand, map and interface. `audio.js` makes the sound.

## Performance

High is the default. The game lowers its own resolution whenever it falls below 50 fps and raises it again when there is room.

Measured on an Apple M2 with three companions along, waiting for the GPU to finish each frame: 10 to 14 ms at 1120 × 720, at six places including both new towns (60 fps allows 16.7 ms). At 1890 × 1215, the full size of High in a 1400 × 900 window, it took 17 to 21 ms at three of them, so expect the resolution to settle below full with a party. On-screen frame rate was not measured for this version.

## Known gaps

- Painted quality does not hold 60 fps on an M2.
- Elysavra and the keeper of the tower stand where they are and do not walk.
- Companions follow, jump and glide but do not plan routes; one who gets stuck reappears beside you.
- No touch or gamepad controls, no swimming (deep water is waded), and town houses cannot be entered.
- Conversations are one line at a time with no choices.
- Steep chalk faces look soft close up.
- Loose cloth can still pass through a leg or prop in strong wind.
- The Great Room is a scan of a real room, so mirrors, glass and thin chair legs are ragged up close.

## Credits and licences

Three.js 0.188.0 is included in `vendor/` under its MIT licence.

These models were adapted for the game: reduced, re-skinned to its skeleton where they move, textures resized and recompressed, some parts removed or recoloured. The credits must stay with them wherever the game is shared, and they are also shown in the game under "Thanks and licences".

| In the game | Folder | Original | Artist | Licence |
| --- | --- | --- | --- | --- |
| Faces and hair of most people | `models/mishu` | [Mishu](https://sketchfab.com/3d-models/none-d81f585fe0e04869a8943f7bed423647) | ryanwheeler7321 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Odrik Stonewhistle | `models/odrik` | [Dwarf Blacksmith](https://sketchfab.com/3d-models/dwarf-blacksmith-e48bfff956ef483cb987890dc856c8b5) | JanPohl | CC BY 4.0 |
| Ser Caddoc Harrowmere | `models/knight` | [The Forgotten Knight](https://sketchfab.com/3d-models/none-d14eb14d83bd4e7ba7cbe443d76a10fd) | dark_igorek | CC BY 4.0 |
| Liriel Farrow | `models/elf` | [Elf Girl](https://sketchfab.com/3d-models/none-52f2e84961b94760b7805c178890d644) | yellow09 | CC BY 4.0 |
| Elysavra | `models/lady` | [Elysavra, the Emerald Court Princess](https://sketchfab.com/3d-models/elysavra-the-emerald-court-princess-888290bef223497ca7e00d1fc0d43ead) | 6 (Atahan3D) | CC BY 4.0 |
| The keeper of the tower | `models/keeper` | [Wizard](https://sketchfab.com/3d-models/wizard-d7309f0f6200411ab872aed55570a13b) | salman_ali | CC BY 4.0 |
| The castle on the turtle | `models/sky` | [Floating Castle](https://sketchfab.com/3d-models/none-1e157bab3a4042eb834ca07d73aa28ce) | shahriyarshahrabi | CC BY 4.0 |
| The Great Room | `models/room` | [The Great Drawing Room](https://sketchfab.com/3d-models/none-feb9ad17e042418c8e759b81e3b2e5d7) | The Hallwyl Museum | CC BY 4.0 |
| The Sea Keep | `models/seakeep` | [Sea Keep "Lonely Watcher"](https://sketchfab.com/3d-models/none-09a15a0c14cb4accaf060a92bc70413d) | Artjoms Horosilovs | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |

**The Sea Keep may not be used commercially**, and the adapted files in `models/seakeep` are shared under the same CC BY-NC-SA 4.0 licence. To use the game commercially, take that folder out first; the game runs without it, but the last step of the journey will have no tower.
