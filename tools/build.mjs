// tools/cache/* -> data/campus.js. Coordinates are decimetres from the NW corner, y pointing south.
import fs from 'node:fs';
import path from 'node:path';
import { SIZE, project } from './area.mjs';
import { readTiff } from './tiff.mjs';
import { HEIGHT, STYLE, LANDMARKS, PARTS, SIGNS, PROPS, WAYS, OPEN, AREAS, PATHS, SKIP } from './overrides.mjs';

const C = f => path.join(import.meta.dirname, 'cache', f);
const [W, H] = SIZE;
const osm = JSON.parse(fs.readFileSync(C('osm.json'), 'utf8'));
const els = osm.elements;
const dem = readTiff(C('dem.tif')), naip = readTiff(C('naip.tif'));
const lb = fs.readFileSync(C('lidar.bin'));
const hi = new Float32Array(lb.buffer.slice(lb.byteOffset, lb.byteOffset + W * H * 4));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function ground(x, y) {
  const fx = clamp(x / W * dem.w - .5, 0, dem.w - 1.001), fy = clamp(y / H * dem.h - .5, 0, dem.h - 1.001);
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, D = dem.data, k = j * dem.w + i;
  return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + dem.w] * (1 - u) + D[k + dem.w + 1] * u) * v;
}
const pt = p => project(p.lon, p.lat);
const dm = pts => pts.flatMap(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]);
const inside = (x, y, m = 0) => x >= -m && y >= -m && x < W + m && y < H + m;
const bbox = r => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
const area = r => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

function joinRings(ways) {
  const left = ways.filter(w => w.length > 1).map(w => w.slice()), out = [], eq = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < .02;
  while (left.length) {
    let r = left.pop();
    for (let again = true; again && !eq(r[0], r[r.length - 1]);) {
      again = false;
      for (let i = 0; i < left.length; i++) {
        const w = left[i], e = r[r.length - 1];
        if (eq(w[0], e)) r = r.concat(w.slice(1)); else if (eq(w[w.length - 1], e)) r = r.concat(w.slice().reverse().slice(1)); else continue;
        left.splice(i, 1); again = true; break;
      }
    }
    if (r.length > 3) out.push(r);
  }
  return out;
}
function rings(e) {
  if (e.type === 'way') return e.geometry && e.geometry.length > 3 ? [e.geometry.map(pt)] : [];
  const g = role => (e.members || []).filter(m => m.type === 'way' && m.geometry && (role === 'inner') === (m.role === 'inner')).map(m => m.geometry.map(pt));
  return [...joinRings(g('outer')), ...joinRings(g('inner'))];
}
// Even-odd scanline fill on the 1 m grid.
function fill(rs, cb) {
  const b = bbox(rs.flat());
  for (let y = Math.max(0, b[1] | 0); y < Math.min(H, b[3] + 1); y++) {
    const xs = [], yc = y + .5;
    for (const r of rs) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if (p[1] > yc !== q[1] > yc) xs.push(p[0] + (yc - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - .5)); x < Math.min(W, xs[k + 1] - .5); x++) cb(x, y, y * W + x);
  }
}
const noTree = new Uint8Array(W * H);
function strokeBlock(pts, rad) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay)) || 1, R = Math.ceil(rad);
    for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= rad * rad && inside(x + dx, y + dy)) noTree[((y + dy) | 0) * W + ((x + dx) | 0)] = 1; }
  }
}

const HOUSE = new Set(['house', 'shed', 'garage', 'detached', 'residential', 'garages', 'carport', 'hut']);
const out = { size: SIZE, areas: [], ways: [], buildings: [], lamps: [], benches: [], stops: [], bikes: [], pois: [], doors: [], art: [], landmarks: [] };

// ---- areas -------------------------------------------------------------
function areaKind(t) {
  if (t.leisure === 'stadium') return null;
  if (t.highway === 'pedestrian' || t.highway === 'footway' && t.area === 'yes' || t.leisure === 'outdoor_seating') return 'plaza';
  if (t.highway && t.area === 'yes') return 'road';
  if (t.amenity === 'fountain') return 'fountain';
  if (t.amenity === 'parking' && !/underground|multi-storey/.test(t.parking || '')) return 'parking';
  if (t.amenity === 'parking_space') return 'space';
  if (t.natural === 'water') return t.water === 'basin' || t.intermittent === 'yes' ? 'basin' : 'water';
  if (t.leisure === 'swimming_pool') return 'water';
  if (t.leisure === 'track') return 'track';
  if (t.leisure === 'pitch') {
    const s = t.sport || '';
    if (/tennis|basketball|racquet/.test(s)) return /basket/.test(s) ? 'court-basketball' : 'court-tennis';
    if (/beach|volley/.test(s)) return 'sand';
    if (/american_football/.test(s)) return 'turf-football';
    if (/soccer/.test(s) || /turf/.test(t.surface || '')) return 'turf-soccer';
    return 'pitch';
  }
  if (t.leisure === 'bleachers') return 'bleachers';
  if (t.leisure === 'garden') return 'garden';
  if (t.leisure === 'golf_course') return 'grass';
  if (t.natural === 'wood' || t.landuse === 'forest') return 'wood';
  if (t.natural === 'sand' || t.surface === 'sand') return 'sand';
  if (t.landuse === 'construction') return 'dirt';
  if (['grass', 'meadow', 'recreation_ground', 'village_green'].includes(t.landuse) || ['park', 'playground'].includes(t.leisure) || t.natural === 'grassland') return 'grass';
  if (t.man_made === 'bridge') return null;
  return null;
}
// Sites drawn from renderings replace whatever OSM still has inside them (old courts, for instance).
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const sites = els.filter(e => e.tags?.building && OPEN.includes(e.tags.name)).flatMap(e => rings(e).slice(0, 1));
const ORDER = ['grass', 'wood', 'basin', 'garden', 'pitch', 'sand', 'dirt', 'water', 'track', 'turf-soccer', 'turf-football', 'court-tennis', 'court-basketball', 'parking', 'road', 'plaza', 'space', 'bleachers', 'fountain'];
for (const e of els) {
  const t = e.tags; if (!t || e.type === 'node' || t.building || t['building:part'] || t.tunnel) continue;
  const closed = e.type === 'relation' || e.geometry && e.geometry.length > 3 && e.geometry[0].lat === e.geometry.at(-1).lat && e.geometry[0].lon === e.geometry.at(-1).lon;
  if (!closed || (t.highway && t.area !== 'yes' && e.type === 'way')) continue;
  const kind = areaKind(t); if (!kind) continue;
  const rs = rings(e); if (!rs.length) continue;
  const b = bbox(rs.flat()); if (b[2] < 0 || b[3] < 0 || b[0] > W || b[1] > H) continue;
  if (/court|pitch|turf/.test(kind) && sites.some(r => inRing(r, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2))) continue;
  out.areas.push({ k: kind, r: rs.map(dm), z: ORDER.indexOf(kind), a: area(rs[0]), ...(t.name ? { n: t.name } : {}) });
  if (!['grass', 'wood', 'garden', 'basin', 'plaza'].includes(kind)) fill(rs, (x, y, i) => { noTree[i] = 1; });
}
for (const a of AREAS) { const r = [...a.poly, a.poly[0]]; out.areas.push({ k: a.k, r: [dm(r)], z: ORDER.indexOf(a.k), a: area(r) }); }
// Bigger areas first inside a layer, so that a lawn in a wood is drawn on top of the wood.
out.areas.sort((a, b) => (a.z <= 1 && b.z <= 1 ? 0 : a.z - b.z) || b.a - a.a);
for (const a of out.areas) { delete a.z; delete a.a; }

// ---- ways --------------------------------------------------------------
const WIDTH = { trunk: 8.5, trunk_link: 6, primary: 9, primary_link: 6, secondary: 9, tertiary: 8, tertiary_link: 6, unclassified: 7, residential: 7, service: 5, pedestrian: 5, cycleway: 3, footway: 2.2, path: 1.5, steps: 3 };
for (const e of els) {
  const t = e.tags; if (!t || e.type !== 'way' || !e.geometry || t.building) continue;
  let k = null, w = parseFloat(t.width) || 0;
  if (t.highway && WIDTH[t.highway] && t.area !== 'yes') {
    k = t.highway; const hw = k;
    if (['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'tertiary', 'tertiary_link', 'unclassified', 'residential'].includes(hw)) k = ['unclassified', 'residential'].includes(hw) ? 'street' : 'road';
    if (!w) { w = WIDTH[hw]; if (t.service === 'driveway') w = 3.6; if (t.service === 'parking_aisle') w = 5.5; if (t.footway === 'crossing') w = 3; if (t.footway === 'access_aisle') continue; }
    if (t.footway === 'crossing' && t.crossing !== 'unmarked') k = 'crossing';
    if (t.name === 'Zebra Crossing') { k = 'zebra'; w = 5; }
    if (/ground|dirt|earth|grass|gravel|wood/.test(t.surface || '') && k !== 'steps') k = k === 'service' ? 'track' : 'path';
    if (k === 'pedestrian') k = 'footway';
  } else if (t.railway === 'rail') { k = 'rail'; w = 1.5; }
  else if (t.railway === 'platform') { k = 'footway'; w = 3; }
  else if (['fence', 'wall', 'retaining_wall', 'hedge'].includes(t.barrier)) { k = t.barrier === 'retaining_wall' ? 'wall' : t.barrier; w = k === 'hedge' ? 1 : .4; }
  if (WAYS[e.id]) ({ k, w } = WAYS[e.id]);
  if (!k) continue;
  const pts = e.geometry.map(pt), b = bbox(pts); if (b[2] < -10 || b[3] < -10 || b[0] > W + 10 || b[1] > H + 10) continue;
  const tun = t.tunnel && t.tunnel !== 'no' || t.covered === 'yes' || t.highway && +t.layer < 0 ? 1 : 0; // layer -1 = passes under a building
  const o = { k, w: Math.round(w * 10), p: dm(pts) };
  if (t.name) o.n = t.name; if (tun) o.t = 1; if (t.bridge && t.bridge !== 'no') o.b = 1; if (t.oneway === 'yes') o.o = 1;
  if (t.access === 'private' || t.service === 'driveway') o.x = 1;
  out.ways.push(o);
  if (!tun && !['fence', 'wall', 'hedge'].includes(k)) strokeBlock(pts, w / 2 + .6);
}
for (const p of PATHS) { out.ways.push({ k: p.k, w: Math.round(p.w * 10), p: dm(p.p) }); strokeBlock(p.p, p.w / 2 + .6); }
const WZ = ['rail', 'track', 'path', 'service', 'street', 'road', 'footway', 'cycleway', 'steps', 'zebra', 'crossing', 'deck', 'hedge', 'fence', 'wall'];
out.ways.sort((a, b) => WZ.indexOf(a.k) - WZ.indexOf(b.k));

// ---- buildings ---------------------------------------------------------
const missing = [];
for (const e of els) {
  const t = e.tags; if (!t || e.type === 'node') continue;
  const part = t['building:part'] && t.name; // the three named hospital towers
  if (!t.building && !part) continue;
  const rs = rings(e); if (!rs.length) continue;
  const b = bbox(rs.flat()); if (b[2] < 0 || b[3] < 0 || b[0] > W || b[1] > H) continue;
  if (SKIP.includes(t.name)) continue;
  const name = HOUSE.has(t.building) ? '' : (t.name || '');
  const isHouse = HOUSE.has(t.building) || t.building === 'yes' && !t.name && area(rs[0]) < 260;
  const hs = [], col = [[], [], []]; let cells = 0;
  fill(rs, (x, y, i) => { cells++; noTree[i] = 1; if (hi[i] > -900) hs.push(hi[i] - ground(x, y)); for (let k = 0; k < 3; k++) col[k].push(naip.data[(y * naip.w + x) * naip.spp + k]); });
  hs.sort((a, b) => a - b);
  let h = hs.length ? hs[hs.length * .55 | 0] : 0;
  const lv = parseFloat(t['building:levels']);
  if (HEIGHT[name]) h = HEIGHT[name];
  else if (h < 2.2 || h > 100) { if (cells > 150 && !isHouse) missing.push(name || e.id); h = lv ? lv * 3.6 : isHouse ? 5 : 4; }
  if (isHouse) h = clamp(h, 2.4, 9);
  if (cells < 60 && !HEIGHT[name]) h = Math.min(h, 4); // kiosks and containers: LiDAR hits the trees over them
  const med = col.map(c => c.length ? c.sort((a, b) => a - b)[c.length >> 1] : 130);
  let style = t.building === 'construction' ? 'construction' : (STYLE.find(([re]) => re.test(name)) || [])[1]
    || (isHouse ? (t.building === 'shed' || t.building === 'garage' ? 'shed' : 'house') : t.building === 'bridge' ? 'bridge' : t.building === 'parking' ? 'garage' : /roof|carport|shelter/.test(t.building) || t.amenity === 'shelter' ? 'shelter' : 'brick');
  if (t.amenity === 'shelter' || t.shelter_type || /^(West [A-Z]|South Campus|South P Lot|Kelly|Greeley|Nobel|Roosevelt|Life Sciences|Circle Road|H Quad|Gym Road|Administration|Chapin|Roth\/Tabler|Tabler Steps|North P Lot|Benedict|Engineering Drive Loop|Health Sciences)$/.test(name) && cells < 60) { style = 'shelter'; h = 2.8; }
  if (style === 'bridge') h = clamp(h, 5, 12);
  const o = { h: Math.round(h * 10), s: style, c: med.map(v => v.toString(16).padStart(2, '0')).join(''), r: rs.map(dm) };
  if (name && style !== 'shelter') o.n = name;
  if (part) o.part = 1;
  if (PARTS[name]) { // keep the footprint for collision and naming, draw the parts instead
    o.v = OPEN.includes(name) ? 2 : 1; out.buildings.push(o);
    for (const p of PARTS[name]) {
      const ring = [...p.poly, p.poly[0]]; fill([ring], (x, y, i) => { noTree[i] = 1; });
      out.buildings.push({ p: 1, h: Math.round(p.h * 10), s: p.s, c: p.c, r: [dm(ring)], ...(p.thick ? { th: Math.round(p.thick * 10) } : {}), ...(p.roof ? { roof: { ...p.roof, ...(p.roof.h1 ? { h1: p.roof.h1 * 10 } : {}), ...(p.roof.a ? { a: dm([p.roof.a]), b: dm([p.roof.b]) } : {}) } } : {}) });
    }
    continue;
  }
  out.buildings.push(o);
}
console.log('no usable LiDAR height (defaulted):', missing.join(', ') || 'none');

// ---- points ------------------------------------------------------------
const mid = e => e.type === 'node' ? pt(e) : (b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])(bbox(rings(e).flat().length ? rings(e).flat() : e.geometry.map(pt)));
const extraTrees = [];
for (const e of els) {
  const t = e.tags; if (!t || e.type === 'relation') continue;
  if (e.type === 'way' && !e.geometry) continue;
  if (!(e.type === 'node' || ['bench', 'bicycle_rental', 'bicycle_parking'].includes(t.amenity) || t.tourism === 'artwork')) continue;
  const p = mid(e); if (!inside(...p)) continue; const q = dm([p]);
  if (t.natural === 'tree') extraTrees.push([p[0], p[1], /needle/.test(t.leaf_type || '') || t.leaf_cycle === 'evergreen']);
  else if (t.highway === 'street_lamp') out.lamps.push(...q);
  else if (t.amenity === 'bench') out.benches.push(...q);
  else if (t.highway === 'bus_stop') out.stops.push({ n: t.name || 'Bus stop', p: q });
  else if (t.amenity === 'bicycle_rental') out.bikes.push({ n: t.name || '', p: q });
  else if (t.tourism === 'artwork') out.art.push({ n: t.name || '', p: q });
  else if (t.entrance && !['emergency', 'exit', 'service', 'home'].includes(t.entrance)) out.doors.push(...q);
  else if (t.name && (['restaurant', 'cafe', 'fast_food', 'food_court', 'post_office', 'library'].includes(t.amenity) || t.shop)) out.pois.push({ n: t.name, k: t.shop ? 'shop' : t.amenity, p: q });
}
for (const [id, title, match, blurb] of LANDMARKS) {
  let p = Array.isArray(match) ? match : null;
  if (!p) { const e = els.find(e => e.tags?.name === match && (e.tags.building || e.tags['building:part'])) || els.find(e => e.tags?.name === match); if (!e) { console.warn('landmark not found:', match); continue; } p = mid(e); }
  out.landmarks.push({ id, n: title, m: Array.isArray(match) ? '' : match, d: blurb, p: dm([p]) });
}

out.signs = SIGNS.map(s => ({ ...s, x: Math.round(s.x * 10), y: Math.round(s.y * 10), up: s.up * 10 }));
out.props = [];
for (const p of PROPS) {
  if (!p.fill) { out.props.push({ t: p.t, p: dm([[p.x, p.y]]) }); continue; }
  const e = Array.isArray(p.fill) ? { geometry: [...p.fill, p.fill[0]] } : els.find(e => e.id === p.fill || e.tags?.name === p.fill); if (!e) { console.warn('prop area not found:', p.fill); continue; }
  const r = Array.isArray(p.fill) ? e.geometry : e.geometry.map(pt), b = bbox(r), hit = new Set(); fill([r], (x, y) => hit.add(y * W + x)); let n = 0;
  for (let y = b[1] + 1.8; y < b[3]; y += p.gap * .8, n++) for (let x = b[0] + (n % 2) * p.gap / 2; x < b[2]; x += p.gap) if ([[-1.4, 0], [1.4, 0], [0, -1.4], [0, 1]].every(([a, c]) => hit.has(((y + c) | 0) * W + ((x + a) | 0)))) out.props.push({ t: p.t, p: dm([[x, y]]) });
  strokeBlock(r, 2); fill([r], (x, y, i) => { noTree[i] = 1; });
}
for (const p of out.props) strokeBlock([[p.p[0] / 10, p.p[1] / 10], [p.p[0] / 10 + .1, p.p[1] / 10]], 3);

// Sculptures, lamps and fountains also show up as tall things in LiDAR; keep trees off them.
const clear = (a, r) => { for (let i = 0; i < a.length; i += 2) strokeBlock([[a[i] / 10, a[i + 1] / 10], [a[i] / 10 + .1, a[i + 1] / 10]], r); };
for (const a of out.art) clear(a.p, a.n === 'Umbilic Torus' ? 8 : 4); clear(out.lamps, 1.2);

// ---- trees: local maxima of (LiDAR top - bare earth) ---------------------
const chm = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; chm[i] = hi[i] > -900 ? clamp(hi[i] - ground(x, y), 0, 40) : 0; }
// The aerial photo is years newer than the LiDAR: where it no longer shows foliage, the tree has been cleared.
const gone = new Uint8Array(W * H);
{ const sat = [0, 1, 2].map(() => new Float64Array((W + 1) * (H + 1))), w1 = W + 1;
  for (let k = 0; k < 3; k++) for (let y = 0; y < H; y++) for (let x = 0, run = 0; x < W; x++) { run += naip.data[(y * naip.w + x) * naip.spp + k]; sat[k][(y + 1) * w1 + x + 1] = sat[k][y * w1 + x + 1] + run; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - 2), y0 = Math.max(0, y - 2), x1 = Math.min(W, x + 3), y1 = Math.min(H, y + 3), n = (x1 - x0) * (y1 - y0), [r, g, b] = sat.map(s => (s[y1 * w1 + x1] - s[y0 * w1 + x1] - s[y1 * w1 + x0] + s[y0 * w1 + x0]) / n), lum = (r + g + b) / 3; if (lum > 120 || lum > 90 && g - r < 1) gone[y * W + x] = 1; } }
const cand = []; let cleared = 0;
for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
  const i = y * W + x, v = chm[i]; if (v < 3.5 || noTree[i]) continue;
  let max = true, leafy = 0;
  for (let dy = -2; dy <= 2 && max; dy++) for (let dx = -2; dx <= 2; dx++) { const u = chm[i + dy * W + dx]; if (u > v) { max = false; break; } if (u > 2.5) leafy++; }
  if (max && leafy >= 9) gone[i] ? cleared++ : cand.push(i); // lamp posts and wires are thin; crowns are not
}
cand.sort((a, b) => chm[b] - chm[a]);
const cell = 4, GW = Math.ceil(W / cell), grid = new Map(), trees = [];
function tryTree(x, y, h, ever) {
  const gx = x / cell | 0, gy = y / cell | 0, rad = clamp(h * .24, 2.6, 5);
  for (let j = gy - 2; j <= gy + 2; j++) for (let i = gx - 2; i <= gx + 2; i++) for (const o of grid.get(j * GW + i) || []) if (Math.hypot(o[0] - x, o[1] - y) < rad) return;
  const k = gy * GW + gx; if (!grid.has(k)) grid.set(k, []); const t = [x, y, h, ever]; grid.get(k).push(t); trees.push(t);
}
for (const [x, y, ev] of extraTrees) if (inside(x, y)) tryTree(x, y, clamp(chm[(y | 0) * W + (x | 0)], 5, 25), ev ? 1 : 0);
const mapped = trees.length;
for (const i of cand) tryTree(i % W + .5, (i / W | 0) + .5, chm[i], 0);
trees.sort((a, b) => a[1] - b[1]);
const tb = Buffer.alloc(trees.length * 5);
trees.forEach(([x, y, h, ev], i) => { tb.writeUInt16LE(Math.round(x * 10), i * 5); tb.writeUInt16LE(Math.round(y * 10), i * 5 + 2); tb[i * 5 + 4] = Math.round(h * 3) | (ev ? 128 : 0); });
out.trees = tb.toString('base64');

// ---- terrain + canopy cover, 5 m cells -----------------------------------
const gw = Math.ceil(W / 5) + 1, gh = Math.ceil(H / 5) + 1, g = Buffer.alloc(gw * gh * 2), cov = Buffer.alloc(gw * gh);
for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
  g.writeUInt16LE(Math.round(ground(i * 5, j * 5) * 100), (j * gw + i) * 2);
  let n = 0, c = 0; for (let y = j * 5 - 5; y < j * 5 + 5; y++) for (let x = i * 5 - 5; x < i * 5 + 5; x++) if (inside(x, y)) { n++; if (chm[y * W + x] > 5 && !noTree[y * W + x] && !gone[y * W + x]) c++; }
  cov[j * gw + i] = n ? c / n * 255 : 0;
}
out.grid = { w: gw, h: gh, step: 5, z: g.toString('base64'), cover: cov.toString('base64') };
out.asOf = osm.osm3s?.timestamp_osm_base?.slice(0, 10);

const js = '// Generated by tools/build.mjs - do not edit by hand.\n// Map data (c) OpenStreetMap contributors, ODbL. Elevation, LiDAR and imagery: USGS (public domain).\nwindow.CAMPUS=' + JSON.stringify(out) + ';\n';
fs.mkdirSync(path.join(import.meta.dirname, '../data'), { recursive: true });
fs.writeFileSync(path.join(import.meta.dirname, '../data/campus.js'), js);
console.log({ trees: trees.length, cleared, mapped, buildings: out.buildings.length, ways: out.ways.length, areas: out.areas.length, lamps: out.lamps.length / 2, stops: out.stops.length, doors: out.doors.length / 2, KB: js.length / 1024 | 0 });
const c = {}; for (const b of out.buildings) c[b.s] = (c[b.s] || 0) + 1; console.log(c); console.log(out.landmarks.map(l => l.id + ':' + l.p).join(' '));
