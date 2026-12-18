// Hand-made corrections, keyed by OSM name. This is the place to fix what the sources get wrong.

// Buildings in OSM that are not built yet: left out of the game, so the ground shows what was there before.
export const SKIP = ['New Engineering Building'];

// Heights in metres. The LiDAR is from 2014, so anything newer (or under construction) needs one here.
export const HEIGHT = {
  'Seawolves Village': 10.5, 'Tabler Quad New Residential Hall': 15,
  'Athletic Indoor Practice Facility': 18, 'Institute for Advanced Computational Science': 9,
  'Kenneth P. LaValle Athletic Stadium': 7, 'Health Sciences': 4,
  'Tubman Hall': 20, 'New Computer Science': 15,
  'Hilton Garden Inn Stony Brook': 17, 'Frank Melville Jr. Memorial Library': 24,
  'Health Sciences Center': 14, 'Chemistry': 37,
};

// Facade styles are defined in src/styles.js. First match wins.
// "from photo" = matched to a photo of the building. [src] = material described in a published source; everything else is a best guess to be checked against photos.
export const STYLE = [
  [/wang center/i, 'wang'],                       // [src] brick + translucent white glass
  [/yang hall|lauterbur|devries/i, 'nobel'],      // [src] birch/red/orange/white/blue/grey aluminium panels
  [/hawrys/i, 'rec'],                             // [src] stacked red, grey and black panels
  [/new computer science/i, 'cedar'],             // [src] brick and cedar with glass atrium
  [/tubman|ch[aá]vez/i, 'chavez'],                // from photo: orange brick, pale metal top floor, white-framed bays
  [/stony brook union/i, 'modern'],               // [src] brick, stone, metal, glass
  [/earth & space/i, 'brutalist'],                // [src] beton brut
  [/health sciences tower|hospital tower|basic sciences tower/i, 'tower'],
  [/health sciences center|medical|hospital/i, 'hospital'],
  [/simons center|laufer|ihub|wireless|advanced energy|discovery center|hilton|arena|advanced computational/i, 'glass'],
  [/library|staller|administration$|social and behav|javits|physics|math tower|life sciences|molecular|educational comm|university hosp/i, 'concrete'],
  [/parking garage/i, 'garage'],
  [/stadium/i, 'stands'],
  [/cogen|stores|central serv|service group|warehouse|cooling|practice facility|water treat|freight farm/i, 'metal'],
  [/chapin|schomburg/i, 'tan'],
  [/cardozo|whitman|gershwin|hendrix|mount coll|roth cafe|hand coll|douglass|dreiser|sanger|toscanini coll|tabler center/i, 'quad'],
  [/chemistry|student activities|frey/i, 'modern'],
];

// Passport landmarks: [id, title, match, blurb]. match = OSM name, or [x, y] in world metres.
export const LANDMARKS = [
  ['mall', 'Academic Mall', [1150, 1140], 'The spine of West Campus. Everything is ten minutes from here, and you are always five minutes late.'],
  ['library', 'Melville Library', 'Frank Melville Jr. Memorial Library', 'Six stories and about 682,000 square feet in the middle of campus.'],
  ['zebra', 'Zebra Path', [1121, 1060], 'The striped path between Melville Library and Frey Hall.'],
  ['staller', 'Staller Steps', 'Staller Steps', 'A lawn of terraces beside the Staller Center. The unofficial campus living room.'],
  ['fountain', 'Academic Fountain', 'Academic Fountain', 'The round fountain by Administration, where The Brook begins.'],
  ['wolfie', 'Wolfie Statue', 'Wolfie Statue', 'The bronze Seawolf.'],
  ['sac', 'Student Activities Center', 'Student Activities Center', 'Food court, ballrooms, clubs.'],
  ['wang', 'Charles B. Wang Center', 'Charles B. Wang Center', 'Brick and white glass under an 80-foot octagonal tower modelled on a pagoda.'],
  ['union', 'Stony Brook Union', 'Stony Brook Union', 'Student services, on John S. Toll Drive.'],
  ['rec', 'Campus Recreation Center', 'Walter J. Hawrys Campus Recreation Center', 'Red, grey and black panels outside, treadmills inside.'],
  ['stadium', 'LaValle Stadium', 'Kenneth P. LaValle Athletic Stadium', 'Home of Seawolves football, soccer and lacrosse.'],
  ['arena', 'Island FCU Arena', 'Island Federal Credit Union Arena', 'Seawolves basketball.'],
  ['torus', 'Umbilic Torus', 'Umbilic Torus', "Helaman Ferguson's 24-foot bronze. Its single edge wraps around three times."],
  ['simons', 'Simons Center', 'Simons Center for Geometry and Physics', 'Geometry, physics and a cafe, joined to the Math Tower by a bridge.'],
  ['ess', 'Earth & Space Sciences', 'Earth & Space Sciences', 'Raw concrete with an observatory on the roof.'],
  ['javits', 'Javits Lecture Center', 'Jacob K. Javits Lecture Center', 'Lecture halls with almost no right angles.'],
  ['newcs', 'New Computer Science', 'New Computer Science', 'Brick, cedar and a three-floor atrium.'],
  ['frey', 'Frey Hall', 'Frey Hall', 'Old Chemistry, reborn in 2013 as a classroom-only building.'],
  ['roth', 'Roth Pond', 'Roth Pond', 'Home of the Roth Pond Regatta, raced every spring in cardboard boats.'],
  ['tabler', 'Tabler Community', 'Tabler Center for Arts, Culture, and Humanities', 'The quad on the hill. Your calves will know.'],
  ['kelly', 'West Side Dining', 'West Side Dining', 'Feeding Kelly and the west side of campus.'],
  ['eastside', 'East Side Dining', 'East Side Dining / Chávez Hall', 'Dining hall at the foot of Chávez Hall.'],
  ['lirr', 'Stony Brook LIRR', 'Stony Brook LIRR Station', 'Port Jefferson Branch. Change at Huntington.'],
  ['hospital', 'University Hospital', 'Hospital Tower', "Bertrand Goldberg's towers, visible from most of the Three Villages."],
  ['schiff', 'Ashley Schiff Preserve', 'Ashley Schiff Park Preserve', 'Woods in the middle of campus, named for a professor who loved them.'],
];

// ---- shape helpers (metres) ----
// A rectangle: centre, length along the bearing, depth across it. deg = bearing clockwise from east (the campus grid runs at about 9).
export function rect(cx, cy, len, dep, deg = 9) {
  const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), r = v => Math.round(v * 10) / 10;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [r(cx + s * len / 2 * ux - t * dep / 2 * uy), r(cy + s * len / 2 * uy + t * dep / 2 * ux)]);
}
// A ring sector: centre, inner and outer radius, from angle a0 to a1 (degrees clockwise from east, y down).
export function arc(cx, cy, r0, r1, a0, a1, n = 8) {
  const pts = [], r = v => Math.round(v * 10) / 10;
  for (let k = 0; k <= n; k++) { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; pts.push([r(cx + r1 * Math.cos(a)), r(cy + r1 * Math.sin(a))]); }
  for (let k = n; k >= 0; k--) { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; pts.push([r(cx + r0 * Math.cos(a)), r(cy + r0 * Math.sin(a))]); }
  return pts;
}

// Seawolves Village (opened 2025). From the architect's rendering: seven 3-storey modular bars, A to G, navy siding with white trim,
// pale grey low-pitched roofs, a lettered stair box at one end of each, and a lawn courtyard with umbrellas and a soccer goal.
// The aerial predates it and OSM maps only the outline of the whole site, so the layout is estimated.
// [letter, centre x, centre y, length, bearing]
const VILLAGE = [['A', 1265, 487, 46, 9], ['B', 1262, 517, 46, 9], ['C', 1258, 547, 40, 9], ['D', 1275, 350, 48, 9], ['E', 1290, 381, 66, 9], ['F', 1282, 411, 66, 9], ['G', 1229, 393, 40, 99]];
const villageParts = [], villageSigns = [];
for (const [L, x, y, len, deg] of VILLAGE) {
  const a = deg * Math.PI / 180, bx = x + (len / 2 + 3) * Math.cos(a), by = y + (len / 2 + 3) * Math.sin(a);
  villageParts.push({ s: L === 'F' ? 'seawolvesmain' : 'seawolves', h: 10.5, c: 'b9bdc1', roof: { t: 'gable', h1: 12.6 }, poly: rect(x, y, len, 14, deg) });
  villageParts.push({ s: 'seawolvesstair', h: 11.8, c: 'c4c7ca', poly: rect(bx, by, 6, 6, 9) });
  villageSigns.push({ text: [L], x: +(bx - .5).toFixed(1), y: +(by + 3).toFixed(1), up: 7.6, fg: '#ffffff', bg: '#26324f' });
}
villageSigns.push({ text: ['SEAWOLVES', 'VILLAGE'], x: 1282.5, y: 418.7, up: 4.3, fg: '#ffffff', bg: '#26324f' });

// Tabler Quad residence hall (opening 2030, PageThink). [src] 4 storeys, a West and an East Wing and a 5,000 sq ft commons.
// From the rendering: tan brick, a cream band at every floor, cream parapet, glass stair slots, and a one-storey glass and cedar
// pavilion in front. The wings follow the curve of the OSM outline; the split between them is a guess.
const TABLER = [742, 1625];

// ---- Buildings modelled from photos --------------------------------------------------------------
// A building listed here keeps its OSM footprint for collision and naming, but is drawn as these parts.
// poly: metres from the NW corner (same units as ?x=&y=). h: height in metres. c: roof color.
// thick: only the top `thick` metres are drawn, as an overhang you can walk under.
// roof: { t: 'wedge', a, b, h1 } falls from h at a to h1 at b; { t: 'hip' | 'gable', h1 } rises from h at the eaves to h1; { t: 'green' } lawn.
export const PARTS = {
  // Photo: East Side Dining from the south-west. Outline from the aerial. Heights estimated from the photo.
  'East Side Dining / Chávez Hall': [
    { s: 'chavezbrick', h: 5, c: '8a9a6a', roof: { t: 'green' }, poly: [[1340, 886], [1398, 894], [1392.5, 930.5], [1375.7, 929.1], [1358.1, 925.8], [1338, 922.5]] },
    { s: 'chavez', h: 20, c: 'dcdcdc', poly: [[1330.2, 864.6], [1407.2, 876.9], [1404.6, 893.5], [1341, 883.5], [1328, 880]] },
    { s: 'chavez', h: 20, c: 'e2e2e2', poly: [[1341, 881], [1355.5, 883.5], [1345.2, 938.3], [1327, 935.5], [1334, 905]] },
    { s: 'chavez', h: 20, c: 'e2e2e2', poly: [[1387, 889], [1401.5, 891], [1395, 947.5], [1374.5, 944.5]] },
    { s: 'esd', h: 11, c: 'e8e8e8', roof: { t: 'wedge', a: [1308, 870], b: [1326, 922], h1: 6.5 }, poly: [[1304.5, 876], [1308, 880.5], [1313.3, 888], [1318.2, 897], [1321.7, 906.5], [1324, 915], [1329.2, 914], [1330, 899], [1329.3, 888.5], [1328, 881], [1322.5, 874.5], [1317, 868]] },
    { s: 'chavezbrick', h: 7, c: 'e8e8e8', poly: [[1324, 915], [1325.5, 922.4], [1328, 922.4], [1329.2, 914]] },
    { s: 'fascia', h: 12.8, thick: 2.6, c: 'ececec', roof: { t: 'wedge', a: [1308, 870], b: [1326, 922], h1: 8 }, poly: [[1301, 875.4], [1306, 881.4], [1311.5, 889.4], [1316.5, 898.5], [1320, 907.5], [1322.5, 915.5], [1324.4, 923.2], [1328.8, 923.2], [1330.8, 912], [1331.4, 899], [1330.6, 888], [1329.2, 880], [1323, 873], [1317.5, 866]] },
    { s: 'vestibule', h: 6.4, c: 'a9a7a5', poly: [[1298.6, 879.4], [1308.2, 879.4], [1308.2, 884.6], [1298.6, 884.6]] },
  ],
  // Photo: Roth Cafe from the entrance bridge. Roof shapes and most heights from LiDAR.
  'Seawolves Village': villageParts,
  'Tabler Quad New Residential Hall': [
    { s: 'tablerhall', h: 15, c: 'c8c0b0', poly: arc(...TABLER, 56, 74, 196, 265, 7) },
    { s: 'tablerhall', h: 15, c: 'c8c0b0', poly: arc(...TABLER, 56, 74, 270, 334, 7) },
    { s: 'tablerglass', h: 5.6, c: '8f8a84', poly: arc(...TABLER, 37, 57, 250, 286, 4) },
  ],
  // Photos: West Side Dining from West Drive, and a Street View from the crosswalk at its south-east corner looking up the
  // entrance stairs (both mapped in OSM). Outline from OSM. Left to right: a glass box, the entrance canopy with the white tower
  // behind it, more glass, and the slanted white fin at the east tip (where LiDAR also peaks). The older block to the west is white panels.
  'West Side Dining': [
    { s: 'wsdwest', h: 9, c: 'dedfdf', poly: [[546.2, 1321.1], [545.5, 1324.5], [542.8, 1323.9], [539.8, 1327.5], [540.1, 1328.2], [537.6, 1329.9], [536.8, 1329.3], [535.8, 1330], [538.6, 1334], [535.4, 1336.1], [530.6, 1329.7], [526.8, 1332.4], [519, 1320.8], [516.8, 1322.2], [518.5, 1325], [510.8, 1330.7], [509, 1327.9], [506.6, 1329.6], [499.8, 1320], [502, 1318.4], [500.2, 1315.7], [509.9, 1308.4], [508.5, 1306.4], [516.3, 1300.8], [518.3, 1303.3], [522.4, 1298.5], [519.7, 1297.1], [524.2, 1288.4], [527.2, 1290], [528.2, 1288], [527.8, 1287.7], [532.4, 1279.2], [535.1, 1280.7], [536.5, 1278.2], [539.7, 1280], [546.9, 1284], [545.8, 1286.5], [548.4, 1288.1], [547.8, 1289.5], [547.8, 1289.6], [548.5, 1289.8], [548.9, 1293.3], [549.1, 1295.3]] },
    { s: 'wsd', h: 10.5, c: 'e4e5e5', poly: [[549.1, 1295.3], [554.4, 1298.4], [555.7, 1299.6], [556, 1301.4], [558.3, 1301.9], [558.2, 1302.8], [590.2, 1313.2], [583.2, 1323], [584, 1324.8], [585.5, 1328.4], [579.9, 1331.3], [574.3, 1334], [572.3, 1336.6], [572.1, 1336.5], [571.2, 1336], [568.1, 1339.9], [563.5, 1333.2], [563.2, 1332.8], [562.9, 1332.4], [561.9, 1332.9], [556.7, 1326], [553.5, 1328], [549.9, 1322.2], [546.2, 1321.1]] },
    { s: 'wsdwhite', h: 13.5, c: 'eeeeec', poly: rect(580.5, 1325.5, 6.5, 6, -27) },
    { s: 'wsdwhite', h: 18.5, c: 'eeeeec', roof: { t: 'wedge', a: [590.2, 1313.2], b: [576, 1308], h1: 10.6 }, poly: [[576.5, 1306.4], [590.2, 1313.2], [587.6, 1316.8], [575.6, 1311.2]] },
    { s: 'wsdcanopy', h: 5.4, thick: .7, c: 'c4c8ca', poly: rect(579.6, 1333.6, 11, 4.5, -27) },
    { s: 'wsdcanopy', h: 5.4, thick: .7, c: 'c4c8ca', poly: rect(569.4, 1340.6, 7, 3.5, -38) },
  ],
  'Roth Cafe': [
    { s: 'roth', h: 7.5, c: '6c6e73', poly: [[1077, 1575], [1105.5, 1578], [1102.9, 1588.7], [1100.9, 1603.7], [1092.3, 1602.6], [1092, 1605], [1082.4, 1603.4], [1082.8, 1600.7], [1073.8, 1599.4], [1076.1, 1583.9]] },
    { s: 'roth', h: 9.5, c: '85878c', roof: { t: 'gable', h1: 13.5 }, poly: [[1078.2, 1561.9], [1107, 1565.8], [1105.3, 1578.2], [1076.5, 1574.3]] },
    { s: 'roth', h: 8, c: '4b4f58', roof: { t: 'hip', h1: 12 }, poly: [[1105.5, 1576.7], [1115.3, 1578.1], [1113.7, 1590.1], [1103.8, 1588.7]] },
    { s: 'rothentry', h: 8, c: '4b4f58', roof: { t: 'hip', h1: 12 }, poly: [[1067.3, 1570.4], [1078, 1571.9], [1076.4, 1583.9], [1065.6, 1582.4]] },
    { s: 'canopy', h: 5.4, thick: .7, c: 'f0efea', poly: [[1065.8, 1582], [1076.2, 1583.4], [1075.8, 1586.4], [1065.4, 1585]] },
  ],
};
// Lettering on a facade: x, y = foot of the wall it hangs on, up = metres above the ground (bottom edge).
export const SIGNS = [
  ...villageSigns,
  { text: ['EAST SIDE', 'DINING'], x: 1303.4, y: 884.8, up: 2.7, fg: '#5d5653', bg: '#b5b1ad' },
  { text: ['ROTH CAFE'], x: 1070.6, y: 1586.6, up: 4.7, fg: '#17181c', bg: '#f3f2ec', tiles: true },
];
// Free-standing things from the photos. `fill` scatters them over a named or numbered OSM area.
export const PROPS = [
  { t: 'umbrellaPink', fill: [[1256, 431], [1299, 436], [1296, 462], [1253, 457]], gap: 7.5 },
  { t: 'goal', x: 1203, y: 444 },
  { t: 'bikeRack', x: 577.5, y: 1341 },
  ...[733, 736, 745.5, 748.5].map(x => ({ t: 'shrub', x, y: 1592 + Math.abs(x - 741) * .1 })),
  { t: 'umbrella', fill: 839169181, gap: 5.2 },
  { t: 'planter', x: 1291, y: 899 }, { t: 'shrub', x: 1294.5, y: 901 }, { t: 'shrub', x: 1288, y: 901.5 }, { t: 'shrub', x: 1297, y: 898 },
  { t: 'bikeRack', x: 1295, y: 883 }, { t: 'hallSign', x: 1296.5, y: 876 },
];
// Building footprints that outline a whole site: drawn by their parts, but you can walk between them.
export const OPEN = ['Seawolves Village', 'Tabler Quad New Residential Hall'];
// Ground that OSM does not have yet. AREAS: { k: area kind, poly }. PATHS: { k: way kind, w: width, p: points }.
export const AREAS = [
  { k: 'grass', poly: [[701, 1621], [709, 1615], [733, 1606], [754, 1605], [775, 1610], [790, 1616], [810, 1594], [806, 1584], [796, 1568], [782, 1557], [762, 1550], [740, 1549], [707, 1556], [692, 1566], [681, 1578], [670, 1606], [680, 1611]] },
  { k: 'grass', poly: [[1192, 425], [1306, 428], [1301, 470], [1186, 460]] },
];
export const PATHS = [
  { k: 'steps', w: 10, p: [[582, 1334], [585.6, 1341]] }, // West Side Dining entrance stairs, down to the West Drive crosswalk
  { k: 'footway', w: 4, p: [[740.5, 1589], [741, 1610]] },
  { k: 'footway', w: 3, p: [[1186, 464], [1300, 474], [1318, 478]] },
  { k: 'footway', w: 3, p: [[1236, 497], [1305, 508]] },
  { k: 'footway', w: 3, p: [[1232, 527], [1298, 537]] },
  { k: 'footway', w: 3, p: [[1244, 361], [1330, 374]] },
  { k: 'footway', w: 3, p: [[1244, 389], [1342, 404]] },
  { k: 'footway', w: 3, p: [[1244, 361], [1244, 464]] },
  { k: 'footway', w: 3, p: [[1300, 474], [1306, 432], [1335, 403]] },
];
// Corrections to single OSM ways, by id.
export const WAYS = { 838045251: { k: 'deck', w: 4 } }; // the timber bridge to Roth Cafe
