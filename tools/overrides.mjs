// Hand-made corrections, keyed by OSM name. This is the place to fix what the sources get wrong.

// Heights in metres. The LiDAR is from 2014, so anything newer (or under construction) needs one here.
export const HEIGHT = {
  'New Engineering Building': 20, 'Seawolves Village': 20, 'Tabler Quad New Residential Hall': 20,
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
  [/simons center|laufer|ihub|wireless|advanced energy|discovery center|hilton|arena|advanced computational|new engineering/i, 'glass'],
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
  { text: ['EAST SIDE', 'DINING'], x: 1303.4, y: 884.8, up: 2.7, fg: '#5d5653', bg: '#b5b1ad' },
  { text: ['ROTH CAFE'], x: 1070.6, y: 1586.6, up: 4.7, fg: '#17181c', bg: '#f3f2ec', tiles: true },
];
// Free-standing things from the photos. `fill` scatters them over a named or numbered OSM area.
export const PROPS = [
  { t: 'umbrella', fill: 839169181, gap: 5.2 },
  { t: 'planter', x: 1291, y: 899 }, { t: 'shrub', x: 1294.5, y: 901 }, { t: 'shrub', x: 1288, y: 901.5 }, { t: 'shrub', x: 1297, y: 898 },
  { t: 'bikeRack', x: 1295, y: 883 }, { t: 'hallSign', x: 1296.5, y: 876 },
];
// Corrections to single OSM ways, by id.
export const WAYS = { 838045251: { k: 'deck', w: 4 } }; // the timber bridge to Roth Cafe
