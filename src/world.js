// Turns CAMPUS (data/campus.js) into 256 px chunks: colour, ground-only colour, depth and collision.
// Depth is the ground y of whatever a pixel belongs to. Nearer the viewer = larger y = wins.
(() => {
  const S = SBU, { P, V, N, F, rgb, hex, mul, hash, noise, clamp, lerp, fillPoly, stroke } = S, D = window.CAMPUS;
  const K = P / 10, PAD = 2, M = N + PAD * 2; // data is in decimetres
  const W = S.W = {};
  W.w = D.size[0] * P; W.h = D.size[1] * P; W.cw = Math.ceil(W.w / N); W.ch = Math.ceil(W.h / N);
  const px = r => Float32Array.from(r, v => v * K);
  const chunks = new Map();

  // ---- terrain -----------------------------------------------------------
  const G = D.grid, zb = S.bytes(G.z), Z = new Uint16Array(zb.buffer), COV = S.bytes(G.cover), gs = G.step * P;
  const sample = (A, x, y) => {
    const fx = clamp(x / gs, 0, G.w - 1.001), fy = clamp(y / gs, 0, G.h - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * G.w + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + G.w] * (1 - u) + A[k + G.w + 1] * u) * v;
  };
  W.elev = (x, y) => sample(Z, x, y) / 100;

  // ---- features in pixel space, indexed by chunk ---------------------------
  const idx = () => Array.from({ length: W.cw * W.ch }, () => []);
  const I = { area: idx(), way: idx(), bld: idx(), tree: idx(), prop: idx(), spot: idx() };
  const at = (x, y) => clamp(y / N | 0, 0, W.ch - 1) * W.cw + clamp(x / N | 0, 0, W.cw - 1);
  const add = (list, v, x0, y0, x1, y1) => {
    const a = Math.max(0, Math.floor(x0 / N)), b = Math.min(W.cw - 1, Math.floor(x1 / N)), c = Math.max(0, Math.floor(y0 / N)), d = Math.min(W.ch - 1, Math.floor(y1 / N));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) list[j * W.cw + i].push(v);
  };
  const box = rs => {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const r of rs) for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); }
    return [a, b, c, d];
  };
  // Oriented box along the longest edge; u0/v0 is its corner, L the long side. Used to lay out pitches and gables.
  function obb(r) {
    let bl = 0, ux = 1, uy = 0;
    for (let i = 0; i + 3 < r.length; i += 2) { const dx = r[i + 2] - r[i], dy = r[i + 3] - r[i + 1], l = Math.hypot(dx, dy); if (l > bl) { bl = l; ux = dx / l; uy = dy / l; } }
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (let i = 0; i < r.length; i += 2) { const u = r[i] * ux + r[i + 1] * uy, v = -r[i] * uy + r[i + 1] * ux; a = Math.min(a, u); c = Math.max(c, u); b = Math.min(b, v); d = Math.max(d, v); }
    return c - a >= d - b ? { ux, uy, u0: a, v0: b, L: c - a, W: d - b } : { ux: -uy, uy: ux, u0: b, v0: -c, L: d - b, W: c - a };
  }
  W.areas = D.areas.map(a => {
    const r = a.r.map(px), o = { k: a.k, n: a.n, r, bb: box(r) };
    if (/court|turf/.test(a.k)) o.o = obb(r[0]);
    add(I.area, o, o.bb[0] - 3, o.bb[1] - 3, o.bb[2] + 3, o.bb[3] + 3); return o;
  });
  W.ways = D.ways.map(w => {
    const p = px(w.p), o = { ...w, p, w: w.w * K, bb: box([p]) }, m = o.w / 2 + 8;
    add(I.way, o, o.bb[0] - m, o.bb[1] - m, o.bb[2] + m, o.bb[3] + m); return o;
  });

  const SUN = [.5, -.14]; // afternoon sun from the west-south-west: shadow metres per metre of height
  function addBuilding(b, i) {
    const r = b.r.map(px), bb = box(r), H = Math.round(b.h / 10 * V);
    const o = { s: b.s, n: b.n || '', c: hex('#' + b.c), r, bb, H, seed: i * 7 + 3, walls: [] };
    o.low = b.s === 'bridge' ? 12 : b.s === 'shelter' ? Math.round(2.3 * V) : 0; o.th = b.th ? Math.max(2, Math.round(b.th / 10 * V)) : 0; o.solid = !o.low && !o.th && b.v !== 2; // v 2: a whole site, walkable between its parts
    o.ghost = !!b.v; o.piece = !!b.p; o.green = b.roof?.t === 'green'; if (b.roof?.h1) { o.roof = b.roof; o.H1 = b.roof.h1 / 10 * V; } // ghost: footprint only, drawn by its pieces
    const peak = Math.max(H, o.H1 || 0);
    if (!o.ghost) for (const q of r) for (let k = 0; k + 3 < q.length; k += 2) {
      let [x0, y0, x1, y1] = [q[k], q[k + 1], q[k + 2], q[k + 3]];
      if (Math.abs(x1 - x0) < .3 || S.inPoly(r, (x0 + x1) / 2, (y0 + y1) / 2 + .6)) continue; // edge-on, or faces away
      if (x1 < x0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
      const L = Math.hypot(x1 - x0, y1 - y0);
      o.walls.push({ x0, y0, x1, y1, L, f: clamp(.97 + (y1 - y0) / L * .3, .68, 1.12), thin: (x1 - x0) / L < (b.p ? .2 : .28), doors: null });
    }
    const sh = o.ghost ? 0 : Math.min(b.h / 10, 30) * P; o.sh = [sh * SUN[0], sh * SUN[1]];
    add(I.bld, o, bb[0] - 2, bb[1] - peak - 4, bb[2] + o.sh[0] + 2, bb[3] + 2); return o;
  }
  W.buildings = D.buildings.map(addBuilding);
  W.named = new Map(); for (const b of W.buildings) if (b.n && !W.named.has(b.n)) W.named.set(b.n, b);
  const wang = W.named.get('Charles B. Wang Center');
  if (wang) { // its 80 ft octagonal tower is not in OSM; placed as near the middle of the roof as the footprint allows
    const mx = (wang.bb[0] + wang.bb[2]) / 2, my = (wang.bb[1] + wang.bb[3]) / 2; let cx = mx, cy = my;
    for (let i = 0; i < 600; i++) { const a = i * .5, q = i * .3; cx = mx + Math.cos(a) * q; cy = my + Math.sin(a) * q; if ([0, 1, 2, 3, 4, 5, 6, 7].every(k => S.inPoly(wang.r, cx + Math.cos(k * .785) * 20, cy + Math.sin(k * .785) * 20))) break; }
    const r = []; for (let i = 0; i <= 8; i++) { const a = i % 8 * Math.PI / 4 + .39; r.push((cx + Math.cos(a) * 18) / K, (cy + Math.sin(a) * 18) / K); }
    W.buildings.push(addBuilding({ s: 'wangtower', c: 'a8483a', h: 340, r: [r] }, 9999));
  }
  for (let i = 0; i < D.doors.length; i += 2) { // snap each mapped entrance to the closest visible wall
    const x = D.doors[i] * K, y = D.doors[i + 1] * K; let best = 8, bw = null, bu = 0;
    for (const b of I.bld[at(x, y)]) for (const w of b.walls) { if (w.thin) continue; const d = S.segDist(x, y, w.x0, w.y0, w.x1, w.y1); if (d < best) { best = d; bw = w; bu = clamp(Math.hypot(x - w.x0, y - w.y0), 5, w.L - 5); } }
    if (bw) (bw.doors ||= []).push(bu);
  }

  const tb = S.bytes(D.trees), tv = new DataView(tb.buffer), TN = tb.length / 5;
  const T = W.trees = { n: TN, x: new Float32Array(TN), y: new Float32Array(TN), h: new Float32Array(TN), e: new Uint8Array(TN) };
  for (let i = 0; i < TN; i++) {
    const x = T.x[i] = tv.getUint16(i * 5, true) * K, y = T.y[i] = tv.getUint16(i * 5 + 2, true) * K, b = tb[i * 5 + 4];
    T.h[i] = clamp((b & 127) / 3 * V * .95, 18, 88); T.e[i] = b > 127 || hash(i, 77) < .09 ? 1 : 0; // evergreens are only known for mapped trees
    add(I.tree, i, x - 34, y - 94, x + 40, y + 16);
  }

  const inArea = (x, y, kinds) => I.area[at(x, y)].some(a => kinds.includes(a.k) && x >= a.bb[0] && x <= a.bb[2] && y >= a.bb[1] && y <= a.bb[3] && S.inPoly(a.r, x, y));
  const prop = (t, x, y) => add(I.prop, { t, x, y }, x - 18, y - 36, x + 18, y + 5);
  W.lamps = [];
  for (let i = 0; i < D.lamps.length; i += 2) { const x = D.lamps[i] * K, y = D.lamps[i + 1] * K; W.lamps.push([x, y]); prop(inArea(x, y, ['plaza']) ? 'lampBanner' : 'lamp', x, y); }
  for (let i = 0; i < D.benches.length; i += 2) prop('bench', D.benches[i] * K, D.benches[i + 1] * K);
  W.stops = D.stops.map(s => { const x = s.p[0] * K, y = s.p[1] * K; prop('stopSign', x, y); return { n: s.n, x, y }; });
  D.bikes.forEach(s => prop('bikeRack', s.p[0] * K, s.p[1] * K));
  for (const p of D.props || []) prop(p.t, p.p[0] * K, p.p[1] * K);
  W.signs = (D.signs || []).map(s => ({ s: S.sign(s.text, s.fg, s.bg, s.tiles), x: s.x * K, y: s.y * K, up: Math.round(s.up / 10 * V) })); for (const s of W.signs) add(I.prop, { t: 'sign', ...s }, s.x - 40, s.y - 70, s.x + 40, s.y + 2);
  D.art.forEach(a => prop(a.n === 'Umbilic Torus' ? 'torus' : a.n === 'Wolfie Statue' ? 'wolfie' : 'abstract', a.p[0] * K, a.p[1] * K));
  W.pois = D.pois.map(p => ({ n: p.n, k: p.k, x: p.p[0] * K, y: p.p[1] * K }));
  W.landmarks = D.landmarks.map(l => { const b = l.m && (W.named.get(l.m) || W.areas.find(a => a.n === l.m)); return { id: l.id, n: l.n, d: l.d, m: l.m, x: l.p[0] * K, y: l.p[1] * K, r: b && b.r }; });
  W.fountains = W.areas.filter(a => a.k === 'fountain').map(a => ({ x: (a.bb[0] + a.bb[2]) / 2, y: (a.bb[1] + a.bb[3]) / 2, r: Math.min(a.bb[2] - a.bb[0], a.bb[3] - a.bb[1]) / 2 }));

  // ---- parking: mapped spaces, plus stalls generated along both sides of every aisle
  {
    const seen = new Map(), key = (x, y) => (x / 12 | 0) * 10007 + (y / 12 | 0);
    const spot = (x, y, a, need) => {
      if (x < 0 || y < 0 || x >= W.w || y >= W.h) return;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) for (const s of seen.get(key(x + i * 12, y + j * 12)) || []) if (Math.hypot(s.x - x, s.y - y) < need) return;
      const s = { x, y, a, car: hash(x, y, 3) < .62, v: hash(x, y, 4) * 8 | 0, back: hash(x, y, 9) < .3 }, k = key(x, y);
      if (!seen.has(k)) seen.set(k, []); seen.get(k).push(s); add(I.spot, s, x - 12, y - 20, x + 12, y + 14);
    };
    for (const a of W.areas) if (a.k === 'space') { const o = obb(a.r[0]), u = o.u0 + o.L / 2, v = o.v0 + o.W / 2; if (o.L < 34) spot(u * o.ux - v * o.uy, u * o.uy + v * o.ux, Math.atan2(o.uy, o.ux), 6); }
    const lane = w => w.k === 'service' || w.k === 'street' || w.k === 'road';
    const near = (x, y) => I.way[at(x, y)].some(w => {
      if (!lane(w) || x < w.bb[0] - 18 || x > w.bb[2] + 18 || y < w.bb[1] - 18 || y > w.bb[3] + 18) return false;
      for (let i = 0; i + 3 < w.p.length; i += 2) if (S.segDist(x, y, w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3]) < 15) return true;
      return false;
    });
    for (const w of W.ways) if (w.k === 'service' && Math.abs(w.w - 22) < .5) for (let i = 0; i + 3 < w.p.length; i += 2) { // 5.5 m wide = parking aisle
      const [ax, ay, bx, by] = [w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3]], L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L;
      for (let t = 8; t < L - 4; t += 11) for (const s of [-1, 1]) { const x = ax + dx * t - dy * 21 * s, y = ay + dy * t + dx * 21 * s; if (inArea(x, y, ['parking']) && !near(x, y)) spot(x, y, Math.atan2(dx * s, -dy * s), 10); }
    }
  }

  // ---- ground materials ----------------------------------------------------
  const G1 = {}; 'NONE GRASS FOREST SAND WATER ROAD LOT PATH PLAZA DIRT STEP STEP2 TURF TURF2 TRACK COURT COURT2 LINE YELLOW MULCH STONE BALLAST RAIL TIE FLOOR BLACK ENDZONE CYCLE FIELD MARSH HEDGE DECK DECK2'.split(' ').forEach((k, i) => { G1[k] = i; });
  const PAL = {
    summer: { g: ['#55853f', '#5f9046', '#6c9c4e', '#7ba958'], f: ['#3b5a30', '#44653a', '#4f7040', '#5b6f3c'] },
    spring: { g: ['#5f9443', '#6ca04b', '#7bad55', '#8dbb62'], f: ['#476b36', '#51773c', '#5d8444', '#6f8d4a'] },
    fall: { g: ['#66863e', '#728f42', '#7f9a49', '#8ea652'], f: ['#7a5a30', '#8a6633', '#a0702f', '#6d5a32'] },
    winter: { g: ['#dfe7ec', '#e8eef2', '#f0f4f6', '#f6f9fa'], f: ['#c9d2d6', '#d6dde0', '#e2e8ea', '#b4b3ac'] },
  };
  let season = 'fall', GR, FO;
  W.setSeason = s => { season = W.season = s; GR = PAL[s].g.map(x => hex(x)); FO = PAL[s].f.map(x => hex(x)); chunks.clear(); };
  const C = { deck: hex('#b4674c'), deck2: hex('#a95f46'), deck3: hex('#8c4c38') }; // colour table, hex -> packed
  for (const [k, v] of Object.entries({ sand: '#dcc794', sand2: '#cfb981', road: '#56585f', road2: '#4f5158', lot: '#64666d', lot2: '#5c5e65', path: '#c6beac', path2: '#b9b09d', pathE: '#9c937f', plaza: '#c9b9a4', plaza2: '#b7a38e', plaza3: '#a98f7c', dirt: '#a3825a', dirt2: '#94744e', step: '#d3ccbd', step2: '#a09886', line: '#eceae0', yellow: '#d9b23c', turf: '#2f7a3d', turf2: '#37884a', track: '#a5503f', track2: '#9a4838', court: '#3f6aa0', court2: '#4c7c4e', mulch: '#6b4b35', mulch2: '#7c5a3f', stone: '#bdb6a8', stone2: '#9b9485', ballast: '#857f78', ballast2: '#736d67', rail: '#b9bec4', tie: '#5b4636', floor: '#4a454a', black: '#2a2b30', end: '#a11420', cyc: '#74757a', cyc2: '#6c6d73', field: '#6a9a4c', field2: '#72a552', marsh: '#6d7f4a', hedge: '#2c5a33', hedge2: '#3f7540', curb: '#a7a59c', flower: '#d8607a', leaf: '#c8742c', daisy: '#f2ead0' })) C[k] = hex(v);
  C.water = rgb(62, 112, 140, F.WATER); C.water2 = rgb(70, 124, 152, F.WATER); C.shore = rgb(92, 146, 166, F.WATER);
  function groundColor(m, x, y, n) {
    const h = hash(x, y);
    switch (m) {
      case G1.GRASS: if (h > .9985 && season !== 'winter') return season === 'fall' ? C.leaf : C.daisy; return GR[clamp(n * 3.2 + (h > .93 ? 1 : h < .05 ? -1 : 0) + .1 | 0, 0, 3)];
      case G1.HEDGE: return h > .5 ? C.hedge : C.hedge2;
      case G1.FOREST: return FO[hash(x >> 1, y, 2) * 4 | 0];
      case G1.FIELD: return season === 'winter' ? GR[1 + ((x + y >> 4) & 1)] : (x + y >> 4) & 1 ? C.field : C.field2;
      case G1.MARSH: return h > .7 ? GR[1] : season === 'winter' ? GR[0] : C.marsh;
      case G1.SAND: return h > .8 ? C.sand2 : C.sand;
      case G1.WATER: return n + h * .1 > .62 ? C.water2 : C.water;
      case G1.ROAD: return h > .86 ? C.road2 : C.road;
      case G1.LOT: return h > .86 ? C.lot2 : C.lot;
      case G1.CYCLE: return h > .86 ? C.cyc2 : C.cyc;
      case G1.PATH: return h > .9 ? C.path2 : C.path;
      case G1.PLAZA: { const r = y >> 2, o = (r & 1) * 4; return y % 4 === 0 || (x + o) % 8 === 0 ? C.plaza2 : hash((x + o) >> 3, r, 8) > .8 ? C.plaza3 : C.plaza; }
      case G1.DIRT: return h > .8 ? C.dirt2 : C.dirt;
      case G1.STEP: return C.step; case G1.STEP2: return C.step2;
      case G1.TURF: return C.turf; case G1.TURF2: return C.turf2;
      case G1.TRACK: return h > .9 ? C.track2 : C.track;
      case G1.COURT: return C.court; case G1.COURT2: return C.court2;
      case G1.LINE: return C.line; case G1.YELLOW: return C.yellow;
      case G1.MULCH: return h > .97 && season !== 'winter' ? C.flower : h > .86 ? GR[2] : h > .5 ? C.mulch : C.mulch2;
      case G1.STONE: return h > .8 ? C.stone2 : C.stone;
      case G1.BALLAST: return h > .5 ? C.ballast : C.ballast2;
      case G1.RAIL: return C.rail; case G1.TIE: return C.tie;
      case G1.DECK: return h > .85 ? C.deck2 : C.deck; case G1.DECK2: return C.deck3;
      case G1.BLACK: return C.black; case G1.ENDZONE: return C.end;
      default: return C.floor;
    }
  }
  const KIND = { grass: G1.GRASS, wood: G1.FOREST, basin: G1.MARSH, garden: G1.MULCH, pitch: G1.FIELD, sand: G1.SAND, dirt: G1.DIRT, water: G1.WATER, track: G1.TRACK, parking: G1.LOT, road: G1.ROAD, plaza: G1.PLAZA, space: G1.LOT, bleachers: G1.STONE };
  const near = (a, b, w = .55) => Math.abs(a - b) < w;
  function pitchMat(k, u, v, L, B) { // u along, v across, in pixels
    const cu = Math.abs(u - L / 2), cv = Math.abs(v - B / 2), end = Math.min(u, L - u);
    if (k === 'turf-football') {
      const ez = L * 10 / 120, play = L - 2 * ez; if (end < 1.2 || B / 2 - cv < 1.2) return G1.LINE; if (end < ez) return G1.ENDZONE;
      const yd = (u - ez) / play * 20; if (Math.hypot(cu, cv) < 11) return G1.ENDZONE;
      if (Math.abs(yd - Math.round(yd)) * play / 20 < .55 || near(cv, B * .1, 1) && (u | 0) % 4 === 0) return G1.LINE;
      return yd & 2 ? G1.TURF : G1.TURF2;
    }
    if (k === 'turf-soccer') {
      const m = 5, side = B / 2 - cv; if (end < m || side < m) return G1.TURF;
      const e = end - m; if (near(end, m) || near(side, m) || near(cu, 0) || near(Math.hypot(cu, cv), 36) || near(e, 66) && cv < 80 || near(cv, 80) && e < 66) return G1.LINE;
      return (u / 22 | 0) & 1 ? G1.TURF : G1.TURF2;
    }
    if (k === 'court-basketball') {
      if (near(end, 2) || near(B / 2 - cv, 2) || near(cu, 0) || near(Math.hypot(cu, cv), 7) || near(Math.hypot(end - 6, cv), 24)) return G1.LINE;
      return end < 23 && cv < 10 ? G1.COURT : G1.TRACK;
    }
    // tennis: either one court, or a fenced block holding several side by side
    let du = cu, dv = cv, A = L, w = B;
    if (!(L / B > 1.5 && L < 170) && L > 110) { w = L / Math.max(1, Math.round(L / 62)); dv = Math.abs(u % w - w / 2); du = cv; A = B; }
    const hl = Math.min(47, A / 2 - 3), hw = Math.min(22, w / 2 - 3);
    if (du > hl + .6 || dv > hw + .6) return G1.COURT2; if (du < .6) return G1.BLACK;
    return near(du, hl, .6) || near(dv, hw, .6) || near(dv, hw * .75, .5) || near(du, hl * .54) && dv < hw * .75 || dv < .5 && du < hl * .54 ? G1.LINE : G1.COURT;
  }

  // ---- roofs -----------------------------------------------------------------
  // Sloped roofs are height fields, worked out once per building: top in pixels, colour, and NaN outside.
  function roofField(b) {
    const x0 = Math.floor(b.bb[0]), y0 = Math.floor(b.bb[1]), w = Math.ceil(b.bb[2]) - x0 + 1, h = Math.ceil(b.bb[3]) - y0 + 1, top = new Float32Array(w * h).fill(NaN), col = new Uint32Array(w * h), R = b.roof, o = obb(b.r[0]);
    const at = (x, y) => {
      if (R.t === 'wedge') { const ax = R.a[0] * K, ay = R.a[1] * K, dx = R.b[0] * K - ax, dy = R.b[1] * K - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return b.H1 + (b.H - b.H1) * (1 - t) ** 1.7; }
      const v = o.W / 2 - Math.abs(-x * o.uy + y * o.ux - o.v0 - o.W / 2), u = x * o.ux + y * o.uy - o.u0, e = R.t === 'hip' ? Math.min(v, u, o.L - u) : v; return b.H + (b.H1 - b.H) * clamp(e / (o.W / 2), 0, 1);
    };
    fillPoly(b.r, x0, y0, Math.max(w, h), (i, x, y) => { if (x < w && y < h) top[y * w + x] = at(x + x0 + .5, y + y0 + .5); });
    const seam = b.H1 > b.H, base = season === 'winter' ? C.snow : b.c;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (Number.isNaN(top[i])) continue; const X = x + x0 + .5, Y = y + y0 + .5, gx = at(X + 2, Y) - at(X - 2, Y), gy = at(X, Y + 2) - at(X, Y - 2);
      let f = 1 + clamp(gx * .13 - gy * .1, -.28, .22); if (seam && (Math.abs(gx) > Math.abs(gy) ? y : x) % 4 === 0) f *= .88; if (!seam && hash(X, Y, b.seed) > .92) f *= .96;
      if (!(x && y && x < w - 1 && y < h - 1) || Number.isNaN(top[i - 1]) || Number.isNaN(top[i + 1]) || Number.isNaN(top[i - w]) || Number.isNaN(top[i + w])) f *= seam ? .74 : .9; col[i] = mul(base, f);
    }
    return { x0, y0, w, h, top, col, season };
  }
  function roofColor(b, wx, wy, edge, inner, south, base) {
    if (b.green && !edge) { const p = wy % 26 < 6 || wx % 70 < 6; return p ? C.path : hash(wx, wy) > .5 ? GR[1] : GR[2]; }
    const mx = (b.bb[0] + b.bb[2]) / 2, my = (b.bb[1] + b.bb[3]) / 2, snow = season === 'winter';
    if (b.gable) {
      const o = b.o, v = -wx * o.uy + wy * o.ux - o.v0 - o.W / 2, u = wx * o.ux + wy * o.uy, lit = o.ux >= 0 ? v < 0 : v > 0;
      const rb = snow ? C.snow : b.s === 'house' && hash(b.seed, 4) < .5 ? C.shingle : base;
      if (edge) return mul(rb, .7); if (Math.abs(v) < .7) return mul(rb, 1.25);
      return mul(rb, (lit ? 1.08 : .82) * ((Math.abs(v) | 0) % 3 === 0 ? .92 : 1) * (hash(u >> 1, v, b.seed) > .85 ? .94 : 1));
    }
    switch (b.s) {
      case 'stands': { const d = S.ringDist(b.r[0], wx, wy) % 6; return edge ? C.seatE : d < 2 ? C.seat1 : d < 4 ? C.seat2 : C.end; }
      case 'shelter': return edge ? C.sbu : C.shelter;
      case 'wangtower': return edge ? C.wt1 : (Math.abs(wx - mx) + Math.abs(wy - my)) % 5 < 1 ? C.wt2 : C.wt3;
      case 'garage': {
        const gx = wx % 10, gy = wy % 40, up = gy > 22 ? 1 : 0; if (edge) return mul(base, 1.2);
        if (gx > 1 && gx < 8 && (gy > 6 && gy < 18 || gy > 24 && gy < 36) && hash(wx / 10, (wy / 40 | 0) * 2 + up, b.seed) < .5) return C.cars[hash(wx / 10, (wy / 40 | 0) * 2 + up, 5) * 8 | 0];
        return gy < 2 ? C.line : base;
      }
    }
    if (edge) return mul(base, south ? 1.14 : 1.24);
    if (inner) return mul(base, .8); // shade on the inside of the parapet
    if (b.bb[2] - b.bb[0] > 50) { // rooftop plant
      const gx = Math.floor(wx / 26), gy = Math.floor(wy / 22), r = hash(gx, gy, b.seed);
      if (r < .3) {
        const lx = wx - gx * 26 - 8, ly = wy - gy * 22 - 6, x0 = gx * 26 + 4, y0 = gy * 22 + 2;
        if (lx >= 0 && lx < 7 + r * 20 && ly >= 0 && ly < 9 && S.inPoly(b.r, x0, y0) && S.inPoly(b.r, x0 + 20, y0 + 16) && S.inPoly(b.r, x0 + 20, y0) && S.inPoly(b.r, x0, y0 + 16))
          return ly < 5 ? (lx === 0 || ly === 0 ? C.hv1 : C.hv2) : lx % 2 ? C.hv3 : C.hv4;
      }
    }
    const n = hash(wx, wy, b.seed); if (snow && hash(wx >> 1, wy >> 1, 4) > .12) return C.snow;
    return mul(base, n > .9 ? .94 : n < .06 ? 1.05 : 1);
  }
  for (const [k, v] of Object.entries({ snow: '#eaf0f3', shingle: '#6b5a52', seat1: '#8f9298', seat2: '#b9bcc0', seatE: '#d8d9da', sbu: '#990000', shelter: '#c9cdd2', wt1: '#7c3a2e', wt2: '#8c4436', wt3: '#b25a48', hv1: '#d7dade', hv2: '#b9bec3', hv3: '#6f757b', hv4: '#878d93', post: '#5a5e66', frame: '#e8e2d4', jamb: '#22262c', f1: '#3c4046', f2: '#5d636b', w1: '#b7ad9c', w2: '#8f8676', conc: '#beb6a8' })) C[k] = hex(v);
  C.cars = S.carColors.map(c => hex(c)); C.door = rgb(52, 70, 84, F.WINDOW);
  S.ringDist = (r, x, y) => { let m = 1e9; for (let i = 0; i + 3 < r.length; i += 2) m = Math.min(m, S.segDist(x, y, r[i], r[i + 1], r[i + 2], r[i + 3])); return m; };
  for (const b of W.buildings) { b.gable = !b.piece && !b.ghost && (b.s === 'house' || b.s === 'shed' || b.s === 'tan' && b.H < 40); if (b.gable) b.o = obb(b.r[0]); }

  // ---- chunk builder -----------------------------------------------------------
  const mat = new Uint8Array(M * M), shade = new Uint8Array(M * M), mask = new Uint8Array(M * M), nz = new Float32Array(M * M);
  const soft = m => m === G1.GRASS || m === G1.FOREST || m === G1.MARSH || m === G1.MULCH, barrier = w => w.k === 'fence' || w.k === 'wall' || w.k === 'hedge';
  function build(cx, cy) {
    const ci = cy * W.cw + cx, X0 = cx * N, Y0 = cy * N, ox = X0 - PAD, oy = Y0 - PAD;
    const ground = new Uint32Array(N * N), comp = new Uint32Array(N * N), depth = new Uint16Array(N * N), solid = new Uint8Array(N * N);
    const draw = (w, r, cb) => stroke(w.p, r, ox, oy, M, cb), blds = I.bld[ci], ways = I.way[ci].filter(w => !w.t);

    // 1. materials, back to front
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const wx = x + ox, wy = y + oy, n = nz[y * M + x] = noise(wx / 34, wy / 26, 1) * .65 + noise(wx / 9, wy / 7, 2) * .35;
      mat[y * M + x] = sample(COV, wx, wy) / 255 > .42 + (n - .5) * .5 ? G1.FOREST : G1.GRASS;
    }
    for (const a of I.area[ci]) {
      if (a.k === 'fountain') { const fx = (a.bb[0] + a.bb[2]) / 2, fy = (a.bb[1] + a.bb[3]) / 2, r = (a.bb[2] - a.bb[0]) / 2; fillPoly(a.r, ox, oy, M, (i, x, y) => { mat[i] = Math.hypot(x + ox + .5 - fx, y + oy + .5 - fy) / r < .74 ? G1.WATER : G1.STONE; }); }
      else if (a.n === 'Staller Steps') fillPoly(a.r, ox, oy, M, (i, x, y) => { mat[i] = ((x + ox) * .12 + y + oy) % 18 < 2 ? G1.STEP : G1.GRASS; });
      else if (a.o) { const o = a.o; fillPoly(a.r, ox, oy, M, (i, x, y) => { const wx = x + ox + .5, wy = y + oy + .5; mat[i] = pitchMat(a.k, wx * o.ux + wy * o.uy - o.u0, -wx * o.uy + wy * o.ux - o.v0, o.L, o.W); }); }
      else { const m = KIND[a.k]; if (m) fillPoly(a.r, ox, oy, M, i => { mat[i] = m; }); }
    }
    for (const w of ways) {
      if (w.k === 'service' || w.k === 'street' || w.k === 'road') draw(w, w.w / 2, i => { mat[i] = G1.ROAD; });
      else if (w.k === 'track' || w.k === 'path') draw(w, w.w / 2, i => { mat[i] = G1.DIRT; });
      else if (w.k === 'rail') draw(w, 7, (i, u, v) => { const a = Math.abs(v); if (near(a, 3, .6)) mat[i] = G1.RAIL; else if (mat[i] !== G1.RAIL) mat[i] = u % 4 < 1.4 && a < 5 ? G1.TIE : G1.BALLAST; });
    }
    for (const w of ways) if (w.k === 'road') draw(w, .62, (i, u) => { if (!w.o) mat[i] = G1.YELLOW; else if (u % 20 < 8) mat[i] = G1.LINE; });
    for (const s of I.spot[ci]) {
      const c = Math.cos(s.a), n = Math.sin(s.a);
      for (const e of [-5.2, 5.2]) stroke([s.x - c * 9 - n * e, s.y - n * 9 + c * e, s.x + c * 9 - n * e, s.y + n * 9 + c * e], .55, ox, oy, M, i => { if (mat[i] === G1.LOT || mat[i] === G1.ROAD) mat[i] = G1.LINE; });
    }
    for (const w of ways) switch (w.k) {
      case 'footway': draw(w, w.w / 2, i => { if (mat[i] !== G1.PLAZA) mat[i] = G1.PATH; }); break;
      case 'cycleway': draw(w, w.w / 2, i => { mat[i] = G1.CYCLE; }); break;
      case 'steps': draw(w, w.w / 2, (i, u) => { mat[i] = u % 3 < 1 ? G1.STEP2 : G1.STEP; }); break;
      case 'zebra': draw(w, w.w / 2, (i, u) => { mat[i] = u % 12 < 6 ? G1.LINE : G1.BLACK; }); break;
      case 'crossing': draw(w, w.w / 2, (i, u) => { mat[i] = u % 5 < 2.5 ? G1.LINE : G1.ROAD; }); break;
      case 'hedge': draw(w, 2, i => { mat[i] = G1.HEDGE; }); break;
      case 'deck': draw(w, w.w / 2, (i, u) => { mat[i] = u % 4 < 1 ? G1.DECK2 : G1.DECK; }); break;
    }
    for (const b of blds) if (b.solid) fillPoly(b.r, ox, oy, M, i => { mat[i] = G1.FLOOR; });

    // 2. collision: barriers open wherever a path crosses them, buildings open along mapped passages
    const set = (i, v) => { const x = i % M - PAD, y = (i / M | 0) - PAD; if (x >= 0 && y >= 0 && x < N && y < N) solid[y * N + x] = v; };
    for (let i = 0; i < M * M; i++) if (mat[i] === G1.WATER) set(i, 1);
    for (const b of blds) if (b.s === 'stands') fillPoly(b.r, ox, oy, M, i => set(i, 1));
    for (const w of ways) if (barrier(w)) draw(w, 1.6, i => set(i, 1));
    for (const w of ways) if (!barrier(w) && w.k !== 'rail') draw(w, Math.max(5, w.w / 2 + 1), i => { if (mat[i] !== G1.WATER || w.b) set(i, 0); });
    for (const b of blds) if (b.solid && b.s !== 'stands') fillPoly(b.r, ox, oy, M, i => set(i, 1));
    for (const w of I.way[ci]) if (w.t) draw(w, 6, i => set(i, 0));

    // 3. shadows, drawn once into a mask so that overlaps do not double up
    shade.fill(0); const dark = i => { shade[i] = 1; };
    for (const b of blds) if (!b.ghost) {
      const [sx, sy] = b.sh; fillPoly(b.low ? b.r : b.r.map(r => r.map((v, i) => v + (i & 1 ? sy : sx))), ox, oy, M, dark);
      if (!b.low) for (const r of b.r) for (let k = 0; k + 3 < r.length; k += 2) { const [a, c, d, e] = [r[k], r[k + 1], r[k + 2], r[k + 3]]; fillPoly([[a, c, d, e, d + sx, e + sy, a + sx, c + sy]], ox, oy, M, dark); }
    }
    for (const t of I.tree[ci]) {
      const r = T.h[t] * .3, x = T.x[t] + r * .9, y = T.y[t] - 1;
      for (let iy = Math.max(0, Math.ceil(y - r * .5 - oy)); iy <= Math.min(M - 1, y + r * .5 - oy); iy++) { const q = (iy + oy - y) / (r * .5), hw = Math.sqrt(Math.max(0, 1 - q * q)) * r; for (let ix = Math.max(0, Math.ceil(x - hw - ox)); ix <= Math.min(M - 1, x + hw - ox); ix++) shade[iy * M + ix] = 1; }
    }

    // 4. ground colour: material, edges, relief from the elevation model, shadow
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y + PAD) * M + x + PAD, m = mat[i], wx = x + X0, wy = y + Y0, up = mat[i - M], dn = mat[i + M], lf = mat[i - 1], rt = mat[i + 1];
      let c = groundColor(m, wx, wy, nz[i]), f = shade[i] ? .66 : 1;
      if ((m === G1.ROAD || m === G1.LOT) && (soft(up) || soft(dn) || soft(lf) || soft(rt))) c = C.curb;
      else if ((m === G1.PATH || m === G1.PLAZA || m === G1.CYCLE) && soft(dn)) c = C.pathE;
      else if (m === G1.WATER && up !== G1.WATER) c = C.shore;
      else if (soft(m) && dn === G1.WATER) c = mul(c, .7);
      if (soft(m) || m === G1.PATH || m === G1.CYCLE || m === G1.FIELD) {
        const gx = W.elev(wx + 12, wy) - W.elev(wx - 12, wy), gy = W.elev(wx, wy + 12) - W.elev(wx, wy - 12);
        f *= 1 + clamp(Math.round((gx * .11 - gy * .09) * 14 + (hash(wx, wy, 6) - .5) * .7) / 14, -.2, .16);
        if (soft(m) && Math.abs(gx) + Math.abs(gy) > .25 && (W.elev(wx, wy) / 2 | 0) !== (W.elev(wx, wy + 1) / 2 | 0)) f *= .87; // a faint ledge every 2 m of climb
      }
      if (f < 1) c = rgb((c & 255) * f, (c >> 8 & 255) * (f + .02), (c >> 16 & 255) * Math.min(1, f + .09), c >>> 24); else if (f > 1) c = mul(c, f);
      ground[y * N + x] = c;
    }
    comp.set(ground);

    // 5. structures, through the depth buffer
    const put = (x, y, d, c) => { x -= X0; y -= Y0; if (x < 0 || y < 0 || x >= N || y >= N) return; const i = y * N + x; if (d >= depth[i]) { depth[i] = d; comp[i] = c; } };
    const sprite = (s, x, y) => {
      x = Math.round(x); y = Math.round(y); const l = x - s.ax, t = y - s.ay; if (l >= X0 + N || t >= Y0 + N || l + s.w < X0 || t + s.h < Y0) return;
      for (let j = 0, k = 0; j < s.h; j++) for (let i = 0; i < s.w; i++, k++) if (s.d[k]) put(l + i, t + j, y, s.d[k]);
    };
    for (const b of blds) if (!b.ghost) {
      const H = b.H, lift = oy + H, plain = S.blank[b.s] || C.conc, hf = b.roof && (b.field?.season === season ? b.field : (b.field = roofField(b)));
      for (const w of b.walls) for (let x = Math.max(X0, Math.ceil(w.x0 - .5)), e = Math.min(X0 + N - 1, Math.floor(w.x1 + .5)); x <= e; x++) {
        const t = clamp((x + .5 - w.x0) / (w.x1 - w.x0), 0, 1), by = Math.floor(lerp(w.y0, w.y1, t)), u = t * w.L; let door = 9;
        if (w.doors) for (const q of w.doors) door = Math.min(door, Math.abs(u - q));
        let top = H; if (hf) for (let k = 1; k < 5; k++) { const t = hf.top[(by - k - hf.y0) * hf.w + clamp(x - hf.x0, 0, hf.w - 1)]; if (t >= 0) { top = Math.round(t); break; } }
        const drop = H - top; // overhangs hang from the roof line, walls stand on the ground
        for (let v = Math.max(b.th ? top - b.th : b.low, by - Y0 - N + 1), v1 = Math.min(top, by - Y0); v <= v1; v++) {
          let c = door < 4.6 && v < 10 ? (door >= 3.6 || v === 9 ? C.frame : door < .5 ? C.jamb : C.door) : w.thin ? (v % 12 < 1 ? mul(plain, .9) : plain) : S.facade(b, u, b.th ? v + drop : v, w.L, H);
          put(x, by - v, by, mul(c, v < 2 && b.solid ? w.f * .7 : w.f));
        }
      }
      // the roof is the footprint again, lifted by H
      const y0 = Math.max(PAD, Math.floor(b.bb[1] - lift)), y1 = Math.min(M - PAD - 1, Math.ceil(b.bb[3] - lift)), x0 = Math.max(PAD, Math.floor(b.bb[0] - ox)), x1 = Math.min(M - PAD - 1, Math.ceil(b.bb[2] - ox));
      if (hf) { // drape the field: fill down to wherever the next row lands
        for (let x = Math.max(0, X0 - hf.x0); x < hf.w && x + hf.x0 < X0 + N; x++) for (let y = 0; y < hf.h; y++) {
          const i = y * hf.w + x, t = hf.top[i]; if (Number.isNaN(t)) continue; const n = y + 1 < hf.h ? hf.top[i + hf.w] : NaN, wy = y + hf.y0, a = wy - Math.round(t), e = Number.isNaN(n) ? a : Math.max(a, wy - Math.round(n));
          for (let s = a; s <= e; s++) put(x + hf.x0, s, wy, hf.col[i]);
        }
      } else if (y0 <= y1 && x0 <= x1) {
        mask.fill(0); fillPoly(b.r, ox, lift, M, i => { mask[i] = 1; });
        const base = rgb((b.c & 255) * .9 + 18, (b.c >> 8 & 255) * .9 + 14, (b.c >> 16 & 255) * .88 + 14);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const i = y * M + x; if (!mask[i]) continue; const south = !mask[i + M], edge = south || !mask[i - 1] || !mask[i + 1] || !mask[i - M];
          put(x + ox, y + oy, y + lift, roofColor(b, x + ox, y + lift, edge, !mask[i - 2] || !mask[i - M * 2], south, base));
        }
      }
      if (b.s === 'shelter') for (const r of b.r) for (let k = 0; k + 3 < r.length; k += 2) for (let v = 0; v < b.low; v++) put(Math.round(r[k]), Math.round(r[k + 1]) - v, Math.round(r[k + 1]), C.post);
    }
    for (const w of ways) if (w.k === 'fence' || w.k === 'wall') {
      const fence = w.k === 'fence', top = fence ? 5 : 3;
      draw(w, .5, (i, u) => { const x = i % M - PAD, y = (i / M | 0) - PAD; if (x < 0 || y < 0 || x >= N || y >= N || !solid[y * N + x]) return; for (let v = 0; v <= top; v++) if (!fence || v === top || u % 8 < 1 || (x + v) % 2) put(x + X0, y + Y0 - v, y + Y0, v === top ? (fence ? C.f1 : C.w1) : fence ? C.f2 : C.w2); });
    }
    for (const w of ways) if (w.k === 'deck') for (const side of [-1, 1]) { // railings
      const [ax, ay, bx, by] = w.p, L = Math.hypot(bx - ax, by - ay), q = side * w.w / 2, p = [ax - (by - ay) / L * q, ay + (bx - ax) / L * q, bx - (by - ay) / L * q, by + (bx - ax) / L * q];
      stroke(p, .5, ox, oy, M, (i, u) => { const x = i % M + ox, y = (i / M | 0) + oy; for (let v = 1; v <= 6; v++) if (u % 12 < 1.2 || v === 6 || v % 2 === 0 && x % 2) put(x, y - v, y, v === 6 ? C.f1 : C.f2); });
    }
    const block = (x0, y0, x1, y1, r) => stroke([x0, y0, x1, y1], r, ox, oy, M, i => set(i, 1));
    for (const s of I.spot[ci]) if (s.car) { const c = Math.cos(s.a) * 6, n = Math.sin(s.a) * 6; sprite(S.cars[s.v][S.dir32(s.a + (s.back ? Math.PI : 0))], s.x, s.y + 4); block(s.x - c, s.y - n, s.x + c, s.y + n, 3.6); }
    for (const p of I.prop[ci]) { if (p.t === 'sign') { const s = p.s, l = Math.round(p.x) - s.ax, y = Math.round(p.y); for (let j = 0, k = 0; j < s.h; j++) for (let i = 0; i < s.w; i++, k++) if (s.d[k]) put(l + i, y - p.up - s.h + j, y, s.d[k]); continue; } sprite(S[p.t], p.x, p.y); const r = p.t === 'torus' ? 9 : p.t === 'wolfie' ? 5 : p.t === 'bench' ? 3 : 1; block(p.x - r, p.y - 1, p.x + r, p.y - 1, 1.5); }
    for (const t of I.tree[ci]) { sprite(S.tree(T.h[t], t, T.e[t], season), T.x[t], T.y[t]); block(T.x[t] - .6, T.y[t], T.x[t] + .6, T.y[t], 1.2); }
    return { ground, comp, depth, solid, used: 0 };
  }

  let tick = 0;
  W.chunk = (cx, cy) => {
    if (cx < 0 || cy < 0 || cx >= W.cw || cy >= W.ch) return null; const k = cy * W.cw + cx; let c = chunks.get(k);
    if (!c) { c = build(cx, cy); chunks.set(k, c); if (chunks.size > 90) for (const [q] of [...chunks].sort((a, b) => a[1].used - b[1].used).slice(0, 25)) if (q !== k) chunks.delete(q); }
    c.used = ++tick; return c;
  };
  W.prefetch = (x, y, rx, ry) => { // build at most one missing chunk near the view per call
    for (let j = Math.floor((y - ry) / N); j <= Math.floor((y + ry) / N); j++) for (let i = Math.floor((x - rx) / N); i <= Math.floor((x + rx) / N); i++)
      if (i >= 0 && j >= 0 && i < W.cw && j < W.ch && !chunks.has(j * W.cw + i)) { W.chunk(i, j); return; }
  };
  W.solid = (x, y) => { if (x < 4 || y < 24 || x >= W.w - 4 || y >= W.h - 4) return true; return W.chunk(x / N | 0, y / N | 0).solid[(y & N - 1) * N + (x & N - 1)] === 1; };
  W.blocked = (x, y) => { x |= 0; y |= 0; return W.solid(x - 2, y) || W.solid(x + 2, y) || W.solid(x, y - 1) || W.solid(x, y + 1); };
  W.free = (x, y) => { for (let r = 0; r < 600; r += 3) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a * .3927) * r, Y = y + Math.sin(a * .3927) * r; if (!W.blocked(X, Y)) return [X, Y]; } return [x, y]; };
  W.setSeason('fall');

  // ---- walking and driving graphs: OSM ways share exact node coordinates, so equal points are junctions
  function graph(pick, cost, drive) {
    const id = new Map(), X = [], Y = [], adj = [];
    const node = (x, y) => { const k = Math.round(x * 10) * 200000 + Math.round(y * 10); let i = id.get(k); if (i === undefined) { i = X.length; id.set(k, i); X.push(x); Y.push(y); adj.push([]); } return i; };
    for (const w of W.ways) if (pick(w)) for (let i = 0; i + 3 < w.p.length; i += 2) {
      const a = node(w.p[i], w.p[i + 1]), b = node(w.p[i + 2], w.p[i + 3]), L = Math.hypot(X[a] - X[b], Y[a] - Y[b]); if (!L) continue;
      adj[a].push([b, L * cost(w), w]); if (!(drive && w.o)) adj[b].push([a, L * cost(w), w]);
    }
    const comp = new Int32Array(X.length).fill(-1), size = []; // keep to the largest connected piece
    for (let i = 0; i < comp.length; i++) if (comp[i] < 0) { const q = [i]; comp[i] = size.length; let n = 0; while (q.length) { const a = q.pop(); n++; for (const [b] of adj[a]) if (comp[b] < 0) { comp[b] = size.length; q.push(b); } } size.push(n); }
    const big = size.indexOf(Math.max(...size)); return { X, Y, adj, main: Uint8Array.from(comp, c => c === big ? 1 : 0) };
  }
  const highway = w => w.k === 'road' && w.o && w.w >= 8.4 * P; // Nicolls Road: cars only
  W.walk = graph(w => !barrier(w) && w.k !== 'rail' && !highway(w), w => ['footway', 'zebra', 'steps', 'crossing', 'cycleway', 'deck'].includes(w.k) ? 1 : w.k === 'path' ? 1.15 : 1.4);
  W.drive = graph(w => w.k === 'road' || w.k === 'street', () => 1, true);
  W.nearNode = (x, y) => { const g = W.walk; let b = -1, m = 1e12; for (let i = 0; i < g.X.length; i++) if (g.main[i]) { const d = (g.X[i] - x) ** 2 + (g.Y[i] - y) ** 2; if (d < m) { m = d; b = i; } } return b; };
  W.route = (x0, y0, x1, y1) => { // A*, returns world points and length in metres
    const g = W.walk, a = W.nearNode(x0, y0), z = W.nearNode(x1, y1), n = g.X.length, dist = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), heap = [];
    const H = i => Math.hypot(g.X[i] - g.X[z], g.Y[i] - g.Y[z]), swap = (i, j) => { const t = heap[i]; heap[i] = heap[j]; heap[j] = t; };
    const push = (f, i) => { heap.push([f, i]); for (let c = heap.length - 1; c;) { const p = c - 1 >> 1; if (heap[p][0] <= heap[c][0]) break; swap(p, c); c = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let p = 0; ;) { let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; swap(p, c); p = c; } } return t; };
    dist[a] = 0; push(H(a), a);
    while (heap.length) { const [f, i] = pop(); if (i === z) break; if (f > dist[i] + H(i) + 1e-6) continue; for (const [j, c] of g.adj[i]) if (dist[i] + c < dist[j]) { dist[j] = dist[i] + c; from[j] = i; push(dist[j] + H(j), j); } }
    if (dist[z] === Infinity) return null;
    const p = [[x1, y1]]; for (let i = z; i >= 0; i = from[i]) p.push([g.X[i], g.Y[i]]); p.push([x0, y0]); p.reverse();
    let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return { p, len: len / P };
  };

  W.place = (x, y) => { // a human name for where you are: building, then named area, then street
    let best = 14 * P, n = '';
    for (const b of I.bld[at(x, y)]) { if (!b.n || x < b.bb[0] - best || x > b.bb[2] + best || y < b.bb[1] - best || y > b.bb[3] + best) continue; const d = S.polyDist(b.r, x, y); if (d < best) { best = d; n = b.n; } }
    if (n) return n; let small = 1e12;
    for (const a of I.area[at(x, y)]) if (a.n && S.inPoly(a.r, x, y)) { const s = (a.bb[2] - a.bb[0]) * (a.bb[3] - a.bb[1]); if (s < small) { small = s; n = a.n; } }
    if (n) return n; best = 14 * P;
    for (const w of I.way[at(x, y)]) if (w.n) for (let i = 0; i + 3 < w.p.length; i += 2) { const d = S.segDist(x, y, w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3]); if (d < best) { best = d; n = w.n; } }
    if (n) return n; best = 90 * P;
    for (const l of W.landmarks) { const d = Math.hypot(l.x - x, l.y - y); if (d < best) { best = d; n = 'Near ' + l.n; } }
    return n || 'Stony Brook University';
  };
})();
