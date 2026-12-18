# Seawolf Sim
https://ngaitim.github.io/sbucampus/
A pixel-art walk around Stony Brook University that runs in the browser. Unofficial fan project.

![The Academic Mall in Seawolf Sim, with Melville Library behind](assets/screenshot.png)

**To play:** open `index.html`. There is nothing to install and no server to run. To host it, upload the folder (without `tools/`) to any static host, such as GitHub Pages.

| Key | Does |
|---|---|
| WASD / arrows, Shift | walk, run (or hold the mouse or a finger) |
| M, J, C | map and directions, landmark passport, class dash |
| F | fly (and F again to land) |
| P | character: hair, headwear, glasses, clothes, backpack, cape |
| B, E, O | bike, catch a bus at a stop, options (season, time of day) |

For testing, jump anywhere with `index.html?play=1&x=1436&y=1070&season=spring&hour=20`. `x` and `y` are metres from the north-west corner.

In spring, from 10 AM to 5 PM, the Roth Regatta is on: cardboard boats race from the south end of Roth Pond to the finish banner at the north end, in two-minute heats while crowds watch from the banks. Try `index.html?play=1&season=spring&hour=12&x=1096&y=1505`.

## Where the campus comes from

| Source | Used for |
|---|---|
| OpenStreetMap | building footprints, paths, roads, parking, lamps, benches, entrances, bus stops |
| USGS LiDAR, Long Island 2014 | building heights, position and height of about 39,000 trees |
| USGS 3DEP elevation | hill shading, altitude, walking speed on slopes |
| USGS NAIP aerial imagery | roof colors; removing trees cleared since 2014 |
| Your photos and renderings | East Side Dining, Roth Cafe, West Side Dining, Seawolves Village, Tabler Quad residence hall |

Map data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). Keep the on-screen credit. USGS data is public domain. Fonts: Pixelify Sans and VT323, SIL OFL (licenses in `assets/`).

## Modelling a building from a photo

Photos taken facing north match the game camera, which looks north, so the walls they show are the ones drawn on screen.

1. In `tools/overrides.mjs`, add the building's OSM name to `PARTS`. Its footprint is kept for collision and naming, and is drawn as the parts you list: low wings, towers, sloped roofs (`wedge`, `hip`, `gable`) and overhangs (`thick`).
2. Get outlines from the aerial photo, in metres. `?x=&y=` and the game's minimap use the same units.
   `rect()` and `arc()` at the top of the parts section make rectangles and curved wings. If the OSM outline covers a whole site rather than one building, add its name to `OPEN` so you can walk between the parts, and use `AREAS` and `PATHS` for lawns and paths OSM does not have yet.
3. Add lettering to `SIGNS` and furniture to `PROPS`. To fix a single path, add its OSM way id to `WAYS`.
4. If it needs a new wall pattern, add a function to `src/styles.js`.
5. Run `npm run build` in `tools/`.

## Known guesses

- **Matched to photos.** East Side Dining, Roth Cafe and West Side Dining. The West Side Dining photos show only the side facing West Drive, so the rest of that building is a guess.
- **Matched to renderings.** Seawolves Village and the Tabler Quad residence hall. The aerial photo predates both and OSM maps only the outline of each site, so where each building stands is estimated. For Tabler, the four storeys, the two wings and the commons follow the builder's project page; the rest comes from the rendering.
- **Facades.** Only lines marked `[src]` in `tools/overrides.mjs` follow a published description. The other materials and all window layouts are guesses until checked against photos.
- **Newer buildings.** Anything built after the 2014 LiDAR has a hand-entered height in the same file. Buildings OSM lists that are not built yet go in `SKIP` (currently the New Engineering Building), and the site shows its trees instead.
- **Trees.** Fall colors and most evergreens are random. Trees removed or planted since 2014 will be wrong.
- **Wang Center tower.** Its height is published; its exact spot on the roof is not mapped.
- **Class dash.** The pairing of courses with buildings is invented.

## Code

| File | Job |
|---|---|
| `src/world.js` | draws the world in 256 px chunks with depth and collision; path finding |
| `src/styles.js` | facade patterns, one function per style |
| `src/sprites.js` | trees, vehicles, props and sign lettering, all drawn in code |
| `src/people.js` | characters and the wardrobe |
| `src/regatta.js` | the Roth Regatta: course, heats, crowd and banner |
| `src/game.js` | camera, lighting, people, traffic, input, quests, panels |
| `src/map.js` | full map and minimap |
| `tools/overrides.mjs` | **edit this to correct a building**: height, style, landmark text |
| `data/campus.js` | generated, do not edit |

Scale is 4 px per metre on the ground and 3.5 px per metre of height.

## Rebuilding the map data

Only needed after editing `tools/`, or to pick up new OpenStreetMap edits. Requires Node 20.11 or later.

```
cd tools
npm install
npm run fetch    # about 260 MB into tools/cache; delete cache/osm.json to refresh the map
npm run build    # writes data/campus.js
```
